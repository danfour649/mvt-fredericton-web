import { describe, expect, it } from 'vitest';
import { healthHearts } from './healthHearts';

describe('health hearts', () => {
  it('shows five full hearts at full health and none at zero', () => {
    expect(healthHearts(100)).toBe('♥♥♥♥♥');
    expect(healthHearts(0)).toBe('♡♡♡♡♡');
  });

  it('drops a heart each time health falls through a 20-point band', () => {
    expect(healthHearts(81)).toBe('♥♥♥♥♥');
    expect(healthHearts(80)).toBe('♥♥♥♥♡');
    expect(healthHearts(41)).toBe('♥♥♥♡♡');
    expect(healthHearts(1)).toBe('♥♡♡♡♡');
  });
});
