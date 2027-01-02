/**
 * Acting: turns the state of a bout into poses. The rules decide what
 * happened; nothing here can change it.
 *
 * Ring space: Rob stands at the origin facing +Z, the foe at +Z facing him.
 * Seen from behind Rob, +X is the left of the screen.
 */
import * as T from 'three';
import { BeastRig, blend, pose, type Pose } from '../render/three/beast';
import { cloneBody, freeBody, loadModel } from '../render/three/models';
import { Boxer } from './boxer';
import type { Foe } from './foes';
import { outline, rimLit } from './rim';
import { DODGE, PUNCHES, type Bout, type Punch } from './rules';

const { clamp, lerp, smoothstep } = T.MathUtils;
const ease = (k: number) => 1 - (1 - clamp(k, 0, 1)) ** 3;
const bump = (k: number) => Math.sin(clamp(k, 0, 1) * Math.PI);

/** A knock that rings and dies away. */
class Recoil {
  x = 0;
  private v = 0;
  kick(by: number) {
    this.v += by * 14;
  }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < n; i++) {
      this.v += (-this.x * 190 - this.v * 13) * (dt / n);
      this.x += this.v * (dt / n);
    }
  }
}

/** Trading blows, backing off for a charge, or Rob on his back. */
export type Shot = 'close' | 'away' | 'floor';

export interface Actor {
  readonly root: T.Group;
  act(bout: Bout, dt: number, time: number): void;
  /** Took one. `side` is which way it knocks him, -1..1. */
  knock(power: number, side: number): void;
  /** Where he is hit, in world space. */
  chin(out: T.Vector3): T.Vector3;
  /** Points he will fill, in world space. The camera keeps every one of them
   *  in the picture. */
  span(when: Shot): T.Vector3[];
  free(): void;
}

// --- Rob --------------------------------------------------------------------

/** Clip for each punch, when that clip connects, and how far it reaches. */
const ROB_PUNCH: Record<Punch, { clip: string; lands: number; reach: number; twist: number }> = {
  jab: { clip: 'jab', lands: 0.2, reach: 0.69, twist: -0.1 },
  cross: { clip: 'cross', lands: 0.3, reach: 0.59, twist: 0.12 },
  hook: { clip: 'hook', lands: 0.33, reach: 0.6, twist: -0.1 },
  haymaker: { clip: 'upper', lands: 0.7, reach: 0.57, twist: 0.1 },
};
/** Rob keeps at least this much air between himself and a face. */
const AIR_M = 0.86;

export class Rob implements Actor {
  readonly root = new T.Group();
  /** The face he is aiming at, in ring space. */
  readonly mark = new T.Vector3(0, 1.5, 1.2);
  private boxer: Boxer;
  private recoil = new Recoil();
  private side = 0;
  private x = 0;
  private z = 0;
  /** Ground given to a foe who has come too close. */
  private given = 0;
  private was = '';

  private constructor(boxer: Boxer) {
    this.boxer = boxer;
    this.root.add(boxer.root);
  }

  static async load() {
    return new Rob(new Boxer(await loadModel('/fight/rob.glb')));
  }

  knock(power: number, side: number) {
    this.recoil.kick(power);
    this.side = side;
  }

  chin(out: T.Vector3) {
    return this.root.localToWorld(out.set(0, 1.5, 0.1));
  }

  span(when: Shot) {
    const box = when === 'close' ? [[-0.75, 0, 0], [0.75, 0, 0], [0, 0, -0.35], [0, 1.86, 0]]
      : when === 'away' ? [[-0.4, 0, 0], [0.4, 0, 0], [0, 0, -0.35], [0, 1.8, 0]]
        : [[-0.6, 0, -0.5], [0.6, 0, -0.5], [-0.5, 0, -2.9], [0.5, 0, -2.9]];
    return box.map(([x, y, z]) => this.root.localToWorld(new T.Vector3(x, y, z)));
  }

