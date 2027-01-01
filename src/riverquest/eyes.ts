import * as T from 'three';
import { clamp } from './fishing';

// Blink timing from Hasan (dark13b) eye-blink, MIT licence.
// Close in 80 ms, hold 50 ms, then reopen on (1+u)*e^-u.
const CLOSE = 0.08;
const HOLD = 0.05;
const OPEN = 35;
const RETRACT = 0.00079;
const LOWER_SLIDE = 0.0012;

export function blinkClosure(t: number) {
  if (t <= 0) return 0;
  if (t <= CLOSE + HOLD) {
    const s = clamp(t / CLOSE);
    return s * s * (3 - 2 * s);
  }
  const u = OPEN * (t - CLOSE - HOLD);
  return (1 + u) * Math.exp(-u);
}

export function nextBlinkGap(rand = Math.random) {
  return 2 + rand() * 3;
}

export function pupilTarget(night: boolean) {
  return night ? 0.62 : 0.38;
}

type Eye = {
  root: T.Group;
  ball: T.Group;
  pupil: T.Mesh;
  upper: T.Mesh;
  lower: T.Mesh;
  crease: T.Mesh;
  rest: T.Vector3;
  side: number;
};

export type EyeLook = {
  t: number;
  dt: number;
  camera: T.Camera;
  target: T.Vector3;
  reduced: boolean;
  photo: boolean;
  night: boolean;
  towardCamera: number;
};

function skinMaterial() {
  return new T.MeshStandardMaterial({
    color: 0x9a6856,
    roughness: 0.78,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

function lid(radius: number, upper: boolean, skin: T.Material) {
  const geo = new T.SphereGeometry(
    radius,
    18,
    10,
    0,
    Math.PI * 2,
    upper ? 0 : Math.PI * 0.58,
    upper ? Math.PI * 0.46 : Math.PI * 0.42,
  );
  const mesh = new T.Mesh(geo, skin);
  mesh.rotation.x = upper ? 0.18 : -0.08;
  mesh.renderOrder = 3;
  return mesh;
}

function makeEye(side: number, skin: T.Material): Eye {
  const root = new T.Group();
  const ball = new T.Group();
  const sclera = new T.Mesh(
    new T.SphereGeometry(0.0112, 20, 16),
    new T.MeshStandardMaterial({
      color: 0xd9d3c6,
      roughness: 0.38,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const iris = new T.Mesh(
    new T.CircleGeometry(0.0056, 24),
    new T.MeshStandardMaterial({ color: 0x3d6a58, roughness: 0.42, metalness: 0.04 }),
  );
  iris.position.z = 0.0115;
  const pupil = new T.Mesh(
    new T.CircleGeometry(0.0023, 18),
    new T.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.3 }),
  );
  pupil.position.z = 0.0117;
  const catchlight = new T.Mesh(
    new T.CircleGeometry(0.0007, 10),
    new T.MeshBasicMaterial({ color: 0xffffff }),
  );
  catchlight.position.set(0.0013, 0.0014, 0.0119);
  const cornea = new T.Mesh(
    new T.SphereGeometry(0.0116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    new T.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.12,
    }),
  );
  cornea.rotation.x = Math.PI / 2;
  ball.add(sclera, iris, pupil, catchlight, cornea);
  ball.traverse((o) => {
    o.renderOrder = 2;
  });
  const upper = lid(0.0132, true, skin);
  const lower = lid(0.0128, false, skin);
  const crease = new T.Mesh(
    new T.CircleGeometry(0.0072, 18),
    new T.MeshBasicMaterial({ color: 0x4a2c22, transparent: true, opacity: 0.7 }),
  );
  crease.scale.set(1.15, 0.16, 1);
  crease.position.z = 0.0124;
  crease.renderOrder = 4;
  crease.visible = false;
  root.add(ball, upper, lower, crease);
  return { root, ball, pupil, upper, lower, crease, rest: new T.Vector3(), side };
}

export function attachEyes(rob: T.Object3D) {
  const head = rob.getObjectByName('Head');
  if (!head) return { update() {} };
  const skin = skinMaterial();
  const eyes = [makeEye(-1, skin), makeEye(1, skin)];
  // Head is scaled up in the pose solver, so these sit in the painted sockets.
  const places = [new T.Vector3(-0.026, 0.098, 0.104), new T.Vector3(0.025, 0.099, 0.103)];
  eyes.forEach((eye, i) => {
    eye.root.position.copy(places[i]);
    eye.rest.copy(places[i]);
    head.add(eye.root);
  });

  let blinkAt = 1.1 + Math.random() * 1.4;
  let blinking = -1;
  let nextSaccade = 0.4;
  let saccadeX = 0;
  let saccadeY = 0;
  let pupil = 0.4;
  let pupilGoal = 0.38;
  let pupilWait = 0;
  const localTarget = new T.Vector3();
  const camPos = new T.Vector3();

  return {
    update({ t, dt, camera, target, reduced, photo, night, towardCamera }: EyeLook) {
      camera.getWorldPosition(camPos);
      const look = localTarget.copy(camPos).lerp(target, 1 - clamp(towardCamera));
      head.worldToLocal(look);
      pupilGoal = pupilTarget(night);
      if (Math.abs(pupilGoal - pupil) > 0.01) pupilWait += dt;
      else pupilWait = 0;
      if (pupilWait > 0.2) {
        const speed = pupilGoal < pupil ? 3.4 : 1.15;
        pupil += (pupilGoal - pupil) * (1 - Math.exp(-dt * speed));
      }

      let closure = 0;
      if (!reduced && !photo) {
        if (blinking < 0 && t >= blinkAt) blinking = t;
        if (blinking >= 0) {
          closure = blinkClosure(t - blinking);
          if (t - blinking > 0.42) {
            blinking = -1;
            blinkAt = t + nextBlinkGap();
          }
        }
        if (t >= nextSaccade) {
          saccadeX = (Math.random() - 0.5) * 0.07;
          saccadeY = (Math.random() - 0.5) * 0.04;
          nextSaccade = t + 0.35 + Math.random() * 1.1;
        }
      } else {
        saccadeX = 0;
        saccadeY = 0;
      }

      for (const eye of eyes) {
        const dx = look.x - eye.rest.x;
        const dy = look.y - eye.rest.y;
        const dz = look.z - eye.rest.z;
        const yaw = clamp(Math.atan2(dx, dz) + (reduced ? 0 : saccadeX), -0.38, 0.38);
        const pitch = clamp(
          Math.atan2(dy, Math.hypot(dx, dz)) + (reduced ? 0 : saccadeY),
          -0.26,
          0.26,
        );
        eye.ball.rotation.set(-pitch, yaw, 0);
        eye.ball.position.set(0, 0, -RETRACT * closure);
        eye.pupil.scale.setScalar(pupil / 0.4);
        // The face already has sculpted lids. Overlay lids only appear for the blink.
        const shut = closure > 0.04;
        eye.upper.visible = shut;
        eye.lower.visible = shut;
        eye.ball.visible = closure < 0.88;
        eye.upper.rotation.x = -0.72 + closure * 1.62;
        eye.upper.position.y = 0.007 - closure * 0.012;
        eye.lower.position.x = -eye.side * LOWER_SLIDE * closure;
        eye.lower.position.y = -0.004 + closure * 0.004;
        eye.crease.visible = closure > 0.82;
      }
    },
  };
}
