/**
 * The animals around downtown: one moose, one black bear, a bald eagle and
 * a flock of gulls.
 *
 * The moose and the bear mind their own business. Walk up to one and it
 * stops to watch you; stand on its toes and it huffs, then wanders off. It
 * never starts a fight. The only way into one is to land a punch, from
 * arm's length. That rule is the whole of strike().
 */
import type { Vec2 } from './geo';
import { builtUp, collideWorld, pointInPolygon, pointInWater, type WorldModel } from './world';

export type Beast = 'moose' | 'bear';
export type AnimalKind = Beast | 'eagle' | 'gull';
export type Mood = 'graze' | 'walk' | 'leave' | 'watch' | 'huff' | 'bolt' | 'down' | 'soar' | 'dive';

export interface Animal {
  id: string;
  kind: AnimalKind;
  pos: Vec2;
  /** Radians, same frame as everything else in the core. */
  heading: number;
  /** Metres off the ground (birds). */
  height: number;
  mood: Mood;
  speed: number;
  /** Metres walked: the renderer's walk-cycle clock. */
  walkM: number;
  home: Vec2;
  goal: Vec2;
  /** Seconds left in the current mood. */
  t: number;
  /** Seconds the player has been crowding it. */
  crowd: number;
}

/** Times life size on the street, in step with how large people are drawn. */
export const BEAST_SIZE: Record<Beast, number> = { moose: 1.45, bear: 1.55 };
/** Body size as drawn: a capsule from tail to nose, in metres. */
const BODY: Record<Beast, { nose: number; tail: number; r: number; walk: number; run: number }> = {
  moose: { nose: 2.2, tail: 1, r: 0.72, walk: 1.3, run: 9 },
  bear: { nose: 1.2, tail: 1.0, r: 0.62, walk: 1.1, run: 8 },
};

/** A fist reaches this far past the animal's hide. */
export const PUNCH_REACH_M = 1.15;
export const WATCH_M = 6;
export const CROWD_M = 2.4;
/** It turns to face you, but keeps its antlers this far off. */
const POLITE_M = 1.35;
const DIVE_S = 1.6;
const SNATCH_M = 2;

/** What the sim needs to know about the player this frame. */
export interface Visitor {
  pos: Vec2;
  onFoot: boolean;
  speed: number;
}

export type WildlifeEvent =
  | { kind: 'huff'; who: Beast }
  | { kind: 'car-hit'; who: Beast; speed: number }
  | { kind: 'eagle-dive' }
  | { kind: 'snatch' }
  | { kind: 'dodged' };

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);

function turn(from: number, to: number, step: number): number {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-step, Math.min(step, d));
}

function isBeast(a: Animal): a is Animal & { kind: Beast } {
  return a.kind === 'moose' || a.kind === 'bear';
}

/** Distance from a point to the animal's hide (0 or less = touching). */
export function gapTo(a: Animal, p: Vec2): number {
  const b = BODY[a.kind as Beast];
  const c = Math.cos(a.heading), s = Math.sin(a.heading);
  const along = (p.x - a.pos.x) * c + (p.z - a.pos.z) * s;
  const u = Math.max(-b.tail, Math.min(b.nose, along));
  return Math.hypot(p.x - a.pos.x - c * u, p.z - a.pos.z - s * u) - b.r;
}

/** Open ground: off the roads, out of the water, clear of every wall. */
function openGround(world: WorldModel, p: Vec2, clear: number): boolean {
  if (pointInWater(world, p) || collideWorld(world, { ...p }, clear)) return false;
  if (world.buildings.some((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ &&
    pointInPolygon(p, b.polygon))) return false;
  for (const r of world.roads) {
    for (let i = 0; i + 1 < r.path.length; i++) {
      const a = r.path[i], b = r.path[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
      if (Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t) < r.widthM / 2 + clear) return false;
    }
  }
  return true;
}

/** Nearest open grass to `from`, no closer than `min` metres. */
export function findHome(world: WorldModel, from: Vec2, min: number, clear = 8): Vec2 {
  for (let c = clear; c >= 2; c -= 2) {
    for (let r = min; r < min + 260; r += 5) {
      const n = Math.ceil((r * Math.PI * 2) / 9);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const p = { x: from.x + Math.cos(a) * r, z: from.z + Math.sin(a) * r };
        // Nothing tall to the south either: the camera looks from there.
        const inView = ![9, 16].some((d) => collideWorld(world, { x: p.x, z: p.z + d }, 3.5));
        if (inView && builtUp(world.buildings, p) < 0.35 && openGround(world, p, c)) return p;
      }
    }
  }
  return { x: from.x + min, z: from.z };
}

