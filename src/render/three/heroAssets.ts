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
  moose: '/street/moose.glb',
  bear: '/street/bear.glb',
  eagle: '/street/eagle.glb',
  gull: '/street/gull.glb',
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
  if (e.id === 'demo-hero') return 'peugeot';
  const slot = hashId(e.id) % 8;
  if (slot === 0) return 'motorcycle';
  if (slot === 1) return 'peugeot';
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
      // Keep Lambert so the tilted street camera lights the sides the
      // same way it lights the box cars.
      if (lambert.color && lambert.color.getHex() < 0x202020) return lambert;
      lambert.color?.multiplyScalar(1.15);
      return lambert;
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
  private carPool = new Map<string, Actor>();
  private pedPool = new Map<string, Actor>();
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
    for (const actor of [...this.carPool.values(), ...this.pedPool.values(), ...this.wildlife]) {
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
    this.carPool.clear();
    this.pedPool.clear();
    this.wildlife = [];
  }

  private placePool(
    pool: Map<string, Actor>,
    entities: RenderEntity[],
    cap: number,
    pick: (e: RenderEntity) => HeroId,
    ppm: number,
    timeSec: number,
    person: boolean,
    hidden: Set<string>,
  ) {
    const chosen = entities.slice(0, cap);
    const keep = new Set(chosen.map((e) => e.id));
    for (const [id, actor] of pool) {
      if (keep.has(id)) continue;
      actor.root.visible = false;
    }
    for (const e of chosen) {
      const want = pick(e);
      let live = pool.get(e.id);
      if (!live || live.id !== want) {
        if (live) this.group.remove(live.root);
        live = this.makeActor(want);
        if (!person) tintCar(live.root, e.color);
        pool.set(e.id, live);
      }
      const scale = person ? Math.max(1.15, 11 / (Math.max(ppm, 0.001) * 1.35)) : 1.15;
      live.root.position.set(e.pos.x, 0, e.pos.z);
      const yaw = heroYaw(e.heading);
      const prev = (live.root.userData.yaw as number | undefined) ?? yaw;
      live.root.userData.yaw = turnToward(prev, yaw, 0.35);
      live.root.rotation.set(0, live.root.userData.yaw as number, 0);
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
      const walkClip = loaded.clips.find((c) => c.name === 'walk' || c.name === 'Take 001') ?? loaded.clips[0];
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
      actor.walk.setEffectiveWeight(moving || actor.id === 'moose' || actor.id === 'bear' ? 1 : 0.15);
      actor.walk.timeScale = moving ? 1 : 0.35;
    }
    if (actor.idle) actor.idle.setEffectiveWeight(moving ? 0 : 1);
  }

  /** Fixed homes. Wildlife keeps to these and does not follow the player. */
  setHomes(homes: { moose: { x: number; z: number }; bear: { x: number; z: number }; water: { x: number; z: number }; eagle: { x: number; z: number } }) {
    this.homes = homes;
    if (this.ready) this.spawnWildlife();
  }

  animals(): { id: HeroId; x: number; z: number; stun: number }[] {
    return this.wildlife
      .filter((a) => a.id === 'moose' || a.id === 'bear')
      .map((a) => ({ id: a.id, x: a.root.position.x, z: a.root.position.z, stun: (a.root.userData.stun as number) || 0 }));
  }

  private homes: { moose: { x: number; z: number }; bear: { x: number; z: number }; water: { x: number; z: number }; eagle: { x: number; z: number } } | null = null;
  private swoopCool = 8;

  private spawnWildlife() {
    if (!this.homes || this.wildlife.length) return;
    const add = (id: HeroId, home: { x: number; z: number }, scale: number, fly: boolean) => {
      if (!this.models.has(id)) return;
      const actor = this.makeActor(id);
      actor.root.userData.home = home;
      actor.root.userData.scale = scale;
      actor.root.userData.fly = fly;
      actor.root.userData.stun = 0;
      this.wildlife.push(actor);
    };
    add('moose', this.homes.moose, 3.1, false);
    add('bear', this.homes.bear, 2.4, false);
    add('eagle', this.homes.eagle, 2.3, true);
    for (let i = 0; i < 5; i++) add('gull', this.homes.water, 1.25, true);
  }

  private stepWildlife(timeSec: number, dt: number, entities: RenderEntity[]) {
    if (!this.homes) return;
    if (!this.wildlife.length) this.spawnWildlife();
    const player = entities.find((e) => e.kind === 'player');
    const car = entities.find((e) => e.kind === 'car-driven');
    const focus = player?.pos ?? car?.pos;
    const onFoot = !!player && !car;
    this.swoopCool = Math.max(0, this.swoopCool - dt);
    let gullIndex = 0;
    for (const actor of this.wildlife) {
      const home = actor.root.userData.home as { x: number; z: number };
      const fly = !!actor.root.userData.fly;
      const data = actor.root.userData;
      data.stun = Math.max(0, ((data.stun as number) || 0) - dt);
      data.cool = Math.max(0, ((data.cool as number) || 0) - dt);
      data.chaseT = (data.chaseT as number) || 0;
      data.mode = (data.mode as string) || 'wander';
      const stunned = (data.stun as number) > 0;
      let x = Number.isFinite(actor.root.position.x) && actor.root.visible ? actor.root.position.x : home.x;
      let z = Number.isFinite(actor.root.position.z) && (actor.root.position.x !== 0 || actor.root.position.z !== 0) ? actor.root.position.z : home.z;
      if (!actor.root.userData.placed) {
        x = home.x;
        z = home.z;
        actor.root.userData.placed = true;
      }
      let heading = (data.heading as number) ?? 0;
      const beast = actor.id === 'moose' || actor.id === 'bear';
      const distPlayer = player ? Math.hypot(player.pos.x - x, player.pos.z - z) : 99;
      const distHome = Math.hypot(x - home.x, z - home.z);
      if (beast && !stunned && onFoot && player && data.mode === 'wander' && (data.cool as number) === 0 && distPlayer < 7.5) {
        data.mode = 'chase';
        data.chaseT = 0;
      }
      if (beast && onFoot && player && !stunned && (data.cool as number) === 0 && distPlayer < 3.2) {
        data.mode = 'return';
        data.cool = 8;
        streetGame()?.beginWildlifeFight(actor.id);
      } else if (beast && data.mode === 'chase' && player && !stunned) {
        data.chaseT = (data.chaseT as number) + dt;
        const dx = player.pos.x - x;
        const dz = player.pos.z - z;
        const d = Math.hypot(dx, dz) || 1;
        x += (dx / d) * (actor.id === 'moose' ? 6.4 : 5.8) * dt;
        z += (dz / d) * (actor.id === 'moose' ? 6.4 : 5.8) * dt;
        heading = Math.atan2(dz, dx);
        if (d < 2.05) {
          data.mode = 'return';
          data.cool = 8;
          streetGame()?.beginWildlifeFight(actor.id);
        } else if ((data.chaseT as number) > 4.5 || distHome > 14 || !onFoot) {
          data.mode = 'return';
          data.cool = 6;
        }
      } else if (beast && data.mode === 'return' && !stunned) {
        const dx = home.x - x;
        const dz = home.z - z;
        const d = Math.hypot(dx, dz);
        if (d < 0.6) data.mode = 'wander';
        else {
          x += (dx / d) * 2.4 * dt;
          z += (dz / d) * 2.4 * dt;
          heading = Math.atan2(dz, dx);
        }
      } else if (!stunned) {
        const t = timeSec * (fly ? 0.35 : 0.16) + (actor.id === 'gull' ? gullIndex * 0.7 : 0);
        const radius = actor.id === 'gull' ? 5 + gullIndex * 0.8 : fly ? 7 : 5;
        const scatter =
          actor.id === 'gull' && focus && Math.hypot(focus.x - home.x, focus.z - home.z) < 8 ? 1.7 : 1;
        const nx = home.x + Math.cos(t + gullIndex) * radius * scatter;
        const nz = home.z + Math.sin(t * 0.9 + gullIndex) * radius * 0.65 * scatter;
        heading = Math.atan2(nz - z, nx - x);
        x = nx;
        z = nz;
      }
      if (car && beast && !stunned) {
        const d = Math.hypot(car.pos.x - x, car.pos.z - z);
        if (d < 2.6 && (car.speedMps ?? 0) > 3) {
          data.stun = 3.5;
          data.mode = 'return';
          streetGame()?.wildlifeCarHit(16);
        }
      }
      const y = fly ? (actor.id === 'eagle' ? 4.4 : 2.5) + Math.sin(timeSec * 1.6 + gullIndex) * 0.25 : 0;
      if (actor.id === 'gull') flapGull(actor.root, timeSec, gullIndex);
      if (actor.id === 'eagle' && player && this.swoopCool === 0 && Math.hypot(player.pos.x - x, player.pos.z - z) < 14) {
        this.swoopCool = 16;
        streetGame()?.eagleSwoop();
      }
      const yaw = turnToward((data.yaw as number) ?? heroYaw(heading), heroYaw(heading), dt * 6);
      data.yaw = yaw;
      data.heading = heading;
      actor.root.position.set(x, y, z);
      actor.root.rotation.set(0, yaw, 0);
      actor.root.scale.setScalar(actor.root.userData.scale as number);
      actor.root.visible = true;
      if (actor.walk) {
        actor.walk.setEffectiveWeight(1);
        actor.walk.timeScale = stunned ? 0.2 : data.mode === 'chase' ? 1.35 : 1;
      }
      if (actor.id === 'gull') gullIndex++;
      this.animalsShown++;
    }
  }
}

