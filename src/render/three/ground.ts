import * as T from 'three';
import type { Vec2 } from '../../core/geo';
import { builtUp, colliderCandidates, pointInPolygon, pointInWater, type Building, type Road, type WorldModel } from '../../core/world';
import { buildRoadGraph, type RoadGraph } from '../../core/routing';
import { crosswalkStripes, mulberry, type TreeSpot } from '../dressing';
import { expandedPolygon } from '../groundwork';
import { isHouse } from './blocks';
import { Sheet, type Spot } from './sheet';
import { waterMaterial } from './surfaces';

/** Side of one ground sheet, in metres. */
export const CHUNK_M = 72;
const KERB_M = 0.2;
const DASH_M = 3, GAP_M = 3.4;

export type TreeKind = 'maple' | 'birch' | 'spruce' | 'shrub';
export interface Planting {
  x: number;
  z: number;
  size: number;
  kind: TreeKind;
  /** 0..1, stable per tree: colour and turn. */
  seed: number;
}

interface Chunk {
  meshes: T.Mesh[];
  trees: Planting[];
  lamps: { x: number; z: number; turn: number }[];
  used: number;
}

/** One straight piece of a road, with its mitred edges worked out. */
interface Piece {
  road: Road;
  a: Vec2;
  b: Vec2;
  na: Vec2;
  nb: Vec2;
  /** Distance along the road at a. */
  from: number;
  length: number;
  /** Radius of the round join at a / at b, before any margin; 0 for none. */
  joinA: number;
  joinB: number;
  /** Crosses the river. */
  bridge: boolean;
}

interface Corner {
  at: Vec2;
  r: number;
}

const key = (ix: number, iz: number) => `${ix},${iz}`;
const cell = (v: number) => Math.floor(v / CHUNK_M);
const walkFor = (road: Road) => (road.lanes >= 2 ? 2.7 : 0.9);

/** A road's pieces. `caps` are the join radii where it starts and ends. */
function pieces(road: Road, caps: [number, number], wet: (p: Vec2) => boolean): Piece[] {
  const { path } = road, out: Piece[] = [];
  const dirs: Vec2[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const dx = path[i + 1].x - path[i].x, dz = path[i + 1].z - path[i].z, l = Math.hypot(dx, dz) || 1;
    dirs.push({ x: dx / l, z: dz / l });
  }
  const normal = (i: number): { n: Vec2; sharp: boolean } => {
    const p = dirs[Math.max(0, i - 1)], q = dirs[Math.min(dirs.length - 1, i)];
    const dot = p.x * q.x + p.z * q.z;
    const nx = -(p.z + q.z), nz = p.x + q.x, l = Math.hypot(nx, nz);
    if (l < 0.2) return { n: { x: -q.z, z: q.x }, sharp: true };
    const wide = Math.min(1.35, 2 / l); // keep the width through a bend
    return { n: { x: (nx / l) * wide, z: (nz / l) * wide }, sharp: dot < 0.95 };
  };
  const half = road.widthM / 2;
  let from = 0;
  for (let i = 0; i < dirs.length; i++) {
    const a = path[i], b = path[i + 1], length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length > 1e-3) {
      const na = normal(i), nb = normal(i + 1);
      out.push({ road, a, b, na: na.n, nb: nb.n, from, length,
        joinA: i === 0 ? caps[0] : na.sharp ? half : 0,
        joinB: i === dirs.length - 1 ? caps[1] : nb.sharp ? half : 0,
        bridge: wet({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }) });
    }
    from += length;
  }
  return out;
}

/**
 * The city's ground, painted sheet by sheet as the view reaches it: grass,
 * yards, river, sidewalks, kerbs, asphalt, wear and markings. It also decides
 * what grows and stands on each sheet.
 */