  act(bout: Bout, dt: number, time: number) {
    const { rob } = bout, b = this.boxer;
    let x = 0, z = 0, lift = 0, roll = 0, pitch = 0, yaw = 0, quick = 12;
    const fresh = `${rob.act}${rob.act === 'punch' ? rob.punch : ''}` !== this.was || rob.t < dt * 1.5;
    this.was = `${rob.act}${rob.act === 'punch' ? rob.punch : ''}`;
    switch (rob.act) {
      case 'ready':
        b.play(bout.guarding ? 'high' : 'guard', { fade: bout.guarding ? 0.08 : 0.16 });
        // Light on his feet.
        lift = Math.abs(Math.sin(time * 5.2)) * 0.028;
        x = Math.sin(time * 2.6) * 0.05;
        roll = Math.sin(time * 2.6) * 0.02;
        if (bout.guarding) pitch = 0.1;
        break;
      case 'punch': {
        const how = ROB_PUNCH[rob.punch], { lands } = PUNCHES[rob.punch];
        if (fresh) b.play(how.clip, { fade: 0.05, speed: how.lands / lands, again: true });
        const k = rob.t / lands;
        const step = clamp(this.mark.z - how.reach - this.given, -0.35, 1.25), go = k < 1 ? ease(k) : 1 - smoothstep(k, 1.15, 2.1);
        z = step * go;
        x = clamp(this.mark.x, -0.7, 0.7) * 0.8 * go;
        yaw = how.twist * bump(k / 2);
        if (rob.punch === 'haymaker') lift = -0.12 * bump(k) + 0.1 * bump(k - 0.9);
        quick = 30;
        break;
      }
      case 'dodge': {
        const k = rob.t / DODGE.time, out = k < 0.72 ? ease(k / 0.42) : 1 - smoothstep(k, 0.72, 1);
        b.play('duck', { fade: 0.07 });
        if (rob.way === 'down') {
          z = -1.15 * out;
          lift = bump(k / 0.6) * 0.2;
          pitch = -0.2 * out;
        } else {
          const s = rob.way === 'left' ? 1 : -1;
          x = s * 1.15 * out;
          z = -0.12 * out;
          roll = -s * 0.34 * bump(k / 0.9);
          yaw = -s * 0.35 * out;
        }
        quick = 30;
        break;
      }
      case 'hurt':
        if (fresh) b.play(rob.hard ? 'reel' : 'hit', { fade: 0.05, speed: 1.5, again: true });
        z = (rob.hard ? -1 : -0.45) * ease(rob.t / 0.3) * (1 - smoothstep(rob.t, 0.42, 0.62));
        break;
      case 'down':
        if (fresh) b.play('down', { fade: 0.1, speed: 1.5, again: true });
        z = -0.9 * ease(rob.t / 0.5);
        break;
      case 'done':
        if (bout.result === 'lost') {
          if (fresh) b.play('down', { fade: 0.1, speed: 1.5, again: true });
          z = -0.9;
        } else if (rob.t > 0.9) b.play('win', { fade: 0.35 });
        break;
    }
    const room = clamp(this.mark.z - AIR_M, -1, 0);
    if (rob.act !== 'punch') this.given += (room - this.given) * Math.min(1, dt * 9);
    z += rob.act === 'dodge' && rob.way === 'down' ? Math.min(0, this.given + 0.6) : this.given;
    this.recoil.step(dt);
    const r = this.recoil.x;
    this.x += (x - this.x) * Math.min(1, dt * quick);
    this.z += (z - this.z) * Math.min(1, dt * quick);
    this.boxer.root.position.set(this.x + this.side * r * 0.3, lift, this.z - r * 0.5);
    b.lean(pitch - r * 0.5, yaw + this.side * r * 0.5, roll);
    b.update(dt);
  }

  free() {
    this.boxer.free();
    this.root.removeFromParent();
  }
}

// --- one of the locals --------------------------------------------------------

/** Which clip a blow uses, when it connects, and the turn of a wind-up. */
const LOCAL_BLOW: Record<string, { clip: string; lands: number; coil: number }> = {
  'hook-right': { clip: 'hook', lands: 0.33, coil: 0.55 },
  'hook-left': { clip: 'upper', lands: 0.7, coil: -0.55 },
  jab: { clip: 'jab', lands: 0.2, coil: 0.2 },
  kick: { clip: 'kick', lands: 0.7, coil: -0.15 },
};
/** The blow itself is this quick, however long he took to announce it. */
const SNAP_S = 0.17;

