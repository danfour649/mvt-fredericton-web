/**
 * The town drawn flat on a canvas, in the same colours and from the same
 * tilt as the 3D street: what you see when you zoom out past it.
 */
import type { Vec2 } from '../../core/geo';
import type { Building, WorldModel } from '../../core/world';
import { mulberry } from '../dressing';
import { coatOf, isHouse, roofHeight } from './blocks';
import type { Planting, TreeKind } from './ground';
import { SUN } from './light';
import { SLOPE } from './view';

export const GRASS = '#636f37';
const ROAD = '#6d6e70', WALK = '#b3ada0', LOT = '#85857f', RIVER = '#34606f', BANK = '#8d7c55';
const CANOPY: Record<TreeKind, string[]> = {
  maple: ['#a5502a', '#9a3f2a', '#b37a30', '#6f763a', '#a8652f'], birch: ['#b8993c', '#c0a548', '#8f8d46'],
  spruce: ['#36502f', '#2f4730'], shrub: ['#616f33', '#7c6029'],
};
/** Where the sun throws a shadow, per metre of height. */
const SHADE = { x: -SUN.x / SUN.y, z: -SUN.z / SUN.y };

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
interface Bounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}
const touches = (b: Bounds, { x0, z0, x1, z1 }: Box, pad: number) => b.maxX > x0 - pad && b.minX < x1 + pad && b.maxZ > z0 - pad && b.minZ < z1 + pad;

/** Woods and worn lawns: the same soft blots whoever asks. */
let blots: { x: number; z: number; rx: number; rz: number; turn: number; hue: string; alpha: number }[] | null = null;
function scatterBlots({ x0, z0, x1, z1 }: Box) {
  const rng = mulberry(1785), hues = ['#74703a', '#4d5c2d', '#8a7138', '#56652f', '#7d5a30'];
  return Array.from({ length: 2600 }, () => ({
    x: x0 + rng() * (x1 - x0), z: z0 + rng() * (z1 - z0), rx: 8 + rng() * 34, rz: 6 + rng() * 22, turn: rng() * 3,
    hue: hues[Math.floor(rng() * hues.length)], alpha: 0.1 + rng() * 0.16,
  }));
}

/**
 * Paint everything inside `box`. The context must already be in world
 * metres. `trees` given means close enough for walls and trees to show.
 */
export function paintTown(ctx: CanvasRenderingContext2D, world: WorldModel, town: Box, box: Box, trees?: Planting[]) {
  const near = (b: Bounds, pad = 0) => touches(b, box, pad);
  const path = (ring: Vec2[], dx = 0, dz = 0) => ring.forEach((p, i) => (i ? ctx.lineTo(p.x + dx, p.z + dz) : ctx.moveTo(p.x + dx, p.z + dz)));
  const fill = (ring: Vec2[], dx = 0, dz = 0) => {
    ctx.beginPath();
    path(ring, dx, dz);
    ctx.closePath();
    ctx.fill();
  };
  const disc = (x: number, z: number, rx: number, rz: number, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, z, rx, rz, turn, 0, 7);
    ctx.fill();
  };
  ctx.fillStyle = GRASS;
  ctx.fillRect(box.x0, box.z0, box.x1 - box.x0, box.z1 - box.z0);
  for (const b of (blots ??= scatterBlots(town))) {
    if (!near({ minX: b.x, maxX: b.x, minZ: b.z, maxZ: b.z }, 42)) continue;
    ctx.globalAlpha = b.alpha;
    ctx.fillStyle = b.hue;
    disc(b.x, b.z, b.rx, b.rz, b.turn);
  }
  ctx.globalAlpha = 1;
  ctx.lineJoin = ctx.lineCap = 'round';

  const standing: { b: Building; id: number }[] = [];
  world.buildings.forEach((b, id) => near(b, 40) && standing.push({ b, id }));
  standing.sort((a, b) => a.b.maxZ - b.b.maxZ); // the camera is in the south
  // Paved lots round the big blocks.
  ctx.fillStyle = ctx.strokeStyle = LOT;
  ctx.lineWidth = 16;
  for (const { b } of standing) {
    if (isHouse(b)) continue;
    fill(b.polygon);
    ctx.stroke();
  }
  ctx.fillStyle = RIVER;
  ctx.strokeStyle = BANK;
  ctx.lineWidth = 7;
  for (const water of world.water) {
    if (!near(water, 8)) continue;
    ctx.beginPath();
    for (const ring of water.rings) {
      path(ring);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.fill('evenodd');
  }
  const roads = world.roads.filter((r) => near({
    minX: Math.min(...r.path.map((p) => p.x)), maxX: Math.max(...r.path.map((p) => p.x)),
    minZ: Math.min(...r.path.map((p) => p.z)), maxZ: Math.max(...r.path.map((p) => p.z)),
  }, 20));
  for (const [hue, extra] of [[WALK, 4.4], [ROAD, 0]] as const) {
    ctx.strokeStyle = hue;
    for (const r of roads) {
      ctx.beginPath();
      path(r.path);
      ctx.lineWidth = r.widthM + extra;
      ctx.stroke();
    }
  }
  if (trees) {
    ctx.strokeStyle = '#d3a53c';
    ctx.lineWidth = 0.3;
    ctx.setLineDash([3, 6]);
    for (const r of roads) {
      if (r.lanes < 2) continue;
      ctx.beginPath();
      path(r.path);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  ctx.fillStyle = 'rgba(18, 20, 28, .36)';
  for (const { b } of standing) {
    const h = roofHeight(b);
    for (const k of trees ? [0.33, 0.66, 1] : [1]) fill(b.polygon, SHADE.x * h * k, SHADE.z * h * k);
  }
  for (const t of trees ?? []) disc(t.x + t.size * 0.9, t.z - t.size * 0.7, t.size, t.size * 0.8);
  for (const { b, id } of standing) {
    const { wall, roof } = coatOf(b, id), up = trees ? -roofHeight(b) * SLOPE : 0;
    if (up) {
      ctx.fillStyle = wall;
      b.polygon.forEach((p, i) => {
        const q = b.polygon[(i + 1) % b.polygon.length];
        fill([p, q, { x: q.x, z: q.z + up }, { x: p.x, z: p.z + up }]);
      });
    }
    ctx.fillStyle = roof;
    fill(b.polygon, 0, up);
    if (!trees && isHouse(b)) continue;
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = isHouse(b) ? 'rgba(20, 18, 16, .4)' : 'rgba(228, 220, 204, .7)';
    ctx.stroke();
  }
  for (const t of (trees ?? []).sort((a, b) => a.z - b.z)) {
    const hues = CANOPY[t.kind], up = t.kind === 'shrub' ? 0.4 : t.size * 1.5;
    ctx.fillStyle = hues[Math.floor(t.seed * hues.length)];
    disc(t.x, t.z - up, t.size * (t.kind === 'spruce' ? 0.8 : 1), t.size * (t.kind === 'shrub' ? 0.8 : 1.25));
    ctx.fillStyle = 'rgba(255, 236, 190, .2)';
    disc(t.x - t.size * 0.25, t.z - up - t.size * 0.35, t.size * 0.55, t.size * 0.6);
  }
}