function nearestWater(world: WorldModel, from: Vec2): Vec2 {
  for (let r = 20; r < 900; r += 12) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const p = { x: from.x + Math.cos(a) * r, z: from.z + Math.sin(a) * r };
      // Well out from the bank, so the flock is over the river.
      const out = { x: from.x + Math.cos(a) * (r + 22), z: from.z + Math.sin(a) * (r + 22) };
      if (pointInWater(world, p) && pointInWater(world, out)) return out;
    }
  }
  return { x: from.x, z: from.z - 120 };
}

export class Wildlife {
  readonly animals: Animal[] = [];
  private world: WorldModel;
  private rng: () => number;
  private clock = 0;
  private swoopIn = 30;
  private mark: Vec2 = { x: 0, z: 0 };
  private from: Vec2 & { height: number } = { x: 0, z: 0, height: 0 };

  constructor(world: WorldModel, spawn: Vec2, rng: () => number) {
    this.world = world;
    this.rng = rng;
    const add = (id: string, kind: AnimalKind, home: Vec2) => {
      this.animals.push({
        id, kind, home, pos: { ...home }, goal: { ...home }, heading: rng() * Math.PI * 2, height: 0,
        mood: kind === 'eagle' || kind === 'gull' ? 'soar' : 'graze',
        speed: 0, walkM: 0, t: 3, crowd: 0,
      });
    };
    const moose = findHome(world, spawn, 38);
    add('moose', 'moose', moose);
    // The bear keeps to another patch, well away from the moose.
    let bear = findHome(world, spawn, 75);
    for (let min = 90; dist(bear, moose) < 45 && min < 240; min += 15) bear = findHome(world, spawn, min);
    add('bear', 'bear', bear);
    add('eagle', 'eagle', { x: spawn.x + 4, z: spawn.z - 10 });
    const river = nearestWater(world, spawn);
    for (let i = 0; i < 5; i++) add(`gull-${i}`, 'gull', river);
    this.fly(0, { pos: { x: 1e6, z: 1e6 }, onFoot: false, speed: 0 }, []);
  }

  get(kind: AnimalKind): Animal {
    return this.animals.find((a) => a.kind === kind)!;
  }

  /** The beast a punch from here would land on, or null. Reach is measured
   *  to the hide, and the player has to be facing it. */
  inReach(pos: Vec2, heading: number): (Animal & { kind: Beast }) | null {
    for (const a of this.animals) {
      if (!isBeast(a) || a.mood === 'bolt' || a.mood === 'down') continue;
      if (gapTo(a, pos) > PUNCH_REACH_M) continue;
      const c = Math.cos(a.heading), s = Math.sin(a.heading), b = BODY[a.kind];
      const along = (pos.x - a.pos.x) * c + (pos.z - a.pos.z) * s;
      const u = Math.max(-b.tail, Math.min(b.nose, along));
      const dx = a.pos.x + c * u - pos.x, dz = a.pos.z + s * u - pos.z;
      const d = Math.hypot(dx, dz) || 1;
      if ((dx * Math.cos(heading) + dz * Math.sin(heading)) / d > 0.2) return a;
    }
    return null;
  }

  /** The player threw a punch. The only thing that starts a beast fight. */
  strike(pos: Vec2, heading: number): Beast | null {
    return this.inReach(pos, heading)?.kind ?? null;
  }

  /** Gunfire or an explosion: everything nearby clears off. */
  startle(at: Vec2, within = 30): void {
    for (const a of this.animals) if (isBeast(a) && a.mood !== 'down' && dist(a.pos, at) < within) this.bolt(a, at);
  }

