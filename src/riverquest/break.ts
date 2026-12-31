import * as T from 'three';
import { forms } from './outdoors';
import { clamp, type Fishing } from './fishing';
import { packaging } from './packaging';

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
    const age = game.phase === 'toast' ? game.age : 0;
    const lift = Math.sin(clamp(age / 2.33) * Math.PI) ** 0.74;
    const mouth = head.getWorldPosition(v(0, 0, 0)).add(v(0.013, 0.02, 0.18));
    can.rotation.set(-1.37 * lift, -0.64 * lift, 0.04 * lift, 'YXZ');
    const rim = v(0, 0.087, -0.03).applyQuaternion(can.quaternion);
    can.position.lerpVectors(v(-0.144, 1.31, 0.32), mouth.clone().sub(rim), lift);

    stick.position.lerpVectors(v(-0.109, 1.34, 0.374), mouth, lift);
    stick.rotation.set(-0.24 * (1 - lift) + 0.14 * lift, -0.69, 0);
    const ember = stick.localToWorld(v(0, 0, 0.115));
    haze.forEach((m, i) => {
      m.visible = stick.visible && age > 0.41;
      if (!m.visible) return;
      const u = (i / 12 + t * 0.87) % 1;
      m.scale.setScalar(0.007 + u * 0.042);
      m.material.opacity = 0.21 * (1 - u);
      m.position.copy(ember).add(v(u * 0.073 * Math.cos(u * 5 + t), u * 0.36, 0));
    });
    return { can, pack, stick };
  };
}
