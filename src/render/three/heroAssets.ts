import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { RenderEntity } from '../../core/renderer';
import { bindMiniRob, poseMiniRob, prepareMiniRob, type MiniRobRig } from './miniRob';

// Street derivatives of the 3D game models. Loaded only from ThreeStreet.
export const HERO_URLS = {
  peugeot: '/street/peugeot.glb',
  truck: '/street/truck.glb',
  motorcycle: '/street/motorcycle.glb',
  ruby: '/street/ruby.glb',
  elder: '/street/elder.glb',
  'goth-woman': '/street/goth-woman.glb',
  'goth-man': '/street/goth-man.glb',
  crow: '/street/crow.glb',
  songbird: '/street/songbird.glb',
  dog: '/street/dog.glb',
  cat: '/street/cat.glb',
} as const;

export type HeroId = keyof typeof HERO_URLS;

const CAR_CAP = 8;
const PED_CAP = 8;

export function hashId(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function heroCarFor(e: RenderEntity): HeroId | null {
  if (e.wrecked || e.kind === 'car-cop') return null;
  if (e.kind !== 'car-parked' && e.kind !== 'car-traffic' && e.kind !== 'car-driven') return null;
  if (e.bodyType === 'pickup') return 'truck';
  const slot = hashId(e.id) % 11;
  if (slot === 0) return 'motorcycle';
  if (slot === 1 || slot === 2) return 'peugeot';
  return null;
}

export function heroPedFor(e: RenderEntity): HeroId | null {
  if (e.kind !== 'ped' || e.down) return null;
  const slot = hashId(e.id) % 7;
  if (slot === 0) return 'ruby';
  if (slot === 1) return 'goth-woman';
  if (slot === 2) return 'goth-man';
  if (slot === 3) return 'elder';
  return null;
}

// Models face +Z after the street bake. Heading 0 is +X.
export function heroYaw(heading: number) {
  return Math.PI / 2 - heading;
}

function cheap(root: T.Object3D) {
  prepareMiniRob(root);
  root.traverse((obj) => {
    if (obj.type === 'Bone' || obj.name === 'Armature' || obj.name === 'rig') {
      if (obj.scale.x > 0 && obj.scale.x < 0.05) obj.scale.setScalar(1);
    }
    const mesh = obj as T.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((material) => {
      const lambert = material as T.MeshLambertMaterial;
      // Street paint is authored dark. Unlit colour keeps the car readable
      // from the tilted top-down camera.
      if ((mesh as T.SkinnedMesh).isSkinnedMesh) return lambert;
      const basic = new T.MeshBasicMaterial({
        color: lambert.color?.clone() ?? new T.Color(0xffffff),
        map: lambert.map ?? null,
        vertexColors: !!mesh.geometry?.getAttribute('color'),
      });
      lambert.dispose();
      return basic;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  });
}

type Loaded = {
  scene: T.Object3D;
  clips: T.AnimationClip[];
};

type Actor = {
  id: HeroId;
  root: T.Object3D;
  mixer: T.AnimationMixer | null;
  walk: T.AnimationAction | null;
  idle: T.AnimationAction | null;
  ruby: MiniRobRig | null;
};

export class HeroAssets {
  readonly group = new T.Group();
  ready = false;
  failed = false;
  carsShown = 0;
  pedsShown = 0;
  animalsShown = 0;
  private models = new Map<HeroId, Loaded>();
  private carPool: Actor[] = [];
  private pedPool: Actor[] = [];
  private wildlife: Actor[] = [];
  private loading: Promise<void> | null = null;
  private disposed = false;
  private scene: T.Scene;
  private clock = 0;

  constructor(scene: T.Scene) {
    this.scene = scene;
    this.group.visible = false;
    this.scene.add(this.group);
  }

  load() {
    if (this.loading) return this.loading;
    const loader = new GLTFLoader();
    this.loading = Promise.all(
      (Object.keys(HERO_URLS) as HeroId[]).map(async (id) => {
        const gltf = await loader.loadAsync(HERO_URLS[id]);
        cheap(gltf.scene);
        this.models.set(id, { scene: gltf.scene, clips: gltf.animations });
      }),
    )
      .then(() => {
        if (this.disposed) return;
        this.ready = true;
        this.group.visible = true;
        this.spawnWildlife();
      })
      .catch((error) => {
        this.failed = true;
        console.warn('hero street assets failed to load, keeping the boxes', error);
      });
    return this.loading;
  }

  /** Returns entity ids whose box body should stay hidden. */
  sync(
    entities: RenderEntity[],
    ppm: number,
    timeSec: number,
    near: (x: number, z: number) => boolean,
  ) {
    const hidden = new Set<string>();
    this.carsShown = 0;
    this.pedsShown = 0;
    this.animalsShown = 0;
    if (!this.ready) return hidden;
    const dt = Math.min(0.05, Math.max(0, timeSec - this.clock));
    this.clock = timeSec;

    const cars = entities.filter((e) => heroCarFor(e) && near(e.pos.x, e.pos.z));
    const peds = entities.filter((e) => heroPedFor(e) && near(e.pos.x, e.pos.z));
    this.placePool(this.carPool, cars, CAR_CAP, (e) => heroCarFor(e)!, ppm, timeSec, false, hidden);
    this.placePool(this.pedPool, peds, PED_CAP, (e) => heroPedFor(e)!, ppm, timeSec, true, hidden);
    this.stepWildlife(timeSec, dt, entities);
    for (const actor of [...this.carPool, ...this.pedPool, ...this.wildlife]) {
      actor.mixer?.update(dt);
    }
    return hidden;
  }

  dispose() {
    this.disposed = true;
    this.ready = false;
    this.group.clear();
    this.scene.remove(this.group);
    this.models.clear();
    this.carPool = [];
    this.pedPool = [];
    this.wildlife = [];
  }

  private placePool(
    pool: Actor[],
    entities: RenderEntity[],
    cap: number,
    pick: (e: RenderEntity) => HeroId,
    ppm: number,
    timeSec: number,
    person: boolean,
    hidden: Set<string>,
  ) {
    const used = Math.min(cap, entities.length);
    while (pool.length < used) pool.push(this.makeActor(pick(entities[pool.length])));
    for (let i = 0; i < pool.length; i++) {
      const actor = pool[i];
      if (i >= used) {
        actor.root.visible = false;
        continue;
      }
      const e = entities[i];
      const want = pick(e);
      if (actor.id !== want) {
        this.group.remove(actor.root);
        pool[i] = this.makeActor(want);
      }
      const live = pool[i];
      const scale = person ? Math.max(1, 9 / (Math.max(ppm, 0.001) * 1.35)) : 1;
      live.root.position.set(e.pos.x, 0, e.pos.z);
      live.root.rotation.set(0, heroYaw(e.heading), 0);
      live.root.scale.setScalar(scale);
      live.root.visible = true;
      this.pose(live, e, timeSec);
      hidden.add(e.id);
      if (person) this.pedsShown++;
      else this.carsShown++;
    }
  }

  private makeActor(id: HeroId): Actor {
    const loaded = this.models.get(id);
    if (!loaded) throw new Error('hero model missing ' + id);
    const root = cloneSkinned(loaded.scene);
    root.traverse((obj) => {
      const mesh = obj as T.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const bones = mesh.skeleton.bones;
      if (bones.some((bone) => !bone)) {
        console.warn('hero clone lost bones', id);
      }
      mesh.frustumCulled = false;
    });
    this.group.add(root);
    let mixer: T.AnimationMixer | null = null;
    let walk: T.AnimationAction | null = null;
    let idle: T.AnimationAction | null = null;
    if (loaded.clips.length) {
      mixer = new T.AnimationMixer(root);
      const walkClip = loaded.clips.find((c) => c.name === 'walk');
      const idleClip = loaded.clips.find((c) => c.name === 'idle' || c.name === 'run');
      if (walkClip) {
        walk = mixer.clipAction(walkClip);
        walk.play();
      }
      if (idleClip) {
        idle = mixer.clipAction(idleClip);
        idle.play();
        idle.setEffectiveWeight(0);
      }
    }
    let ruby: MiniRobRig | null = null;
    if (id === 'ruby') {
      try {
        ruby = bindMiniRob(root);
      } catch {
        ruby = null;
      }
    }
    return { id, root, mixer, walk, idle, ruby };
  }

  private pose(actor: Actor, e: RenderEntity, timeSec: number) {
    const moving = (e.speedMps ?? 0) > 0.25;
    if (actor.ruby) poseMiniRob(actor.ruby, e.walkPhase ?? 0, e.speedMps ?? 0, timeSec);
    if (actor.walk) {
      actor.walk.setEffectiveWeight(moving || actor.id === 'crow' || actor.id === 'songbird' ? 1 : 0.15);
      actor.walk.timeScale = moving ? 1 : 0.35;
    }
    if (actor.idle) actor.idle.setEffectiveWeight(moving ? 0 : 1);
  }

  private spawnWildlife() {
    const spots: { id: HeroId; x: number; z: number; fly: boolean }[] = [
      { id: 'crow', x: 8, z: -6, fly: true },
      { id: 'songbird', x: -10, z: 4, fly: false },
      { id: 'dog', x: 6, z: 9, fly: false },
      { id: 'cat', x: -7, z: -8, fly: false },
    ];
    for (const spot of spots) {
      if (!this.models.has(spot.id)) continue;
      const actor = this.makeActor(spot.id);
      actor.root.userData.home = spot;
      this.wildlife.push(actor);
    }
  }

  private stepWildlife(timeSec: number, _dt: number, entities: RenderEntity[]) {
    const focus = entities.find((e) => e.kind === 'player' || e.kind === 'car-driven')?.pos ?? { x: 0, z: 0 };
    for (const actor of this.wildlife) {
      const home = actor.root.userData.home as { x: number; z: number; fly: boolean };
      const t = timeSec * (home.fly ? 0.35 : 0.22);
      const radius = home.fly ? 11 : 5.5;
      const x = focus.x + home.x + Math.cos(t + home.x) * radius;
      const z = focus.z + home.z + Math.sin(t * 0.85 + home.z) * radius;
      const y = home.fly ? 6.5 + Math.sin(timeSec * 1.7) * 0.6 : 0;
      const heading = Math.atan2(Math.cos(t * 0.85), -Math.sin(t));
      actor.root.position.set(x, y, z);
      actor.root.rotation.set(0, heroYaw(heading), 0);
      actor.root.scale.setScalar(home.fly ? 2.4 : 1.8);
      actor.root.visible = true;
      if (actor.walk) {
        actor.walk.setEffectiveWeight(1);
        actor.walk.timeScale = home.fly ? 1.8 : 1;
      }
      this.animalsShown++;
    }
  }
}