class Local implements Actor {
  readonly root = new T.Group();
  private boxer: Boxer;
  private recoil = new Recoil();
  private side = 0;
  private z = 0;
  private guard = 0;
  private was = '';

  constructor(boxer: Boxer) {
    this.boxer = boxer;
    this.root.add(boxer.root);
    this.root.position.z = 1.22;
    this.root.rotation.y = Math.PI;
  }

  knock(power: number, side: number) {
    this.recoil.kick(power);
    this.side = side;
  }

  chin(out: T.Vector3) {
    return this.boxer.root.localToWorld(out.set(0, 1.46, 0.12));
  }

  span() {
    return [[-0.55, 0, -0.2], [0.55, 0, -0.2], [0, 1.9, 0], [0, 0, 0.3]].map(([x, y, z]) => this.root.localToWorld(new T.Vector3(x, y, z)));
  }

  act(bout: Bout, dt: number, time: number) {
    const { them } = bout, b = this.boxer, fresh = them.act !== this.was || them.t < dt * 1.5;
    this.was = them.act;
    let z = 0, lift = 0, pitch = 0, yaw = 0, roll = 0;
    switch (them.act) {
      case 'rest':
        b.play('guard', { fade: 0.2 });
        lift = Math.abs(Math.sin(time * 4.6 + 1)) * 0.025;
        roll = Math.sin(time * 2.3) * 0.03;
        break;
      case 'tell': {
        const how = LOCAL_BLOW[them.blow.id], left = them.lands - them.t;
        const load = ease((them.t / (them.lands - SNAP_S)) * 1.4);
        if (left > SNAP_S) {
          b.scrub(how.clip, how.lands * 0.42 * load);
          yaw = how.coil * load;
          z = -0.22 * load;
          pitch = -0.1 * load;
        } else {
          const k = 1 - left / SNAP_S;
          b.scrub(how.clip, how.lands * lerp(0.42, 1, k));
          yaw = how.coil * (1 - k);
          z = lerp(-0.22, 0.42, k);
        }
        break;
      }
      case 'recover':
        if (fresh) b.play(LOCAL_BLOW[them.after.id].clip, { fade: 0.04, from: LOCAL_BLOW[them.after.id].lands, again: true });
        z = 0.4 * (1 - smoothstep(them.t, 0.2, 0.6));
        if (them.t > 0.55) b.play('guard', { fade: 0.25 });
        break;
      case 'open': {
        // Overreached: stumbling, hands low.
        if (fresh) b.play('reel', { fade: 0.14, speed: 0.55, again: true });
        const k = smoothstep(them.t, 0, 0.25) * (1 - smoothstep(them.t, them.until - 0.25, them.until));
        pitch = 0.14 * k;
        roll = Math.sin(time * 4) * 0.07 * k;
        z = -0.06 * k;
        break;
      }
      case 'beaten':
        if (fresh) b.play('down', { fade: 0.08, speed: 1.3, again: true });
        break;
      case 'gloat':
        b.play('win', { fade: 0.3 });
        break;
    }
    this.recoil.step(dt);
    const r = this.recoil.x;
    this.z += (z - this.z) * Math.min(1, dt * 24);
    b.root.position.set(-this.side * r * 0.25, lift, this.z - r * 0.45);
    b.lean(pitch - r * 0.55, yaw - this.side * r * 0.9, roll);
    b.update(dt);
    this.guard += ((them.act === 'rest' ? 1 : 0) - this.guard) * Math.min(1, dt * 12);
    b.open(this.guard * 0.34);
  }

  free() {
    this.boxer.free();
    this.root.removeFromParent();
  }
}

// --- the moose and the bear -----------------------------------------------------

interface Script {
  /** Distance from Rob to the animal's origin, and its size. */
  at: number;
  size: number;
  rest: (t: number) => Pose;
  /** Wound up, connecting, and left open after a miss. */
  blows: Record<string, { load: (t: number) => Pose; hit: Pose; miss: Pose }>;
  /** Stopped or floored by a big punch. */
  dazed: (t: number) => Pose;
  /** What a knock does to it. */
  give: (p: Pose, r: number, side: number) => void;
}

