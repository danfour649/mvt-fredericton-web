import * as T from 'three';
import { forms } from './outdoors';
import { BREAK_BEATS, BREAK_SECONDS, clamp, type Fishing } from './fishing';
import { packaging } from './packaging';

// Unattended breaks used to last 9 s and only lifted the can or cigarette
// during the 2.45 s toast. A full break now runs long enough for several
// sips or drags, with a pause between them.
const CYCLE = BREAK_SECONDS / BREAK_BEATS;

const smooth = (n: number) => {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
};

export function breakMotion(game: Fishing) {
  if (game.phase === 'toast') {
    const lift = Math.sin(clamp(game.age / 2.33) * Math.PI) ** 0.74;
    return { lift, exhale: 0, towardCamera: 1, glance: 0, beat: -1 };
  }
  if (game.phase !== 'break') {
    return { lift: 0, exhale: 0, towardCamera: 0, glance: 0, beat: -1 };
  }
  const beat = Math.min(BREAK_BEATS - 1, Math.floor(game.age / CYCLE));
  const u = game.age - beat * CYCLE;
  let lift = 0;
  if (u >= 0.8 && u < 1.7) lift = smooth((u - 0.8) / 0.9);
  else if (u >= 1.7 && u < 3.0) lift = 1;
  else if (u >= 3.0 && u < 3.9) lift = 1 - smooth((u - 3.0) / 0.9);
  const exhale =
    !game.beer && u >= 4.1 && u < 5.8 ? Math.sin(((u - 4.1) / 1.7) * Math.PI) : 0;
  const pausing = lift < 0.12 && exhale < 0.15;
  // Odd pauses look toward the water. Even pauses come back to the camera.
  const towardCamera = pausing ? (beat % 2 === 0 ? 0.18 : 0.92) : 0.8;
  const glance = pausing && beat % 2 === 0 ? 0.26 : 0;
  return { lift, exhale, towardCamera, glance, beat };
}

export function breakSipStarted(previous: number, age: number) {
  for (let beat = 0; beat < BREAK_BEATS; beat++) {
    const at = beat * CYCLE + 1.7;
    if (previous < at && age >= at) return true;
  }
  return false;
}

// Optional intermission. Only reached by players who enable the 19+ mode.
export function intermission(scene: T.Object3D) {
  const { add, box, finish } = forms();
  const can = new T.Group(),
    pack = new T.Group(),
    stick = new T.Group();
  scene.add(can, pack, stick);
  const wrap = packaging(true),
    carton = packaging(false);
  const silver = 0xc6ccd0;
  for (const s of [-1, 1]) {
    const shoulder = new T.CylinderGeometry(0.039, 0.046, 0.011, 32);
    if (s < 0) shoulder.rotateX(Math.PI);
    add(shoulder, silver, 0, s * 0.078, 0);
    add(new T.TorusGeometry(0.038, 0.0025, 8, 32).rotateX(Math.PI / 2), 0xe6ecec, 0, s * 0.085, 0);
    add(new T.CylinderGeometry(0.037, 0.037, 0.002, 32), 0x879196, 0, s * 0.084, 0);
  }
  add(new T.TorusGeometry(0.026, 0.001, 6, 32).rotateX(Math.PI / 2), silver, 0, -0.085, 0);
  // The drinking opening is on the lip closest to Rob.
  add(new T.CircleGeometry(0.012, 16).rotateX(-Math.PI / 2), 0x222b32, 0, 0.0855, -0.021);
  add(
    new T.TorusGeometry(0.008, 0.0024, 8, 18).scale(1, 1.5, 1).rotateX(Math.PI / 2),
    silver,
    0,
    0.087,
    0.008,
  );
  finish(can);
  can.add(new T.Mesh(new T.CylinderGeometry(0.046, 0.046, 0.146, 40, 1, true, -Math.PI), wrap.material));
  box(0xf5ecd4, 0, 0, 0, 0.115, 0.155, 0.046);
  box(0xb29a68, 0, 0.062, 0, 0.116, 0.031, 0.046);
  box(0x242636, 0, 0.046, 0, 0.116, 0.0016, 0.046);
  finish(pack);
  const face = new T.Mesh(new T.PlaneGeometry(0.115, 0.155), carton.material);
  face.position.z = 0.0235;
  pack.add(face);
  pack.position.set(0.154, 1.32, 0.32);
  pack.rotation.y = -0.19;
  pack.scale.set(0.82, 0.82, 0.86);
  can.visible = pack.visible = stick.visible = false;
  add(new T.CylinderGeometry(0.006, 0.006, 0.109, 9).rotateX(Math.PI / 2), 0xfff8db, 0, 0, 0.055);
  add(new T.CylinderGeometry(0.0061, 0.0061, 0.03, 9).rotateX(Math.PI / 2), 0xd19549, 0, 0, 0.015);
  add(new T.CylinderGeometry(0.006, 0.006, 0.009, 9).rotateX(Math.PI / 2), 0xf24c20, 0, 0, 0.112);
  finish(stick);
  const haze = Array.from({ length: 12 }, () => {
    const m = new T.Mesh(
      new T.SphereGeometry(1, 9, 7),
      new T.MeshBasicMaterial({ color: 0xe8eef3, transparent: true, depthWrite: false }),
    );
    scene.add(m);
    return m;
  });
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  return (game: Fishing, t: number, head: T.Object3D) => {
    const rest = game.phase === 'break' || game.phase === 'toast';
    if (rest && !(game.beer ? can : pack).visible) (game.beer ? wrap : carton).change();
    can.visible = rest && game.beer;
    stick.visible = pack.visible = rest && !game.beer;
    if (!rest) {
      for (const m of haze) m.visible = false;
      return { can, pack, stick };
    }
    const motion = breakMotion(game);
    const lift = motion.lift;
    const mouth = head.getWorldPosition(v(0, 0, 0)).add(v(0.013, 0.02, 0.18));
    can.rotation.set(-1.37 * lift, -0.64 * lift, 0.04 * lift, 'YXZ');
    const rim = v(0, 0.087, -0.03).applyQuaternion(can.quaternion);
    can.position.lerpVectors(v(-0.144, 1.31, 0.32), mouth.clone().sub(rim), lift);

    stick.position.lerpVectors(v(-0.109, 1.34, 0.374), mouth, lift);
    stick.rotation.set(-0.24 * (1 - lift) + 0.14 * lift, -0.69, 0);
    const ember = stick.localToWorld(v(0, 0, 0.115));
    const smoking = stick.visible && (lift > 0.45 || motion.exhale > 0.05 || game.phase === 'toast');
    haze.forEach((m, i) => {
      m.visible = smoking;
      if (!m.visible) return;
      const u = (i / 12 + t * 0.87) % 1;
      m.scale.setScalar(0.007 + u * 0.042);
      m.material.opacity = 0.21 * (1 - u) * (0.45 + 0.55 * Math.max(lift, motion.exhale));
      m.position.copy(ember).add(v(u * 0.073 * Math.cos(u * 5 + t), u * 0.36, 0));
    });
    return { can, pack, stick };
  };
}
