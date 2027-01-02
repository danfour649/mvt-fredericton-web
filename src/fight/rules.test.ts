import { describe, expect, it } from 'vitest';
import { BEAR, local, MOOSE, type Foe } from './foes';
import { Bout, DODGE, PUNCHES, type FightEvent } from './rules';

const DT = 1 / 60;
const ROLL = () => 0.5;

function run(b: Bout, until: (b: Bout) => boolean, each?: (b: Bout) => void, limit = 60): FightEvent[] {
  const seen: FightEvent[] = [];
  for (let t = 0; t < limit && !until(b); t += DT) {
    each?.(b);
    b.update(DT);
    seen.push(...b.drain());
  }
  return seen;
}
const wait = (b: Bout, s: number) => {
  let t = 0;
  return run(b, () => (t += DT) > s);
};
const toTell = (b: Bout) => run(b, () => b.them.act === 'tell');
const kinds = (e: FightEvent[]) => e.map((x) => x.kind);

describe('the fight', () => {
  it('throws jab, cross, hook on three taps', () => {
    const b = new Bout(MOOSE, ROLL);
    const swings = run(b, () => b.combo === 3, () => b.rob.act !== 'punch' && b.tap()).flatMap((e) => (e.kind === 'swing' ? [e.punch] : []));
    expect(swings).toEqual(['jab', 'cross', 'hook']);
  });

  it.each([MOOSE, BEAR, local('elder')].flatMap((foe) => foe.blows.map((blow) => [foe, blow] as const)))(
    '$name: every blow can be slipped, and leaves him open', (foe, blow) => {
      for (const way of blow.beats) {
        const b = new Bout({ ...foe, blows: [{ ...blow, below: 1 }] }, ROLL);
        toTell(b);
        const seen = run(b, () => b.them.act !== 'tell', () => b.incoming! < 0.2 && b.rob.act === 'ready' && b.swipe(way));
        expect(kinds(seen)).toContain('dodged');
        expect(b.health).toBe(100);
        expect(b.them.act).toBe('open');
      }
    });

  it('hurts to stand still, or to slip into it', () => {
    for (const way of [null, 'right'] as const) {
      const b = new Bout(only('rake-right'), ROLL);
      toTell(b);
      run(b, () => b.them.act !== 'tell', () => way && b.incoming! < 0.2 && b.rob.act === 'ready' && b.swipe(way));
      expect(b.health).toBe(84);
    }
  });

  it("giv'er: a full meter makes the swipe up hit far harder and leaves him open", () => {
    const b = new Bout(MOOSE, ROLL);
    b.meter = 100;
    b.swipe('up');
    const hit = run(b, () => b.theirHealth < MOOSE.health).find((e) => e.kind === 'land');
    expect(hit).toMatchObject({ punch: 'haymaker', finisher: true, damage: Math.round(PUNCHES.haymaker.damage * 2.5) });
    expect(b.meter).toBe(0);
    expect(b.them.act).toBe('open');
  });

  it('a raised guard takes most of the sting', () => {
    const b = new Bout(only('rake-right'), ROLL);
    toTell(b);
    b.guard(true);
    run(b, () => b.them.act !== 'tell');
    expect(b.health).toBe(95);
    expect(b.stamina).toBeLessThan(100);
  });

  it('pays double on an open foe', () => {
    const b = new Bout(only('rake-right'), ROLL);
    b.tap();
    const plain = wait(b, 0.3).find((e) => e.kind === 'land');
    toTell(b);
    run(b, () => b.them.act === 'open', () => b.incoming! < 0.2 && b.rob.act === 'ready' && b.swipe('left'));
    run(b, () => b.rob.act === 'ready');
    b.tap();
    const open = wait(b, 0.3).find((e) => e.kind === 'land');
    expect(plain).toMatchObject({ damage: PUNCHES.jab.damage, open: false });
    expect(open).toMatchObject({ damage: PUNCHES.jab.damage * 2, open: true });
  });

  it('cannot reach him while he backs up to charge', () => {
    const b = new Bout(only('charge'), ROLL);
    toTell(b);
    b.tap();
    expect(kinds(wait(b, 0.3))).toContain('whiff');
    expect(b.theirHealth).toBe(MOOSE.health);
  });

  it('a haymaker in the chops stops a swing before it starts', () => {
    const b = new Bout(only('rake-left'), ROLL);
    toTell(b);
    b.swipe('up');
    expect(kinds(run(b, () => b.them.act !== 'tell'))).toContain('stopped');
    expect(b.health).toBe(100);
  });

  it('snaps back at someone who only mashes', () => {
    const b = new Bout(MOOSE, ROLL);
    b.them = { act: 'rest', t: 0, until: 99 };
    const seen = run(b, () => b.them.act === 'tell', () => b.tap(), 5);
    expect(seen.find((e) => e.kind === 'tell')).toMatchObject({ blow: { id: 'butt' } });
  });

  it('one knockdown can be tapped off, the second is the end', () => {
    const b = new Bout({ ...MOOSE, blows: MOOSE.blows.map((x) => ({ ...x, damage: 100 })) }, ROLL);
    run(b, () => b.rob.act === 'down');
    for (let i = 0; i < 8; i++) b.tap();
    expect(kinds(b.drain())).toContain('rise');
    expect(b.health).toBeGreaterThan(0);
    run(b, () => b.result !== null);
    expect(b.result).toBe('lost');
  });

  it('counts him out if nobody taps', () => {
    const b = new Bout({ ...MOOSE, blows: MOOSE.blows.map((x) => ({ ...x, damage: 100 })) }, ROLL);
    run(b, () => b.result !== null);
    expect(b.result).toBe('lost');
  });

  it('is won by someone who reads him, in under a minute and a half', () => {
    for (const foe of [MOOSE, BEAR, local('parka')]) {
      let seed = 7;
      const b = new Bout(foe, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
      let clock = 0;
      const seen = run(b, () => b.result !== null, () => {
        clock += DT;
        if (b.them.act === 'tell') {
          if (b.incoming! < 0.22 && b.rob.act !== 'dodge') b.swipe(b.them.blow.beats[0]);
        } else if (b.them.act === 'open' && b.rob.act === 'ready') b.tap();
      }, 200);
      expect(b.result).toBe('won');
      expect(clock).toBeGreaterThan(12);
      expect(clock).toBeLessThan(90);
      expect(kinds(seen)).toContain('rage');
    }
  });

  it('backing off ends it at once', () => {
    const b = new Bout(MOOSE, ROLL);
    b.flee();
    expect(b.result).toBe('fled');
  });

  it('leaves no gap between slips to hide in', () => {
    expect(DODGE.time - DODGE.safeTo).toBeGreaterThan(0.05);
  });
});

function only(id: string): Foe {
  return { ...MOOSE, blows: [{ ...MOOSE.blows.find((b) => b.id === id)!, below: 1 }] };
}