/** The animal's own left is the right of the screen: `s` = 1 is its left. */
const rake = (s: number) => ({
  load: (t: number) => pose({ neckPitch: 0.42, neckYaw: 0.62 * s, headRoll: -0.55 * s, headYaw: 0.2 * s, lean: -0.1 * s, ahead: -0.35, spin: 0.16 * s, squat: 0.12, armL: 0.08, lift: Math.sin(t * 40) * 0.006 }),
  hit: pose({ neckPitch: 0.95, neckYaw: -0.7 * s, headRoll: 0.55 * s, headYaw: -0.25 * s, lean: 0.12 * s, ahead: 0.5, spin: -0.2 * s, armR: 0.3, armL: 0.3 }),
  miss: pose({ neckPitch: 0.9, neckYaw: -0.5 * s, headRoll: 0.4 * s, ahead: 0.24, spin: -0.16 * s, armR: 0.25 }),
});

const MOOSE: Script = {
  at: 2.5, size: 1,
  rest: (t) => pose({
    neckPitch: 0.5 + Math.sin(t * 2.1) * 0.05, headPitch: 0.12 + Math.sin(t * 2.1 + 1) * 0.04, neckYaw: Math.sin(t * 1.1) * 0.1,
    ahead: Math.sin(t * 1.4) * 0.05, aside: Math.sin(t * 0.9) * 0.08, walk: 0.28, lean: Math.sin(t * 1.4) * 0.02,
  }),
  blows: {
    'rake-right': rake(1),
    'rake-left': rake(-1),
    butt: {
      load: () => pose({ neckPitch: 0.06, headPitch: 0.3, ahead: -0.3, squat: 0.22, lift: -0.08 }),
      hit: pose({ neckPitch: 0.85, headPitch: 0.2, ahead: 0.55, armL: 0.25, armR: 0.25 }),
      miss: pose({ neckPitch: 1, headPitch: 0.1, ahead: 0.25 }),
    },
    charge: {
      // Head down, a length back, and one hoof raking the ground.
      load: (t) => pose({ neckPitch: 1.0, headPitch: 0.12, ahead: -1.7, squat: 0.2, lift: -0.06, armL: 0.35 + Math.max(0, Math.sin(t * 11)) * 0.6, foldL: 0.5 + Math.max(0, Math.sin(t * 11 - 0.8)) * 0.9 }),
      hit: pose({ neckPitch: 1.05, headPitch: 0.05, ahead: 0.9, walk: 1 }),
      miss: pose({ neckPitch: 1.05, headRoll: 0.3, ahead: 0.4, squat: 0.35, lift: -0.16, foldL: 0.55, armL: 0.2 }),
    },
    stomp: {
      load: (t) => pose({ rear: 0.72, neckPitch: 0.5, headPitch: 0.1, ahead: -0.55, armL: 0.75 + Math.sin(t * 13) * 0.22, armR: 0.75 - Math.sin(t * 13) * 0.22, foldL: 1.2, foldR: 1.2 }),
      hit: pose({ rear: -0.06, neckPitch: 0.75, ahead: 0.45, armL: 0.4, armR: 0.4, lift: -0.04 }),
      miss: pose({ rear: -0.05, neckPitch: 0.95, headPitch: 0.1, ahead: 0.12, armL: 0.25, armR: 0.3, squat: 0.1 }),
    },
  },
  dazed: (t) => pose({ neckPitch: 0.72, headRoll: Math.sin(t * 3.4) * 0.35, neckYaw: Math.sin(t * 2.6) * 0.28, lean: Math.sin(t * 2.6) * 0.06, squat: 0.3, lift: -0.12, foldL: 0.3, ahead: -0.1 }),
  give: (p, r, side) => {
    p.neckYaw += side * r * 1.5;
    p.headRoll -= side * r * 1.3;
    p.neckPitch -= r * 0.9;
    p.ahead -= r * 0.45;
    p.lean += side * r * 0.25;
  },
};

