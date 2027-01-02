import * as T from 'three';
import { spot } from '../render/three/fleet';

const LEAVES = 140, PUFFS = 26, STARS = 5;
const HUES = ['#c9642a', '#d98a2b', '#a63d22', '#e0b040', '#8a5a2a'];

interface Bit {
  at: T.Vector3;
  v: T.Vector3;
  spin: T.Vector3;
  turn: T.Euler;
  life: number;
}

/** What flies about: leaves off the ground, dust, and the star of a hit. */
export class Sparks {
  private leaves: T.InstancedMesh;
  private bits: Bit[] = [];
  private puffs: { s: T.Sprite; v: T.Vector3; life: number; size: number }[] = [];
  private stars: { s: T.Sprite; life: number; size: number }[] = [];
  private soft = spot();
  private star = star();
  private nextLeaf = 0;
  private o = new T.Object3D();
  private group = new T.Group();

  constructor(scene: T.Scene) {
    this.leaves = new T.InstancedMesh(new T.CircleGeometry(0.055, 5), new T.MeshLambertMaterial({ side: T.DoubleSide }), LEAVES);
    this.leaves.frustumCulled = false;
    const c = new T.Color();
    for (let i = 0; i < LEAVES; i++) {
      this.bits.push({ at: new T.Vector3(0, -9, 0), v: new T.Vector3(), spin: new T.Vector3(), turn: new T.Euler(), life: 0 });
      this.leaves.setColorAt(i, c.set(HUES[i % HUES.length]));
    }
    this.group.add(this.leaves);
    for (let i = 0; i < PUFFS; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: this.soft, color: '#b9a688', transparent: true, depthWrite: false, opacity: 0 }));
      this.puffs.push({ s, v: new T.Vector3(), life: 0, size: 1 });
      this.group.add(s);
    }
    for (let i = 0; i < STARS; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: this.star, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, toneMapped: false, opacity: 0 }));
      s.renderOrder = 50;
      this.stars.push({ s, life: 0, size: 1 });
      this.group.add(s);
    }
    scene.add(this.group);
  }

  /** Leaves and dust off the ground, as from a hoof. */
  scuff(at: T.Vector3, n: number, power = 1) {
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.nextLeaf++ % LEAVES], a = Math.random() * Math.PI * 2, out = (0.5 + Math.random() * 1.7) * power;
      b.at.set(at.x + Math.cos(a) * 0.25, 0.05, at.z + Math.sin(a) * 0.25);
      b.v.set(Math.cos(a) * out, (1.1 + Math.random() * 2.2) * power, Math.sin(a) * out);
      b.spin.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
      b.life = 2.4 + Math.random() * 2;
    }
    const dust = Math.ceil(n / 5);
    for (const p of this.puffs.filter((q) => q.life <= 0).slice(0, dust)) {
      const a = Math.random() * Math.PI * 2;
      p.s.position.set(at.x + Math.cos(a) * 0.3, 0.16, at.z + Math.sin(a) * 0.3);
      p.v.set(Math.cos(a) * 0.9 * power, 0.35 + Math.random() * 0.3, Math.sin(a) * 0.9 * power);
      p.life = 1;
      p.size = 0.5 + Math.random() * 0.5;
    }
  }

  hit(at: T.Vector3, size: number, color: string) {
    const p = this.stars.reduce((a, b) => (b.life < a.life ? b : a));
    p.s.position.copy(at);
    (p.s.material as T.SpriteMaterial).color.set(color);
    (p.s.material as T.SpriteMaterial).rotation = Math.random() * 6;
    p.life = 1;
    p.size = size;
  }

  update(dt: number) {
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.v.y -= dt * 4.2;
        b.v.multiplyScalar(1 - dt * 1.3);
        b.at.addScaledVector(b.v, dt);
        b.turn.x += b.spin.x * dt;
        b.turn.y += b.spin.y * dt;
        b.turn.z += b.spin.z * dt;
        if (b.at.y < 0.03) {
          b.at.y = 0.03;
          b.v.set(0, 0, 0);
          b.spin.multiplyScalar(0.5);
          b.turn.x = Math.PI / 2;
        }
      }
      this.o.position.copy(b.at);
      this.o.rotation.copy(b.turn);
      this.o.scale.setScalar(b.life > 0 ? Math.min(1, b.life * 2) : 0);
      this.o.updateMatrix();
      this.leaves.setMatrixAt(i, this.o.matrix);
    });
    this.leaves.instanceMatrix.needsUpdate = true;
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt * 1.25;
      p.s.position.addScaledVector(p.v, dt);
      p.s.scale.setScalar(p.size * (1.9 - p.life));
      (p.s.material as T.SpriteMaterial).opacity = Math.max(0, p.life) * 0.4;
    }
    for (const p of this.stars) {
      if (p.life <= 0) continue;
      p.life -= dt * 6.5;
      p.s.scale.setScalar(p.size * (1.25 - p.life * 0.6));
      (p.s.material as T.SpriteMaterial).opacity = Math.max(0, p.life);
    }
  }

  free() {
    this.group.removeFromParent();
    this.leaves.geometry.dispose();
    (this.leaves.material as T.Material).dispose();
    this.leaves.dispose();
    for (const { s } of [...this.puffs, ...this.stars]) s.material.dispose();
    this.soft.dispose();
    this.star.dispose();
  }
}

function star() {
  const S = 128, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d')!;
  g.translate(S / 2, S / 2);
  const glow = g.createRadialGradient(0, 0, 2, 0, 0, S / 2);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.25, 'rgba(255,255,255,.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.beginPath();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, r = i % 2 ? 14 : 34 + ((i * 37) % 28);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.fill();
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