// Herring gull wingbeat from Bird Mode: 3 Hz, longer downstroke, hand-wing
// folded on the quicker upstroke. Each bird has its own phase, and glides
// between flap bursts so the flock does not beat in sync.
function gullStroke(phase: number) {
  const f = phase - Math.floor(phase);
  if (f < 0.58) {
    const t = f / 0.58;
    const e = t * t * (3 - 2 * t);
    return { x: 0.95 + (-0.62 - 0.95) * e, y: 0, z: 0 };
  }
  const t = (f - 0.58) / 0.42;
  const e = t * t * (3 - 2 * t);
  const arc = Math.sin(Math.PI * t);
  return { x: -0.62 + (0.95 + 0.62) * e, y: arc, z: 0.6 * arc };
}

function flapGull(root: T.Object3D, timeSec: number, index: number) {
  const wingL = root.getObjectByName('ShoulderL');
  const wingR = root.getObjectByName('ShoulderR');
  const handL = root.getObjectByName('HandL');
  const handR = root.getObjectByName('HandR');
  if (!wingL || !wingR || !handL || !handR) return;
  const phase = index * 0.47;
  const local = timeSec + phase * 1.7;
  const gliding = local % 3.8 > 2.5;
  const stroke = gliding ? { x: 0.06, y: 0, z: 0 } : gullStroke(local * 3);
  const flap = stroke.x * 0.8;
  wingL.rotation.z = -flap;
  wingR.rotation.z = flap;
  handL.rotation.y = 0.22 + (0.9 * stroke.z + 0.35 * stroke.y);
  handR.rotation.y = -0.22 - (0.9 * stroke.z + 0.35 * stroke.y);
  handL.rotation.z = 0.75 * stroke.y;
  handR.rotation.z = -0.75 * stroke.y;
}

function turnToward(current: number, target: number, maxStep: number) {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, delta));
}

function tintCar(root: T.Object3D, color: string) {
  const paint = new T.Color(color);
  root.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((material) => {
      const lambert = (material as T.MeshLambertMaterial).clone();
      if (lambert.color && lambert.color.getHex() > 0x303030) lambert.color.copy(paint);
      return lambert;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  });
}

function streetGame() {
  return (window as unknown as { __game?: {
    beginWildlifeFight: (who: string) => void;
    wildlifeCarHit: (amount: number) => void;
    eagleSwoop: () => void;
    drivenCar: unknown;
  } }).__game;
}
