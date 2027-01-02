/**
 * The fight itself, with no drawing and no clock of its own.
 *
 * Feed it gestures and time; read its state; drain its events. Rob punches
 * on a tap, slips on a swipe, winds up on a swipe up and covers up while the
 * finger stays down. A foe spends his time resting, winding up and being
 * open, and the whole game is in reading which.
 */
import type { Blow, Foe, Swipe } from './foes';

export type Punch = 'jab' | 'cross' | 'hook' | 'haymaker';
export type Result = 'won' | 'lost' | 'fled';

interface PunchStat {
  /** When it lands, and when the next one may start. */
  lands: number;
  free: number;
  damage: number;
  cost: number;
}
export const PUNCHES: Record<Punch, PunchStat> = {
  jab: { lands: 0.14, free: 0.27, damage: 3, cost: 6 },
  cross: { lands: 0.19, free: 0.38, damage: 4, cost: 7 },
  hook: { lands: 0.25, free: 0.52, damage: 6, cost: 10 },
  haymaker: { lands: 0.5, free: 0.86, damage: 12, cost: 26 },
};
const COMBO: Punch[] = ['jab', 'cross', 'hook'];

export const DODGE = { time: 0.62, safeFrom: 0.03, safeTo: 0.52, cost: 9 };
/** Slip this late and it counts as perfect. */
export const PERFECT_S = 0.18;
const HURT_S = 0.62;
/** An early tap waits this long for its turn. */
const BUFFER_S = 0.3;
/** Seconds without a punch before a combo starts over. */
const COMBO_S = 0.75;
const OPEN_X = 2;
const TAPS_TO_RISE = 8;
const COUNT_S = 7;

export type Rob =
  | { act: 'ready'; t: number }
  | { act: 'punch'; t: number; punch: Punch; landed: boolean; finisher: boolean }
  | { act: 'dodge'; t: number; way: Swipe }
  | { act: 'hurt'; t: number; hard: boolean }
  | { act: 'down'; t: number; taps: number }
  | { act: 'done'; t: number };

export type Them =
  | { act: 'rest'; t: number; until: number }
  | { act: 'tell'; t: number; blow: Blow; lands: number }
  | { act: 'open'; t: number; until: number; after: Blow | null }
  | { act: 'recover'; t: number; until: number; after: Blow }
  | { act: 'beaten'; t: number }
  | { act: 'gloat'; t: number };

export type FightEvent =
  | { kind: 'swing'; punch: Punch; finisher: boolean }
  | { kind: 'land'; punch: Punch; damage: number; open: boolean; finisher: boolean }
  | { kind: 'whiff' }
  | { kind: 'tired' }
  | { kind: 'tell'; blow: Blow; lands: number }
  | { kind: 'dodged'; blow: Blow; perfect: boolean }
  | { kind: 'hurt'; blow: Blow; damage: number; blocked: boolean }
  | { kind: 'open'; blow: Blow | null }
  | { kind: 'stopped'; blow: Blow }
  | { kind: 'ready-finisher' }
  | { kind: 'rage' }
  | { kind: 'floored' }
  | { kind: 'rise' }
  | { kind: 'over'; result: Result };

export class Bout {
  rob: Rob = { act: 'ready', t: 0 };
  them: Them;
  health = 100;
  stamina = 100;
  /** Fills with good work; full, the next haymaker is the big one. */
  meter = 0;
  theirHealth: number;
  guarding = false;
  rage = false;
  result: Result | null = null;
  /** Punches thrown in the current combo. */
  combo = 0;
  readonly foe: Foe;
  private events: FightEvent[] = [];
  private queued: { at: 'punch' | 'haymaker'; left: number } | null = null;
  private sincePunch = 9;
  /** Punches he has taken without being open: too many and he snaps. */
  private pestered = 0;
  private usedUp = false;
  private followUps = 0;
  private lastBlow = '';
  private rng: () => number;

  constructor(foe: Foe, rng: () => number = Math.random) {
    this.foe = foe;
    this.rng = rng;
    this.theirHealth = foe.health;
    this.them = { act: 'rest', t: 0, until: 1.6 };
  }

  drain(): FightEvent[] {
    return this.events.splice(0);
  }

  /** Seconds until the blow on its way lands, or null. */
  get incoming(): number | null {
    return this.them.act === 'tell' ? this.them.lands - this.them.t : null;
  }

  // --- input ---------------------------------------------------------------

  tap() {
    if (this.rob.act === 'down') {
      this.rob.taps++;
      if (this.rob.taps >= TAPS_TO_RISE) this.rise();
      return;
    }
    this.queued = { at: 'punch', left: BUFFER_S };
  }

