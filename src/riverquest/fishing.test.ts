import { describe, expect, it } from 'vitest';
import { Fishing, biteWindow } from './fishing';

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
    f.step(biteWindow);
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
        if (f.running || f.tension > 0.73) f.lift();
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
});
