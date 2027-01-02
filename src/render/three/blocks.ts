import * as T from 'three';
import type { Building } from '../../core/world';
import type { Vec2 } from '../../core/geo';
import type { ClutterItem } from '../dressing';
import { extrudeM } from '../oblique';
import { polygonArea, principalBox } from '../segment';
import { SLOPE } from './view';
import { AS_PAINTED, LAYER, TILE_M, type Layer } from './surfaces';

// The existing roof offset supplies the skyline cap, so towers can't
// obscure a whole city block.
export const roofHeight = (b: Building) => extrudeM(b) / SLOPE;

interface Shape {
  /** A pitched roof over clapboard, as opposed to a flat one behind a parapet. */
  house: boolean;
  /** Eaves of a house, roof deck of anything else. */
  wall: number;
  /** The highest point. */
  top: number;
  /** Ridge: its middle, direction and half length. */
  mid: Vec2;
  u: Vec2;
  ridge: number;
  ring: Vec2[];
}

const shapes = new WeakMap<Building, Shape>();

function shapeOf(b: Building): Shape {
  const known = shapes.get(b);
  if (known) return known;
  const ring = polygonArea(b.polygon) < 0 ? [...b.polygon].reverse() : b.polygon;
  const area = Math.abs(polygonArea(ring)), box = principalBox(ring), h = roofHeight(b);
  let lo = Infinity, hi = -Infinity, near = Infinity, far = -Infinity;
  for (const p of ring) {
    const a = p.x * box.u.x + p.z * box.u.z, c = p.x * box.v.x + p.z * box.v.z;
    lo = Math.min(lo, a); hi = Math.max(hi, a);
    near = Math.min(near, c); far = Math.max(far, c);
  }
  const fill = area / (box.long * box.short || 1);
  const house = area > 18 && area < 330 && b.heightM < 12 && box.short < 15 && fill > 0.7;
  const a = (lo + hi) / 2, c = (near + far) / 2;
  const wall = house ? Math.min(h, 4.4) * 0.86 : h;
  const shape: Shape = {
    house, ring, wall,
    top: house ? wall + Math.min(3, box.short * 0.31) : h,
    mid: { x: box.u.x * a + box.v.x * c, z: box.u.z * a + box.v.z * c },
    u: box.u,
    ridge: box.long / 2,
  };
  shapes.set(b, shape);
  return shape;
}

export const isHouse = (b: Building) => shapeOf(b).house;

// A foreground wall can hide the player only if the projected sightline
// crosses a footprint edge. A bbox alone flattens diagonal blocks on Queen.
export function blocksView(b: Building, p: Vec2) {
  const reach = shapeOf(b).top * SLOPE + 0.8;
  if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ - reach || p.z > b.maxZ) return false;
  return b.polygon.some((a, i) => {
    const q = b.polygon[(i + 1) % b.polygon.length];
    if (a.x > p.x === q.x > p.x) return false;
    const distance = a.z + ((p.x - a.x) * (q.z - a.z)) / (q.x - a.x) - p.z;
    return distance >= 0 && distance <= reach;
  });
}

const CLAPBOARD = ['#e9e4d6', '#d8d9d2', '#b9c3c4', '#9fb0a0', '#d9c58e', '#7f2f27', '#8796a3', '#c9b79a', '#f0ece2', '#5f6f74'];
const SHINGLES = ['#4b4744', '#3f444a', '#5d4a3e', '#57524d', '#3d4a42', '#6b5d52'];
const MASONRY: [Layer, string][] = [
  ['brick', '#7f4c3c'], ['brick', '#8f6250'], ['brick', '#6b4238'], ['stone', '#a39984'], ['brick', '#9c8064'],
  ['brick', '#835443'], ['concrete', '#a9a598'], ['brick', '#74483b'], ['stone', '#8f8b82'],
];
/** Flat roofs: pale gravel, tar, weathered membrane, grey felt. */
const DECKS: [Layer, string][] = [['concrete', '#a5a39b'], ['asphalt', '#56585c'], ['concrete', '#8f9698'], ['asphalt', '#8b8984']];
const SIGNS = ['#23463f', '#5c231f', '#23324d', '#2d2a28', '#6a5320', '#3d2b4a'];
const AWNINGS = ['#8f2f26', '#27513f', '#2b456b', '#b0862f', '#4b4b4b'];

/** What a building is made of, by its number: wall and roof. */
export function coatOf(b: Building, id: number) {
  return isHouse(b)
    ? { wall: CLAPBOARD[(id * 7) % CLAPBOARD.length], roof: SHINGLES[(id * 5) % SHINGLES.length] }
    : { wall: MASONRY[(id * 5 + 2) % MASONRY.length][1], roof: DECKS[(id * 3) % DECKS.length][1] };
}

