import * as T from 'three';
import type { Vec2 } from '../../core/geo';
import { GAIN, LAYER, TILE_M, type Layer } from './surfaces';

export interface Spot extends Vec2 {
  /** Opacity at this corner. */
  a: number;
}

const color = new T.Color();

/**
 * A square of painted ground. Shapes are added bottom layer first and come
 * out as one mesh, drawn in that order. Everything is cut at the sheet's
 * edge: neighbouring sheets never overlap, so the order holds across the
 * whole city and there is no seam between them.
 */
export class Sheet {
  private pos: number[] = [];
  private tile: number[] = [];
  private rgba: number[] = [];
  private index: number[] = [];
  private layer: Layer = 'plain';
  private tint: [number, number, number] = [1, 1, 1];
  readonly x0: number;
  readonly z0: number;
  readonly size: number;

  constructor(x0: number, z0: number, size: number) {
    this.x0 = x0;
    this.z0 = z0;
    this.size = size;
  }

  get empty() {
    return this.index.length === 0;
  }

  /** Pick the brush for the shapes that follow. */
  use(layer: Layer, hex: string, shade = 1) {
    color.set(hex).multiplyScalar(shade);
    this.layer = layer;
    this.tint = [color.r, color.g, color.b];
    return this;
  }

  /** The litter layer keeps its painted colours. */
  painted(layer: Layer, shade = 1) {
    this.layer = layer;
    this.tint = [shade / GAIN, shade / GAIN, shade / GAIN];
    return this;
  }

  /** One convex shape. */
  add(points: Spot[]) {
    let ring = points;
    for (const axis of ['x', 'z'] as const) {
      const lo = axis === 'x' ? this.x0 : this.z0;
      ring = cut(ring, axis, lo, 1);
      ring = cut(ring, axis, lo + this.size, -1);
      if (ring.length < 3) return;
    }
    let area = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      area += p.x * q.z - q.x * p.z;
    });
    if (Math.abs(area) < 1e-7) return;
    if (area > 0) ring = [...ring].reverse(); // face the sky
    const n = this.pos.length / 3, per = TILE_M[this.layer];
    for (const p of ring) {
      this.pos.push(p.x - this.x0, 0, p.z - this.z0);
      this.tile.push(p.x / per, p.z / per, LAYER[this.layer]);
      this.rgba.push(...this.tint, p.a);
    }
    for (let i = 2; i < ring.length; i++) this.index.push(n, n + i - 1, n + i);
  }

  solid(points: Vec2[], a = 1) {
    this.add(points.map((p) => ({ x: p.x, z: p.z, a })));
  }

  /** Any simple polygon. */
  area(ring: Vec2[], a = 1) {
    const flat = ring.map((p) => new T.Vector2(p.x, p.z));
    for (const t of T.ShapeUtils.triangulateShape(flat, [])) this.solid(t.map((i) => ring[i]), a);
  }

  disc(at: Vec2, r: number, a = 1, edge = a, sides = 16) {
    const rim = (i: number) => {
      const t = (i / sides) * Math.PI * 2;
      return { x: at.x + Math.cos(t) * r, z: at.z + Math.sin(t) * r, a: edge };
    };
    if (edge === a) return this.add(Array.from({ length: sides }, (_, i) => rim(i)));
    for (let i = 0; i < sides; i++) this.add([{ ...at, a }, rim(i), rim(i + 1)]);
  }

  /** A skirt around a polygon, fading from `a` at the wall to nothing. */
  skirt(ring: Vec2[], out: number, a: number) {
    const area = ring.reduce((s, p, i) => {
      const q = ring[(i + 1) % ring.length];
      return s + p.x * q.z - q.x * p.z;
    }, 0);
    const side = area > 0 ? 1 : -1;
    const normals = ring.map((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      return { x: (side * (q.z - p.z)) / l, z: (-side * (q.x - p.x)) / l };
    });
    const corner = ring.map((p, i) => {
      const m = normals[(i + ring.length - 1) % ring.length], n = normals[i];
      const x = m.x + n.x, z = m.z + n.z;
      const k = Math.min(1.8, 2 / Math.max(0.2, x * x + z * z));
      return { x: p.x + x * k * out, z: p.z + z * k * out, a: 0 };
    });
    ring.forEach((p, i) => {
      const j = (i + 1) % ring.length;
      this.add([{ ...p, a }, { ...ring[j], a }, corner[j], corner[i]]);
    });
  }

  mesh(material: T.Material, order: number) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('tile', new T.Float32BufferAttribute(this.tile, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgba, 4));
    const up = new Int8Array(this.pos.length);
    for (let i = 1; i < up.length; i += 3) up[i] = 127;
    g.setAttribute('normal', new T.BufferAttribute(up, 3, true));
    g.setIndex(this.index);
    const mesh = new T.Mesh(g, material);
    mesh.position.set(this.x0, 0, this.z0);
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

/** Keep the part of a convex ring where side * (p[axis] - at) >= 0. */
function cut(ring: Spot[], axis: 'x' | 'z', at: number, side: 1 | -1): Spot[] {
  const gap = (p: Spot) => side * (p[axis] - at);
  if (ring.every((p) => gap(p) >= 0)) return ring;
  const out: Spot[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], dp = gap(p), dq = gap(q);
    if (dp >= 0) out.push(p);
    if (dp >= 0 === dq >= 0) return;
    const t = dp / (dp - dq);
    const r = { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, a: p.a + (q.a - p.a) * t };
    r[axis] = at; // exactly on the edge: no hairline between sheets
    out.push(r);
  });
  return out;
}
