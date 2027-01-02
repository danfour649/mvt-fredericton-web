/**
 * One fight, from the moment a punch lands on the street to the moment the
 * street gets its camera back. It is staged right there: same town, same
 * trees, same light, seen from behind Rob instead of from above.
 */
import * as T from 'three';
import type { Vec2 } from '../core/geo';
import type { RenderEntity } from '../core/renderer';
import type { WorldModel } from '../core/world';
import type { ThreeStreet } from '../render/three/ThreeStreet';
import type { Planting } from '../render/three/ground';
import { loadFoe, Rob, type Shot } from './actors';
import type { Foe, Swipe } from './foes';
import { Hud } from './hud';
import { AROUND, Lens } from './lens';
import { pickRing } from './ring';
import { Bout, type FightEvent, type Result } from './rules';
import { Sparks } from './sparks';
import { listen } from './touch';

export type Noise = 'whoosh' | 'hit' | 'heavy' | 'block' | 'slip' | 'bellow' | 'growl' | 'hoof' | 'bell' | 'full' | 'cheer';

interface Setting {
  street: ThreeStreet;
  world: WorldModel;
  foe: Foe;
  /** Where the punch was thrown. */
  near: Vec2;
  /** The street as it stood: cars, and people who will stop to watch. */
  entities: RenderEntity[];
  sound: (noise: Noise) => void;
  buzz: (pattern: number | number[]) => void;
}

const TAUGHT = 'mvt-fight-taught';
const REACH_M = 105;
const DROP_S = 1.5;
/** A lesson stops time this long before the blow lands. */
const LESSON_S = 0.24;

