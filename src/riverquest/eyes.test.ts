import { describe, expect, it } from 'vitest';
import { blinkClosure, blinkWeights, nextBlinkGap, pupilTarget } from './eyes';

describe('Rob eye blink', () => {
  it('closes in 80 ms, holds, and reopens softly', () => {
    expect(blinkClosure(0)).toBe(0);
    expect(blinkClosure(0.08)).toBe(1);
    expect(blinkClosure(0.13)).toBe(1);
    expect(blinkClosure(0.13 + 0.284)).toBeLessThan(0.04);
    expect(blinkClosure(0.04)).toBeGreaterThan(0.4);
    expect(blinkClosure(0.04)).toBeLessThan(0.9);
  });

  it('spaces blinks by two to five seconds', () => {
    expect(nextBlinkGap(() => 0)).toBe(2);
    expect(nextBlinkGap(() => 1)).toBe(5);
    expect(nextBlinkGap(() => 0.5)).toBe(3.5);
  });

  it('opens the pupil at night and narrows it in daylight', () => {
    expect(pupilTarget(true)).toBeGreaterThan(pupilTarget(false));
  });

  it('adds the half-lid corrective so a half blink stays on the lid arc', () => {
    expect(blinkWeights(0)).toEqual({ blink: 0, half: 0 });
    expect(blinkWeights(1)).toEqual({ blink: 1, half: 0 });
    expect(blinkWeights(0.5)).toEqual({ blink: 0.5, half: 1 });
  });
});
