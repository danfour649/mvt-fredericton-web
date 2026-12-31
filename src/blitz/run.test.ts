import { describe, it, expect } from 'vitest';
import { Run, GOAL, dollars, stops } from './run';

describe('Billion Dollar Blitz', () => {
  it('requires a stop and an explicit return before crediting each file', () => {
    const r = new Run();
    expect(r.leave(1)).toBe(false);
    r.start();
    expect(r.leave(0)).toBe(false);
    for (const index of [1, 2, 3]) {
      const before = r.spent;
      expect(r.leave(index)).toBe(true);
      expect(r.leave(0)).toBe(false);
      expect(r.leave(index)).toBe(false);
      expect(r.advance(stops[index].seconds)).toBe(true);
      expect(r.spent).toBe(before);
      expect(r.station).toBe(index);
      expect(r.leave(index === 1 ? 2 : 1)).toBe(false);
      expect(r.leave(0)).toBe(true);
      r.advance(stops[index].seconds);
      expect(r.spent).toBe(before + stops[index].amount);
      expect(r.station).toBe(0);
    }
    expect(r.headlines).toHaveLength(6);
    expect(r.trips).toBe(3);
  });
  it('blocks multiple sprint attempts and excludes paused time', () => {
    const r = new Run();
    r.start();
    r.leave(1);
    r.advance(0.5);
    r.phase = 'paused';
    r.advance(100);
    expect(r.dash()).toBeUndefined();
    expect(r.seconds).toBe(0.5);
    r.phase = 'playing';
    expect(r.dash()).toBe(true);
    r.dash();
    expect(r.boosts).toBe(1);
    expect(r.advance(0.59)).toBe(true);
    r.leave(0);
    expect(r.dash()).toBe(false);
    r.advance(0.5);
    r.dash();
    expect(r.sprint).toBe('miss');
    expect(r.moving).toBe(true);
  });
  it('caps the final file, freezes the result, then starts cleanly', () => {
    const r = new Run();
    r.start();
    for (const index of [1, 2, 3, 3, 3]) {
      r.leave(index);
      r.advance(stops[index].seconds);
      r.leave(0);
      r.advance(10);
    }
    expect(r.paid).toEqual([0, 100, 175, 725]);
    expect(r.spent).toBe(GOAL);
    expect(dollars(r.spent)).toBe('$1,000,000,000');
    expect(r.phase).toBe('won');
    const end = r.seconds;
    r.advance(30);
    expect(r.seconds).toBe(end);
    expect(r.leave(2)).toBe(false);
    r.start();
    expect(r.spent + r.seconds + r.trips + r.boosts).toBe(0);
    expect(r.headlines).toHaveLength(0);
  });
  it('keeps every route viable alone without repeating a joke during the run', () => {
    const r = new Run();
    for (const index of [1, 2, 3, 1]) {
      r.start();
      for (let i = 0; i < 10 && r.phase === 'playing'; i++) {
        r.leave(index);
        r.advance(5);
        r.leave(0);
        r.advance(5);
      }
      expect(r.phase).toBe('won');
      expect(r.paid[index]).toBe(1000);
      expect(new Set(r.headlines).size).toBe(r.trips * 2);
    }
  });
});
