import * as T from 'three';

// Remember only the edition last shown, independently for each prop. In
// restricted WebViews the in-memory value still prevents repeats in play.
export function editionPicker(key: string, random = Math.random) {
  let last = -1;
  return () => {
    if (last === -1) {
      try {
        const value = localStorage.getItem(key);
        if (value && /^[012]$/.test(value)) last = Number(value);
      } catch {
        /* Storage can be disabled in the in-app browser. */
      }
    }
    last = last < 0 ? Math.floor(random() * 3) : (last + 1 + Math.floor(random() * 2)) % 3;
    try {
      localStorage.setItem(key, String(last));
    } catch {
      /* Keep playing with the in-memory edition. */
    }
    return last;
  };
}

const navy = '#102e52',
  red = '#bd1a26',
  gold = '#bf923e',
  paper = '#fff9e7';
type Ink = CanvasRenderingContext2D;

function lettering(
  c: Ink,
  text: string,
  font: string,
  color: string,
  y: number,
  width: number,
  outline = 0,
) {
  c.font = font;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  if (outline) {
    c.strokeStyle = paper;
    c.lineWidth = outline;
    c.strokeText(text, 0, y, width);
  }
  c.fillStyle = color;
  c.fillText(text, 0, y, width);
}

function oval(c: Ink, color: string, x: number, y: number, w: number, h: number) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fill();
}

// Two faces on a continuous wrap. Put the name above the grip.
function alpine(c: Ink, edition: number) {
  const vertical = edition === 2;
  const sky = c.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, ['#f6e4b5', '#86c4df', '#78b8e8'][edition]);
  sky.addColorStop(0.42, paper);
  sky.addColorStop(1, edition === 0 ? '#f8d792' : '#b2d6e6');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 512);
  for (const y of [0, 483]) {
    c.fillStyle = edition === 0 ? red : navy;
    c.fillRect(0, y, 1024, 29);
    c.fillStyle = gold;
    c.fillRect(0, y === 0 ? 32 : 475, 1024, 5);
  }
  for (const x of [0, 512, 1024]) {
    c.save();
    c.translate(x, 0);
    // Two-colour mountain woodcut.
    c.translate(0, vertical ? 243 : 0);
    c.fillStyle = navy;
    c.fill(new Path2D('M-208 144 L-118 84 -90 98 -42 53 -15 76 20 43 69 95 91 76 210 144Z'));
    c.fillStyle = '#fff';
    c.fill(
      new Path2D(
        'M-105 119 L-42 59 -62 90 -42 84 -47 97 -19 81 -4 90 20 49 50 99 22 78 10 94 16 69 -30 118 -28 96Z',
      ),
    );
    c.translate(0, vertical ? -243 : 0);
    if (vertical) {
      // Turn the vertical wordmark toward the open side of Rob's grip.
      c.translate(109, 0);
      lettering(c, 'MOOSEHEAD', 'bold 21px sans-serif', navy, 67, 153);
      lettering(c, '1937', 'bold 23px sans-serif', navy, 454, 110);
      c.translate(0, 253);
      c.rotate(Math.PI / 2);
      lettering(c, 'ALPINE', '900 132px sans-serif', red, 44, 344, 14);
      lettering(c, 'L A G E R', 'bold 28px sans-serif', navy, 84, 236);
    } else {
      if (edition === 0) {
        c.fillStyle = red;
        c.fillRect(-214, 141, 428, 95);
        lettering(c, 'Alpine', 'bold italic 111px Georgia, serif', paper, 222, 306);
      } else {
        lettering(c, 'ALPINE', 'bold 98px Georgia, serif', red, 219, 324, 10);
      }
      lettering(c, 'L A G E R', 'bold 32px serif', navy, 269, 208);
      oval(c, gold, 0, 344, 58, 58);
      oval(c, paper, 0, 344, 52, 52);
      oval(c, navy, 0, 344, 46, 46);
      lettering(c, '1937', 'bold 30px serif', paper, 355, 74);
      lettering(c, 'SAINT JOHN · N.B.', 'bold 22px serif', navy, 445, 295);
    }
    c.restore();
  }
  const sheen = c.createLinearGradient(0, 0, 512, 0);
  for (const [u, alpha] of [
    [0, 0.38],
    [0.31, 0],
    [0.64, 0],
    [1, 0.38],
  ])
    sheen.addColorStop(u, 'rgba(8,24,38,' + alpha + ')');
  c.fillStyle = sheen;
  c.fillRect(0, 0, 512, 512);
  c.translate(512, 0);
  c.fillRect(0, 0, 512, 512);
}

// A sailor portrait in a rope roundel and contrasting lid/diagonal bands.
function players(c: Ink, edition: number) {
  const base = [paper, '#fcfcfa', navy][edition];
  const ink = edition === 2 ? paper : navy;
  c.translate(192, 0);
  c.fillStyle = base;
  c.fillRect(-192, 0, 384, 512);
  c.fillStyle = ['#ddc483', '#b7d9ed', '#356690'][edition];
  c.fillRect(-192, 0, 384, 95);
  for (const y of [8, 91, 99, 484, 497]) {
    c.fillStyle = y === 99 ? ink : gold;
    c.fillRect(-192, y, 384, 5);
  }
  for (const [r, color] of [
    [60, gold],
    [55, paper],
    [50, navy],
    [44, '#acd1dc'],
  ] as const)
    oval(c, color, 0, 78, r, r);
  c.fillStyle = navy;
  c.fill(new Path2D('M-37 101 Q0 70 37 101 Q0 139 -37 101'));
  oval(c, navy, 0, 80, 23, 27);
  oval(c, '#f9d2a6', 0, 73, 18, 17);
  oval(c, navy, 0, 58, 31, 13);
  oval(c, navy, 0, 65, 22, 6);
  oval(c, paper, 0, 55, 24, 5);
  for (const x of [-7, 7]) {
    oval(c, navy, x, 74, 3, 2);
    oval(c, navy, x, 87, 9, 5);
  }
  lettering(
    c,
    'Player’s',
    edition === 1 ? 'italic 100px serif' : 'bold 99px Georgia, serif',
    ink,
    211,
    353,
  );
  lettering(
    c,
    ['N A V Y   C U T', 'Extra Light', 'F I L T E R'][edition],
    'italic bold 36px serif',
    ink,
    261,
    289,
  );
  c.translate(-192, 294);
  c.rotate(edition === 0 ? 0.16 : Math.PI / 4);
  for (const [y, h, color] of [
    [0, 7, gold],
    [11, 32, '#46a4cb'],
    [47, 9, paper],
    [58, 41, ink],
    [105, 6, gold],
  ] as const) {
    c.fillStyle = color;
    c.fillRect(-260, y, 740, h);
  }
}

export function packaging(beer: boolean) {
  const pick = editionPicker('riverquest.edition.' + (beer ? 'can' : 'pack'));
  const material = new T.MeshBasicMaterial();
  // Repaint just once per break. Keep a single GPU texture per prop.
  function change() {
    const edition = pick();
    if (!material.map) {
      const canvas = document.createElement('canvas');
      canvas.width = beer ? 1024 : 384;
      canvas.height = 512;
      material.map = new T.CanvasTexture(canvas);
      material.map.colorSpace = T.SRGBColorSpace;
      material.needsUpdate = true;
    }
    const ctx = (material.map.image as HTMLCanvasElement).getContext('2d')!;
    ctx.save();
    if (beer) alpine(ctx, edition);
    else players(ctx, edition);
    ctx.restore();
    material.map.needsUpdate = true;
  }
  return { material, change };
}