  /** After a fight the beast leaves: at a run if it lost. */
  afterFight(kind: Beast, beaten: boolean, player: Vec2): void {
    const a = this.get(kind) as Animal & { kind: Beast };
    if (beaten) this.bolt(a, player);
    else this.wander(a, player, 9);
  }

  /** Keep a walking player out of the animal. */
  block(p: Vec2, r: number): Vec2 {
    for (const a of this.animals) {
      if (!isBeast(a)) continue;
      const gap = gapTo(a, p) - r;
      if (gap >= 0) continue;
      const b = BODY[a.kind], c = Math.cos(a.heading), s = Math.sin(a.heading);
      const u = Math.max(-b.tail, Math.min(b.nose, (p.x - a.pos.x) * c + (p.z - a.pos.z) * s));
      const dx = p.x - a.pos.x - c * u, dz = p.z - a.pos.z - s * u;
      const d = Math.hypot(dx, dz);
      const nx = d > 1e-3 ? dx / d : -s, nz = d > 1e-3 ? dz / d : c;
      p = { x: p.x - nx * gap, z: p.z - nz * gap };
    }
    return p;
  }

  update(dt: number, who: Visitor): WildlifeEvent[] {
    const events: WildlifeEvent[] = [];
    this.clock += dt;
    for (const a of this.animals) if (isBeast(a)) this.roam(a, dt, who, events);
    this.fly(dt, who, events);
    return events;
  }

  private roam(a: Animal & { kind: Beast }, dt: number, who: Visitor, events: WildlifeEvent[]): void {
    const gap = gapTo(a, who.pos);
    a.t -= dt;
    if (!who.onFoot && a.mood !== 'down' && gap < 1.1 && who.speed > 3) {
      a.mood = 'down';
      a.t = 3.5;
      a.speed = 0;
      events.push({ kind: 'car-hit', who: a.kind, speed: who.speed });
      return;
    }
    if (a.mood === 'down') {
      if (a.t <= 0) this.bolt(a, who.pos);
      return;
    }
    if (a.mood === 'bolt') {
      if (this.walk(a, dt, BODY[a.kind].run) || a.t <= 0) this.settle(a);
      return;
    }
    // A car coming through gets out of the way of itself.
    if (!who.onFoot && who.speed > 6 && gap < 12) return this.bolt(a, who.pos);
    const near = who.onFoot && gap < WATCH_M;
    a.crowd = who.onFoot && gap < CROWD_M ? a.crowd + dt : Math.max(0, a.crowd - dt * 2);
    if (a.mood === 'leave' || (a.mood === 'walk' && (!near || gap > 3.5))) {
      if (this.walk(a, dt, BODY[a.kind].walk) || a.t <= 0) this.settle(a);
      return;
    }
    if (near) {
      a.speed = 0;
      if (a.mood !== 'watch' && a.mood !== 'huff') a.mood = 'watch';
      const to = Math.atan2(who.pos.z - a.pos.z, who.pos.x - a.pos.x);
      const heading = turn(a.heading, to, dt * 0.9);
      if (gapTo({ ...a, heading }, who.pos) >= Math.min(gap, POLITE_M)) a.heading = heading;
      if (a.mood === 'watch' && a.crowd > 3.5) {
        a.mood = 'huff';
        a.t = 4;
        events.push({ kind: 'huff', who: a.kind });
      } else if (a.mood === 'huff' && a.t <= 0) {
        this.wander(a, who.pos, 8);
      }
      return;
    }
    if (a.mood === 'watch' || a.mood === 'huff') this.settle(a);
    if (a.t <= 0) this.wander(a, null, 7);
  }

  private settle(a: Animal): void {
    a.mood = 'graze';
    a.speed = 0;
    a.crowd = 0;
    a.t = 5 + this.rng() * 7;
  }

  /** Pick somewhere to amble to: near home, or away from a pest. */
  private wander(a: Animal, from: Vec2 | null, reach: number): void {
    a.mood = from ? 'leave' : 'walk';
    a.crowd = 0;
    a.t = 14;
    for (let i = 0; i < 14; i++) {
      const away = from ? Math.atan2(a.pos.z - from.z, a.pos.x - from.x) + (this.rng() - 0.5) * (1 + i * 0.3)
        : this.rng() * Math.PI * 2;
      const base = from ? a.pos : a.home;
      const r = reach * (from ? 1 : 0.35 + this.rng() * 0.65);
      const goal = { x: base.x + Math.cos(away) * r, z: base.z + Math.sin(away) * r };
      if (openGround(this.world, goal, 1.6)) {
        a.goal = goal;
        return;
      }
    }
    a.goal = { ...a.home };
  }

