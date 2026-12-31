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
  return { coaching, look, point, tap, sway, bounce, wriggle, tilt, heave };
}
export type Motion = ReturnType<typeof motion>;
