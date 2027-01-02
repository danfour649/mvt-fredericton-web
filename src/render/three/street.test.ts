import { describe, expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import type { Building } from '../../core/world';
import { aim } from './view';
import { blocksView, buildingGeometry, roofHeight } from './blocks';
import { streetView } from './overview';
import { extrudeM } from '../oblique';

const block: Building = {
  polygon: [
    { x: 0, z: 0 },
    { x: 12, z: 0 },
    { x: 12, z: 5 },
    { x: 6, z: 5 },
    { x: 6, z: 14 },
    { x: 0, z: 14 },
  ],
  minX: 0,
  minZ: 0,
  maxX: 12,
  maxZ: 14,
  center: { x: 5, z: 5 },
  heightM: 10,
};

describe('Three.js street spike', () => {
  it.each([
    [390, 844, 30],
    [844, 390, 172],
    [1440, 900, 155],
  ])('keeps taps and walls aligned at %i x %i', (w, h, width) => {
    const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 800);
    const ppm = w / width;
    aim(cam, 110, -105, width, h / ppm);
    const ground = new Vector3(114, 0, -100).project(cam);
    expect((ground.x * w) / 2).toBeCloseTo(4 * ppm);
    expect((ground.y * h) / 2).toBeCloseTo(-5 * ppm);
    const roof = new Vector3(114, roofHeight(block), -100).project(cam);
    expect(roof.x).toBeCloseTo(ground.x);
    expect(((roof.y - ground.y) * h) / 2).toBeCloseTo(extrudeM(block) * ppm);
  });
  it('opens the walls only for a footprint that intersects the view toward the actor', () => {
    expect(blocksView(block, { x: 4, z: -3 })).toBe(true);
    expect(blocksView(block, { x: 4, z: -8 })).toBe(false);
    expect(blocksView(block, { x: 8, z: 8 })).toBe(false);
  });
  it('triangulates a concave roof in either winding without changing collision points', () => {
    for (const polygon of [block.polygon, [...block.polygon].reverse()]) {
      const before = structuredClone(polygon);
      const mesh = buildingGeometry({ ...block, polygon }, 12, []);
      const positions = mesh.getAttribute('position');
      expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
      expect(mesh.getAttribute('tile').count).toBe(positions.count);
      const index = mesh.getIndex()!;
      let area = 0;
      for (let i = 0; i < index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((j) =>
          new Vector3().fromBufferAttribute(positions, index.getX(i + j)),
        );
        if ([a, b, c].every((v) => Math.abs(v.y - roofHeight(block)) < 1e-5))
          area += b.sub(a).cross(c.sub(a)).length() / 2;
      }
      expect(area).toBeCloseTo(114);
      expect(polygon).toEqual(before);
      mesh.dispose();
    }
  });
  it('limits geometry to street views in either orientation', () => {
    expect(streetView(240, 100)).toBe(true);
    expect(streetView(100, 241)).toBe(false);
    expect(streetView(241, 100)).toBe(false);
  });
});