/** The bear boxes on its hind legs. */
const STAND = { rear: 1.02, neckPitch: 0.75, headPitch: 0.32, squat: 0.1 };
const swipe = (s: number) => ({
  load: (t: number) => pose({ ...STAND, spin: 0.5 * s, lean: 0.12 * s, ...(s > 0 ? { armL: 1.5, foldL: 0.5, armR: 0.3 } : { armR: 1.5, foldR: 0.5, armL: 0.3 }), ahead: -0.16, lift: Math.sin(t * 40) * 0.005, jaw: 0.35 }),
  hit: pose({ ...STAND, rear: 0.86, spin: -0.55 * s, ...(s > 0 ? { armL: 0.85, armR: 0.2 } : { armR: 0.85, armL: 0.2 }), ahead: 0.42, jaw: 0.5 }),
  miss: pose({ ...STAND, rear: 0.7, spin: -0.5 * s, lean: 0.16 * s, ahead: 0.25, armL: 0.25, armR: 0.25 }),
});
const BEAR: Script = {
  at: 1.5, size: 1.32,
  rest: (t) => pose({
    ...STAND, rear: STAND.rear + Math.sin(t * 2.2) * 0.03, armL: 0.55 + Math.sin(t * 2.7) * 0.12, armR: 0.55 - Math.sin(t * 2.7) * 0.12, foldL: 0.5, foldR: 0.5,
    lean: Math.sin(t * 1.7) * 0.05, neckYaw: Math.sin(t * 1.3) * 0.1, aside: Math.sin(t * 1.1) * 0.06, jaw: 0.1 + Math.max(0, Math.sin(t * 1.9)) * 0.15,
  }),
  blows: {
    'rake-right': swipe(1),
    'rake-left': swipe(-1),
    butt: {
      load: () => pose({ ...STAND, rear: 1.14, ahead: -0.26, neckPitch: 0.5, armL: 0.3, armR: 0.3, jaw: 0.55 }),
      hit: pose({ ...STAND, rear: 0.66, ahead: 0.46, neckPitch: 0.5, headPitch: 0.1, armL: 0.5, armR: 0.5, jaw: 0.1 }),
      miss: pose({ ...STAND, rear: 0.62, ahead: 0.26, armL: 0.2, armR: 0.2 }),
    },
    stomp: {
      load: (t) => pose({ ...STAND, rear: 1.26, ahead: -0.35, neckPitch: 0.62, armL: 2, armR: 2, foldL: 0.25, foldR: 0.25, lift: Math.sin(t * 30) * 0.008, jaw: 0.6 }),
      hit: pose({ rear: 0.2, ahead: 0.62, neckPitch: 0.15, armL: 0.55, armR: 0.55, jaw: 0.3 }),
      miss: pose({ ...STAND, rear: 0.52, ahead: 0.02, neckPitch: 0.5, headPitch: 0.1, squat: 0.3, lift: -0.08, armL: 0.2, armR: 0.35 }),
    },
  },
  dazed: (t) => pose({ ...STAND, rear: 0.86, lean: Math.sin(t * 2.8) * 0.12, headRoll: Math.sin(t * 3.2) * 0.4, neckYaw: Math.sin(t * 2.4) * 0.3, armL: 0.1, armR: 0.1, squat: 0.25, lift: -0.08 }),
  give: (p, r, side) => {
    p.neckYaw += side * r * 1.6;
    p.headRoll -= side * r * 1.2;
    p.rear += r * 0.4;
    p.ahead -= r * 0.4;
    p.spin += side * r * 0.35;
  },
};

/** Three quarters of the way from the skull's hinge to the nose. */
function muzzle(rig: BeastRig, nose: string): T.Vector3 {
  rig.root.updateWorldMatrix(true, true);
  const at = rig.bone(nose)?.getWorldPosition(new T.Vector3()) ?? rig.headBone.getWorldPosition(new T.Vector3());
  return rig.headBone.worldToLocal(at).multiplyScalar(0.75);
}

class Brute implements Actor {
  readonly root = new T.Group();
  private rig: BeastRig;
  private script: Script;
  private recoil = new Recoil();
  private side = 0;
  private from: Pose;
  private now: Pose;
  private was = '';
  private since = 0;
  private stride = 0;
  private gone = 0;
  /** Middle of the face, in the head bone's own space. */
  private face = new T.Vector3();