  swipe(way: Swipe) {
    if (this.result || this.rob.act === 'down' || this.rob.act === 'done') return;
    if (way === 'up') {
      this.queued = { at: 'haymaker', left: BUFFER_S };
      return;
    }
    // A slip cuts anything short but a fresh bruise or another slip.
    if (this.rob.act === 'dodge' && this.rob.t < DODGE.time * 0.7) return;
    if (this.rob.act === 'hurt' && this.rob.t < HURT_S * 0.6) return;
    this.queued = null;
    this.rob = { act: 'dodge', t: 0, way };
    this.stamina = Math.max(0, this.stamina - DODGE.cost);
  }

  guard(on: boolean) {
    this.guarding = on;
    if (on) this.queued = null;
  }

  flee() {
    if (!this.result) this.finish('fled');
  }

  // --- time ----------------------------------------------------------------

  update(dt: number) {
    this.rob.t += dt;
    this.them.t += dt;
    if (this.result) return;
    this.sincePunch += dt;
    this.stepRob(dt);
    if (!this.result) this.stepThem();
  }

  private stepRob(dt: number) {
    const { rob } = this;
    if (this.queued && (this.queued.left -= dt) <= 0) this.queued = null;
    const idle = rob.act === 'ready';
    this.stamina = Math.min(100, this.stamina + dt * (idle ? (this.guarding ? 8 : 34) : 6));
    switch (rob.act) {
      case 'punch': {
        const stat = PUNCHES[rob.punch];
        if (!rob.landed && rob.t >= stat.lands) {
          rob.landed = true;
          this.land(rob.punch, rob.finisher);
        }
        if (this.result) return;
        if (rob.t >= stat.free && (this.queued || rob.t >= stat.free + 0.14)) this.settle();
        break;
      }
      case 'dodge':
        if (rob.t >= DODGE.time) this.settle();
        break;
      case 'hurt':
        if (rob.t >= HURT_S) this.settle();
        break;
      case 'down':
        if (rob.t >= COUNT_S) this.finish('lost');
        return;
    }
    if (this.rob.act !== 'ready' || !this.queued || this.guarding) return;
    const { at } = this.queued;
    this.queued = null;
    this.throwPunch(at === 'haymaker' ? 'haymaker' : this.nextInCombo());
  }

  private settle() {
    this.rob = { act: 'ready', t: 0 };
  }

  private nextInCombo(): Punch {
    if (this.sincePunch > COMBO_S) this.combo = 0;
    return COMBO[this.combo % COMBO.length];
  }

  private throwPunch(punch: Punch) {
    const stat = PUNCHES[punch];
    if (this.stamina < stat.cost) {
      this.events.push({ kind: 'tired' });
      return;
    }
    const finisher = punch === 'haymaker' && this.meter >= 100;
    if (finisher) this.meter = 0;
    this.stamina -= stat.cost;
    this.combo = punch === 'haymaker' ? 0 : this.combo + 1;
    this.sincePunch = 0;
    this.rob = { act: 'punch', t: 0, punch, landed: false, finisher };
    this.events.push({ kind: 'swing', punch, finisher });
  }

  private land(punch: Punch, finisher: boolean) {
    const { them } = this;
    if (them.act === 'tell' && them.blow.away) {
      this.events.push({ kind: 'whiff' });
      return;
    }
    const open = them.act === 'open';
    const damage = Math.round(PUNCHES[punch].damage * (open ? OPEN_X : 1) * (finisher ? 2.5 : 1));
    this.theirHealth = Math.max(0, this.theirHealth - damage);
    this.fill(finisher ? 0 : open ? 7 : 4);
    this.events.push({ kind: 'land', punch, damage, open, finisher });
    if (this.theirHealth <= 0) {
      this.them = { act: 'beaten', t: 0 };
      this.finish('won');
      return;
    }
    if (!this.rage && this.theirHealth < this.foe.health * 0.5) {
      this.rage = true;
      this.events.push({ kind: 'rage' });
    }
    if (finisher) {
      this.openUp(1.8, null);
    } else if (them.act === 'tell' && punch === 'haymaker') {
      // A big one on the chin stops whatever he was about to do.
      this.events.push({ kind: 'stopped', blow: them.blow });
      this.openUp(1, null);
    } else if (them.act === 'rest' && ++this.pestered >= 4) {
      this.startBlow(this.quickest());
    }
  }

