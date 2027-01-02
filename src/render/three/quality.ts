/** Pixels we are willing to shade, from a good desktop down to an old phone. */
const BUDGETS = [2.6e6, 1.9e6, 1.35e6, 0.95e6, 0.65e6];
const SLOW_MS = 23;
const PATIENCE_MS = 1400;

/**
 * Picks the sharpest picture the machine can keep up with. It starts high
 * and steps down after a sustained slow spell, never up again, so the
 * picture does not hunt back and forth.
 */
export class Quality {
  private level = 0;
  private last = 0;
  private slow = 0;
  private smooth = 16;

  /** Call once a frame. True when the level has just dropped. */
  tick(now: number): boolean {
    const dt = now - this.last;
    this.last = now;
    if (dt <= 0 || dt > 250) return false; // a hidden tab, not a slow one
    this.smooth += (dt - this.smooth) * 0.06;
    this.slow = this.smooth > SLOW_MS ? this.slow + dt : 0;
    if (this.slow < PATIENCE_MS || this.level === BUDGETS.length - 1) return false;
    this.level++;
    this.slow = 0;
    this.smooth = 16;
    return true;
  }

  get shadowSize() {
    return this.level < 2 ? 2048 : 1024;
  }

  /** Device pixels per CSS pixel for a canvas this big. */
  ratio(w: number, h: number, dpr: number) {
    return Math.min(dpr || 1, 2, Math.sqrt(BUDGETS[this.level] / (w * h)));
  }
}
