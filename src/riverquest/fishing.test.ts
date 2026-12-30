import { describe, expect, it } from 'vitest';
import { Fishing, levels, lastLevel } from './fishing';

function cast(seconds = 1.3) {
  const f = new Fishing();
  f.press();
  f.step(seconds);
  f.lift();
  f.step(1);
  expect(f.phase).toBe('wait');
  return f;
}
function hooked() {
  const f = cast();
  f.step(f.wait);
  f.press();
  expect(f.phase).toBe('fight');
  return f;
}

describe('River Quest', () => {
  it('cancels an interrupted hold and bounds cast distance', () => {
    const f = new Fishing();
    f.press();
    f.step(0.9);
    f.lift(true);
    expect(f.phase).toBe('ready');
    expect(cast(0).distance).toBe(4);
    expect(cast(10).distance).toBe(14);
  });
  it('requires a new strike inside the bite window', () => {
    const f = cast();
    f.press();
    expect(f.lost).toMatch(/soon/);
    f.lift();
    f.press();
    f.lift();
    f.press();
    f.step(1);
    f.step(f.wait);
    expect(f.phase).toBe('strike');
    f.step(f.stage.bite);
    expect(f.phase).toBe('lost');
    expect(f.catches).toBe(0);
  });
  it('loses on slack or a snapped line', () => {
    for (const hold of [true, false]) {
      const f = hooked();
      if (!hold) f.lift();
      for (let i = 0; i < 300; i++) f.step(1 / 60);
      expect(f.phase).toBe('lost');
      expect(f.lost).toMatch(hold ? /snapped/ : /Slack/);
      expect(f.best).toBe(0);
    }
  });
  it.each([0.016, 0.05, 0.1])('can land a full cast following the tension cues at dt=%s', (dt) => {
    for (const offset of [0, 0.27, 0.55]) {
      const f = hooked();
      f.runOffset = offset;
      for (let i = 0; i < 20 / dt && f.phase === 'fight'; i++) {
        if (f.easeOff) f.lift();
        else f.press();
        f.step(dt);
      }
      expect(f.phase).toBe('land');
      f.step(1);
      expect(f.phase).toBe('caught');
      expect(f.catches).toBe(1);
      expect(f.best).toBe(f.weight);
      f.lift();
      f.press();
      f.lift();
      expect(f.phase).toBe('release');
      f.step(1.3);
      expect(f.phase).toBe('ready');
      expect(f.catches).toBe(1);
    }
  });
  it('requires unlocks and preserves progress when replaying', () => {
    const f = new Fishing();
    f.select(1);
    expect(f.level).toBe(0);
    f.unlocked = 3;
    f.select(2);
    expect(f.level).toBe(2);
    f.press();
    f.select(1);
    expect(f.level).toBe(2);
    f.lift(true);
    for (const invalid of [-1, 0.5, 4, NaN]) f.select(invalid);
    expect(f.level).toBe(2);
    expect(f.unlocked).toBe(3);
  });

  it.each([0.016, 0.05, 0.12])('can finish all levels at dt=%s, scoring once per landing', (dt) => {
    const f = new Fishing();
    let total = 0;
    for (const [i, stage] of levels.entries()) {
      expect(f.stage).toBe(stage);
      f.press();
      f.step(1.3);
      f.lift();
      f.step(1);
      f.step(f.wait);
      f.step(stage.bite - 0.05);
      f.press();
      f.runOffset = i % 2 ? 0.55 : 0;
      for (let j = 0; j < 35 / dt && f.phase === 'fight'; j++) {
        if (f.easeOff) f.lift();
        else f.press();
        f.step(dt);
      }
      expect(f.phase).toBe('land');
      expect(f.points).toBeGreaterThan(0);
      total += f.points;
      f.step(1);
      f.step(5);
      expect(f.score).toBe(total);
      expect(f.level).toBe(i);
      expect(f.completed).toBe(i === lastLevel);
      f.lift();
      f.press();
      f.lift();
      f.step(1.3);
      expect(f.unlocked).toBe(Math.min(lastLevel, i + 1));
    }
    expect(f.catches).toBe(levels.length);
  });
});
