import { beforeEach, describe, expect, it } from 'vitest';
import downtown from '../../public/data/downtown.json?raw';
import { Game } from './game';
import { SPAWN_POS } from './missions';
import { MemoryStorage } from './save';
import { collideWorld, loadWorld, pointInWater } from './world';
import { gapTo, PUNCH_REACH_M, Wildlife } from './wildlife';

const world = loadWorld(JSON.parse(downtown));
const STEP = 1 / 30;

let game: Game;
beforeEach(() => {
  game = new Game(world, new MemoryStorage());
  game.skipIntro();
});

/** Stand the player `gap` metres off the animal's flank, facing it. */
function standBeside(kind: 'moose' | 'bear', gap: number) {
  const a = game.wildlife.get(kind);
  const side = a.heading + Math.PI / 2;
  const at = (d: number) => ({ x: a.pos.x + Math.cos(side) * d, z: a.pos.z + Math.sin(side) * d });
  let d = 0;
  while (gapTo(a, at(d)) < gap) d += 0.02;
  game.playerPos = at(d);
  game.playerHeading = side + Math.PI;
  return a;
}

const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) {
    game.update(STEP);
    if (game.fightRequest) return;
  }
};

describe('wildlife', () => {
  it('lives on open ground, well away from where you start', () => {
    for (const kind of ['moose', 'bear'] as const) {
      const { home } = game.wildlife.get(kind);
      expect(Math.hypot(home.x - SPAWN_POS.x, home.z - SPAWN_POS.z)).toBeGreaterThan(35);
      expect(pointInWater(world, home)).toBe(false);
      expect(collideWorld(world, { ...home }, 2)).toBeNull();
    }
  });

  it.each(['moose', 'bear'] as const)('the %s never starts a fight, however long you crowd it', (kind) => {
    for (let i = 0; i < 90 / STEP; i++) {
      if (i % 20 === 0) standBeside(kind, 0.5);
      game.update(STEP);
      expect(game.fightRequest).toBeNull();
    }
  });

  it('lets you walk right past', () => {
    const a = standBeside('moose', 4);
    a.t = 99;
    run(3);
    expect(a.mood).toBe('watch');
    expect(game.fightRequest).toBeNull();
  });

  it('huffs, then walks off, when you stand on its toes', () => {
    const a = standBeside('moose', 0.8);
    const before = { ...a.pos };
    run(4.5);
    expect(a.mood).toBe('huff');
    run(12);
    expect(game.fightRequest).toBeNull();
    expect(Math.hypot(a.pos.x - before.x, a.pos.z - before.z)).toBeGreaterThan(3);
  });

  it('fights only when a punch lands', () => {
    standBeside('moose', PUNCH_REACH_M - 0.3);
    game.fireHeld = true;
    run(0.2);
    expect(game.fightRequest).toEqual({ foe: 'moose' });
  });

  it('a punch from out of reach does nothing', () => {
    standBeside('moose', PUNCH_REACH_M + 0.6);
    game.fireHeld = true;
    run(1);
    expect(game.fightRequest).toBeNull();
  });

  it('a punch facing the other way does nothing', () => {
    standBeside('moose', 0.6);
    game.playerHeading += Math.PI;
    game.fireHeld = true;
    run(0.2);
    expect(game.fightRequest).toBeNull();
  });

  it('bolts from gunfire', () => {
    const w = new Wildlife(world, SPAWN_POS, () => 0.5);
    const a = w.get('moose');
    w.startle(a.pos);
    expect(a.mood).toBe('bolt');
  });

  it('runs away once beaten', () => {
    const a = standBeside('moose', 0.6);
    game.fightRequest = { foe: 'moose' };
    game.fightLock = true;
    game.finishFight('won', { foe: 'moose' });
    expect(a.mood).toBe('bolt');
    expect(game.fightLock).toBe(false);
  });

  it('gives you time to step out from under the eagle', () => {
    const w = new Wildlife(world, SPAWN_POS, () => 0.5);
    const you = { pos: { ...SPAWN_POS }, onFoot: true, speed: 0 };
    const seen: string[] = [];
    for (let t = 0; t < 40; t += STEP) {
      for (const e of w.update(STEP, you)) {
        seen.push(e.kind);
        if (e.kind === 'eagle-dive') you.pos = { x: SPAWN_POS.x + 3, z: SPAWN_POS.z };
      }
    }
    expect(seen).toEqual(['eagle-dive', 'dodged']);
  });
});
