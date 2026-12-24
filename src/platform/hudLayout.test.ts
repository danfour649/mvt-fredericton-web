import { describe, expect, it } from 'vitest';
import { clearSpot, HUD_TEXT_MAX, hudTextScale, overlaps, type Rect } from './hudLayout';

describe('hudTextScale (in-app browsers that enlarge text)', () => {
  it('leaves normal and reduced text alone on every screen', () => {
    for (const side of [320, 360, 412, 1080]) {
      expect(hudTextScale(1, side)).toBe(1);
      expect(hudTextScale(0.85, side)).toBe(1);
    }
  });

  it('lets text grow, but never past what the screen can hold', () => {
    for (const side of [320, 360, 412]) {
      for (const enlargement of [1.1, 1.3, 1.7, 2]) {
        const shown = enlargement * hudTextScale(enlargement, side);
        expect(shown).toBeGreaterThanOrEqual(1);
        expect(shown).toBeLessThanOrEqual(HUD_TEXT_MAX + 1e-9);
      }
    }
    // Daniel's phone: 360 px wide, text at about 1.7x.
    expect(1.7 * hudTextScale(1.7, 360)).toBeCloseTo(1.2);
  });
});

describe('clearSpot (the objective arrow)', () => {
  const bounds: Rect = { l: 30, t: 150, r: 330, b: 660 };
  const box = (p: { x: number; y: number }): Rect => ({ l: p.x - 17, t: p.y - 17, r: p.x + 17, b: p.y + 17 });

  it('stays put when nothing is in the way', () => {
    expect(clearSpot(330, 400, 17, bounds, [])).toEqual({ x: 330, y: 400 });
  });

  it('clamps a far-off target to the edge', () => {
    expect(clearSpot(5000, -900, 17, bounds, [])).toEqual({ x: 330, y: 150 });
  });

  it('slides off the mute and radio buttons in the corner', () => {
    const buttons: Rect[] = [
      { l: 292, t: 608, r: 348, b: 664 }, // mute
      { l: 224, t: 608, r: 280, b: 664 }, // radio
      { l: 284, t: 532, r: 348, b: 596 }, // E
    ];
    const p = clearSpot(900, 900, 17, bounds, buttons);
    expect(buttons.some((b) => overlaps(box(p), b))).toBe(false);
    expect(p.x).toBeGreaterThanOrEqual(bounds.l);
    expect(p.x).toBeLessThanOrEqual(bounds.r);
    expect(p.y).toBeLessThanOrEqual(bounds.b);
  });

  it('falls back to the edge when there is no clear spot', () => {
    const wall: Rect[] = [{ l: 0, t: 0, r: 400, b: 800 }];
    expect(clearSpot(900, 400, 17, bounds, wall)).toEqual({ x: 330, y: 400 });
  });
});