const paint = new T.Color();
type Corner = [x: number, y: number, z: number];

/** Triangles with a surface layer and a colour. Local to one building. */
class Mason {
  pos: number[] = [];
  tile: number[] = [];
  rgb: number[] = [];
  index: number[] = [];
  private layer: Layer = 'plain';
  private tint: [number, number, number] = [1, 1, 1];
  private o: Vec2;
  constructor(o: Vec2) {
    this.o = o;
  }
  use(layer: Layer, hex?: string, shade = 1) {
    this.layer = layer;
    if (hex) paint.set(hex).multiplyScalar(shade);
    this.tint = hex ? [paint.r, paint.g, paint.b] : [...AS_PAINTED];
    return this;
  }
  /** `uv` in metres for a tiled layer, 0..1 for a painted one. */
  face(corners: Corner[], uv: [number, number][], dark: number[] = []) {
    const n = this.pos.length / 3, per = TILE_M[this.layer];
    corners.forEach(([x, y, z], i) => {
      const k = dark[i] ?? 1;
      this.pos.push(x - this.o.x, y, z - this.o.z);
      this.tile.push(uv[i][0] / per, uv[i][1] / per, LAYER[this.layer]);
      this.rgb.push(this.tint[0] * k, this.tint[1] * k, this.tint[2] * k);
    });
    for (let i = 2; i < corners.length; i++) this.index.push(n, n + i - 1, n + i);
  }
  /** A flat polygon facing up, mapped from the ground plane. */
  deck(ring: Vec2[], y: number) {
    const flat = ring.map((p) => new T.Vector2(p.x, p.z));
    const n = this.pos.length / 3, per = TILE_M[this.layer];
    for (const p of ring) {
      this.pos.push(p.x - this.o.x, y, p.z - this.o.z);
      this.tile.push(p.x / per, p.z / per, LAYER[this.layer]);
      this.rgb.push(...this.tint);
    }
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(flat, [])) this.index.push(n + a, n + c, n + b);
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('tile', new T.Float32BufferAttribute(this.tile, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** One wall, seen from outside: s runs left to right as you face it. */
class Wall {
  readonly length: number;
  /** Whether the street camera can see it. */
  readonly seen: boolean;
  private a: Vec2;
  private d: Vec2;
  constructor(a: Vec2, b: Vec2) {
    this.length = Math.hypot(b.x - a.x, b.z - a.z);
    // The ring runs the other way round when viewed from outside.
    this.a = b;
    this.d = { x: (a.x - b.x) / (this.length || 1), z: (a.z - b.z) / (this.length || 1) };
    this.seen = a.x > b.x;
  }
  at(s: number, y: number, out = 0): Corner {
    return [this.a.x + this.d.x * s - this.d.z * out, y, this.a.z + this.d.z * s + this.d.x * out];
  }
  panel(m: Mason, s0: number, s1: number, y0: number, y1: number, out = 0, dark?: [number, number]) {
    m.face([this.at(s0, y0, out), this.at(s1, y0, out), this.at(s1, y1, out), this.at(s0, y1, out)],
      [[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => [s, -y]), dark && [dark[0], dark[0], dark[1], dark[1]]);
  }
  /** A painted layer stretched over the rectangle. */
  picture(m: Mason, s0: number, s1: number, y0: number, y1: number, out = 0.05) {
    const e = 0.012;
    m.face([this.at(s0, y0, out), this.at(s1, y0, out), this.at(s1, y1, out), this.at(s0, y1, out)],
      [[e, 1 - e], [1 - e, 1 - e], [1 - e, e], [e, e]]);
  }
  /** A ledge that sticks out: its top and its front. */
  ledge(m: Mason, s0: number, s1: number, y0: number, y1: number, out: number) {
    this.panel(m, s0, s1, y0, y1, out);
    m.face([this.at(s0, y1, out), this.at(s1, y1, out), this.at(s1, y1, 0), this.at(s0, y1, 0)],
      [[s0, 0], [s1, 0], [s1, out], [s0, out]]);
  }
}

// One indexed mesh per footprint, facade detail included.
export function buildingGeometry(b: Building, id: number, clutter: ClutterItem[]) {
  const m = new Mason(b.center), shape = shapeOf(b);
  const walls = shape.ring.map((p, i) => new Wall(p, shape.ring[(i + 1) % shape.ring.length])).filter((w) => w.length > 0.01);
  if (shape.house) house(m, walls, shape, id);
  else block(m, walls, shape, id, clutter);
  return m.geometry();
}

function house(m: Mason, walls: Wall[], s: Shape, id: number) {
  const siding = CLAPBOARD[(id * 7) % CLAPBOARD.length], shingle = SHINGLES[(id * 5) % SHINGLES.length];
  const white = '#ece8dd', gabled = id % 3 !== 0;
  const inset = gabled ? 0 : Math.min(s.ridge * 0.55, (s.top - s.wall) * 1.7);
  const over = 0.38;
  // Where a point of the eaves meets the ridge.
  const ridge = (p: Vec2): Corner => {
    const along = (p.x - s.mid.x) * s.u.x + (p.z - s.mid.z) * s.u.z, r = s.ridge - inset + (gabled ? over : 0);
    const t = Math.max(-r, Math.min(r, gabled && Math.abs(along) > s.ridge - 0.6 ? Math.sign(along) * r : along));
    return [s.mid.x + s.u.x * t, s.top, s.mid.z + s.u.z * t];
  };
  for (const w of walls) {
    m.use('siding', siding);
    w.panel(m, 0, w.length, 0, s.wall, 0, [0.66, 1]);
    if (!w.seen) continue;
    m.use('stone', '#77716a');
    w.panel(m, 0, w.length, 0, 0.35, 0.03);
    const bays = Math.max(1, Math.floor(w.length / 2.6)), door = w.length > 4.5 ? id % bays : -1;
    if (w.length < 1.9) continue;
    const pitch = w.length / bays;
    for (let j = 0; j < bays; j++) {
      const c = (j + 0.5) * pitch;
      if (j === door) {
        m.use('door');
        w.picture(m, c - 0.58, c + 0.58, 0.3, 2.5);
        m.use('concrete', '#a8a294');
        w.ledge(m, c - 0.9, c + 0.9, 0, 0.3, 0.8);
        m.use('shingle', shingle);
        m.face([w.at(c - 1, 2.62, 1), w.at(c + 1, 2.62, 1), w.at(c + 1, 3.0, 0), w.at(c - 1, 3.0, 0)], [[0, 1], [2, 1], [2, 0], [0, 0]]);
      } else {
        m.use('sash');
        w.picture(m, c - 0.56, c + 0.56, 0.95, Math.min(2.55, s.wall - 0.3));
        m.use('plain', white);
        w.ledge(m, c - 0.68, c + 0.68, 0.84, 0.95, 0.12);
      }
    }
    m.use('plain', white);
    w.panel(m, 0, 0.14, 0, s.wall, 0.04);
    w.panel(m, w.length - 0.14, w.length, 0, s.wall, 0.04);
  }
  // Eaves are the footprint pushed out; each edge carries one roof face.
  const ring = s.ring, n = ring.length;
  const norm = ring.map((p, i) => {
    const q = ring[(i + 1) % n], l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    return { x: (q.z - p.z) / l, z: -(q.x - p.x) / l };
  });
  const eave = ring.map((p, i) => {
    const a = norm[(i + n - 1) % n], c = norm[i], x = a.x + c.x, z = a.z + c.z, k = Math.min(1.5, 2 / Math.max(0.3, x * x + z * z));
    return { x: p.x + x * k * over, z: p.z + z * k * over };
  });
  ring.forEach((p, i) => {
    const j = (i + 1) % n, a = eave[i], c = eave[j], ra = ridge(a), rc = ridge(c);
    const l = Math.hypot(c.x - a.x, c.z - a.z);
    if (l < 0.02) return;
    const gable = Math.hypot(ra[0] - rc[0], ra[2] - rc[2]) < 0.05 && gabled;
    if (gable) {
      const q = ring[j], top: Corner = [s.mid.x + s.u.x * Math.sign((p.x - s.mid.x) * s.u.x + (p.z - s.mid.z) * s.u.z) * s.ridge, s.top - 0.06, 0];
      top[2] = s.mid.z + s.u.z * Math.sign((p.x - s.mid.x) * s.u.x + (p.z - s.mid.z) * s.u.z) * s.ridge;
      const w = Math.hypot(q.x - p.x, q.z - p.z);
      m.use('siding', siding, 0.96).face([[q.x, s.wall, q.z], [p.x, s.wall, p.z], top], [[0, 0], [w, 0], [w / 2, -(s.top - s.wall)]]);
      return;
    }
    const slant = Math.hypot(ra[0] - a.x, s.top - s.wall, ra[2] - a.z);
    const out = (ra[0] - a.x) * norm[i].x + (ra[2] - a.z) * norm[i].z;
    if (out > 0) return; // folded behind another face
    const low = s.wall - 0.06;
    m.use('shingle', shingle).face([[c.x, low, c.z], [a.x, low, a.z], ra, rc],
      [[0, slant], [l, slant], [l - (l - Math.hypot(rc[0] - ra[0], rc[2] - ra[2])) / 2, 0], [(l - Math.hypot(rc[0] - ra[0], rc[2] - ra[2])) / 2, 0]],
      [0.82, 0.82, 1.1, 1.1]);
    m.use('plain', white).face([[c.x, low - 0.2, c.z], [a.x, low - 0.2, a.z], [a.x, low, a.z], [c.x, low, c.z]],
      [[0, 0], [0, 0], [0, 0], [0, 0]]);
  });
  // A chimney, astride the ridge.
  const t = (id % 2 ? 0.5 : -0.45) * s.ridge, cx = s.mid.x + s.u.x * t, cz = s.mid.z + s.u.z * t;
  crate(m, [[-0.36, -0.36], [0.36, -0.36], [0.36, 0.36], [-0.36, 0.36]].map(([x, z]) => ({ x: cx + x, z: cz + z })),
    s.top - 0.9, s.top + 0.75, ['brick', '#7c4132'], ['plain', '#2a2624']);
}

function block(m: Mason, walls: Wall[], s: Shape, id: number, clutter: ClutterItem[]) {
  const [skin, hue] = MASONRY[(id * 5 + 2) % MASONRY.length], h = s.wall, trim = '#d3cbb8';
  const shops = h > 3.2 && id % 4 !== 3;
  const ground = shops ? Math.min(3.3, h * 0.55) : 0;
  const floors = Math.max(shops ? 0 : 1, Math.round((h - ground) / 2.9)), storey = floors ? (h - ground) / floors : 0;
  const office = skin === 'concrete';
  for (const w of walls) {
    m.use(skin, hue);
    w.panel(m, 0, w.length, 0, h, 0, [0.68, 1]);
    // Parapet, coping and its inner face.
    m.use('concrete', trim);
    w.panel(m, 0, w.length, h - 0.22, h + 0.42, 0.07);
    m.face([w.at(0, h + 0.42, 0.07), w.at(w.length, h + 0.42, 0.07), w.at(w.length, h + 0.42, -0.3), w.at(0, h + 0.42, -0.3)],
      [[0, 0], [w.length, 0], [w.length, 0.4], [0, 0.4]]);
    m.use(skin, hue, 0.7);
    m.face([w.at(w.length, h, -0.3), w.at(0, h, -0.3), w.at(0, h + 0.42, -0.3), w.at(w.length, h + 0.42, -0.3)],
      [[0, 0], [w.length, 0], [w.length, 0.4], [0, 0.4]]);
    if (!w.seen || w.length < 2) continue;
    m.use('concrete', '#6e6a63');
    w.panel(m, 0, w.length, 0, 0.3, 0.04);
    if (shops && w.length > 4) front(m, w, id, ground);
    if (!floors) continue;
    const bays = Math.max(1, Math.floor(w.length / (office ? 3 : 2.3))), pitch = w.length / bays;
    for (let k = 0; k < floors; k++) {
      const y = ground + k * storey, lo = y + storey * 0.24, hi = y + Math.min(storey * 0.84, storey - 0.34);
      for (let j = 0; j < bays; j++) {
        const c = (j + 0.5) * pitch, half = office ? pitch * 0.42 : 0.55;
        m.use(office ? 'office' : 'sash');
        w.picture(m, c - half, c + half, lo, hi);
        if (office) continue;
        m.use('stone', trim);
        w.ledge(m, c - half - 0.12, c + half + 0.12, lo - 0.13, lo, 0.13);
        w.panel(m, c - half - 0.1, c + half + 0.1, hi, hi + 0.2, 0.05);
      }
      if (k > 0) {
        m.use('stone', trim, 0.9);
        w.ledge(m, 0, w.length, y - 0.08, y + 0.06, 0.08);
      }
    }
  }
  const [felt, grey] = DECKS[(id * 3) % DECKS.length];
  m.use(felt, grey).deck(s.ring, h);
  seams(m, s, h, id);
  for (const item of clutter) {
    const tall = item.kind === 'skylight' ? 0.35 : item.kind === 'ac' ? 0.95 : 0.6;
    crate(m, item.ring, h, h + tall, ['plain', item.kind === 'skylight' ? '#5d6466' : '#9a9c98'],
      ['plain', item.kind === 'skylight' ? '#8fb3c4' : '#b9bab4']);
    if (item.kind !== 'ac') continue;
    const c = item.ring.reduce((a, p) => ({ x: a.x + p.x / 4, z: a.z + p.z / 4 }), { x: 0, z: 0 });
    const fan = Array.from({ length: 10 }, (_, i) => ({ x: c.x + Math.cos(i * 0.628) * 0.36, z: c.z + Math.sin(i * 0.628) * 0.36 }));
    m.use('plain', '#35383a').deck(fan, h + tall + 0.02);
  }
}

/** Where the roofing was rolled out and lapped: lines across the deck. */
function seams(m: Mason, s: Shape, h: number, id: number) {
  const v = { x: -s.u.z, z: s.u.x };
  m.use('plain', id % 2 ? '#3a3b3d' : '#6f6e6a');
  for (let n = -12; n <= 12; n++) {
    const off = n * 4.2 + 1.1, cuts: number[] = [];
    s.ring.forEach((p, i) => {
      const q = s.ring[(i + 1) % s.ring.length];
      const a = (p.x - s.mid.x) * v.x + (p.z - s.mid.z) * v.z - off, b = (q.x - s.mid.x) * v.x + (q.z - s.mid.z) * v.z - off;
      if (a > 0 === b > 0) return;
      const t = a / (a - b), x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t;
      cuts.push((x - s.mid.x) * s.u.x + (z - s.mid.z) * s.u.z);
    });
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const at = (along: number, side: number) => ({
        x: s.mid.x + s.u.x * along + v.x * (off + side), z: s.mid.z + s.u.z * along + v.z * (off + side),
      });
      if (cuts[i + 1] - cuts[i] > 1) m.deck([at(cuts[i], -0.05), at(cuts[i + 1], -0.05), at(cuts[i + 1], 0.05), at(cuts[i], 0.05)], h + 0.02);
    }
  }
}

/** A row of shopfronts: glass, doors, a sign board and the odd awning. */
function front(m: Mason, w: Wall, id: number, h: number) {
  const units = Math.max(1, Math.round(w.length / 7)), wide = w.length / units;
  for (let u = 0; u < units; u++) {
    const s0 = u * wide + 0.25, s1 = (u + 1) * wide - 0.25, n = id + u * 3;
    const top = h - 0.72, door = s0 + 0.15 + (n % 2 ? 0 : s1 - s0 - 1.45);
    m.use('plain', SIGNS[n % SIGNS.length], 1.15);
    w.panel(m, s0, s1, 0.1, h - 0.1, 0.05);
    m.use('door');
    w.picture(m, door, door + 1.15, 0.12, top, 0.07);
    const g0 = n % 2 ? door + 1.3 : s0 + 0.12, g1 = n % 2 ? s1 - 0.12 : door - 0.15;
    const panes = Math.max(1, Math.round((g1 - g0) / 2.2));
    m.use('shop');
    for (let i = 0; i < panes; i++) w.picture(m, g0 + ((g1 - g0) * i) / panes, g0 + ((g1 - g0) * (i + 1)) / panes, 0.3, top, 0.07);
    m.use('plain', SIGNS[(n + 2) % SIGNS.length], 1.5);
    w.ledge(m, s0, s1, top + 0.08, h - 0.08, 0.16);
    m.use('plain', '#eadfbf');
    w.panel(m, s0 + (s1 - s0) * 0.28, s1 - (s1 - s0) * 0.28, top + 0.24, h - 0.26, 0.18);
    if (n % 3 === 2) continue;
    const hue = AWNINGS[n % AWNINGS.length], strips = Math.max(2, Math.round((g1 - g0) / 0.45));
    for (let i = 0; i < strips; i++) {
      const a = g0 + ((g1 - g0) * i) / strips, b = g0 + ((g1 - g0) * (i + 1)) / strips;
      m.use('plain', i % 2 && n % 2 ? '#e6dfcd' : hue);
      m.face([w.at(a, top - 0.55, 1.15), w.at(b, top - 0.55, 1.15), w.at(b, top + 0.1, 0.1), w.at(a, top + 0.1, 0.1)],
        [[0, 0], [0, 0], [0, 0], [0, 0]], [0.86, 0.86, 1, 1]);
      w.panel(m, a, b, top - 0.75, top - 0.55, 1.15);
    }
  }
}

/** A box on a roof, from its footprint. */
function crate(m: Mason, ring: Vec2[], low: number, high: number, side: [Layer, string], lid: [Layer, string]) {
  const r = polygonArea(ring) < 0 ? [...ring].reverse() : ring;
  m.use(...side);
  r.forEach((p, i) => {
    const w = new Wall(p, r[(i + 1) % r.length]);
    w.panel(m, 0, w.length, low, high, 0, [0.7, 1]);
  });
  m.use(...lid).deck(r, high);
}
