import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomStream } from './river';

export function dock(scene: T.Object3D) {
  const rand = randomStream();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c6950';
  ctx.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 2100; i++) {
    const x = rand() * 1024,
      y = rand() * 128;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,222,164,.13)' : 'rgba(37,14,12,.19)';
    ctx.fillRect(x, y, rand() * 256, 0.4 + rand() * 1.3);
  }
  for (let i = 0; i < 4; i++) {
    const x = rand() * 980,
      y = rand() * 128;
    for (let j = 1; j <= 6; j++) {
      ctx.strokeStyle = 'rgba(44,23,23,.32)';
      ctx.beginPath();
      ctx.ellipse(x, y, 6 * j, j * 1.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const grain = new T.CanvasTexture(canvas);
  grain.colorSpace = T.SRGBColorSpace;
  grain.anisotropy = 4;
  const parts: T.BufferGeometry[] = [],
    wood: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, color: string, x: number, y: number, z: number, plank = false) {
    const c = new T.Color(color);
    const attr = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute('color', attr);
    g.translate(x, y, z);
    (plank ? wood : parts).push(g);
  }
  for (let i = 0; i < 18; i++) {
    const z = -0.48 + i * 0.247;
    add(
      new T.BoxGeometry(2.24 + rand() * 0.04, 0.108, 0.239),
      rand() > 0.45 ? '#ffe4bf' : '#cfb99d',
      -0.345,
      -0.054,
      z,
      true,
    );
    for (const x of [-1.34, 0.64]) {
      add(new T.CylinderGeometry(0.012, 0.012, 0.006, 7), '#352731', x, 0.002, z - 0.054);
      add(new T.CylinderGeometry(0.012, 0.012, 0.006, 7), '#352731', x, 0.002, z + 0.054);
    }
  }
  for (const x of [-1.34, 0.64]) {
    add(new T.BoxGeometry(0.16, 0.16, 4.5), '#372634', x, -0.168, 1.49);
    for (const z of [-0.42, 1.97]) {
      add(new T.CylinderGeometry(0.085, 0.107, 1.12, 12), '#473037', x, -0.204, z);
      add(new T.CylinderGeometry(0.082, 0.082, 0.013, 12), '#ac7850', x, 0.36, z);
      for (let i = 0; i < 5; i++)
        add(new T.TorusGeometry(0.091, 0.013, 5, 14).rotateX(1.57), '#be8d5a', x, 0.18 + i * 0.024, z);
    }
  }

  // Small stands of reeds just off the edges of the pier.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 240; i++) {
      const x = s * (0.94 + rand() * 2.65) - (s < 0 ? 0.69 : 0),
        z = 0.62 + rand() * 1.36;
      const l = 0.22 + rand() * 0.77,
        lean = rand() * 0.85 - 0.425;
      const g = new T.ConeGeometry(0.008 + rand() * 0.016, l, 3).translate(0, l / 2, 0).rotateZ(lean);
      add(g, rand() > 0.7 ? '#786d32' : '#25392c', x, -0.46, z);
      if (i % 11 === 0)
        add(
          new T.CylinderGeometry(0.021, 0.023, 0.165, 7).rotateZ(lean),
          '#6b3b24',
          x - l * Math.sin(lean),
          -0.46 + l * Math.cos(lean),
          z,
        );
    }
  }
  for (const batch of [parts, wood]) {
    const geo = mergeGeometries(batch);
    const group = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map: batch === wood ? grain : null, vertexColors: true }),
    );
    scene.add(group);
    batch.forEach((g) => g.dispose());
  }

  const s = document.createElement('canvas');
  s.width = s.height = 128;
  const c = s.getContext('2d')!,
    grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(16,12,25,.92)');
  grad.addColorStop(1, 'rgba(15,13,25,0)');
  c.fillStyle = grad;
  c.fillRect(0, 0, 128, 128);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.42, 1.07),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(s),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(-0.09, 0.005, 0.12);
  scene.add(shadow);
}