export class Ground {
  readonly water = waterMaterial();
  private chunks = new Map<string, Chunk>();
  private roads = new Map<string, Piece[]>();
  private stripes = new Map<string, Vec2[][]>();
  private corners = new Map<string, Corner[]>();
  private planted = new Map<string, TreeSpot[]>();
  private frame = 0;
  private scene: T.Scene;
  private world: WorldModel;
  private material: T.Material;
  private fixed: T.Mesh[] = [];
  private solid: Set<Building>;

  constructor(scene: T.Scene, world: WorldModel, trees: TreeSpot[], material: T.Material, graph: RoadGraph = buildRoadGraph(world)) {
    this.scene = scene;
    this.world = world;
    this.material = material;
    this.solid = new Set(world.buildings);
    // Where roads meet, round the join to the second widest of them: a wide
    // road that carries on stays full width, one that ends does not bulge.
    const caps = new Map<Road, [number, number]>();
    for (const road of world.roads) caps.set(road, [road.widthM / 2, road.widthM / 2]);
    for (const { edges } of graph.nodes) {
      if (edges.length < 2) continue;
      const join = edges.map((e) => e.road.widthM / 2).sort((a, b) => b - a)[1];
      for (const e of edges) {
        const ends = caps.get(e.road);
        if (ends) ends[e.atStart ? 0 : 1] = Math.min(e.road.widthM / 2, join);
      }
    }
    for (const road of world.roads) {
      const pad = road.widthM / 2 + 6;
      for (const p of pieces(road, caps.get(road)!, (q) => pointInWater(world, q))) {
        this.file(this.roads, p, Math.min(p.a.x, p.b.x) - pad, Math.min(p.a.z, p.b.z) - pad,
          Math.max(p.a.x, p.b.x) + pad, Math.max(p.a.z, p.b.z) + pad);
      }
    }
    for (const s of crosswalkStripes(graph)) this.file(this.stripes, s, s[0].x - 3, s[0].z - 3, s[0].x + 3, s[0].z + 3);
    for (const t of trees) this.file(this.planted, t, t.pos.x - 4, t.pos.z - 4, t.pos.x + 4, t.pos.z + 4);
    graph.nodes.forEach((node) => {
      if (new Set(node.edges.map((e) => e.road)).size < 2 || node.edges.length < 3) return;
      const r = Math.max(...node.edges.map((e) => e.road.widthM)) / 2 + 4.2;
      const { x, z } = node.pos;
      this.file(this.corners, { at: node.pos, r }, x - r, z - r, x + r, z + r);
    });
    this.river();
  }

  private file<V>(map: Map<string, V[]>, item: V, x0: number, z0: number, x1: number, z1: number) {
    for (let ix = cell(x0); ix <= cell(x1); ix++) {
      for (let iz = cell(z0); iz <= cell(z1); iz++) {
        const k = key(ix, iz), list = map.get(k);
        if (list) list.push(item);
        else map.set(k, [item]);
      }
    }
  }

  /** Show every sheet under the view. Calls back with each one's contents. */
  show(x: number, z: number, width: number, depth: number, visit: (chunk: Chunk) => void) {
    this.frame++;
    for (const c of this.chunks.values()) for (const m of c.meshes) m.visible = false;
    for (let ix = cell(x - width / 2); ix <= cell(x + width / 2); ix++) {
      for (let iz = cell(z - depth / 2); iz <= cell(z + depth / 2); iz++) {
        const k = key(ix, iz);
        let chunk = this.chunks.get(k);
        if (!chunk) this.chunks.set(k, (chunk = this.paint(ix, iz)));
        chunk.used = this.frame;
        for (const m of chunk.meshes) m.visible = true;
        visit(chunk);
      }
    }
    if (this.chunks.size <= 48) return;
    for (const [k, c] of this.chunks) {
      if (this.frame - c.used < 240) continue;
      for (const m of c.meshes) {
        m.geometry.dispose();
        m.removeFromParent();
      }
      this.chunks.delete(k);
    }
  }

