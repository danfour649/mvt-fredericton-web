/**
 * Fingers, keys and pads into the five things Rob can do.
 *
 * There are no on-screen buttons. The whole screen is the control: tap to
 * punch, swipe to slip, swipe up to wind one up, keep a finger down to cover
 * up. A swipe is called the moment the finger has clearly moved, not when it
 * lifts, because 80 ms is the difference between slipping an antler and not.
 */
import type { Swipe } from './foes';

export interface Moves {
  tap(): void;
  swipe(way: Swipe): void;
  guard(on: boolean): void;
}

const SWIPE_PX = 26;
/** Further travel before the same finger can swipe again. */
const AGAIN_PX = 64;
const HOLD_MS = 170;

interface Finger {
  x: number;
  y: number;
  since: number;
  swiped: boolean;
  holding: boolean;
}

/** Reads raw touches. Knows nothing of the page, so it can be tested. */
export class TouchReader {
  private fingers = new Map<number, Finger>();
  private moves: Moves;

  constructor(moves: Moves) {
    this.moves = moves;
  }

  down(id: number, x: number, y: number, now: number) {
    this.fingers.set(id, { x, y, since: now, swiped: false, holding: false });
  }

  move(id: number, x: number, y: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    const dx = x - f.x, dy = y - f.y;
    if (Math.hypot(dx, dy) < (f.swiped ? AGAIN_PX : SWIPE_PX)) return;
    this.release(f);
    f.swiped = true;
    f.x = x;
    f.y = y;
    this.moves.swipe(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  }

  up(id: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    if (f.holding) this.release(f);
    else if (!f.swiped) this.moves.tap();
  }

  /** Lost to the system: a call, a gesture bar. Never a punch. */
  cancel(id: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.fingers.delete(id);
    this.release(f);
  }

  /** Once a frame: a finger that stays put becomes a guard. */
  tick(now: number) {
    for (const f of this.fingers.values()) {
      if (f.swiped || f.holding || now - f.since < HOLD_MS) continue;
      f.holding = true;
      this.moves.guard(true);
    }
  }

  private release(f: Finger) {
    if (!f.holding) return;
    f.holding = false;
    if (![...this.fingers.values()].some((o) => o.holding)) this.moves.guard(false);
  }
}

const KEYS: Record<string, Swipe | 'tap' | 'guard'> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'up', KeyW: 'up', KeyK: 'up', Space: 'tap', KeyJ: 'tap', Enter: 'tap',
  ShiftLeft: 'guard', ShiftRight: 'guard', KeyL: 'guard',
};
/** Standard gamepad buttons: A or X punch, Y winds up, B or a trigger guards. */
const PAD: Record<number, Swipe | 'tap' | 'guard'> = {
  0: 'tap', 2: 'tap', 3: 'up', 1: 'guard', 5: 'guard', 7: 'guard', 12: 'up', 13: 'down', 14: 'left', 15: 'right',
};

/** Hook a screen up to the moves. Returns tick and a way to let go. */
export function listen(screen: HTMLElement, moves: Moves, leave: () => void) {
  const reader = new TouchReader(moves);
  const stop = new AbortController(), on = { signal: stop.signal };
  const press = (what: Swipe | 'tap' | 'guard') => {
    if (what === 'tap') moves.tap();
    else if (what === 'guard') moves.guard(true);
    else moves.swipe(what);
  };
  screen.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    screen.setPointerCapture(e.pointerId);
    reader.down(e.pointerId, e.clientX, e.clientY, performance.now());
  }, on);
  screen.addEventListener('pointermove', (e) => reader.move(e.pointerId, e.clientX, e.clientY), on);
  screen.addEventListener('pointerup', (e) => reader.up(e.pointerId), on);
  screen.addEventListener('pointercancel', (e) => reader.cancel(e.pointerId), on);
  screen.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  // Captured, so the street never hears a key pressed here. Releases do get
  // through: a key held into the fight must not stay stuck down after it.
  window.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.code === 'Escape') return leave();
    const what = KEYS[e.code];
    if (!what) return;
    e.preventDefault();
    if (!e.repeat) press(what);
  }, { ...on, capture: true });
  window.addEventListener('keyup', (e) => {
    if (KEYS[e.code] === 'guard') moves.guard(false);
  }, { ...on, capture: true });

  const held = new Set<number>();
  const pad = () => {
    const p = navigator.getGamepads?.().find((g) => g?.connected);
    if (!p) return;
    p.buttons.forEach((b, i) => {
      if (b.pressed === held.has(i)) return;
      if (b.pressed) held.add(i);
      else held.delete(i);
      const what = PAD[i];
      if (b.pressed && what) press(what);
      else if (what === 'guard') moves.guard(false);
    });
  };
  return {
    tick() {
      reader.tick(performance.now());
      pad();
    },
    stop: () => stop.abort(),
  };
}
