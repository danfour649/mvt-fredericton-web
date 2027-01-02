import type { RenderFrame } from '../../core/renderer';
import type { WorldModel } from '../../core/world';
import type { Planting } from './ground';
import { GRASS, paintTown, type Box } from './plan';

/** Past this the 3D street hands over to the map. */
export const streetView = (width: number, height: number) => Math.max(width, height) <= 240;

const ATLAS_PX = 2048;
/** Sharper squares for the middle distance, painted as they come into view. */
const TILE_M = 288, TILE_PX = 760, TILES_TO_M = 720, MOST_TILES = 24;

interface Picture {
  image: HTMLCanvasElement;
  box: Box;
  used: number;
}

/** The whole town zoomed out: one coarse picture, sharpened by tiles. Live
 *  sprites and badges go on top at every zoom. */
export function overview(world: WorldModel, trees: (box: Box) => Planting[] | null) {
  const { minX, minZ, maxX, maxZ } = world.bounds;
  const town: Box = {
    x0: Math.min(minX, ...world.water.map((w) => w.minX)), z0: Math.min(minZ, ...world.water.map((w) => w.minZ)),
    x1: Math.max(maxX, ...world.water.map((w) => w.maxX)), z1: Math.max(maxZ, ...world.water.map((w) => w.maxZ)),
  };
  const paint = (box: Box, scale: number, growing?: Planting[]): Picture => {
    const image = document.createElement('canvas');
    image.width = Math.ceil((box.x1 - box.x0) * scale);
    image.height = Math.ceil((box.z1 - box.z0) * scale);
    const ctx = image.getContext('2d')!;
    ctx.setTransform(scale, 0, 0, scale, -box.x0 * scale, -box.z0 * scale);
    paintTown(ctx, world, town, box, growing);
    return { image, box, used: 0 };
  };
  let atlas: Picture | undefined;
  const tiles = new Map<string, Picture>();
  let turn = 0;

  return (ctx: CanvasRenderingContext2D, frame: RenderFrame, w: number, h: number) => {
    const ppm = w / frame.viewWidthM, deep = h / ppm;
    if (streetView(frame.viewWidthM, deep)) return false;
    atlas ??= paint(town, ATLAS_PX / Math.max(1, town.x1 - town.x0, town.z1 - town.z0));
    const put = ({ image, box }: Picture) => ctx.drawImage(
      image, w / 2 + (box.x0 - frame.camera.x) * ppm, h / 2 + (box.z0 - frame.camera.z) * ppm,
      (box.x1 - box.x0) * ppm + 0.5, (box.z1 - box.z0) * ppm + 0.5,
    );
    ctx.fillStyle = GRASS;
    ctx.fillRect(0, 0, w, h);
    put(atlas);
    if (Math.max(frame.viewWidthM, deep) > TILES_TO_M * 1.4 || frame.viewWidthM > TILES_TO_M) return true;
    turn++;
    let painted = false; // one a frame, so a pinch never stalls
    const cell = (v: number) => Math.floor(v / TILE_M);
    for (let ix = cell(frame.camera.x - frame.viewWidthM / 2); ix <= cell(frame.camera.x + frame.viewWidthM / 2); ix++) {
      for (let iz = cell(frame.camera.z - deep / 2); iz <= cell(frame.camera.z + deep / 2); iz++) {
        const k = `${ix},${iz}`;
        let tile = tiles.get(k);
        if (!tile) {
          if (painted) continue;
          const x0 = ix * TILE_M, z0 = iz * TILE_M, x1 = x0 + TILE_M, z1 = z0 + TILE_M;
          // A tree just over the edge still leans into this tile.
          const growing = trees({ x0: x0 - 12, z0: z0 - 12, x1: x1 + 12, z1: z1 + 12 });
          if (!growing) return true; // the street is still loading
          painted = true;
          tiles.set(k, (tile = paint({ x0, z0, x1, z1 }, TILE_PX / TILE_M, growing)));
        }
        tile.used = turn;
        put(tile);
      }
    }
    if (tiles.size > MOST_TILES) {
      const [oldest] = [...tiles].sort((a, b) => a[1].used - b[1].used)[0];
      tiles.delete(oldest);
    }
    return true;
  };
}
