import * as T from 'three';
import type { RenderEntity } from '../../core/renderer';
import { hairFor, PLAYER_HAIR } from '../sprites';
import { TREE_FILLS, type TreeSpot } from '../dressing';

// Pool instanced draws by shape. Add a page only at a new high-water
// mark, so a crowded intersection never silently drops the last actor.
export class Batch {
  private pages: T.InstancedMesh[] = [];
  private size = 0;
  private dummy = new T.Object3D();
  private color = new T.Color();
  private scene: T.Scene;
  private geometry: T.BufferGeometry;
  private material: T.Material;
  private capacity: number;
  constructor(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, capacity = 512) {
    this.scene = scene;
    this.geometry = geometry;
    this.material = material;
    this.capacity = capacity;
  }
  start() {
    this.size = 0;
  }
  put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle: number,
    color: string,
    roll = 0,
  ) {
    const page = Math.floor(this.size / this.capacity),
      slot = this.size++ % this.capacity;
    if (!this.pages[page]) {
      const mesh = new T.InstancedMesh(this.geometry, this.material, this.capacity);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.pages.push(mesh);
      this.scene.add(mesh);
    }
    const mesh = this.pages[page],
      o = this.dummy;
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.set(0, -angle, roll, 'YXZ');
    o.updateMatrix();
    mesh.setMatrixAt(slot, o.matrix);
    mesh.setColorAt(slot, this.color.set(color));
  }
  finish() {
    this.pages.forEach((mesh, i) => {
      mesh.count = Math.max(0, Math.min(this.capacity, this.size - i * this.capacity));
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    });
  }
  dispose() {
    for (const mesh of this.pages) mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class Actors {
  private boxes: Batch;
  private crowns: Batch;
  private shadows: Batch;
  private batches: Batch[];
  constructor(scene: T.Scene) {
    this.boxes = new Batch(scene, new T.BoxGeometry(), new T.MeshLambertMaterial());
    this.crowns = new Batch(scene, new T.DodecahedronGeometry(1), new T.MeshLambertMaterial(), 128);
    this.shadows = new Batch(
      scene,
      new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.39, depthWrite: false }),
      128,
    );
    this.batches = [this.boxes, this.crowns, this.shadows];
  }
  start() {
    for (const b of this.batches) b.start();
  }
  finish() {
    for (const b of this.batches) b.finish();
  }
  dispose() {
    for (const b of this.batches) b.dispose();
  }
  tree({ pos: { x, z }, r, variant }: TreeSpot) {
    this.boxes.put(x, 1.4, z, 0.36, 2.8, 0.36, 0, '#744932');
    this.crowns.put(x, 2.8, z, r, r * 0.93, r, variant, TREE_FILLS[variant]);
    this.crowns.put(x - 0.24 * r, 3.6, z - 0.15 * r, r * 0.74, r * 0.82, r * 0.74, variant, '#68ac3c');
  }
  draw(e: RenderEntity, time: number, ppm: number, hidePlayer = false, hideBody = false) {
    const { x, z } = e.pos,
      a = e.heading,
      c = Math.cos(a),
      s = Math.sin(a);
    const player = e.kind === 'player',
      person = player || e.kind === 'ped';
    const scale = person ? Math.max(1, (player ? 16 : 9) / (ppm * 1.35)) : 1;
    // Entity parts use local +X forward, +Z to the right.
    const part = (
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      color: string,
      roll = 0,
    ) => {
      this.boxes.put(
        x + scale * (c * u - s * v),
        y * scale,
        z + scale * (s * u + c * v),
        w * scale,
        h * scale,
        d * scale,
        a,
        color,
        roll,
      );
    };
    const dark = '#172132',
      skin = '#ebaa77';
    if (person) {
      this.shadows.put(x + 0.13, 0.01, z + 0.14, 0.53 * scale, 1, 0.36 * scale, a, '#1c1524');
      if ((player && hidePlayer) || hideBody) return;
      const hair = player ? PLAYER_HAIR : hairFor(e.id);
      if (e.down) {
        part(-0.38, 0.16, 0, 0.8, 0.28, 0.46, dark);
        part(0.24, 0.17, 0, 0.62, 0.33, 0.6, e.color);
        part(0.76, 0.2, 0, 0.41, 0.4, 0.42, hair);
        return;
      }
      const stride = (e.speedMps ?? 0) > 0.25 ? Math.sin((e.walkPhase ?? 0) * Math.PI * 2) : 0;
      for (const side of [-1, 1]) {
        const step = side * stride;
        part(step * 0.15, 0.43, side * 0.16, 0.26, 0.72, 0.24, '#29436b', step * 0.46);
        part(0.06 + step * 0.29, 0.11, side * 0.16, 0.4, 0.2, 0.26, dark);
        part(-step * 0.18, 1.08, side * 0.41, 0.25, 0.52, 0.23, e.color, -step * 0.6);
        part(-step * 0.32, 0.85, side * 0.41, 0.24, 0.24, 0.22, skin);
      }
      part(0, 1.04, 0, 0.5, 0.73, 0.66, e.color);
      part(0.05, 1.61, 0, 0.49, 0.46, 0.47, skin);
      part(-0.03, 1.81, 0, 0.56, 0.22, 0.52, hair);
      if (player) {
        part(0.05, 1.94, 0, 0.6, 0.14, 0.55, '#ffb324');
        part(0.41, 1.9, 0, 0.26, 0.09, 0.54, '#ffda48');
      }
      return;
    }
    const van = e.bodyType === 'van',
      truck = e.bodyType === 'pickup',
      cop = e.kind === 'car-cop';
    const length = van ? 5.2 : truck ? 5 : 4.4,
      width = van ? 2.15 : truck ? 2 : 1.9;
    const paint = e.wrecked ? '#494344' : e.color;
    const glass = e.wrecked ? '#28242a' : '#33526b';
    const roofY = van ? 2.06 : 1.49;
    this.shadows.put(x + 0.21, 0.01, z + 0.27, length * 0.57, 1, width * 0.64, a, '#0c1022');
    if (hideBody) return;
    part(0, 0.4, 0, length, 0.38, width * 0.96, dark);
    part(0, 0.73, 0, length - 0.08, 0.58, width, paint);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        part(end * length * 0.32, 0.37, side * width * 0.48, 0.75, 0.69, 0.25, '#11131b');
        part(end * length * 0.32, 0.37, side * width * 0.55, 0.41, 0.4, 0.06, '#939aa3');
      }
      if (e.wrecked) continue;
      part(length / 2 - 0.04, 0.82, side * 0.61, 0.19, 0.24, 0.44, '#fff5b9');
      part(-length / 2 + 0.02, 0.82, side * 0.65, 0.18, 0.24, 0.42, e.reversing ? '#ffffed' : '#ff3026');
      part(0.84, 1.1, side * width * 0.55, 0.22, 0.17, 0.27, paint);
    }
    const cab = truck ? 0.48 : van ? -0.38 : -0.16,
      span = truck ? 1.75 : van ? 4 : 2.63;
    part(cab, (1 + roofY) / 2, 0, span, roofY - 1, width * 0.91, glass);
    part(cab, roofY, 0, span - 0.64, 0.13, width * 0.88, cop ? '#f6f7fc' : paint);
    if (!e.wrecked) {
      part(cab + span / 2 - 0.072, roofY - 0.14, 0, 0.62, 0.12, width * 0.85, '#85bdd7', -0.69);
      part(cab - span / 2 + 0.1, roofY - 0.13, 0, 0.48, 0.1, width * 0.85, '#496883', 0.74);
      for (const side of [-1, 1]) {
        part(cab, roofY - 0.23, side * width * 0.46, 0.12, 0.51, 0.045, paint);
        part(0, 0.6, side * width * 0.502, length * 0.95, 0.084, 0.02, dark);
      }
      part(length / 2 + 0.02, 0.59, 0, 0.1, 0.27, 0.85, dark);
      part(-length / 2 - 0.03, 0.65, 0, 0.06, 0.18, 0.47, '#fff3cf');
    }
    if (truck) part(-1.31, 1.04, 0, 1.98, 0.08, 1.61, dark);
    if (van) part(-1.02, 1.52, 0, 2.8, 1, width * 0.94, paint);
    if (cop) {
      part(0, 0.74, 0, 1.63, 0.48, width + 0.03, dark);
      const flash = Math.floor(time * 5) % 2;
      part(0, 1.66, -0.34, 0.38, 0.19, 0.65, flash ? '#ff172d' : '#77192b');
      part(0, 1.66, 0.34, 0.38, 0.19, 0.65, flash ? '#154a95' : '#51bfff');
    }
    if (e.bodyType === 'taxi' && !e.wrecked) part(0, 1.69, 0, 0.38, 0.28, 0.8, '#fff2b1');
  }
}
