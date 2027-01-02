/**
 * The moose, the bear and the birds seen from straight above, for the two
 * renderers without 3D models and for the far view. Same rule as sprites.ts:
 * forward is +X, so a plain rotate(heading) aims them.
 */
import type { Animal, AnimalKind } from '../core/wildlife';

const PPM = 40;
const SIZE_M: Record<AnimalKind, number> = { moose: 5, bear: 3.6, eagle: 3, gull: 1.8 };
/** Drawn at least this long, so a gull is still a gull from up high. */
const LEAST_PX: Record<AnimalKind, number> = { moose: 26, bear: 20, eagle: 24, gull: 13 };
const cache = new Map<AnimalKind, HTMLCanvasElement>();

type Ctx = CanvasRenderingContext2D;

function blob(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

/** Both halves of something symmetrical about the spine. */
function pair(c: Ctx, half: () => void) {
  for (const s of [1, -1]) {
    c.save();
    c.scale(1, s);
    half();
    c.restore();
  }
}

const DRAW: Record<AnimalKind, (c: Ctx) => void> = {
  moose(c) {
    pair(c, () => {
      blob(c, 0.75, 0.42, 0.3, 0.13, '#8d7a68');
      blob(c, -0.95, 0.4, 0.3, 0.13, '#8d7a68');
    });
    blob(c, -0.2, 0, 1.35, 0.55, '#3a271b');
    blob(c, 0.35, 0, 0.75, 0.5, '#4a3324');
    blob(c, 1.25, 0, 0.6, 0.25, '#3a271b');
    blob(c, 1.75, 0, 0.3, 0.18, '#6a5140');
    pair(c, () => {
      c.fillStyle = '#c9a878';
      c.strokeStyle = '#7d6242';
      c.lineWidth = 0.04;
      c.beginPath();
      c.moveTo(1.2, 0.16);
      c.lineTo(1.45, 0.55);
      for (const [x, y] of [[1.95, 0.75], [1.6, 0.9], [1.85, 1.15], [1.4, 1.15], [1.45, 1.45], [1.05, 1.25], [0.85, 1.4], [0.8, 0.95]]) c.lineTo(x, y);
      c.closePath();
      c.fill();
      c.stroke();
    });
  },
  bear(c) {
    pair(c, () => {
      blob(c, 0.6, 0.42, 0.3, 0.16, '#1a1512');
      blob(c, -0.65, 0.42, 0.3, 0.17, '#1a1512');
    });
    blob(c, -0.1, 0, 1.05, 0.55, '#221b17');
    blob(c, 0.25, 0, 0.55, 0.42, '#2d2420');
    pair(c, () => blob(c, 0.88, 0.26, 0.11, 0.11, '#120e0c'));
    blob(c, 1.05, 0, 0.34, 0.28, '#221b17');
    blob(c, 1.34, 0, 0.15, 0.12, '#a5794c');
  },
  eagle(c) {
    pair(c, () => {
      c.fillStyle = '#3b2a1e';
      c.beginPath();
      c.moveTo(0.4, 0);
      c.quadraticCurveTo(0.5, 0.7, 0.15, 1.35);
      c.lineTo(-0.15, 1.3);
      c.quadraticCurveTo(-0.15, 0.6, -0.3, 0);
      c.fill();
    });
    blob(c, 0, 0, 0.5, 0.16, '#2d2018');
    blob(c, -0.55, 0, 0.22, 0.17, '#f2eee4');
    blob(c, 0.52, 0, 0.17, 0.13, '#f7f4ec');
    blob(c, 0.69, 0, 0.07, 0.05, '#e8b030');
  },
  gull(c) {
    pair(c, () => {
      c.fillStyle = '#c3cbd1';
      c.beginPath();
      c.moveTo(0.2, 0);
      c.quadraticCurveTo(0.32, 0.4, 0.02, 0.8);
      c.quadraticCurveTo(-0.02, 0.35, -0.12, 0);
      c.fill();
      blob(c, 0.04, 0.74, 0.06, 0.08, '#2a2c2e');
    });
    blob(c, 0, 0, 0.3, 0.09, '#ffffff');
    blob(c, 0.27, 0, 0.09, 0.08, '#ffffff');
  },
};

function picture(kind: AnimalKind): HTMLCanvasElement {
  let img = cache.get(kind);
  if (!img) {
    const m = SIZE_M[kind];
    img = Object.assign(document.createElement('canvas'), { width: m * PPM, height: m * PPM });
    const c = img.getContext('2d')!;
    c.scale(PPM, PPM);
    c.translate(m / 2, m / 2);
    DRAW[kind](c);
    cache.set(kind, img);
  }
  return img;
}

/** Everything that walks, then everything that flies over it. */
export function drawAnimals(
  ctx: Ctx, animals: readonly Animal[] | undefined, to: (p: { x: number; z: number }) => { x: number; y: number }, scale: number, flying: boolean,
): void {
  for (const a of animals ?? []) {
    const bird = a.kind === 'eagle' || a.kind === 'gull';
    if (bird !== flying) continue;
    const at = to(a.pos), size = Math.max(SIZE_M[a.kind] * scale, LEAST_PX[a.kind]), up = a.height * scale * 0.6;
    ctx.save();
    // A cast silhouette, further off the higher it flies.
    ctx.shadowColor = 'rgba(12,12,16,0.4)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = (size * 0.05 + up * 0.5) * devicePixelRatio;
    ctx.shadowOffsetY = (size * 0.07 + up) * devicePixelRatio;
    ctx.translate(at.x, at.y - up);
    ctx.rotate(a.heading);
    ctx.drawImage(picture(a.kind), -size / 2, -size / 2, size, size);
    ctx.restore();
  }
}
