import * as T from 'three';
import type { RenderEntity, RenderFrame } from '../../core/renderer';
import { SkidTracks } from '../groundwork';
import { bodyFor, spot } from './fleet';
import { Pool } from './pool';
import { underlay } from './surfaces';

const MARKS = 1400;
const LENGTH: Partial<Record<ReturnType<typeof bodyFor>, number>> = { motorcycle: 2.6, van: 5.6, pickup: 5.4 };

/** What lies on the road: contact shade, skid marks, scorches, and the ring
 *  that shows where Rob starts. */
export class Decals {
  private shade: Pool;
  private ring: T.Mesh;
  private skids = new SkidTracks();
  private marks: T.Mesh;
  private pos = new Float32Array(MARKS * 12);
  private rgba = new Float32Array(MARKS * 16);
  private soft = spot();

  constructor(scene: T.Scene) {
    this.shade = new Pool(scene, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      underlay(new T.MeshBasicMaterial({ map: this.soft, opacity: 0.62 })), 64, false, -4);
    this.ring = new T.Mesh(new T.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), underlay(new T.MeshBasicMaterial({ color: '#ffd34a' })));
    this.ring.renderOrder = -3;

    const g = new T.BufferGeometry(), index: number[] = [];
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(this.rgba, 4).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(index);
    this.marks = new T.Mesh(g, underlay(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = -5;
    scene.add(this.ring, this.marks);
  }

  sync(frame: Pick<RenderFrame, 'entities' | 'scorches' | 'timeSec'>, near: (x: number, z: number) => boolean, peopleScale: number) {
    const { timeSec } = frame;
    this.shade.start();
    for (const s of frame.scorches) {
      if (!near(s.x, s.z)) continue;
      this.shade.put(s, { y: s.x }, 8, '#0d0a08');
      this.shade.put({ x: s.x + 0.5, z: s.z - 0.3 }, {}, 5, '#0d0a08');
    }
    let anchor: RenderEntity | undefined;
    for (const e of frame.entities) {
      if (e.kind === 'pickup' || !near(e.pos.x, e.pos.z)) continue;
      if (e.anchor) anchor = e;
      if (e.kind === 'ped' || e.kind === 'player') {
        const r = (e.down ? 1.5 : 0.95) * peopleScale;
        this.shade.put(e.pos, {}, r, '#0c0b10');
        continue;
      }
      const long = LENGTH[bodyFor(e)] ?? 5;
      this.shade.put(e.pos, { y: -e.heading }, [long * 1.12, 1, long > 3 ? 2.9 : 1.3], '#08080b');
      this.shade.put(e.pos, { y: -e.heading }, [long, 1, long > 3 ? 2.5 : 1.1], '#08080b');
    }
    this.shade.finish();

    this.ring.visible = !!anchor;
    if (anchor) {
      const beat = (timeSec * 0.8) % 1;
      this.ring.position.set(anchor.pos.x, 0, anchor.pos.z);
      this.ring.scale.setScalar(1 + beat * 1.1);
      (this.ring.material as T.MeshBasicMaterial).opacity = 0.85 * (1 - beat);
    }

    this.skids.update(frame.entities, timeSec);
    let n = 0;
    this.skids.forEach(timeSec, (a, b, strength) => {
      if (n >= MARKS) return;
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, w = 0.13;
      const ox = (-dz / l) * w, oz = (dx / l) * w;
      this.pos.set([a.x + ox, 0, a.z + oz, a.x - ox, 0, a.z - oz, b.x - ox, 0, b.z - oz, b.x + ox, 0, b.z + oz], n * 12);
      for (let i = 0; i < 4; i++) this.rgba.set([0.01, 0.01, 0.01, 0.6 * strength], n * 16 + i * 4);
      n++;
    });
    this.marks.geometry.setDrawRange(0, n * 6);
    this.marks.visible = n > 0;
    if (!n) return;
    this.marks.geometry.getAttribute('position').needsUpdate = true;
    this.marks.geometry.getAttribute('color').needsUpdate = true;
  }

  dispose() {
    this.shade.dispose();
    this.soft.dispose();
    for (const m of [this.ring, this.marks]) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    }
  }
}
