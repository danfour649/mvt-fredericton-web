import * as T from 'three';
import type { StreetLayer } from '../canvas/CanvasRenderer';
import type { Vec2 } from '../../core/geo';
import type { RenderEntity, RenderFrame } from '../../core/renderer';
import { colliderCandidates, type Building, type WorldModel } from '../../core/world';
import type { ClutterItem, TreeSpot } from '../dressing';
import { Animals } from './animals';
import { Backdrop } from './backdrop';
import { blocksView, buildingGeometry } from './blocks';
import { Crowd, personScale } from './crowd';
import { Decals } from './decals';
import { Fleet } from './fleet';
import { CHUNK_M, Ground, type Planting } from './ground';
import type { Box } from './plan';
import { Lamps } from './lamps';
import { Daylight, opaqueRenderer, skyReflection, tone } from './light';
import { Quality } from './quality';
import { loadSurfaces, openWalls, setSurfaceTime, surfaceMaterial } from './surfaces';
import { Trees } from './trees';
import { aim, SLOPE } from './view';

/** Things this far outside the view can still lean or cast shade into it. */
const PAD_M = 13;
const KEEP_BLOCKS = 128;

/** How much of a tree to draw so that it never hides what matters. */
function treeFade(t: Planting, keep: Vec2[]) {
  const tall = t.size * (t.kind === 'spruce' ? 3.4 : 2.7) * SLOPE;
  let fade = 1;
  for (const p of keep) {
    const dx = Math.abs(t.x - p.x) / (t.size + 1), dz = t.z - p.z;
    if (dx > 1.3 || dz < -1 || dz > tall + 1.5) continue;
    fade = Math.min(fade, T.MathUtils.lerp(0.22, 1, T.MathUtils.smoothstep(dx, 0.75, 1.3)));
  }
  return fade;
}

/** One frame of the same street through somebody else's lens. */
export interface Shot {
  camera: T.Camera;
  /** What the camera is about, and how far around it to build the town. */
  at: Vec2;
  reachM: number;
  width: number;
  height: number;
  timeSec: number;
  /** Cars and passers-by. */
  entities: RenderEntity[];
  /** False for a tree that would stand in the way. */
  clear: (t: Planting) => boolean;
}

