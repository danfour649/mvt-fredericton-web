/**
 * HUD layout — keeps the 2D game's on-screen pieces off each other.
 *
 * Why this exists: every top-anchored piece (score strip, gear line,
 * pager, banner, toast, ? disc) used to sit at a fixed offset under the
 * header, so anything taller than its drawn size printed over the next
 * one down: a long mission, the in-car speed line, or the Messenger /
 * Facebook in-app browser, which multiplies all text by the phone's
 * font-size setting (Daniel's 2026-12-24 phone shot: about 1.7x).
 *
 *  - Text: --hud-k lets HUD text grow only as far as the screen has
 *    room for; --hud-pin holds art (stamp, arrow) at its drawn size.
 *  - Stacking: on touch screens each row starts where the one above
 *    really ends. The old offsets stay as minimums, so a layout that
 *    was already clear doesn't move.
 *  - Arrow: the objective arrow slides along the edge to a clear spot.
 *
 * The maths is pure and tested; createHudLayout() is the DOM glue.
 */

export interface Rect { l: number; t: number; r: number; b: number }

/** The most HUD text may be enlarged on a full-width phone. */
export const HUD_TEXT_MAX = 1.25;

/** Multiplier for HUD font sizes: 1 at normal text, below 1 where the
 *  browser enlarges text past what this screen can hold. */
export function hudTextScale(enlargement: number, shortSidePx: number): number {
  const cap = Math.max(1, Math.min(HUD_TEXT_MAX, shortSidePx / 300));
  return Math.min(1, cap / Math.max(0.1, enlargement));
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
}

/** Nearest point to (x, y) inside `bounds` where a box of half-size
 *  `half` touches no obstacle. Falls back to the clamped point. */
export function clearSpot(
  x: number, y: number, half: number, bounds: Rect, obstacles: readonly Rect[],
): { x: number; y: number } {
  const cx = Math.max(bounds.l, Math.min(bounds.r, x));
  const cy = Math.max(bounds.t, Math.min(bounds.b, y));
  const free = (px: number, py: number): boolean =>
    !obstacles.some((o) => overlaps({ l: px - half, t: py - half, r: px + half, b: py + half }, o));
  if (free(cx, cy)) return { x: cx, y: cy };
  const xs = [cx];
  const ys = [cy];
  for (const o of obstacles) {
    xs.push(o.l - half, o.r + half);
    ys.push(o.t - half, o.b + half);
  }
  let best = { x: cx, y: cy };
  let bestD = Infinity;
  for (const px of xs) {
    if (px < bounds.l || px > bounds.r) continue;
    for (const py of ys) {
      if (py < bounds.t || py > bounds.b) continue;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestD && free(px, py)) {
        bestD = d;
        best = { x: px, y: py };
      }
    }
  }
  return best;
}

/** Room kept under the pager for a two-line toast. */
const NOTE_ROOM = 48;
const GAP = 6;

export interface HudLayout {
  /** Call once per frame; does nothing unless something changed size. */
  frame(): void;
  /** Where the objective arrow can sit without covering anything. */
  arrowSpot(x: number, y: number): { x: number; y: number };
}

