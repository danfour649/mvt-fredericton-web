import * as T from 'three';
import { clamp } from './fishing';

// Blink timing from Hasan (dark13b) eye-blink, MIT licence.
// Close in 80 ms, hold 50 ms, then reopen on (1+u)*e^-u.
const CLOSE = 0.08;
const HOLD = 0.05;
const OPEN = 35;
const RETRACT = 0.00079;
const eyeCapture =
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('eyeCapture');

export function blinkClosure(t: number) {
  if (t <= 0) return 0;
  if (t <= CLOSE + HOLD) {
    const s = clamp(t / CLOSE);
    return s * s * (3 - 2 * s);
  }
  const u = OPEN * (t - CLOSE - HOLD);
  return (1 + u) * Math.exp(-u);
}

export function blinkWeights(closure: number) {
  const blink = clamp(closure);
  return { blink, half: 4 * blink * (1 - blink) };
}

export function nextBlinkGap(rand = Math.random) {
  // Shipped gaps stay 2 to 5 seconds. ?eyeCapture shortens them for a recording.
  return eyeCapture ? 2 + rand() * 2 : 2 + rand() * 3;
}

export function pupilTarget(night: boolean) {
  return night ? 0.62 : 0.38;
}

export type EyeLook = {
  t: number;
  dt: number;
  camera: T.Camera;
  target: T.Vector3;
  reduced: boolean;
  photo: boolean;
  night: boolean;
  towardCamera: number;
  squint?: number;
  // 1 while the can or cigarette is held at his mouth.
  shut?: number;
};

type RigEye = {
  pivot: T.Object3D;
  ball: T.Object3D;
  rest: T.Vector3;
  restQuat: T.Quaternion;
  restBall: T.Vector3;
};

function faceMeshes(rob: T.Object3D) {
  const meshes: T.Mesh[] = [];
  rob.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (mesh.morphTargetDictionary?.eyeBlinkRight !== undefined) meshes.push(mesh);
  });
  return meshes;
}

function setBlink(meshes: T.Mesh[], closure: number) {
  const { blink, half } = blinkWeights(closure);
  for (const mesh of meshes) {
    const dict = mesh.morphTargetDictionary;
    const influences = mesh.morphTargetInfluences;
    if (!dict || !influences) continue;
    influences[dict.eyeBlinkRight] = blink;
    influences[dict.eyeBlinkLeft] = blink;
    influences[dict.eyeBlinkRightHalf] = half;
    influences[dict.eyeBlinkLeftHalf] = half;
  }
}

export function attachEyes(rob: T.Object3D) {
  const head = rob.getObjectByName('Head');
  const lids = faceMeshes(rob);
  const eyes: RigEye[] = [];
  for (const side of ['Right', 'Left'] as const) {
    const pivot = rob.getObjectByName('Eye' + side + 'Pivot');
    const ball = rob.getObjectByName('Eye' + side);
    if (!pivot || !ball) continue;
    eyes.push({
      pivot,
      ball,
      rest: pivot.position.clone(),
      restQuat: pivot.quaternion.clone(),
      restBall: ball.position.clone(),
    });
  }
  if (!head || !lids.length || eyes.length !== 2) return { update() {} };

  const eyeMats: T.MeshBasicMaterial[] = [];
  for (const eye of eyes) {
    eye.ball.traverse((obj) => {
      const mesh = obj as T.Mesh;
      const mat = mesh.material as T.MeshBasicMaterial | undefined;
      if (mat && "color" in mat) eyeMats.push(mat);
    });
  }

  let blinkAt = eyeCapture ? 0.6 : 1.1 + Math.random() * 1.4;
  let blinking = -1;
  const captureLog: { times: number[]; closure: number } | null =
    eyeCapture && typeof window !== 'undefined'
      ? ((window as unknown as { __eyeBlink?: { times: number[]; closure: number } }).__eyeBlink = {
          times: [],
          closure: 0,
        })
      : null;
  let nextSaccade = 0.4;
  let saccadeX = 0;
  let saccadeY = 0;
  const look = new T.Vector3();
  const camPos = new T.Vector3();
  const local = new T.Vector3();

  return {
    update({ t, camera, target, reduced, photo, night, towardCamera, squint = 0, shut = 0 }: EyeLook) {
      const shade = night ? 0.42 : 1;
      for (const mat of eyeMats) mat.color.setScalar(shade);
      camera.getWorldPosition(camPos);
      look.copy(camPos).lerp(target, 1 - clamp(towardCamera));

      let closure = 0;
      if (!reduced && !photo) {
        if (blinking < 0 && t >= blinkAt) {
          blinking = t;
          captureLog?.times.push(t);
        }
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
      // Eyes stay shut for the sip or drag, and open again as the prop comes down.
      // Natural blinks and the small exhale squint still run in the pauses.
      const lidsShut = photo ? 0 : Math.max(clamp(shut), reduced ? 0 : clamp(squint));
      const lid = Math.max(closure, lidsShut);
      if (captureLog) captureLog.closure = lid;
      setBlink(lids, lid);

      for (const eye of eyes) {
        local.copy(look);
        head.worldToLocal(local);
        const rest = eye.rest;
        const dx = local.x - rest.x;
        const dy = local.y - rest.y;
        const dz = local.z - rest.z;
        const yaw = clamp(Math.atan2(dx, dz) + (reduced ? 0 : saccadeX), -0.38, 0.38);
        const pitch = clamp(
          Math.atan2(dy, Math.hypot(dx, dz)) + (reduced ? 0 : saccadeY),
          -0.26,
          0.26,
        );
        eye.pivot.quaternion.copy(eye.restQuat);
        eye.pivot.rotateY(yaw);
        eye.pivot.rotateX(-pitch);
        eye.ball.position.copy(eye.restBall);
        // Pivot local -Z points back into the head after the glTF Y-up conversion.
        eye.ball.translateZ(-RETRACT * lid);
      }
    },
  };
}
