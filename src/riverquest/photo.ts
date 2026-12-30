import { lastLevel, type Fishing } from './fishing';

export function postcard(image: HTMLCanvasElement, game: Fishing, date: string) {
  const ctx = image.getContext('2d')!;
  const shade = ctx.createLinearGradient(0, 0, 0, image.height);
  shade.addColorStop(0, '#051928cc');
  shade.addColorStop(0.25, '#05192800');
  shade.addColorStop(0.56, '#05192800');
  shade.addColorStop(0.77, '#051928dd');
  shade.addColorStop(1, '#051928');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, image.width, image.height);
  const gold = '#ffd23f',
    white = '#fffaf0';
  function label(
    text: string,
    x: number,
    y: number,
    font: string,
    color = white,
    align: CanvasTextAlign = 'left',
  ) {
    ctx.textAlign = align;
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, 960);
  }
  const title = 'italic 800 70px "Barlow Condensed",sans-serif';
  const small = '600 30px Barlow,sans-serif';
  label('RIVER', 48, 91, title);
  label('QUEST', 62 + ctx.measureText('RIVER').width, 91, title, gold);
  label('LEVEL 0' + (game.level + 1), 1028, 86, small, gold, 'right');
  label('HIGH SCORE  ' + game.highScore, 1028, 132, small, white, 'right');
  label(game.stage.style.toUpperCase() + '   /   ' + game.stage.gear.toUpperCase(), 52, 142, small);
  label('THIS CATCH  +' + game.points + ' pts', 1028, 178, small, gold, 'right');
  const stamps = [...game.souvenirs];
  if (stamps.length) label(stamps.join('   ·   ') + '   /   19+', 52, 186, small, gold);
  ctx.shadowColor = '#071729aa';
  ctx.shadowBlur = 15;
  const action = game.defended
    ? game.predator + ' evaded'
    : game.accuracy < 0.08
      ? 'Perfect cast'
      : 'Dock fishing';
  label(
    game.castLength.toFixed(1) +
      ' m cast    /    ' +
      game.fightTime.toFixed(1) +
      ' s fight    /    ' +
      action,
    540,
    922,
    small,
    white,
    'center',
  );
  label(game.stage.place.toUpperCase() + '  ·  NB', 540, 965, small, gold, 'center');
  label(
    game.stage.species.toUpperCase(),
    540,
    1066,
    'italic 800 116px "Barlow Condensed",sans-serif',
    white,
    'center',
  );
  ctx.shadowBlur = 0;
  const metrics = [
    ['WEIGHT', game.weight.toFixed(2) + ' kg'],
    ['FISH CAUGHT', String(game.catches)],
    ['TOTAL SCORE', game.score + ' pts'],
  ];
  metrics.forEach(([caption, value], i) => {
    const x = 200 + i * 340;
    label(caption, x, 1145, small, gold, 'center');
    label(value, x, 1217, '700 66px "Barlow Condensed",sans-serif', white, 'center');
  });
  ctx.fillStyle = '#fff5';
  ctx.fillRect(52, 1260, 976, 2);
  label('mvtfredericton.ca/riverquest', 52, 1315, small);
  label(date, 1028, 1315, small, white, 'right');
  if (game.completed && game.level === lastLevel) {
    ctx.fillStyle = gold;
    ctx.fillRect(342, 797, 396, 61);
    label('★  MASTER ANGLER  ★', 540, 839, small, '#102330', 'center');
  }
  return image;
}