  /** What grows on one sheet, painted or not. */
  growing(ix: number, iz: number): Planting[] {
    const k = key(ix, iz), x0 = ix * CHUNK_M, z0 = iz * CHUNK_M;
    return this.chunks.get(k)?.trees
      ?? this.plant(k, this.roads.get(k) ?? [], this.around(x0, z0), mulberry((ix * 73856093) ^ (iz * 19349663)), x0, z0);
  }

  /** Buildings on or near the sheet with this corner. */
  private around(x0: number, z0: number) {
    const { colliderGrid, colliders } = this.world;
    return colliderCandidates(colliderGrid, colliders, { x: x0 + CHUNK_M / 2, z: z0 + CHUNK_M / 2 }, CHUNK_M / 2 + 32)
      .filter((b) => this.solid.has(b)); // the grid also holds bridge rails
  }

  private paint(ix: number, iz: number): Chunk {
    const k = key(ix, iz), x0 = ix * CHUNK_M, z0 = iz * CHUNK_M;
    const rng = mulberry((ix * 73856093) ^ (iz * 19349663));
    const near = this.around(x0, z0);
    const roads = this.roads.get(k) ?? [];
    const base = new Sheet(x0, z0, CHUNK_M), top = new Sheet(x0, z0, CHUNK_M);

    // Grass, and the paved yards that replace it between big buildings.
    base.use('grass', '#5d6c34').solid([
      { x: x0, z: z0 }, { x: x0 + CHUNK_M, z: z0 }, { x: x0 + CHUNK_M, z: z0 + CHUNK_M }, { x: x0, z: z0 + CHUNK_M },
    ]);
    const N = 12, step = CHUNK_M / N;
    const field = (a: (x: number, z: number) => number) => {
      const grid = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => {
        const x = x0 + i * step, z = z0 + j * step;
        return { x, z, a: a(x, z) };
      }));
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
        if (q.some((p) => p.a > 0.01)) { base.add([q[0], q[1], q[2]]); base.add([q[0], q[2], q[3]]); }
      }
    };
    const wave = (x: number, z: number, s: number) => Math.sin(x * s + 1.3 * Math.sin(z * s * 0.7)) * Math.sin(z * s * 1.1 + 2);
    base.use('grass', '#8a7a44');
    field((x, z) => 0.3 + 0.3 * wave(x, z, 0.09));
    base.use('lot', '#7c8082');
    field((x, z) => builtUp(near, { x, z }));

    this.pavements(top, roads, near);
    this.carriageway(top, roads, this.corners.get(k) ?? []);
    this.markings(top, k, roads);
    for (const b of near) top.use('plain', '#1d1a16').skirt(b.polygon, isHouse(b) ? 1.3 : 1.9, 0.5);

    const trees = this.plant(k, roads, near, rng, x0, z0);
    top.painted('litter', 0.95);
    for (const t of trees) {
      if (t.kind === 'spruce' || t.kind === 'shrub') continue;
      const r = t.size * (1 + t.seed * 0.5), turn = t.seed * 6;
      const q = [0, 1, 2, 3].map((i): Spot => ({
        x: t.x + Math.cos(turn + i * 1.57) * r * 1.3, z: t.z + Math.sin(turn + i * 1.57) * r * 1.3, a: 0.05,
      }));
      q.forEach((p, i) => top.add([{ x: t.x, z: t.z, a: 1 }, p, q[(i + 1) % 4]]));
    }

    const meshes: T.Mesh[] = [base.mesh(this.material, -40)];
    if (!top.empty) meshes.push(top.mesh(this.material, -10));
    for (const m of meshes) this.scene.add(m);
    return { meshes, trees, lamps: this.lamps(roads, near, x0, z0), used: this.frame };
  }

  private pavements(top: Sheet, roads: Piece[], near: Building[]) {
    const edge = (p: Piece) => p.road.widthM / 2 + walkFor(p.road);
    // A bridge deck throws its shade on the water, away from the sun.
    top.use('plain', '#04090b');
    for (const p of roads) {
      if (!p.bridge) continue;
      const w = edge(p) + 0.2, q = [along(p, 0, -w), along(p, 0, w), along(p, 1, w), along(p, 1, -w)];
      for (const d of [1.2, 2.4]) top.solid(q.map((c) => ({ x: c.x + d, z: c.z - d * 0.8 })), 0.4);
      top.solid(q);
    }
    top.use('paving', '#8f8a7c');
    for (const p of roads) for (const s of p.bridge ? [] : [-1, 1]) band(top, p, s * (edge(p) - 0.1), s * (edge(p) + 0.9), 0.9, 0);
    // Front walks and driveways.
    for (const b of near) {
      if (!isHouse(b)) continue;
      const gap = nearestOn(roads, b.center);
      if (!gap || gap.d > 34) continue;
      const along = { x: -gap.dir.z, z: gap.dir.x };
      const half = Math.min(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
      const lane = (shift: number, w: number, to: number) => {
        const a = { x: gap.at.x + along.x * shift, z: gap.at.z + along.z * shift };
        const c = { x: a.x + gap.dir.x * to, z: a.z + gap.dir.z * to };
        top.solid([-1, 1].flatMap((s) => (s < 0 ? [a, c] : [c, a]).map((q) => ({ x: q.x + along.x * s * w, z: q.z + along.z * s * w }))));
      };
      top.use('asphalt', '#77756f');
      lane(half + 2, 1.5, gap.d + half * 0.3);
      top.use('concrete', '#a9a497');
      lane(0, 0.6, gap.d - 1);
    }
    top.use('concrete', '#a7a296');
    for (const b of near) if (!isHouse(b)) top.area(expandedPolygon(b.polygon, b.center, 2));
    top.use('paving', '#b6b0a2');
    for (const p of roads) {
      band(top, p, -edge(p), edge(p), 1, 1);
      if (p.joinA) top.disc(p.a, p.joinA + walkFor(p.road));
      if (p.joinB) top.disc(p.b, p.joinB + walkFor(p.road));
    }
    // The grass side of a sidewalk is never quite clean.
    top.use('plain', '#3c3a2c');
    for (const p of roads) for (const s of [-1, 1]) band(top, p, s * (edge(p) - 0.35), s * edge(p), 0, 0.28);
  }

  private carriageway(top: Sheet, roads: Piece[], corners: Corner[]) {
    const fill = (grow: number) => {
      for (const p of roads) {
        const w = p.road.widthM / 2 + grow;
        band(top, p, -w, w, 1, 1);
        if (p.joinA) top.disc(p.a, p.joinA + grow);
        if (p.joinB) top.disc(p.b, p.joinB + grow);
      }
    };
    const half = (p: Piece) => p.road.widthM / 2;
    top.use('plain', '#57534b');
    for (const p of roads) for (const s of [-1, 1]) band(top, p, s * (half(p) + KERB_M), s * (half(p) + KERB_M + 0.14), 0.55, 0);
    top.use('concrete', '#cfcabd');
    fill(KERB_M);
    top.use('asphalt', '#4d4d4c');
    fill(0);
    top.use('asphalt', '#676a6e');
    fill(-0.25);
    // Gutter grime, polished wheel tracks, and oil down the lane.
    // None of it runs through a junction, where traffic turns every way.
    for (const p of roads) {
      const h = half(p) - 0.25, lane = p.road.widthM / p.road.lanes;
      for (const run of clearRuns(p, corners)) {
        top.use('plain', '#26241f');
        for (const s of [-1, 1]) band(top, p, s * (h - 1), s * h, 0, 0.3, run);
        if (p.road.lanes < 2) continue;
        for (let i = 0; i < p.road.lanes; i++) {
          const c = lane * (i + 0.5) - p.road.widthM / 2;
          top.use('plain', '#1f1e1c');
          band(top, p, c - 0.55, c, 0, 0.17, run);
          band(top, p, c, c + 0.55, 0.17, 0, run);
          top.use('plain', '#b9b6ae');
          for (const s of [-0.8, 0.8]) {
            band(top, p, c + s - 0.28, c + s, 0, 0.13, run);
            band(top, p, c + s, c + s + 0.28, 0.13, 0, run);
          }
        }
      }
    }
  }

  private markings(top: Sheet, k: string, roads: Piece[]) {
    const corners = this.corners.get(k) ?? [];
    const open = (p: Vec2, pad = 0) => !corners.some((c) => Math.hypot(c.at.x - p.x, c.at.z - p.z) < c.r + pad);
    // Patches where someone dug up a pipe, and the odd manhole.
    for (const p of roads) {
      if (p.road.lanes < 2) continue;
      for (let d = Math.ceil(p.from / 19) * 19; d < p.from + p.length; d += 19) {
        const roll = Math.abs(Math.sin(d * 12.9 + p.road.lengthM * 7.1)) * 97 % 1;
        const t = (d - p.from) / p.length, side = (roll * 7 % 1 - 0.5) * (p.road.widthM - 2.4);
        const at = along(p, t, side);
        if (roll < 0.35) {
          const u = { x: (p.b.x - p.a.x) / p.length, z: (p.b.z - p.a.z) / p.length };
          const l = 1 + roll * 6, w = 0.5 + roll;
          top.use('asphalt', roll < 0.18 ? '#4d4c4a' : '#7c7a76');
          top.solid([[-l, -w], [l, -w], [l, w], [-l, w]].map(([f, s]) => ({
            x: at.x + u.x * f - u.z * s, z: at.z + u.z * f + u.x * s,
          })), 0.75);
        } else if (roll > 0.8) {
          top.use('plain', '#2b2a28').disc(at, 0.44, 0.9);
          top.use('plain', '#6a6660').disc(at, 0.34, 0.9);
          top.use('plain', '#3b3936').disc(at, 0.27, 0.9);
        }
      }
    }
    const line = (p: Piece, off: number, w: number, s0: number, s1: number, a: number) => {
      const t0 = (s0 - p.from) / p.length, t1 = (s1 - p.from) / p.length;
      top.solid([along(p, t0, off - w), along(p, t0, off + w), along(p, t1, off + w), along(p, t1, off - w)], a);
    };
    const dashes = (p: Piece, off: number, w: number, a: number, on = DASH_M, gap = GAP_M) => {
      const period = on + gap;
      for (let n = Math.floor(p.from / period); n * period < p.from + p.length; n++) {
        const s0 = Math.max(p.from, n * period), s1 = Math.min(p.from + p.length, n * period + on);
        if (s1 - s0 > 0.05 && open(along(p, ((s0 + s1) / 2 - p.from) / p.length, 0))) line(p, off, w, s0, s1, a);
      }
    };
    for (const p of roads) {
      const { lanes, widthM } = p.road;
      if (lanes < 2) continue;
      top.use('plain', '#dfa92c');
      if (lanes >= 4) for (const s of [-0.17, 0.17]) dashes(p, s, 0.07, 0.9, 1, 0);
      else dashes(p, 0, 0.08, 0.88);
      top.use('plain', '#e9e6da');
      const lane = widthM / lanes;
      for (let i = 1; i < lanes; i++) if (lanes >= 3 && Math.abs(i * 2 - lanes) > 0.1) dashes(p, lane * i - widthM / 2, 0.07, 0.75);
    }
    top.use('plain', '#e9e6da');
    for (const s of this.stripes.get(k) ?? []) top.solid(s, 0.78);
  }

  private plant(k: string, roads: Piece[], near: Building[], rng: () => number, x0: number, z0: number): Planting[] {
    const out: Planting[] = [];
    const inside = (p: Vec2) => p.x >= x0 && p.x < x0 + CHUNK_M && p.z >= z0 && p.z < z0 + CHUNK_M;
    for (const t of this.planted.get(k) ?? []) {
      if (inside(t.pos)) out.push({ x: t.pos.x, z: t.pos.z, size: t.r * 1.05, kind: t.variant === 2 ? 'birch' : 'maple', seed: rng() });
    }
    for (let i = 0; i < 46 && out.length < 26; i++) {
      const p = { x: x0 + rng() * CHUNK_M, z: z0 + rng() * CHUNK_M };
      const roll = rng(), seed = rng();
      const kind: TreeKind = roll < 0.42 ? 'maple' : roll < 0.58 ? 'birch' : roll < 0.8 ? 'spruce' : 'shrub';
      const size = kind === 'shrub' ? 0.7 + seed * 0.5 : kind === 'spruce' ? 1.7 + seed * 0.9 : 2.3 + seed * 1.5;
      const clear = size * 0.55;
      const road = nearestOn(roads, p);
      if (road && road.d < road.half + walkFor(road.road) + clear) continue;
      if (pointInWater(this.world, p) || builtUp(near, p) > 0.35) continue;
      if (near.some((b) => p.x > b.minX - clear && p.x < b.maxX + clear && p.z > b.minZ - clear && p.z < b.maxZ + clear
        && (pointInPolygon(p, b.polygon) || edgeDistance(p, b.polygon) < clear))) continue;
      if (out.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < (t.size + size) * 0.62)) continue;
      out.push({ ...p, size, kind, seed });
    }
    return out;
  }

  private lamps(roads: Piece[], near: Building[], x0: number, z0: number) {
    const out: Chunk['lamps'] = [];
    for (const p of roads) {
      if (p.road.lanes < 2) continue;
      for (let d = Math.ceil(p.from / 27) * 27; d < p.from + p.length; d += 27) {
        const side = Math.round(d / 27) % 2 ? 1 : -1;
        const at = along(p, (d - p.from) / p.length, side * (p.road.widthM / 2 + 0.75));
        if (at.x < x0 || at.x >= x0 + CHUNK_M || at.z < z0 || at.z >= z0 + CHUNK_M) continue;
        const other = nearestOn(roads.filter((q) => q.road !== p.road), at);
        if (other && other.d < other.half + 0.6) continue;
        if (near.some((b) => pointInPolygon(at, b.polygon))) continue;
        out.push({ ...at, turn: Math.atan2(-(p.b.x - p.a.x) * side, -(p.b.z - p.a.z) * side) + Math.PI / 2 });
      }
    }
    return out;
  }

  /** The river and its bank, and the steel on the bridges over it. */
  private river() {
    for (const body of this.world.water) {
      const ring = (r: Vec2[]) => r.map((p) => new T.Vector2(p.x, -p.z));
      const shape = new T.Shape(ring(body.rings[0]));
      shape.holes.push(...body.rings.slice(1).map((r) => new T.Path(ring(r))));
      const g = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
      const mesh = new T.Mesh(g, this.water);
      mesh.renderOrder = -30;
      mesh.receiveShadow = true;
      this.fixed.push(mesh);
      body.rings.forEach((r, i) => {
        const land = i === 0 ? 1 : -1; // the inner rings are islands
        const bank = new Sheet(-1e4, -1e4, 2e4);
        bank.use('grass', '#8d7c55').skirt(r, 3.4 * land, 0.95);
        bank.use('plain', '#4a4436').skirt(r, 1.1 * land, 0.7);
        bank.use('plain', '#12262c').skirt(r, -4.5 * land, 0.55);
        if (!bank.empty) this.fixed.push(bank.mesh(this.material, -20));
      });
    }
    const steel = new T.MeshLambertMaterial({ color: '#a9b0b3' });
    for (const br of this.world.bridges) {
      const bars: T.Matrix4[] = [];
      const o = new T.Object3D();
      for (const rail of br.railLines) {
        for (let i = 0; i + 1 < rail.length; i++) {
          const a = rail[i], b = rail[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
          for (const y of [0.95, 0.55]) {
            o.position.set((a.x + b.x) / 2, y, (a.z + b.z) / 2);
            o.rotation.set(0, -Math.atan2(b.z - a.z, b.x - a.x), 0);
            o.scale.set(l, 0.13, 0.13);
            o.updateMatrix();
            bars.push(o.matrix.clone());
          }
        }
      }
      for (const p of br.posts) {
        o.position.set(p.x, 0.5, p.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(0.14, 1, 0.14);
        o.updateMatrix();
        bars.push(o.matrix.clone());
      }
      if (!bars.length) continue;
      const mesh = new T.InstancedMesh(new T.BoxGeometry(), steel, bars.length);
      bars.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      this.fixed.push(mesh);
    }
    for (const m of this.fixed) this.scene.add(m);
  }

  dispose() {
    for (const c of this.chunks.values()) for (const m of c.meshes) m.geometry.dispose();
    for (const m of this.fixed) m.geometry.dispose();
    this.chunks.clear();
    this.water.dispose();
  }
}

/** A point `t` of the way along a piece, `off` metres to its right. */
function along(p: Piece, t: number, off: number): Vec2 {
  return {
    x: p.a.x + (p.b.x - p.a.x) * t + (p.na.x + (p.nb.x - p.na.x) * t) * off,
    z: p.a.z + (p.b.z - p.a.z) * t + (p.na.z + (p.nb.z - p.na.z) * t) * off,
  };
}

/** A strip of a road piece between two offsets, with an opacity at each. */
function band(top: Sheet, p: Piece, o0: number, o1: number, a0: number, a1: number, [t0, t1]: [number, number] = [0, 1]) {
  top.add([
    { ...along(p, t0, o0), a: a0 }, { ...along(p, t0, o1), a: a1 },
    { ...along(p, t1, o1), a: a1 }, { ...along(p, t1, o0), a: a0 },
  ]);
}

/** The stretches of a piece outside every junction, as fractions of it. */
function clearRuns(p: Piece, corners: Corner[]): [number, number][] {
  let runs: [number, number][] = [[0, 1]];
  const ux = (p.b.x - p.a.x) / p.length, uz = (p.b.z - p.a.z) / p.length;
  for (const { at, r } of corners) {
    const s = (at.x - p.a.x) * ux + (at.z - p.a.z) * uz;
    const off = Math.hypot(at.x - p.a.x - ux * s, at.z - p.a.z - uz * s);
    if (off >= r) continue;
    const half = Math.sqrt(r * r - off * off), lo = (s - half) / p.length, hi = (s + half) / p.length;
    runs = runs.flatMap(([a, b]): [number, number][] => [[a, Math.min(b, lo)], [Math.max(a, hi), b]]).filter(([a, b]) => b - a > 1e-4);
  }
  return runs;
}

function nearestOn(roads: Piece[], p: Vec2) {
  let best: { at: Vec2; d: number; half: number; road: Road; dir: Vec2 } | null = null;
  for (const r of roads) {
    const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z;
    const t = Math.max(0, Math.min(1, ((p.x - r.a.x) * dx + (p.z - r.a.z) * dz) / (r.length * r.length)));
    const at = { x: r.a.x + dx * t, z: r.a.z + dz * t };
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (best && d >= best.d) continue;
    best = { at, d, half: r.road.widthM / 2, road: r.road, dir: { x: (p.x - at.x) / (d || 1), z: (p.z - at.z) / (d || 1) } };
  }
  return best;
}

function edgeDistance(p: Vec2, ring: Vec2[]) {
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  });
  return best;
}
