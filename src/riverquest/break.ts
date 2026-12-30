import * as T from 'three';
import { forms } from './outdoors';
import { clamp, type Fishing } from './fishing';

// Optional intermission. Only reached by players who enable the 19+ mode.
function label(text: string, bg: string) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 512);
  ctx.fillStyle = '#e7bf68';
  ctx.fillRect(0, 84, 384, 9);
  ctx.fillRect(0, 396, 384, 9);
  ctx.fillStyle = '#fffbdf';
  ctx.textAlign = 'center';
  ctx.font = 'bold italic 76px serif';
  ctx.fillText(text, 192, 306, 365);
  ctx.beginPath();
  ctx.moveTo(68, 216);
  ctx.lineTo(147, 131);
  ctx.lineTo(190, 180);
  ctx.lineTo(252, 106);
  ctx.lineTo(316, 216);
  ctx.fill();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map: tex });
}
export function intermission(scene: T.Scene) {
  const { add, box, finish } = forms();
  const can = new T.Group(),
    pack = new T.Group(),
    stick = new T.Group();
  scene.add(can, pack, stick);
  add(new T.CylinderGeometry(0.046, 0.046, 0.157, 32), 0x9c1919, 0, 0, 0);
  for (const s of [-1, 1])
    add(new T.CylinderGeometry(0.044, 0.044, 0.012, 32), 0xe2ddce, 0, s * 0.082, 0);
  finish(can);
  can.add(
    new T.Mesh(
      new T.CylinderGeometry(0.0465, 0.0465, 0.149, 32, 1, true, -1.35, 2.7),
      label('Alpine', '#b71b1d'),
    ),
  );
  box(0x233b66, 0, 0, 0, 0.115, 0.155, 0.046);
  finish(pack);
  const face = new T.Mesh(new T.PlaneGeometry(0.115, 0.155), label('Player’s', '#1d416c'));
  face.position.z = 0.024;
  pack.add(face);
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
  return (game: Fishing, t: number) => {
    const rest = game.phase === 'break' || game.phase === 'toast';
    can.visible = rest && game.beer;
    stick.visible = pack.visible = rest && !game.beer;
    const age = game.phase === 'toast' ? game.age : 0;
    const lift = Math.sin(clamp(age / 2.33) * Math.PI) ** 0.74;
    const mouth = v(-0.008, 1.621, 0.166);
    can.position.lerpVectors(v(-0.18, 1.28, 0.35), mouth.clone().add(v(-0.018, -0.019, 0.079)), lift);
    can.rotation.set(-1.54 * lift, 0.15, 0.22 * lift);
    pack.position.set(0.18, 1.31, 0.33);
    stick.position.lerpVectors(v(-0.18, 1.31, 0.36), mouth, lift);
    stick.rotation.set(-0.34 * (1 - lift), -0.53, 0);
    haze.forEach((m, i) => {
      m.visible = stick.visible && age > 0.41;
      if (!m.visible) return;
      const u = (i / 12 + t * 0.87) % 1;
      m.scale.setScalar(0.007 + u * 0.042);
      m.material.opacity = 0.21 * (1 - u);
      m.position
        .copy(stick.position)
        .add(v(-0.055 + u * 0.073 * Math.cos(u * 5 + t), 0.025 + u * 0.36, 0.12));
    });
    return {
      rest,
      right: game.beer
        ? can.position.clone().add(v(-0.035, -0.031, 0))
        : stick.localToWorld(v(0, 0, 0.05)),
      left: game.beer ? v(0.23, 0.98, 0.22) : v(0.182, 1.24, 0.323),
    };
  };
}
