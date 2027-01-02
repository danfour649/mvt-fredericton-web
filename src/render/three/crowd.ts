import * as T from 'three';
import type { RenderEntity } from '../../core/renderer';
import { cloneBody, freeBody, loadModel, yawFor, type Model } from './models';
import { idHash } from './fleet';

export type Citizen = 'parka' | 'student' | 'coat' | 'elder' | 'ruby' | 'goth-woman' | 'goth-man';
/** Mostly people dressed for October, with the odd character among them. */
const CAST: Citizen[] = ['parka', 'student', 'coat', 'elder', 'parka', 'student', 'coat', 'elder', 'student', 'coat', 'ruby', 'goth-man', 'parka', 'goth-woman'];

export const citizenFor = (id: string) => CAST[Math.floor(idHash(id) * CAST.length)];

// Daniel asked for Rob a little bigger than life size on the street.
export const ROB_SIZE = 1.4;
const CITIZEN_SIZE = 1.22;
/** People stay at least this many pixels tall when the view is wide. */
const LEGIBLE_PX = 21;
const MOST = 30;
/** The Gouranga procession, and nobody else, wears this. */
const SAFFRON = '#e8862e';

export function personScale(size: number, ppm: number) {
  return Math.max(size, LEGIBLE_PX / 1.75 / Math.max(ppm, 0.001) / 1.15);
}

interface Person {
  root: T.Object3D;
  mixer: T.AnimationMixer;
  acts: Partial<Record<'idle' | 'walk' | 'jog', T.AnimationAction>>;
  yaw: number;
  seen: number;
  fall: number;
}

/** Everyone on foot, Rob included. */
export class Crowd {
  ready = false;
  shown = 0;
  private models = new Map<string, Model>();
  private people = new Map<string, Person>();
  private scene: T.Scene;
  private frame = 0;
  private last = 0;

  constructor(scene: T.Scene) {
    this.scene = scene;
  }

  async load() {
    await Promise.all(['rob', ...new Set(CAST)].map(async (name) => {
      try {
        this.models.set(name, await loadModel(`/street/${name}.glb`));
      } catch (error) {
        console.warn(`street person ${name} failed to load`, error);
      }
    }));
    if (!this.models.has('rob') || !this.models.has('parka')) throw new Error('no street people');
    this.ready = true;
  }

  private cast(e: RenderEntity): Person {
    const model = this.models.get(e.kind === 'player' ? 'rob' : citizenFor(e.id)) ?? this.models.get('parka')!;
    const root = cloneBody(model), mixer = new T.AnimationMixer(root), acts: Person['acts'] = {};
    for (const name of ['idle', 'walk', 'jog'] as const) {
      const clip = T.AnimationClip.findByName(model.clips, name);
      if (!clip) continue;
      const act = (acts[name] = mixer.clipAction(clip));
      act.play();
      act.timeScale = 0; // feet are placed by distance walked, not by time
      act.setEffectiveWeight(0);
    }
    if (e.kind === 'ped') {
      // No two coats quite the same.
      const k = 0.82 + idHash(e.id + 'coat') * 0.36;
      root.traverse((o) => {
        const m = (o as T.Mesh).material as T.MeshLambertMaterial | undefined;
        if (m) m.color.set(e.color === SAFFRON ? SAFFRON : '#ffffff').multiplyScalar(e.color === SAFFRON ? 1.6 : k);
      });
    }
    this.scene.add(root);
    return { root, mixer, acts, yaw: yawFor(e.heading), seen: 0, fall: 0 };
  }

  /** `ppm` is the scale of the overhead view; leave it out for a close-up,
   *  where everyone is life size. */
  sync(people: RenderEntity[], focus: { x: number; z: number }, time: number, ppm?: number) {
    const dt = T.MathUtils.clamp(time - this.last, 0, 0.1);
    this.last = time;
    this.frame++;
    const far = (e: RenderEntity) => (e.kind === 'player' ? -1 : Math.hypot(e.pos.x - focus.x, e.pos.z - focus.z));
    const near = people.length > MOST ? [...people].sort((a, b) => far(a) - far(b)).slice(0, MOST) : people;
    this.shown = near.length;
    for (const e of near) {
      let p = this.people.get(e.id);
      if (!p) this.people.set(e.id, (p = this.cast(e)));
      p.seen = this.frame;
      p.root.visible = true;
      const want = yawFor(e.heading), d = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
      p.yaw += d * Math.min(1, dt * 12);
      p.fall = T.MathUtils.clamp(p.fall + (e.down ? dt * 4 : -dt * 3), 0, 1);
      const scale = ppm === undefined ? 1 : personScale(e.kind === 'player' ? ROB_SIZE : CITIZEN_SIZE, ppm);
      const drop = p.fall * p.fall * (3 - 2 * p.fall);
      p.root.position.set(e.pos.x, drop * 0.17 * scale, e.pos.z);
      p.root.rotation.set(-drop * 1.5, p.yaw, 0, 'YXZ');
      p.root.scale.setScalar(scale);
      this.pose(p, e, time);
    }
    for (const [id, p] of this.people) {
      if (p.seen === this.frame) continue;
      p.root.visible = false;
      if (this.frame - p.seen < 300) continue;
      p.mixer.stopAllAction();
      freeBody(p.root);
      this.people.delete(id);
    }
  }

  private pose({ acts, mixer }: Person, e: RenderEntity, time: number) {
    const speed = e.speedMps ?? 0, phase = e.walkPhase ?? 0;
    const go = e.down ? 0 : T.MathUtils.smoothstep(speed, 0.1, 0.7);
    const run = acts.jog ? T.MathUtils.smoothstep(speed, 2.2, 4.4) : 0;
    const set = (act: T.AnimationAction | undefined, weight: number, at: number) => {
      if (!act) return;
      act.setEffectiveWeight(weight);
      act.time = at * act.getClip().duration;
    };
    set(acts.idle, 1 - go, (time * 0.4 + idHash(e.id)) % 1);
    // A body without an idle clip stands in the quietest frame of its walk.
    set(acts.walk, acts.idle ? go * (1 - run) : 1, go > 0 ? phase : 0.02);
    set(acts.jog, go * run, phase);
    mixer.update(0);
  }

  dispose() {
    for (const p of this.people.values()) freeBody(p.root);
    this.people.clear();
  }
}