export function createHudLayout(): HudLayout {
  const el = (id: string): HTMLElement => {
    const e = document.getElementById(id);
    if (!e) throw new Error(`HUD layout: missing #${id}`);
    return e;
  };
  const header = el('site-header');
  const topbar = el('topbar');
  const score = el('hud-score');
  const lives = el('hud-lives');
  const stars = el('hud-stars');
  const gear = el('hud-gear');
  const speed = el('hud-speed');
  const readout = el('input-readout');
  const pager = el('pager');
  const pagerShow = el('pager-show');
  const brief = el('hud-brief');
  const objective = el('hud-objective');
  const banner = el('car-banner');
  const toast = el('hud-toast');
  const help = el('help-toggle');
  const radio = el('gradio');
  const stick = el('stick-base');
  const hints = [el('follow-hint'), el('drag-hint')];
  const buttons = [...document.querySelectorAll<HTMLElement>('#ctl-right button, #ctl-buttons button')]
    .filter((b) => !radio.contains(b));
  const root = document.documentElement;
  const touch = window.matchMedia('(pointer: coarse)');
  const sideways = window.matchMedia('(max-height: 500px) and (orientation: landscape)');

  let obstacles: Rect[] = [];
  let arrowTop = 0;
  let dirty = true;
  let resized = true;

  const rect = (e: HTMLElement): Rect | null => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
  };
  const rects = (es: readonly HTMLElement[]): Rect[] =>
    es.map(rect).filter((r): r is Rect => r !== null);
  const setPx = (name: string, v: number): void => {
    root.style.setProperty(name, `${Math.round(v)}px`);
  };

  function measureText(): void {
    const probe = document.createElement('div');
    probe.className = 'text-probe';
    probe.textContent = 'M';
    document.body.appendChild(probe);
    const enlargement = probe.offsetHeight / 100 || 1;
    probe.remove();
    const k = hudTextScale(enlargement, Math.min(window.innerWidth, window.innerHeight));
    root.style.setProperty('--hud-k', k.toFixed(3));
    root.style.setProperty('--hud-pin', Math.min(1, 1 / enlargement).toFixed(3));
  }

  /** Top of the first of `blocks` under the strip l..r. */
  const ceiling = (blocks: readonly Rect[], l: number, r: number): number =>
    blocks.reduce((m, b) => (b.l < r && l < b.r ? Math.min(m, b.t) : m), window.innerHeight);

  function stack(): void {
    const top = header.offsetHeight;
    const rowOne = Math.max(...rects([score, lives, stars]).map((r) => r.b), top);
    setPx('--hud-help-y', Math.max(top + 46, rowOne + 3));
    const heartsBottom = Math.max(...rects([lives, stars]).map((r) => r.b), top);
    const speedBox = rect(speed);
    const gearY = Math.max(heartsBottom, speedBox?.b ?? 0) + 2;
    setPx('--hud-gear-y', gearY);
    let y = gearY;
    if (!gear.hidden) y += gear.offsetHeight + GAP;
    // Sideways, the gear line is far off to the right of these two.
    let leftY = sideways.matches ? gearY : y;
    setPx('--hud-readout-y', leftY);
    if (!readout.hidden) leftY += readout.offsetHeight + GAP;
    const rowsEnd = sideways.matches ? y : leftY;
    // Sit the pager directly under the cash, even when a speed row
    // makes the rest of the top strip taller.
    const pagerY = score.getBoundingClientRect().bottom + 4;
    setPx('--hud-pager-y', pagerY);

    const blocks = rects([...buttons, ...hints, stick, radio]);
    const openPager = pager.hidden ? (pagerShow.hidden ? null : pagerShow) : pager;

    const notes = [banner, toast].filter((n) => n.offsetHeight > 0);
    const total = notes.reduce((s, n) => s + n.offsetHeight + GAP, 0);
    // Keep room for a toast that isn't up yet, so the brief doesn't
    // change length every time one comes and goes.
    const spare = Math.max(total, radio.hidden ? NOTE_ROOM : 0);
    const noteLeft = sideways.matches ? toast.getBoundingClientRect().left : 12;
    const noteFloor = ceiling(blocks, noteLeft, window.innerWidth - 12);

    // A long brief gives up lines, then goes, before the pager reaches
    // the controls; the objective and the timer always stay.
    brief.style.removeProperty('-webkit-line-clamp');
    brief.classList.remove('hud-no-room');
    if (openPager === pager) {
      const p = pager.getBoundingClientRect();
      const own = ceiling(blocks, p.left, p.right) - GAP;
      const floor = sideways.matches ? own : Math.min(own, noteFloor - GAP - spare);
      for (let n = 6; n >= 1 && pagerY + pager.offsetHeight > floor; n--) {
        brief.style.setProperty('-webkit-line-clamp', String(n));
      }
      if (objective.textContent && pagerY + pager.offsetHeight > floor) brief.classList.add('hud-no-room');
    }

    // Banner, then toast: under the pager on an upright phone, beside
    // it on a phone turned sideways.
    let noteY = rowsEnd;
    if (!sideways.matches && openPager) noteY = pagerY + openPager.offsetHeight + GAP;
    noteY = Math.max(gearY, Math.min(noteY, noteFloor - total));
    setPx('--hud-banner-y', noteY);
    if (banner.offsetHeight > 0) noteY += banner.offsetHeight + GAP;
    // 196 px under the header is the toast's usual line; use it when free.
    if (!sideways.matches) noteY = Math.max(noteY, Math.min(top + 196, noteFloor - toast.offsetHeight - GAP));
    setPx('--hud-toast-y', noteY);
    // No room above the buttons at full width: keep to their left.
    const right = window.innerWidth - 12;
    const inWay = sideways.matches ? [] : [...blocks, ...rects([help])]
      .filter((b) => noteY < b.b && b.t < noteY + toast.offsetHeight && b.l > right / 3);
    setPx('--hud-toast-r', window.innerWidth - Math.min(right, ...inWay.map((b) => b.l - GAP)));
  }

  /** Whatever still sits under the open radio, or under a banner or
   *  toast with nowhere else to go, steps aside until it's clear. */
  function stepAside(): void {
    const r = rect(radio);
    const notes = rects([banner, toast]);
    const lines = [gear, readout, pager, pagerShow];
    for (const e of [...lines, help, stick, ...hints, banner, toast]) {
      const box = rect(e);
      e.classList.toggle('hud-aside', !!box && (
        (!!r && overlaps(box, r)) || (lines.includes(e) && notes.some((n) => overlaps(box, n)))));
    }
  }

  function layout(): void {
    if (resized) {
      resized = false;
      measureText();
    }
    // Pager sits under the cash on every screen. Touch screens also
    // stack the banner, toast and controls around it.
    setPx('--hud-pager-y', score.getBoundingClientRect().bottom + 4);
    const heartsBottom = Math.max(...rects([lives, stars]).map((r) => r.b), header.offsetHeight);
    const speedBox = rect(speed);
    setPx('--hud-gear-y', Math.max(heartsBottom, speedBox?.b ?? 0) + 2);
    if (touch.matches) {
      stack();
      stepAside();
    }
    arrowTop = Math.max(header.offsetHeight + 5, topbar.getBoundingClientRect().bottom);
    obstacles = rects([
      ...buttons, ...hints, stick, radio, help, gear, readout, pager, pagerShow, banner, toast,
    ]);
  }

  const watch = new ResizeObserver(() => { dirty = true; });
  for (const e of [
    header, topbar, score, lives, stars, speed, gear, readout, pager, pagerShow, banner, toast,
    help, radio, stick, ...hints, ...buttons,
  ]) watch.observe(e);
  window.addEventListener('resize', () => { dirty = true; resized = true; });
  measureText();

  return {
    frame() {
      if (!dirty) return;
      dirty = false;
      layout();
    },
    arrowSpot(x, y) {
      const half = 17;
      const edge = 30;
      return clearSpot(x, y, half, {
        l: edge,
        t: arrowTop + half,
        r: window.innerWidth - edge,
        b: window.innerHeight - edge,
      }, obstacles);
    },
  };
}