/** The close-up street: everything from the grass to the gulls. */
export class ThreeStreet implements StreetLayer {
  /** Resolves once it can draw. False means it never will. */
  readonly loaded: Promise<boolean>;
  /** A close-up adds its own cast here, and takes them out again. */
  readonly scene = new T.Scene();
  private renderer = opaqueRenderer();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 800);
  private settle!: (ready: boolean) => void;
  private backdrop: Backdrop | null = null;
  private quality = new Quality();
  private light = new Daylight(this.scene, this.quality.shadowSize);
  private sky = skyReflection(this.renderer);
  private fleet = new Fleet(this.scene, this.sky.texture);
  private crowd = new Crowd(this.scene);
  private animals = new Animals(this.scene);
  private trees = new Trees(this.scene);
  private lamps = new Lamps(this.scene);
  private decals = new Decals(this.scene);
  private ground: Ground | null = null;
  private walls: T.Material | null = null;
  private blocks = new Map<Building, T.Mesh>();
  /** How far open the walls in front of the player are, 0..1. */
  private open = 0;
  private ids = new Map<Building, number>();
  private world!: WorldModel;
  private clutter!: ClutterItem[][];
  private failed = false;
  private last = 0;

  constructor() {
    this.loaded = new Promise((done) => (this.settle = done));
  }

  get canvas() {
    return this.renderer.domElement;
  }

  init(world: WorldModel, trees: TreeSpot[], clutter: ClutterItem[][]) {
    this.world = world;
    this.clutter = clutter;
    world.buildings.forEach((b, i) => this.ids.set(b, i));
    tone(this.renderer);
    void this.load(trees);
    (window as unknown as { __mvtStreetInfo?: () => unknown }).__mvtStreetInfo = () => ({
      ready: this.ready,
      failed: this.failed,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixels: [this.renderer.domElement.width, this.renderer.domElement.height],
      cars: this.fleet.shown,
      people: this.crowd.shown,
      animals: this.animals.shown,
    });
  }

  private get ready() {
    return !!this.ground && this.fleet.ready && this.crowd.ready;
  }

  /** Until this is done, and for good if it fails, Canvas 2D draws instead. */
  private async load(trees: TreeSpot[]) {
    try {
      const surfaces = loadSurfaces();
      await Promise.all([surfaces, this.fleet.load(), this.crowd.load()]);
      this.walls = surfaceMaterial(await surfaces, false);
      this.ground = new Ground(this.scene, this.world, trees, surfaceMaterial(await surfaces, true));
    } catch (error) {
      console.warn('Street models failed to load, staying on Canvas 2D', error);
      this.failed = true;
    }
    this.settle(!this.failed);
  }

  render(frame: RenderFrame, w: number, h: number) {
    if (this.failed || !this.ready || this.renderer.getContext().isContextLost()) return null;
    try {
      this.draw(frame, w, h);
      return this.renderer.domElement;
    } catch (error) {
      console.warn('Street layer failed, continuing in Canvas 2D', error);
      this.failed = true;
      return null;
    }
  }

  private draw(frame: RenderFrame, w: number, h: number) {
    const { timeSec } = frame, { x, z } = frame.camera;
    const width = frame.viewWidthM, height = (width * h) / w, ppm = w / width;
    const dt = T.MathUtils.clamp(timeSec - this.last, 0, 0.1);
    this.last = timeSec;
    this.backdrop?.hide();
    this.resize(w, h);
    aim(this.camera, x, z, width, height);
    this.light.cover(x, z, width + PAD_M, height + PAD_M);
    setSurfaceTime(timeSec);

    const focus = frame.entities.find((e) => e.kind === 'player' || e.kind === 'car-driven')?.pos;
    const near = (px: number, pz: number) =>
      Math.abs(px - x) < width / 2 + PAD_M && Math.abs(pz - z) < height / 2 + PAD_M;

    const keep = (frame.animals ?? []).filter((a) => a.height === 0).map((a) => a.pos);
    if (focus) keep.push(focus);
    this.trees.start(timeSec);
    this.lamps.start();
    this.ground!.show(x, z, width + PAD_M, height + PAD_M, (sheet) => {
      for (const t of sheet.trees) if (near(t.x, t.z)) this.trees.put(t, treeFade(t, keep));
      for (const l of sheet.lamps) if (near(l.x, l.z)) this.lamps.put(l);
    });
    this.trees.finish();
    this.lamps.finish();
    const hidden = this.raise(x, z, width, height, focus);
    this.open = T.MathUtils.clamp(this.open + (hidden ? dt * 4 : -dt * 4), 0, 1);
    if (focus) openWalls(focus.x, focus.z, this.open * (2 - this.open) * (frame.playerInCar ? 8.5 : 5.5));

    this.decals.sync(frame, near, personScale(1.3, ppm));
    this.fleet.start();
    const people = [];
    for (const e of frame.entities) {
      if (e.kind === 'pickup' || !near(e.pos.x, e.pos.z)) continue;
      if (e.kind === 'ped' || e.kind === 'player') people.push(e);
      else this.fleet.draw(e, timeSec);
    }
    this.fleet.finish();
    this.crowd.sync(people, focus ?? frame.camera, timeSec, ppm);
    if (frame.animals) {
      if (!this.animals.ready) void this.animals.load(frame.animals);
      this.animals.sync(frame.animals, near, timeSec);
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** The trees in a stretch of town, for the map to draw. Null until the street has loaded. */
  treesIn({ x0, z0, x1, z1 }: Box): Planting[] | null {
    if (!this.ground) return null;
    const out: Planting[] = [];
    for (let ix = Math.floor(x0 / CHUNK_M); ix < x1 / CHUNK_M; ix++) {
      for (let iz = Math.floor(z0 / CHUNK_M); iz < z1 / CHUNK_M; iz++) out.push(...this.ground.growing(ix, iz));
    }
    return out;
  }

  /** Draw the same street from ground level. Ends with the next render(). */
  film({ camera, at, reachM, width, height, timeSec, entities, clear }: Shot) {
    this.backdrop ??= new Backdrop(this.scene);
    this.backdrop.show(at);
    this.resize(width, height);
    this.light.cover(at.x, at.z, 24, 24, 7);
    setSurfaceTime(timeSec);
    openWalls(at.x, at.z, 0);
    // Only what the lens takes in, and what throws a shadow near the middle.
    const sight = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const body = new T.Sphere();
    const near = (x: number, z: number, r = 3) => {
      const d = Math.hypot(x - at.x, z - at.z);
      return d < 12 || (d < reachM && sight.intersectsSphere(body.set(body.center.set(x, 2, z), r)));
    };
    this.trees.start(timeSec);
    this.lamps.start();
    this.ground!.show(at.x, at.z, reachM * 2, reachM * 2, (sheet) => {
      for (const t of sheet.trees) if (near(t.x, t.z, t.size * 2 + 4) && clear(t)) this.trees.put(t);
      for (const l of sheet.lamps) if (near(l.x, l.z)) this.lamps.put(l);
    });
    this.trees.finish();
    this.lamps.finish();
    this.raise(at.x, at.z, reachM * 2, reachM * 2, undefined);
    this.fleet.start();
    for (const e of entities) if (e.kind.startsWith('car') && near(e.pos.x, e.pos.z)) this.fleet.draw(e, timeSec);
    this.fleet.finish();
    this.crowd.sync(entities.filter((e) => e.kind === 'ped' && near(e.pos.x, e.pos.z)), at, timeSec);
    this.decals.sync({ entities, scorches: [], timeSec }, near, 1);
    this.animals.sync([], near, timeSec);
    this.renderer.render(this.scene, camera);
  }

  private resize(w: number, h: number) {
    if (this.quality.tick(performance.now())) this.light.resize(this.quality.shadowSize);
    const ratio = this.quality.ratio(w, h, window.devicePixelRatio);
    const cw = Math.round(w * ratio), ch = Math.round(h * ratio), canvas = this.renderer.domElement;
    if (canvas.width !== cw || canvas.height !== ch) this.renderer.setSize(cw, ch, false);
  }

  /** Put up the neighbourhood. True when some of it stands in front of the
   *  player. */
  private raise(x: number, z: number, width: number, height: number, focus: Vec2 | undefined) {
    const { colliderGrid, colliders } = this.world;
    let hidden = false;
    for (const mesh of this.blocks.values()) mesh.visible = false;
    for (const b of colliderCandidates(colliderGrid, colliders, { x, z }, Math.max(width, height) / 2 + PAD_M)) {
      const id = this.ids.get(b); // the grid also holds bridge rails
      if (id === undefined || b.minX > x + width / 2 + PAD_M || b.maxX < x - width / 2 - PAD_M
        || b.minZ > z + height / 2 + PAD_M || b.maxZ < z - height / 2 - PAD_M) continue;
      if (focus && blocksView(b, focus)) hidden = true;
      let mesh = this.blocks.get(b);
      if (!mesh) {
        mesh = new T.Mesh(buildingGeometry(b, id, this.clutter[id]), this.walls!);
        mesh.position.set(b.center.x, 0, b.center.z);
        mesh.castShadow = mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.blocks.set(b, mesh);
      }
      mesh.visible = true;
    }
    for (const [b, mesh] of this.blocks) {
      if (this.blocks.size <= KEEP_BLOCKS) break;
      if (mesh.visible) continue;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      this.blocks.delete(b);
    }
    return hidden;
  }

  dispose() {
    for (const mesh of this.blocks.values()) mesh.geometry.dispose();
    this.blocks.clear();
    this.walls?.dispose();
    this.ground?.dispose();
    for (const part of [this.fleet, this.crowd, this.animals, this.trees, this.lamps, this.decals]) part.dispose();
    this.backdrop?.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }
}