  private bolt(a: Animal & { kind: Beast }, from: Vec2): void {
    this.wander(a, from, 26);
    a.mood = 'bolt';
    a.t = 6;
  }

  /** One step toward the goal. True on arrival, or when something is in the way. */
  private walk(a: Animal, dt: number, top: number): boolean {
    const d = dist(a.pos, a.goal);
    if (d < 0.5) return true;
    const want = Math.atan2(a.goal.z - a.pos.z, a.goal.x - a.pos.x);
    a.heading = turn(a.heading, want, dt * (top > 4 ? 5 : 1.6));
    const facing = Math.max(0, Math.cos(want - a.heading));
    a.speed += (top * facing - a.speed) * Math.min(1, dt * 3);
    const next = {
      x: a.pos.x + Math.cos(a.heading) * a.speed * dt,
      z: a.pos.z + Math.sin(a.heading) * a.speed * dt,
    };
    if (pointInWater(this.world, next) || collideWorld(this.world, { ...next }, 1)) return true;
    a.walkM += dist(a.pos, next);
    a.pos = next;
    return false;
  }

  private fly(dt: number, who: Visitor, events: WildlifeEvent[]): void {
    const t = this.clock;
    let i = 0;
    for (const a of this.animals) {
      if (a.kind === 'gull') {
        // A loose wheel over the river, wider when someone walks under it.
        const wide = dist(who.pos, a.home) < 14 ? 1.7 : 1;
        const w = t * (0.34 + i * 0.03) + i * 1.35;
        const r = (7 + i * 1.9) * wide;
        this.glide(a, { x: a.home.x + Math.cos(w) * r, z: a.home.z + Math.sin(w * 0.94) * r * 0.7 },
          4.2 + i * 0.5 + Math.sin(t * 0.9 + i) * 0.7);
        i++;
      } else if (a.kind === 'eagle') {
        this.hunt(a, dt, who, events);
      }
    }
  }

  private hunt(a: Animal, dt: number, who: Visitor, events: WildlifeEvent[]): void {
    const w = this.clock * 0.28;
    const perch = { x: a.home.x + Math.cos(w) * 15, z: a.home.z + Math.sin(w) * 11 };
    if (a.mood === 'dive') {
      a.t -= dt;
      const k = Math.min(1, 1 - a.t / DIVE_S);
      // Down to the mark on the first stretch, back up to the circle after.
      const down = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
      const s = down * down * (3 - 2 * down);
      const base = k < 0.55 ? this.from : { ...perch, height: 11 };
      this.glide(a, {
        x: base.x + (this.mark.x - base.x) * s,
        z: base.z + (this.mark.z - base.z) * s,
      }, base.height + (1.1 - base.height) * s);
      const was = Math.min(1, 1 - (a.t + dt) / DIVE_S);
      if (was < 0.55 && k >= 0.55) {
        events.push({ kind: who.onFoot && dist(who.pos, this.mark) < SNATCH_M ? 'snatch' : 'dodged' });
      }
      if (a.t <= 0) a.mood = 'soar';
      return;
    }
    this.glide(a, perch, 11 + Math.sin(this.clock * 0.5) * 0.8);
    this.swoopIn -= dt;
    if (this.swoopIn > 0 || !who.onFoot || dist(who.pos, a.home) > 26) return;
    this.swoopIn = 45 + this.rng() * 30;
    a.mood = 'dive';
    a.t = DIVE_S;
    this.mark = { ...who.pos };
    this.from = { ...a.pos, height: a.height };
    events.push({ kind: 'eagle-dive' });
  }

  private glide(a: Animal, to: Vec2, height: number): void {
    const dx = to.x - a.pos.x, dz = to.z - a.pos.z;
    if (Math.hypot(dx, dz) > 1e-4) a.heading = Math.atan2(dz, dx);
    a.pos = to;
    a.height = height;
  }
}