function taught(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(TAUGHT) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function learn(known: Set<string>, what: string) {
  known.add(what);
  try {
    localStorage.setItem(TAUGHT, JSON.stringify([...known]));
  } catch { /* private window: he will be told again next time */ }
}

export async function fight(set: Setting): Promise<Result> {
  const { street, foe, sound, buzz } = set;
  const hud = new Hud(foe);
  document.body.append(hud.root);
  hud.intro();
  try {
    const [ready, rob, them] = await Promise.all([street.loaded, Rob.load(), loadFoe(foe)]);
    if (!ready) throw new Error('the street cannot be drawn');
    hud.mount(street.canvas);
    return await stage(set, hud, rob, them);
  } catch (error) {
    console.warn('The fight could not be shown', error);
    return 'fled';
  } finally {
    hud.remove();
    sound('bell');
    buzz(0);
  }
}

function stage(set: Setting, hud: Hud, rob: Rob, them: Awaited<ReturnType<typeof loadFoe>>) {
  const { street, world, foe, sound, buzz } = set;
  const { at, look } = pickRing(world, set.near);
  const turn = look - AROUND;
  const ring = new T.Group();
  ring.position.set(at.x, 0, at.z);
  ring.rotation.y = turn;
  ring.add(rob.root, them.root);
  street.scene.add(ring);
  ring.updateMatrixWorld(true);
  const sparks = new Sparks(street.scene), lens = new Lens(), bout = new Bout(foe);
  const inRing = (x: number, z: number) => ring.localToWorld(new T.Vector3(x, 0, z));
  const hold = (shot: Shot) => [...rob.span(shot), ...them.span(shot)];
  const points = { close: hold('close'), away: [...hold('close'), ...hold('away')], floor: hold('floor') };
  const middle = inRing(0, 1.3);

  // Nothing may stand between the camera and the two of them.
  const way = (x: number, z: number) => {
    const dx = x - middle.x, dz = z - middle.z, back = -dx * Math.sin(look) - dz * Math.cos(look);
    const off = Math.abs(dx * Math.cos(look) - dz * Math.sin(look));
    return back > 0 ? (back < 16 ? off - back * 0.35 : 99) : Math.hypot(dx, dz);
  };
  const clear = (t: Planting) => way(t.x, t.z) > t.size + 2.6;
  const entities = set.entities
    .filter((e) => e.kind !== 'player' && e.kind !== 'pickup' && way(e.pos.x, e.pos.z) > (e.kind === 'ped' ? 3.4 : 5))
    .map((e) => (e.kind === 'ped' && !e.down
      ? { ...e, speedMps: 0, heading: Math.atan2(middle.z - e.pos.z, middle.x - e.pos.x) } : e));

  const known = taught();
  let w = 0, h = 0;
  const fit = () => {
    if (w === hud.root.clientWidth && h === hud.root.clientHeight) return;
    w = hud.root.clientWidth;
    h = hud.root.clientHeight;
    lens.fit(points, turn, w, h);
  };

  return new Promise<Result>((resolve, reject) => {
    let last = performance.now(), real = 0, clock = 0, shown = 0;
    let on = false, lesson = false, leaving = Infinity;
    /** Slow motion, and the dead stop of a punch landing. */
    let slow = { rate: 1, left: 0 }, stop = 0;
    let frame = 0;

    const begin = () => {
      if (on) return;
      on = true;
      shown = Math.max(shown, DROP_S);
      hud.begin();
      sound('bell');
      if (!known.has('tap')) hud.tip('Tap anywhere to punch. Swipe to get out of the way.');
    };
    const answers = (s: Swipe) => bout.them.act === 'tell' && bout.them.blow.beats.includes(s);
    const input = listen(hud.root, {
      tap() {
        if (!on) return begin();
        if (bout.result) {
          if (bout.them.t > 1.2 || bout.rob.t > 1.2) leaving = Math.min(leaving, real);
          return;
        }
        if (lesson) return hud.nudge();
        bout.tap();
      },
      swipe(s) {
        if (!on) return begin();
        if (lesson) {
          if (!answers(s)) return hud.nudge();
          lesson = false;
          hud.tip('');
        }
        bout.swipe(s);
        if (s !== 'up') sound('slip');
      },
      guard(up) {
        if (on && !lesson) bout.guard(up);
      },
    }, () => bout.flee());
    hud.onLeave = () => bout.flee();

    const finish = (result: Result) => {
      cancelAnimationFrame(frame);
      input.stop();
      rob.free();
      them.free();
      sparks.free();
      ring.removeFromParent();
      resolve(result);
    };

    const p = new T.Vector3();
    const react = (e: FightEvent) => {
      switch (e.kind) {
        case 'swing':
          sound('whoosh');
          break;
        case 'land': {
          const big = e.finisher || e.punch === 'haymaker', side = e.punch === 'cross' ? -1 : 1;
          them.chin(p);
          sparks.hit(p, e.finisher ? 3.2 : big ? 1.9 : e.open ? 1.3 : 0.85, e.open || big ? '#ffd27a' : '#ffffff');
          them.knock(e.finisher ? 0.9 : big ? 0.6 : e.open ? 0.34 : 0.18, side);
          lens.jolt(big ? 0.75 : e.open ? 0.4 : 0.2);
          lens.lunge(big ? 0.9 : e.open ? 0.35 : 0.1);
          stop = e.finisher ? 0.16 : big ? 0.1 : e.open ? 0.055 : 0.03;
          if (e.finisher) slow = { rate: 0.3, left: 0.7 };
          sound(big ? 'heavy' : 'hit');
          buzz(big ? 45 : 16);
          if (e.finisher) hud.word("GIV'ER!", 'great');
          learn(known, 'tap');
          if (!lesson) hud.tip('');
          break;
        }
        case 'whiff':
          hud.word('OUT OF REACH', 'bad');
          break;
        case 'tired':
          hud.word('WINDED', 'bad');
          break;
        case 'tell':
          sound(foe.kind === 'moose' ? 'bellow' : foe.kind === 'bear' ? 'growl' : 'slip');
          if (!known.has(e.blow.id)) hud.tip(e.blow.tip);
          break;
        case 'dodged':
          learn(known, e.blow.id);
          hud.tip('');
          if (e.perfect) slow = { rate: 0.32, left: 0.42 };
          hud.word(e.perfect ? 'PERFECT' : 'SLIPPED HIM', e.perfect ? 'great' : 'good');
          buzz(e.perfect ? [14, 30, 14] : 12);
          if (e.blow.away) {
            sparks.scuff(inRing(0, e.blow.id === 'charge' ? 0.9 : 1.1), 40, 1.4);
            lens.jolt(0.8);
            sound('hoof');
          }
          break;
        case 'open':
          if (!known.has('open')) hud.tip('He is wide open. Tap, tap, tap!');
          break;
        case 'stopped':
          hud.word('STOPPED HIM COLD', 'great');
          break;
        case 'hurt':
          rob.chin(p);
          rob.knock(e.blocked ? 0.16 : 0.5, e.blow.beats[0] === 'right' ? -1 : 1);
          sparks.hit(p, e.blocked ? 1 : 1.7, e.blocked ? '#bfe2ff' : '#ff8a6a');
          lens.jolt(e.blocked ? 0.35 : 1);
          stop = e.blocked ? 0.03 : 0.09;
          hud.ouch(e.blocked ? 0.25 : 0.95);
          sound(e.blocked ? 'block' : 'heavy');
          buzz(e.blocked ? 22 : [70, 30, 40]);
          if (e.blocked) hud.word('BLOCKED');
          if (e.blow.away) sparks.scuff(inRing(0, 0.8), 34, 1.3);
          break;
        case 'ready-finisher':
          hud.word("SWIPE UP: GIV'ER", 'great');
          sound('full');
          break;
        case 'rage':
          hud.word(`${foe.name} IS MAD NOW`, 'bad');
          sound(foe.kind === 'person' ? 'slip' : foe.kind === 'moose' ? 'bellow' : 'growl');
          lens.jolt(0.6);
          break;
        case 'floored':
          slow = { rate: 0.4, left: 0.5 };
          sparks.scuff(inRing(0, -0.9), 30);
          break;
        case 'rise':
          hud.word('UP HE GETS', 'great');
          break;
        case 'over':
          over(e.result);
          break;
      }
    };
    const over = (result: Result) => {
      hud.end();
      if (result === 'fled') {
        leaving = real;
        return;
      }
      slow = { rate: 0.3, left: 0.8 };
      leaving = real + (foe.kind === 'person' || result === 'lost' ? 4.2 : 6);
      window.setTimeout(() => {
        if (result === 'won') hud.card(foe.beaten, 'Tap to get on with your day.', 'good');
        else hud.card('ROB IS DOWN', 'Slip first, punch second. Tap to walk it off.', 'bad');
        sound(result === 'won' ? 'cheer' : 'heavy');
      }, 900);
    };

    let hoof = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      real += dt;
      if (real >= leaving) return finish(bout.result ?? 'fled');
      shown += dt;
      if (!on && shown > DROP_S + 0.9) begin();
      fit();
      input.tick();

      if (slow.left > 0) slow.left -= dt;
      stop = Math.max(0, stop - dt);
      const rate = stop > 0 ? 0.03 : slow.left > 0 ? slow.rate : 1;
      const step = dt * rate;
      if (on) {
        // The first time each blow comes, time waits for the answer.
        const { them: foeNow } = bout;
        lesson = foeNow.act === 'tell' && !known.has(foeNow.blow.id) && !(bout.rob.act === 'dodge' && answers(bout.rob.way))
          && foeNow.lands - foeNow.t <= LESSON_S;
        if (!lesson) bout.update(step);
        for (const e of bout.drain()) react(e);
        if (!leavingNow() && bout.them.act !== 'open' && known.has('open') === false && bout.combo > 1 && bout.stamina < 80) learn(known, 'open');
      }
      const moving = lesson ? dt * 0.04 : step;
      clock += moving;
      them.act(bout, moving, clock);
      rob.mark.copy(ring.worldToLocal(them.chin(p)));
      rob.act(bout, moving, clock);
      if (bout.them.act === 'tell' && bout.them.blow.id === 'charge' && (hoof += moving) > 0.3) {
        hoof = 0;
        sparks.scuff(inRing(-0.3, 3.4), 7, 0.7);
      }
      sparks.update(moving);
      hud.update(bout, dt, lesson);
      const floored = bout.rob.act === 'down' || bout.result === 'lost';
      const off = bout.them.act === 'beaten' || (bout.them.act === 'tell' && bout.them.blow.away);
      lens.update(dt, real, Math.min(1, shown / DROP_S), floored ? 'floor' : off ? 'away' : 'close');
      street.film({ camera: lens.camera, at: { x: middle.x, z: middle.z }, reachM: REACH_M, width: w, height: h, timeSec: clock, entities, clear });
      frame = requestAnimationFrame(safely);
    };
    const leavingNow = () => leaving < Infinity;
    // A fault mid-fight must hand the street back, not freeze it.
    const safely = (now: number) => {
      try {
        tick(now);
      } catch (error) {
        input.stop();
        ring.removeFromParent();
        reject(error);
      }
    };
    fit();
    frame = requestAnimationFrame(safely);
    (window as unknown as { __mvtFight?: unknown }).__mvtFight = { bout, begin, known, rob, them };
  });
}
