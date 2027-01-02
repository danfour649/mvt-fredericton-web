import * as T from 'three';
import type { Building } from '../../core/world';
import type { Vec2 } from '../../core/geo';
import type { ClutterItem } from '../dressing';
import { WALL_COLORS } from '../palette';
import { extrudeM } from '../oblique';
import { polygonArea } from '../segment';

// A metre of height projects this far north. The existing roof offset
// supplies the skyline cap so towers can't obscure a whole city block.
export const SLOPE = 1.03;
export const roofHeight = (b: Building) => extrudeM(b) / SLOPE;

// A foreground wall can hide the player only if the projected sightline
// crosses a footprint edge. A bbox alone flattens diagonal blocks on Queen.
export function blocksView(b: Building, p: Vec2) {
  const reach = extrudeM(b) + 0.8;
  if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ - reach || p.z > b.maxZ) return false;
  return b.polygon.some((a, i) => {
    const q = b.polygon[(i + 1) % b.polygon.length];
    if (a.x > p.x === q.x > p.x) return false;
    const distance = a.z + ((p.x - a.x) * (q.z - a.z)) / (q.x - a.x) - p.z;
    return distance >= 0 && distance <= reach;
  });
}

// One small repeating roofing texture. Other faces sample its white texel.
export function roofMap() {
  const size = 128;
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size);
    const seam = x % 64 === 0 || y % 32 === 0;
    const shade = i === 0 ? 255 : seam ? 172 : 220 + ((i * 137 + ((x * y) % 43)) % 32);
    bytes.set([shade, shade, shade, 255], i * 4);
  }
  const texture = new T.DataTexture(bytes, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One indexed mesh per footprint including facade detail. All vertices
// use local coordinates so a building can be lowered to reveal the player.
export function buildingGeometry(b: Building, id: number, clutter: ClutterItem[]) {
  const vertices: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const uv: number[] = [];
  const paint = new T.Color();
  function vertex(p: Vec2, y: number, tiled = false) {
    if (tiled) uv.push(p.x / 9, p.z / 9);
    else uv.push(0.5 / 128, 0.5 / 128);
    vertices.push(p.x - b.center.x, y, p.z - b.center.z);
    colors.push(paint.r, paint.g, paint.b);
  }
  function top(ring: Vec2[], y: number, hex: string) {
    paint.set(hex);
    const start = vertices.length / 3;
    const triangles = T.ShapeUtils.triangulateShape(
      ring.map((p) => new T.Vector2(p.x, p.z)),
      [],
    );
    for (const p of ring) vertex(p, y, y === h);
    for (const [a, b, c] of triangles) indices.push(start + a, start + c, start + b);
  }
  function quad(a: Vec2, b: Vec2, c: Vec2, d: Vec2, low: number, high: number, hex: string) {
    paint.set(hex);
    const n = vertices.length / 3;
    vertex(a, low);
    vertex(b, low);
    vertex(c, high);
    vertex(d, high);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const h = roofHeight(b);
  const wall = WALL_COLORS[id % WALL_COLORS.length];
  const roof = ['#8c908f', '#a99e93', '#74818a', '#8b807e'][id % 4];
  const trim = '#e1d5bd';
  const ring = polygonArea(b.polygon) < 0 ? [...b.polygon].reverse() : b.polygon;
  top(ring, h, roof);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      end = ring[(i + 1) % ring.length];
    const dx = end.x - a.x,
      dz = end.z - a.z,
      len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const point = (s: number, out = 0) => ({
      x: a.x + (s * dx + out * dz) / len,
      z: a.z + (s * dz - out * dx) / len,
    });
    const panel = (lo: number, hi: number, base: number, cap: number, offset: number, color: string) => {
      const l = point(lo, offset),
        r = point(hi, offset);
      quad(l, r, r, l, base, cap, color);
    };
    panel(0, len, 0, h, 0, wall);
    panel(0, len, 0, 0.25, 0.025, '#443d42');
    panel(0, len, h - 0.19, h + 0.22, 0.025, trim);
    quad(point(0, 0.035), point(len, 0.035), point(len, -0.24), point(0, -0.24), h + 0.22, h + 0.22, trim);
    panel(0, len, h, h + 0.22, -0.24, '#51494b');
    // South-facing walls are the only visible facades in this projection.
    if (dx >= 0 || len < 2.1) continue;
    const floors = Math.max(1, Math.round(h / 2.9)),
      bays = Math.floor(len / 2.1);
    const step = h / floors;
    for (let j = 0; j < bays; j++) {
      const x = ((j + 0.5) * len) / bays;
      for (let k = 0; k < floors; k++) {
        const door = k === 0 && j === Math.floor(bays / 2) && len > 5;
        const low = door ? 0.02 : (k + 0.25) * step,
          high = (k + 0.79) * step;
        panel(x - 0.72, x + 0.72, low, high, 0.04, '#222f40');
        panel(
          x - 0.61,
          x + 0.61,
          low + 0.1,
          high - 0.1,
          0.055,
          (id + j + k * 7) % 9 === 0 ? '#ffd184' : '#6092ac',
        );
        panel(x - 0.6, x + 0.6, low + 0.09, low + (high - low) * 0.46, 0.067, '#294459');
        panel(x - 0.78, x + 0.78, low, low + 0.09, 0.085, trim);
        if (door) {
          quad(
            point(x - 0.99),
            point(x + 0.99),
            point(x + 0.99, 0.84),
            point(x - 0.99, 0.84),
            high,
            high - 0.25,
            '#bd4133',
          );
        }
      }
    }
  }
  for (const item of clutter) {
    const cap = h + (item.kind === 'skylight' ? 0.18 : 0.62);
    top(
      item.ring.map((p) => ({ x: p.x + 0.34, z: p.z + 0.25 })),
      h + 0.014,
      '#484749',
    );
    top(item.ring, cap, item.kind === 'skylight' ? '#91bdcc' : '#c5c6c0');
    item.ring.forEach((a, i) => {
      const q = item.ring[(i + 1) % item.ring.length];
      quad(a, q, q, a, h, cap, item.fill);
    });
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