  private fill(by: number) {
    const before = this.meter;
    this.meter = Math.min(100, this.meter + by);
    if (before < 100 && this.meter >= 100) this.events.push({ kind: 'ready-finisher' });
  }

  private stepThem() {
    const { them } = this;
    if (this.rob.act === 'down') return;
    switch (them.act) {
      case 'rest':
        if (them.t >= them.until) this.startBlow(this.pick());
        break;
      case 'tell':
        if (them.t >= them.lands) this.arrive(them.blow);
        break;
      case 'open':
      case 'recover':
        if (them.t >= them.until) this.relax();
        break;
    }
  }

  private relax() {
    const [slow, fast] = this.foe.rest, worn = 1 - this.theirHealth / this.foe.health;
    this.pestered = 0;
    this.them = { act: 'rest', t: 0, until: (slow + (fast - slow) * worn) * (0.8 + this.rng() * 0.4) };
  }

  private openUp(until: number, after: Blow | null) {
    this.them = { act: 'open', t: 0, until, after };
    this.events.push({ kind: 'open', blow: after });
  }

  private quickest() {
    return this.foe.blows.reduce((a, b) => (b.tell < a.tell ? b : a));
  }

  private pick(): Blow {
    const share = this.theirHealth / this.foe.health;
    const pool = this.foe.blows.filter((b) => share <= (b.below ?? 1) && b.id !== this.lastBlow);
    let roll = this.rng() * pool.reduce((s, b) => s + b.often, 0);
    for (const b of pool) if ((roll -= b.often) <= 0) return b;
    return pool[pool.length - 1];
  }

  private startBlow(blow: Blow) {
    this.lastBlow = blow.id;
    this.pestered = 0;
    const lands = blow.tell * (this.rage ? 0.82 : 1);
    this.them = { act: 'tell', t: 0, blow, lands };
    this.events.push({ kind: 'tell', blow, lands });
  }

  private arrive(blow: Blow) {
    const { rob } = this;
    const safe = rob.act === 'dodge' && rob.t >= DODGE.safeFrom && rob.t <= DODGE.safeTo && blow.beats.includes(rob.way);
    if (safe) {
      const perfect = rob.t <= PERFECT_S;
      this.fill(perfect ? 18 : 8);
      this.stamina = Math.min(100, this.stamina + (perfect ? 30 : 12));
      this.events.push({ kind: 'dodged', blow, perfect });
      // Angry, he may come straight back with another before he tires.
      if (this.rage && this.followUps < 1 && !blow.away && this.rng() < 0.4) {
        this.followUps++;
        this.startBlow(this.pick());
        return;
      }
      this.followUps = 0;
      this.openUp(blow.open + (perfect ? 0.35 : 0), blow);
      return;
    }
    this.followUps = 0;
    const blocked = this.guarding && (rob.act === 'ready' || rob.act === 'punch') && this.stamina > 0;
    const damage = Math.round(blow.damage * (blocked ? blow.through : 1));
    this.health = Math.max(0, this.health - damage);
    if (blocked) this.stamina = Math.max(0, this.stamina - 22);
    this.combo = 0;
    this.queued = null;
    this.events.push({ kind: 'hurt', blow, damage, blocked });
    this.them = { act: 'recover', t: 0, until: blocked ? 0.7 : 1.15, after: blow };
    if (this.health <= 0) this.floor();
    else if (!blocked) this.rob = { act: 'hurt', t: 0, hard: damage >= 20 };
  }

  private floor() {
    this.guarding = false;
    if (this.usedUp) {
      this.finish('lost');
      return;
    }
    this.usedUp = true;
    this.rob = { act: 'down', t: 0, taps: 0 };
    this.events.push({ kind: 'floored' });
  }

  private rise() {
    this.health = 42;
    this.stamina = 100;
    this.settle();
    this.them = { act: 'rest', t: 0, until: 1.5 };
    this.events.push({ kind: 'rise' });
  }

  private finish(result: Result) {
    this.result = result;
    this.guarding = false;
    this.queued = null;
    if (result !== 'fled') this.rob = { act: 'done', t: 0 };
    if (result === 'lost') this.them = { act: 'gloat', t: 0 };
    this.events.push({ kind: 'over', result });
  }
}

/** How many of the taps needed to get up are in, 0..1. */
export const risen = (rob: Rob) => (rob.act === 'down' ? Math.min(1, rob.taps / TAPS_TO_RISE) : 1);
/** Seconds left on the count, for the clock on screen. */
export const countLeft = (rob: Rob) => (rob.act === 'down' ? Math.max(0, COUNT_S - rob.t) : 0);