  constructor(kind: 'moose' | 'bear', rig: BeastRig) {
    this.rig = rig;
    this.script = kind === 'moose' ? MOOSE : BEAR;
    this.root.position.z = this.script.at;
    this.root.rotation.y = Math.PI;
    this.root.scale.setScalar(this.script.size);
    this.root.add(rig.root);
    rimLit(rig.body, 0.28);
    this.from = this.now = this.script.rest(0);
    this.face = muzzle(rig, kind === 'moose' ? 'Snout_04' : 'jaw');
  }

  knock(power: number, side: number) {
    this.recoil.kick(power);
    this.side = side;
  }

  chin(out: T.Vector3) {
    return this.rig.headBone.localToWorld(out.copy(this.face));
  }

  span(when: Shot) {
    const { script, rig } = this, out: T.Vector3[] = [];
    const poses = [script.rest(0), script.rest(1.5)];
    for (const [id, { load, hit, miss }] of Object.entries(script.blows)) {
      const far = id === 'charge' || id === 'stomp';
      if (when === (far ? 'away' : 'close')) poses.push(load(0), load(0.3), hit, miss);
    }
    for (const p of poses) {
      rig.apply(p, 0);
      outline(rig.root, out);
    }
    return out;
  }

  act(bout: Bout, dt: number, time: number) {
    const { them } = bout, { script } = this;
    const state = them.act === 'tell' ? `tell ${them.blow.id}` : them.act;
    this.since += dt;
    if (state !== this.was || (them.act === 'tell' && them.t < dt * 1.5)) {
      this.was = state;
      this.since = 0;
      this.from = this.now;
    }
    let goal: Pose, over = 0.25;
    switch (them.act) {
      case 'tell': {
        const { load, hit } = script.blows[them.blow.id], left = them.lands - them.t;
        // A charge has ground to cover; everything else is a snap.
        const snap = them.blow.id === 'charge' ? 0.3 : SNAP_S;
        over = (them.lands - snap) * 0.5;
        goal = left > snap ? load(time) : blend(load(time), hit, (1 - left / snap) ** 2);
        break;
      }
      case 'open': {
        const miss = them.after && script.blows[them.after.id]?.miss;
        const settle = smoothstep(them.t, 0.1, 0.45);
        goal = miss ? blend(script.blows[them.after!.id].hit, miss, settle) : script.dazed(time);
        goal = blend(goal, script.dazed(time), smoothstep(them.t, 0.4, 0.9) * 0.45);
        over = miss ? 0.02 : 0.2;
        break;
      }
      case 'recover':
        goal = blend(script.blows[them.after.id].hit, script.rest(time), smoothstep(them.t, 0.15, 0.75));
        over = 0.02;
        break;
      case 'beaten': {
        // Enough. It shakes its head, turns and walks away.
        const turn = smoothstep(them.t, 1.1, 2.3);
        this.gone += dt * 1.5 * smoothstep(them.t, 1.7, 2.6);
        goal = blend(script.dazed(time), pose({ walk: 1, neckPitch: 0.3 }), smoothstep(them.t, 0.8, 1.5));
        goal.spin = turn * 2.7;
        over = 0.3;
        break;
      }
      default:
        goal = script.rest(time);
        over = 0.35;
    }
    this.now = blend(this.from, goal, ease(this.since / Math.max(0.001, over)));
    this.recoil.step(dt);
    const shown = { ...this.now };
    script.give(shown, this.recoil.x, this.side);
    this.stride += dt * (them.act === 'beaten' ? 0.62 : them.act === 'tell' && them.blow.id === 'charge' ? 1.6 : 0.45);
    this.rig.root.position.set(-Math.sin(2.7) * -this.gone, 0, Math.cos(2.7) * this.gone);
    this.rig.apply(shown, this.stride);
  }

  free() {
    freeBody(this.rig.body);
    this.root.removeFromParent();
  }
}

export async function loadFoe(foe: Foe): Promise<Actor> {
  if (foe.kind === 'person') return new Local(new Boxer(await loadModel(`/fight/${foe.body}.glb`)));
  const model = await loadModel(`/street/${foe.kind}.glb`);
  return new Brute(foe.kind, new BeastRig(foe.kind, cloneBody(model), model.clips));
}
