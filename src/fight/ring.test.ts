import { describe, expect, it } from 'vitest';
import downtown from '../../public/data/downtown.json?raw';
import { SPAWN_POS } from '../core/missions';
import { loadWorld, pointInPolygon, pointInWater } from '../core/world';
import { pickRing } from './ring';

const world = loadWorld(JSON.parse(downtown));

describe('where a fight is held', () => {
  it('finds clear ground close by, all over downtown, camera included', () => {
    let worst = 0;
    for (let i = 0; i < 60; i++) {
      const from = { x: SPAWN_POS.x + Math.cos(i * 2.4) * i * 7, z: SPAWN_POS.z + Math.sin(i * 2.4) * i * 7 };
      if (pointInWater(world, from)) continue; // nobody throws a punch there
      const { at, look } = pickRing(world, from);
      const eye = { x: at.x - Math.sin(look) * 8, z: at.z - Math.cos(look) * 8 };
      for (const p of [at, eye]) {
        expect(pointInWater(world, p)).toBe(false);
        expect(world.buildings.some((b) => pointInPolygon(p, b.polygon))).toBe(false);
      }
      worst = Math.max(worst, Math.hypot(at.x - from.x, at.z - from.z));
    }
    expect(worst).toBeLessThan(40);
  });
});
