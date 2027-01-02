import { clamp, type Fishing } from './fishing';

function ease(n: number) {
  const x = clamp(n);
  return x * x * (3 - 2 * x);
}

// Shared weights keep the camera, hands, fish and boot sounds on one clock.
export const taps = [5.18, 5.72];
export function reminderWeight(idle: number, reduce: boolean) {
  if (reduce) return 0;
  return ease((idle - 3.65) / 1.04) * (1 - ease((idle - 9.8) / 0.96));
}

// Long swell under the trawler, faster roll on the narrow canoe.
export function swell(level: number, time: number, reduce: boolean) {
  if (reduce || level < 3) return { roll: 0, pitch: 0, lift: 0 };
  const wave = time * (level === 3 ? 1.83 : 1.21);
  return {
    roll: (level === 3 ? 0.059 : 0.043) * Math.sin(wave) + 0.013 * Math.sin(2.37 * wave),
    pitch: 0.027 * Math.cos(1.31 * wave),
    lift: (level === 3 ? 0.032 : 0.064) * Math.sin(wave - 0.8),
  };
}

// Lift against the fish, then lean forward and wind down. A run
// interrupts the stroke and loads the legs even when the reel is free.
export function retrieve(game: Fishing, reduce: boolean) {
  const fighting = game.phase === 'fight' || game.phase === 'raid';
  const effort = fighting && !reduce ? ease(game.fightTime / 0.34) : 0;
  const strain = effort * (0.35 + 0.65 * game.tension);
  const pull = -effort * game.reeling * Math.cos(game.stroke);
  const brace = strain * (1 - game.reeling);
  return {
    bend: 0.34 * strain - 0.11 * pull + 0.07 * brace,
    lean: -0.24 * pull - 0.19 * brace + 0.06 * effort,
    rotation: 0.19 * pull + 0.08 * strain * Math.sin(game.crank),
    pump: 0.22 * pull + 0.12 * brace,
  };
}

export function motion(game: Fishing, reduce: boolean, coaching: number) {
  const { age, phase } = game;
  const idle = game.idleTime;
  const look = coaching * ease((idle - 5.42) / 0.63) * (1 - ease((idle - 6.89) / 0.6));
  const point = coaching * ease((idle - 7.08) / 0.68) * (1 - ease((idle - 9.28) / 0.58));
  const tap =
    coaching * taps.reduce((n, hit) => n + Math.sin(Math.PI * clamp((idle - hit + 0.39) / 0.39)), 0);
  const dance =
    phase === 'caught' && !reduce && !game.photographed ? Math.sin(Math.PI * clamp(age / 1.48)) : 0;
  const sway = dance * Math.sin(age * 8.5);
  const bounce = dance * (0.5 - 0.5 * Math.cos(age * 12.75));
  const wriggle = reduce ? 0 : game.wriggle;
  const shake = wriggle * Math.sin(age * 24);
  const tilt = 0.115 * shake + 0.12 * sway;
  const heave = 0.085 * bounce + 0.027 * Math.abs(shake);
  return { coaching, look, point, tap, sway, bounce, wriggle, tilt, heave, ...retrieve(game, reduce) };
}
export type Motion = ReturnType<typeof motion>;
