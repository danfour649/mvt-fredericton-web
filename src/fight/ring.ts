/** Where to hold a fight: open ground close by, with room for the camera. */
import type { Vec2 } from '../core/geo';
import { collideWorld, pointInWater, type WorldModel } from '../core/world';

export interface Ring {
  at: Vec2;
  /** The way the camera looks: 0 is south (+Z), growing toward east. North,
   *  which is pi, is best: that is the side of town with windows on it. */
  look: number;
}

/** Open space needed around the fighters, and back to the camera. */
const ROOM_M = 3.4;
const CAMERA_M = 8;
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, Math.PI];

const open = (world: WorldModel, p: Vec2, clear: number) => !pointInWater(world, p) && !collideWorld(world, { ...p }, clear);

/** How much of the town stands behind the fighters: 0 none, 1 plenty. */
function scenery(world: WorldModel, at: Vec2, look: number): number {
  const dx = Math.sin(look), dz = Math.cos(look);
  let wide = 0;
  for (const b of world.buildings) {
    const x = b.center.x - at.x, z = b.center.z - at.z, ahead = x * dx + z * dz;
    if (ahead < 9 || ahead > 80 || Math.abs(x * dz - z * dx) > ahead * 0.6) continue;
    wide += Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / ahead;
  }
  return Math.min(1, wide / 1.6);
}

export function pickRing(world: WorldModel, near: Vec2): Ring {
  let best: { ring: Ring; cost: number } | null = null;
  for (let r = 0; r <= 42; r += 2.5) {
    if (best && r >= best.cost) break; // nothing further out can win
    const n = Math.max(1, Math.round((r * Math.PI * 2) / 3.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const at = { x: near.x + Math.cos(a) * r, z: near.z + Math.sin(a) * r };
      if (!open(world, at, ROOM_M)) continue;
      for (const turn of TURNS) {
        const look = Math.PI + turn;
        let cost = r + Math.abs(turn) * 5;
        if (best && cost >= best.cost) break;
        cost += (1 - scenery(world, at, look)) * 12;
        if (best && cost >= best.cost) continue;
        const back = (d: number) => ({ x: at.x - Math.sin(look) * d, z: at.z - Math.cos(look) * d });
        if ([4, 6, CAMERA_M].every((d) => open(world, back(d), 1.1))) best = { ring: { at, look }, cost };
      }
    }
  }
  return best?.ring ?? { at: near, look: Math.PI };
}
