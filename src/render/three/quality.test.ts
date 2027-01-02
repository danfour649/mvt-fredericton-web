import { describe, expect, it } from 'vitest';
import { Quality } from './quality';

const run = (q: Quality, ms: number, frames: number, from = 0) => {
  let drops = 0;
  for (let i = 1; i <= frames; i++) if (q.tick(from + i * ms)) drops++;
  return drops;
};

describe('street picture quality', () => {
  it('draws a phone at close to its full sharpness', () => {
    expect(new Quality().ratio(390, 844, 3)).toBe(2);
    expect(new Quality().ratio(1440, 900, 1)).toBe(1);
  });
  it('holds its level on a machine that keeps up', () => {
    expect(run(new Quality(), 16.7, 900)).toBe(0);
  });
  it('steps down on a slow one, and stops at the bottom', () => {
    const q = new Quality(), sharp = q.ratio(1920, 1080, 1);
    expect(run(q, 40, 2000)).toBe(4);
    expect(q.ratio(1920, 1080, 1)).toBeLessThan(sharp);
  });
  it('ignores the gap left by a hidden tab', () => {
    const q = new Quality();
    run(q, 16.7, 60);
    expect(q.tick(60_000)).toBe(false);
  });
});
