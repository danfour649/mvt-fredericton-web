import * as T from 'three';
import type { StreetLayer } from '../canvas/CanvasRenderer';
import type { RenderFrame } from '../../core/renderer';
import { colliderCandidates, pointInWater, type WorldModel, type Building } from '../../core/world';
import { SPAWN_POS } from '../../core/missions';
import type { ClutterItem, TreeSpot } from '../dressing';
import { blocksView, buildingGeometry, roofMap, SLOPE } from './blocks';
import { Actors } from './actors';
import { MiniRob } from './miniRob';
import { HeroAssets } from './heroAssets';

// Compensate the tilted view's foreshortening on Z. The ground maps to
// exactly the same pixels as core input, follow markers and Canvas roads.
export function aim(camera: T.OrthographicCamera, x: number, z: number, width: number, height: number) {
  const pitch = Math.atan(SLOPE);
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.top = (height * Math.cos(pitch)) / 2;
  camera.bottom = -camera.top;
  camera.position.set(x, 300, z + 300 * SLOPE);
  camera.lookAt(x, 0, z);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

export class ThreeStreet implements StreetLayer {
  private renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 800);
  private scene = new T.Scene();
  private actors = new Actors(this.scene);
  private miniRob = new MiniRob(this.scene);
  private heroes = new HeroAssets(this.scene);
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, map: roofMap() });
  private blocks = new Map<Building, T.Mesh>();
  private ids = new Map<Building, number>();
  private world!: WorldModel;
  private trees!: TreeSpot[];
  private clutter!: ClutterItem[][];
  private failed = false;
  init(world: WorldModel, trees: TreeSpot[], clutter: ClutterItem[][]) {
    this.world = world;
    this.trees = trees;
    this.clutter = clutter;
    world.buildings.forEach((b, i) => this.ids.set(b, i));
    const sun = new T.DirectionalLight(0xffedcc, 2.12);
    sun.position.set(-4, 8, 5);
    this.scene.add(sun, new T.HemisphereLight(0xf8fcff, 0xb2acdc, 1.74));
    void this.miniRob.load();
    void this.heroes.load();
    this.heroes.setHomes(wildlifeHomes(world));
    (window as unknown as { __mvtMiniRob?: () => unknown }).__mvtMiniRob = () => ({
      ready: this.miniRob.ready,
      failed: this.miniRob.failed,
      showing: this.miniRob.showing,
    });
    (window as unknown as { __mvtHeroAssets?: () => unknown }).__mvtHeroAssets = () => ({
      ready: this.heroes.ready,
      failed: this.heroes.failed,
      cars: this.heroes.carsShown,
      peds: this.heroes.pedsShown,
      animals: this.heroes.animalsShown,
      herd: this.heroes.animals(),
    });
    (window as unknown as { __mvtStreetInfo?: () => unknown }).__mvtStreetInfo = () => ({
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    });
  }

  render(frame: RenderFrame, w: number, h: number) {
    const width = frame.viewWidthM,
      height = (width * h) / w;
    if (this.failed || this.renderer.getContext().isContextLost()) return null;
    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1100000 / (w * h)));
      const cw = Math.round(w * dpr),
        ch = Math.round(h * dpr);
      const canvas = this.renderer.domElement;
      if (canvas.width !== cw || canvas.height !== ch) this.renderer.setSize(cw, ch, false);
      const { x, z } = frame.camera;
      aim(this.camera, x, z, width, height);
      const focus = frame.entities.find((e) => e.kind === 'player' || e.kind === 'car-driven')?.pos;
      const pad = 12;
      const near = (px: number, pz: number) =>
        Math.abs(px - x) < width / 2 + pad && Math.abs(pz - z) < height / 2 + pad;
      // Build the local neighbourhood on demand. Use the core's grid for
      // broad-phase selection, filtering out bridge rail colliders.
      const { colliderGrid, colliders } = this.world;
      for (const mesh of this.blocks.values()) mesh.visible = false;
      for (const b of colliderCandidates(
        colliderGrid,
        colliders,
        frame.camera,
        Math.max(width, height) / 2 + pad,
      )) {
        const id = this.ids.get(b);
        if (
          id === undefined ||
          b.minX > x + width / 2 + pad ||
          b.maxX < x - width / 2 - pad ||
          b.minZ > z + height / 2 + pad ||
          b.maxZ < z - height / 2 - pad
        )
          continue;
        let mesh = this.blocks.get(b);
        if (!mesh) {
          mesh = new T.Mesh(buildingGeometry(b, id, this.clutter[id]), this.material);
          mesh.position.set(b.center.x, 0, b.center.z);
          this.scene.add(mesh);
          this.blocks.set(b, mesh);
        }
        mesh.visible = true;
        // Cut away a foreground building if its projected roof would
        // swallow the controlled actor. Physics keeps the full footprint.
        mesh.scale.y = focus && blocksView(b, focus) ? 0.07 : 1;
      }
      for (const [b, mesh] of this.blocks) {
        if (mesh.visible || this.blocks.size <= 96) continue;
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.blocks.delete(b);
      }
      this.actors.start();
      for (const tree of this.trees) {
        const p = tree.pos;
        if (!near(p.x, p.z)) continue;
        if (focus && Math.hypot(p.x - focus.x, p.z - 2.5 - focus.z) < tree.r + 1.4) continue;
        this.actors.tree(tree);
      }
      const player = frame.entities.find((e) => e.kind === 'player');
      this.miniRob.sync(player, w / width, frame.timeSec);
      const hidden = this.heroes.sync(frame.entities, w / width, frame.timeSec, near);
      for (const e of frame.entities) {
        if (e.kind !== 'pickup' && near(e.pos.x, e.pos.z))
          this.actors.draw(e, frame.timeSec, w / width, this.miniRob.showing, hidden.has(e.id));
      }
      this.actors.finish();
      this.renderer.render(this.scene, this.camera);
      return canvas;
    } catch (error) {
      console.warn('Street layer failed, continuing in Canvas 2D', error);
      this.failed = true;
      return null;
    }
  }

  dispose() {
    for (const mesh of this.blocks.values()) mesh.geometry.dispose();
    this.blocks.clear();
    this.material.map?.dispose();
    this.material.dispose();
    this.actors.dispose();
    this.miniRob.dispose();
    this.heroes.dispose();
    this.renderer.dispose();
  }
}

function wildlifeHomes(world: WorldModel) {
  const park = (dx: number, dz: number) => {
    const p = { x: SPAWN_POS.x + dx, z: SPAWN_POS.z + dz };
    if (!pointInWater(world, p)) return p;
    return { x: SPAWN_POS.x + dx * 0.4, z: SPAWN_POS.z + dz * 0.4 };
  };
  let water = { x: SPAWN_POS.x + 8, z: SPAWN_POS.z - 16 };
  let best = 28;
  for (const body of world.water) {
    for (let x = body.minX; x <= body.maxX; x += 12) {
      for (let z = body.minZ; z <= body.maxZ; z += 12) {
        if (!pointInWater(world, { x, z })) continue;
        const d = Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z);
        if (d < best && d > 8) {
          best = d;
          water = { x, z };
        }
      }
    }
  }
  return {
    moose: park(12, -8),
    bear: park(-9, 7),
    water,
    eagle: { x: SPAWN_POS.x + 4, z: SPAWN_POS.z - 6 },
  };
}
