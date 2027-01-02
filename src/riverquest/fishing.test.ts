import { describe, expect, it } from 'vitest';
import { snapshot, readSnapshot } from './snapshot';
import { motion, reminderWeight, retrieve, swell } from './motion';
import { breakMotion } from './break';
import { Fishing, levels, lastLevel } from './fishing';

function liftCount(phase: 'break' | 'toast') {
  const f = new Fishing();
  f.phase = phase;
  let lifts = 0;
  let raised = false;
  for (let t = 0; t < 30; t += 0.05) {
    f.age = t;
    const lift = breakMotion(f).lift;
    if (!raised && lift > 0.9) {
      lifts += 1;
      raised = true;
    } else if (raised && lift < 0.2) raised = false;
  }
  return lifts;
}

function cast(seconds = 1.3) {
  const f = new Fishing();
  f.press();
  f.step(seconds);
  f.lift();
  f.step(f.releaseTime + f.flightTime);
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

function orcaEncounter(keyboard: boolean) {
  const f = new Fishing();
  f.level = lastLevel;
  f.phase = 'strike';
  f.castLength = 20;
  f.distance = 7;
  f.press(keyboard);
  f.step(0.02);
  expect(f.phase).toBe('raid');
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
    expect(cast(1.3).distance).toBe(14);
  });
  it('requires a new strike inside the bite window', () => {
    const f = cast();
    f.press();
    expect(f.lost).toMatch(/soon/);
    f.lift();
    f.press();
    f.lift();
    f.press();
    f.step(2);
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
      // Include both ends of the rise distribution and a long offshore fight.
      f.risePower = dt === 0.05 ? 0.28 : 0.78;
      f.aimAt(f.riseX);
      f.press();
      f.step((1.3 * Math.acos(1 - 2 * f.risePower)) / Math.PI);
      f.lift();
      f.step(2.5);
      f.step(f.wait);
      f.step(stage.bite - 0.05);
      f.press();
      f.runOffset = i % 2 ? 0.55 : 0;
      for (let j = 0; j < 85 / dt && ['fight', 'raid'].includes(f.phase); j++) {
        if (f.phase === 'raid') {
          f.lift();
          if (f.canDefend) f.press();
        } else if (f.easeOff) f.lift();
        else f.press();
        f.step(dt);
      }
      expect(f.phase).toBe('land');
      expect(f.points).toBeGreaterThan(0);
      total += f.points;
      f.step(1);
      f.step(5);
      expect(f.score).toBe(total);
      expect(f.highScore).toBe(total);
      expect(f.defended).toBe(i > 0);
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
  it('misses an off-line or short salmon cast without awarding points', () => {
    for (const x of [0.49, 0.85]) {
      const f = new Fishing();
      f.unlocked = 2;
      f.select(2);
      f.riseX = 0.85;
      f.risePower = 0.6;
      f.aimAt(x);
      f.press();
      f.lift();
      f.step(2);
      f.step(1);
      expect(f.phase).toBe('lost');
      expect(f.score).toBe(0);
      expect(f.lost).toContain(x === 0.85 ? 'short' : 'line');
    }
  });
  it('requires a fresh tap to save a fish, with no score for a theft', () => {
    for (const level of [1, 2, 3, 4]) {
      const f = new Fishing();
      f.level = level;
      f.phase = 'raid';
      f.held = true;
      f.press();
      f.step(f.raidWindow);
      expect(f.phase).toBe('stolen');
      f.step(2);
      expect(f.lost).toContain(f.predator);
      expect(f.highScore).toBe(0);
    }
  });
  it.each([1, 2, 3, 4])('requires one accurate wildlife tap on level index %i', (level) => {
    for (const location of [0.1, 0.63, 0.97]) {
      const f = new Fishing();
      f.phase = 'raid';
      f.level = level;
      f.step(f.raidWindow * location);
      f.press();
      expect(f.phase).toBe(location === 0.63 ? 'fight' : 'stolen');
      expect(f.defended).toBe(location === 0.63);
    }
  });
  it('uses an orca offshore and keeps the river predators', () => {
    const f = new Fishing();
    expect(
      [1, 2, 3, 4].map((i) => {
        f.level = i;
        return f.predator;
      }),
    ).toEqual(['Bald eagle', 'Black bear', 'Bald eagle', 'Orca']);
  });
  it('saves on a timed key release or a fresh press after letting go early', () => {
    for (const release of [true, false]) {
      const f = orcaEncounter(true);
      if (!release) f.lift();
      f.step(f.raidWindow * (f.raidCenter + 0.16));
      expect(f.canDefend).toBe(true);
      if (release) f.lift();
      else f.press(true);
      expect(f.phase).toBe('fight');
      expect(f.defended).toBe(true);
      expect(f.held).toBe(!release);
    }
  });
  it('ignores keyboard repeats and cancellations and preserves touch timing', () => {
    for (const keyboard of [true, false]) {
      const f = orcaEncounter(keyboard);
      f.step(f.raidWindow * (f.raidCenter - 0.16));
      expect(f.canDefend).toBe(keyboard);
      f.step(f.raidWindow * 0.16);
      f.press(keyboard);
      f.lift(keyboard);
      expect(f.phase).toBe('raid');
      expect(f.defended).toBe(false);
      if (!keyboard) f.press();
      f.step(f.raidWindow * 0.5);
      expect(f.phase).toBe(keyboard ? 'stolen' : 'fight');
    }
  });
  it('pumps the rod with the body and eases off the reel on release', () => {
    const f = hooked();
    f.step(0.34);
    const low = retrieve(f, false);
    f.step(0.45);
    const high = retrieve(f, false);
    expect(high.pump).toBeGreaterThan(low.pump);
    expect(high.lean).toBeLessThan(low.lean);
    expect(high.bend).toBeLessThan(low.bend);
    const held = f.reeling;
    f.lift();
    f.step(0.22);
    expect(f.reeling).toBeLessThan(held);
    expect(retrieve(f, true)).toEqual({ bend: 0, lean: 0, rotation: 0, pump: 0 });
  });
  it('only rocks boats with motion enabled', () => {
    const still = { roll: 0, pitch: 0, lift: 0 };
    for (const level of levels.keys()) {
      expect(swell(level, 1, true)).toEqual(still);
      if (level < 3) expect(swell(level, 1, false)).toEqual(still);
      else expect(swell(level, 1, false)).not.toEqual(swell(level, 2, false));
    }
  });
  it('lets Rob cook each catch once, inspect the meal and continue', () => {
    for (const [level] of levels.entries()) {
      const f = new Fishing();
      f.phase = 'caught';
      f.level = level;
      f.unlocked = Math.min(level + 1, lastLevel);
      f.catches = 1;
      f.score = 321;
      f.breaksEnabled = true;
      f.keep();
      f.step(3);
      expect(f.phase).toBe('cook');
      f.keep();
      f.step(2);
      expect(f.phase).toBe('meal');
      f.step(180);
      f.press();
      if (level < lastLevel) expect(f.phase).toBe('break');
      f.skipBreak();
      expect(f.phase).toBe('ready');
      expect(f.level).toBe(f.unlocked);
      expect(f.catches).toBe(1);
      expect(f.score).toBe(321);
    }
  });
  it('rebuilds a shark card independently of game progress and rejects invalid links', () => {
    const g = new Fishing();
    Object.assign(g, {
      level: 4,
      weight: 29.35,
      catches: 7,
      score: 5012,
      points: 1081,
      highScore: 6000,
      defended: true,
    });
    g.souvenirs.add('Alpine');
    const hash = snapshot(g, '2026-12-30');
    const copy = readSnapshot(hash)!;
    expect(copy.game.stage.species).toBe('Blue shark');
    expect(copy.game.unlocked).toBe(0);
    expect(snapshot(copy.game, copy.date)).toBe(hash);
    for (const bad of [
      hash + ',1',
      hash.replace(',4,', ',5,'),
      hash.replace('12-30', '02-31'),
      hash.replace('29.35', 'Infinity'),
      '#catch=',
    ])
      expect(readSnapshot(bad)).toBeUndefined();
  });
  it('plays three sips on an unattended break and on the toast after a tap', () => {
    expect(liftCount('break')).toBe(3);
    expect(liftCount('toast')).toBe(3);
    const unattended = new Fishing();
    unattended.unlocked = 1;
    unattended.beginBreak(0);
    unattended.step(9.1);
    expect(unattended.phase).toBe('break');
    unattended.step(20);
    expect(unattended.phase).toBe('break');
    unattended.step(1);
    expect(unattended.phase).toBe('ready');
    expect(unattended.level).toBe(1);

    const tapped = new Fishing();
    tapped.unlocked = 1;
    tapped.beginBreak(0);
    tapped.step(0.44);
    tapped.press();
    expect(tapped.phase).toBe('toast');
    tapped.step(2.5);
    expect(tapped.phase).toBe('toast');
    tapped.step(27.4);
    expect(tapped.phase).toBe('toast');
    tapped.step(0.2);
    expect(tapped.phase).toBe('ready');
    expect(tapped.level).toBe(1);
  });
  it('breaks are opt-in, skippable and never affect fishing scores', () => {
    for (const skip of [true, false]) {
      const f = new Fishing();
      f.phase = 'release';
      f.unlocked = 1;
      f.breaksEnabled = true;
      f.step(2);
      expect(f.phase).toBe('break');
      if (skip) f.skipBreak();
      else {
        f.step(0.44);
        f.press();
        f.lift();
        f.skipBreak();
        expect(f.phase).toBe('ready');
        f.beginBreak(0);
        f.step(0.44);
        f.press();
        f.step(30);
      }
      expect(f.level).toBe(1);
      expect(f.score).toBe(0);
      expect(f.souvenirs.size).toBe(skip ? 0 : 1);
    }
  });
  it('keeps the first-cast reminder interruptible', () => {
    const f = new Fishing();
    f.step(8);
    expect(f.guiding).toBe(true);
    expect(motion(f, false, 1).point).toBe(1);
    f.press();
    expect(f.guiding).toBe(false);
    expect(f.phase).toBe('aim');
    f.lift(true);
    expect(f.idleTime).toBe(0);
  });
  it.each(['ready', 'lost'] as const)('repeats the idle routine on every level while %s', (phase) => {
    for (const [level] of levels.entries()) {
      const f = new Fishing();
      f.level = level;
      f.catches = 7;
      f.phase = phase;
      const pose = (reduce = false) => motion(f, reduce, reminderWeight(f.idleTime, reduce));
      f.step(7);
      expect(f.guiding).toBe(false);
      expect(pose().coaching).toBe(0);
      f.step(2);
      expect(pose().tap).toBeGreaterThan(0.9);
      f.step(1.4);
      expect(pose().look).toBe(1);
      expect(pose(true).look).toBe(0);
      f.step(1.6);
      expect(pose().point).toBe(1);
      f.step(5);
      expect(pose().coaching).toBe(0);
      f.step(13.4);
      expect(pose().look).toBe(1);
      f.aimAt(0.72);
      expect(f.idleTime).toBe(0);
      expect(f.aimX).toBe(0.72);
      f.step(10.4);
      expect(pose().look).toBe(1);
      f.press();
      expect(f.phase).toBe('aim');
      f.step(0.6);
      f.aimAt(0.65);
      expect(f.age).toBe(0.6);
      expect(f.idleTime).toBe(0);
      f.lift();
      expect(f.phase).toBe('cast');
    }
  });
  it('lands seven fish, counting each once even if photographed or it slips free', () => {
    const f = new Fishing();
    let points = 0;
    for (let n = 1; n <= 7; n++) {
      f.select(0);
      f.press();
      f.step(0.7);
      f.lift();
      f.step(2);
      f.step(f.wait);
      f.press();
      f.distance = 0.85;
      f.step(0.1);
      f.lift();
      f.step(0.9);
      expect(f.phase).toBe('caught');
      expect(f.catches).toBe(n);
      points += f.points;
      expect(f.photoWindow).toBe(n === 1 ? 22 : 14);
      f.step(1);
      expect(f.wriggle).toBeGreaterThan(0.2);
      expect(motion(f, true, 0).wriggle).toBe(0);
      expect(motion(f, true, 0).sway).toBe(0);
      f.step(f.remaining - 0.1);
      expect(f.phase).toBe('caught');
      if (n % 2 === 1) {
        f.takePhoto();
        f.takePhoto();
        f.step(60);
        expect(f.phase).toBe('caught');
        expect(f.wriggle).toBe(0);
        f.press();
        f.lift();
      } else f.step(0.2);
      expect(f.phase).toBe('release');
      expect(f.slipped).toBe(n % 2 === 0);
      f.step(1.3);
      expect(f.level).toBe(1);
      expect(f.catches).toBe(n);
      expect(f.score).toBe(points);
      expect(f.highScore).toBe(points);
      expect(f.guiding).toBe(false);
    }
  });

  it('retains an existing higher record when a catch scores less', () => {
    const f = hooked();
    f.highScore = 9800;
    f.distance = 0.84;
    f.step(0.08);
    expect(f.phase).toBe('land');
    expect(f.highScore).toBe(9800);
    expect(f.record).toBe(false);
    expect(f.score).toBe(f.points);
  });
});
