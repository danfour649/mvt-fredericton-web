import { Fishing, lastLevel } from './fishing';

// A portable catch card, never a saved game. The fragment stays on the device.
export function snapshot(g: Fishing, date: string) {
  const stamps = Number(g.souvenirs.has('Alpine')) + 2 * Number(g.souvenirs.has('Player’s'));
  return (
    '#catch=' +
    [
      date,
      g.level,
      g.weight.toFixed(2),
      g.castLength.toFixed(1),
      g.fightTime.toFixed(1),
      g.catches,
      g.score,
      g.points,
      g.highScore,
      Number(g.defended),
      Number(g.accuracy < 0.08),
      stamps,
    ].join(',')
  );
}
export function readSnapshot(hash: string) {
  if (!hash.startsWith('#catch=') || hash.length > 160) return;
  const [date, ...values] = hash.slice(7).split(',');
  if (
    !/^20\d\d-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    return;
  if (values.length !== 11 || !values.every((x) => /^\d{1,9}(\.\d{1,3})?$/.test(x))) return;
  const [
    level,
    weight,
    castLength,
    fightTime,
    catches,
    score,
    points,
    highScore,
    defended,
    perfect,
    stamps,
  ] = values.map(Number);
  if (
    ![level, catches, score, points, highScore, defended, perfect, stamps].every(Number.isInteger) ||
    level > lastLevel ||
    !catches ||
    !weight ||
    weight > 1000 ||
    castLength > 200 ||
    fightTime > 9999 ||
    score > highScore ||
    points > score ||
    defended > 1 ||
    perfect > 1 ||
    stamps > 3
  )
    return;
  const game = new Fishing();
  Object.assign(game, {
    phase: 'caught',
    photographed: true,
    level,
    completed: level === lastLevel,
    weight,
    castLength,
    fightTime,
    catches,
    score,
    points,
    highScore,
    defended: !!defended,
    power: perfect ? game.risePower : 0,
  });
  if (stamps & 1) game.souvenirs.add('Alpine');
  if (stamps & 2) game.souvenirs.add('Player’s');
  return { game, date };
}
