import type { WorldModel } from '../../core/world';
import type { RenderFrame } from '../../core/renderer';
import type { Vec2 } from '../../core/geo';
import { GROUND_BASE, ROAD_ASPHALT, ROAD_KERB } from '../palette';

export const streetView = (width: number, height: number) => Math.max(width, height) <= 240;

// The intro can see 11k roofs. Paint a single simplified atlas in
// world metres, retaining live sprites and badges above it at all zooms.
function bake(world: WorldModel) {
  const { minX, minZ, maxX, maxZ } = world.bounds;
  const x0 = Math.min(minX, ...world.water.map((w) => w.minX));
  const z0 = Math.min(minZ, ...world.water.map((w) => w.minZ));
  const x1 = Math.max(maxX, ...world.water.map((w) => w.maxX));
  const z1 = Math.max(maxZ, ...world.water.map((w) => w.maxZ));
  const scale = 2048 / Math.max(1, x1 - x0, z1 - z0);
  const image = document.createElement('canvas');
  image.width = Math.ceil((x1 - x0) * scale);
  image.height = Math.ceil((z1 - z0) * scale);
  const ctx = image.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, -x0 * scale, -z0 * scale);
  const path = (ring: Vec2[]) => ring.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
  ctx.fillStyle = '#25628a';
  for (const water of world.water) {
    ctx.beginPath();
    for (const ring of water.rings) {
      path(ring);
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
  ctx.fillStyle = '#c8ac8a';
  for (const b of world.buildings) {
    ctx.beginPath();
    path(b.polygon);
    ctx.fill();
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const edge of [true, false]) {
    ctx.strokeStyle = edge ? ROAD_KERB : ROAD_ASPHALT;
    for (const r of world.roads) {
      ctx.beginPath();
      path(r.path);
      ctx.lineWidth = r.widthM + (edge ? 4 : 0);
      ctx.stroke();
    }
  }
  return { image, x0, z0, scale };
}

export function overview(world: WorldModel) {
  let atlas: ReturnType<typeof bake> | undefined;
  return (ctx: CanvasRenderingContext2D, frame: RenderFrame, w: number, h: number) => {
    const ppm = w / frame.viewWidthM;
    if (streetView(frame.viewWidthM, h / ppm)) return false;
    const { image, x0, z0, scale } = (atlas ??= bake(world));
    ctx.fillStyle = GROUND_BASE;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(
      image,
      w / 2 + (x0 - frame.camera.x) * ppm,
      h / 2 + (z0 - frame.camera.z) * ppm,
      (image.width * ppm) / scale,
      (image.height * ppm) / scale,
    );
    return true;
  };
}
