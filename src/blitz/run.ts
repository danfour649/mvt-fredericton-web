import cards from './trips.json';

export const { stops } = cards;
export const BAND = [0.47, 0.75] as const;
export const GOAL = 1000;
export type Phase = 'ready' | 'playing' | 'paused' | 'won';
export function time(seconds: number) {
  return seconds.toFixed(2) + 's';
}
export function dollars(millions: number) {
  return '$' + (millions * 1_000_000).toLocaleString('en-CA');
}

// A round trip has two explicit legs. Money stays in the case until it returns.
export class Run {
  phase: Phase = 'ready';
  seconds = 0;
  station = 0;
  target = 0;
  progress = 0;
  legTime = 0;
  sprint: 'open' | 'hit' | 'miss' = 'open';
  trips = 0;
  boosts = 0;
  paid = [0, 0, 0, 0];
  line = '';
  headlines: string[] = [];
  private jokes = cards.jokes.map(() => [] as string[]);
  private previous = ['', '', '', ''];

  get spent() {
    return this.paid.reduce((a, b) => a + b);
  }
  get route() {
    return this.target || this.station;
  }
  get moving() {
    return this.station !== this.target;
  }
  get marker() {
    return 1 - Math.abs(1 - ((this.legTime * 1.18) % 2));
  }
  amount(index: number) {
    return Math.min(GOAL - this.spent, stops[index].amount);
  }
  start() {
    this.phase = 'playing';
    this.paid.fill(0);
    this.seconds = this.station = this.target = this.trips = this.boosts = this.progress = this.legTime = 0;
    this.sprint = 'open';
    this.line = '';
    this.headlines = [];
    // Begin with a full deck even when the previous run ended early.
    for (const bag of this.jokes) bag.length = 0;
  }
  leave(index: number) {
    if (this.phase !== 'playing' || this.moving || !stops[index] || !!index === !!this.station) return false;
    this.target = index;
    this.progress = this.legTime = 0;
    this.sprint = 'open';
    return true;
  }
  dash() {
    if (this.phase !== 'playing' || !this.moving || this.sprint !== 'open') return;
    if (this.marker >= BAND[0] && this.marker <= BAND[1]) {
      this.sprint = 'hit';
      this.boosts++;
    } else this.sprint = 'miss';
    return this.sprint === 'hit';
  }
  // Billions are represented in whole millions. Time is in seconds of active play.
  advance(dt: number) {
    if (this.phase !== 'playing' || dt <= 0) return false;
    if (!this.moving) {
      this.seconds += dt;
      return false;
    }
    const duration = stops[this.route].seconds / (this.sprint === 'hit' ? 2.5 : 1);
    const left = (1 - this.progress) * duration;
    const win = this.target === 0 && this.spent + this.amount(this.station) === GOAL;
    this.seconds += win ? Math.min(dt, left) : dt;
    this.legTime += dt;
    this.progress = Math.min(1, this.progress + dt / duration);
    if (dt < left && this.progress < 1) return false;
    if (this.target === 0) {
      this.trips++;
      this.paid[this.station] += this.amount(this.station);
      if (win) this.phase = 'won';
    }
    this.station = this.target;
    this.progress = 0;
    this.line = this.nextLine(this.station);
    this.headlines.push(this.line);
    return true;
  }
  private nextLine(index: number) {
    const bag = this.jokes[index];
    if (!bag.length) {
      bag.push(...cards.jokes[index]);
      for (let j = bag.length - 1; j; j--) {
        const i = Math.floor(Math.random() * (j + 1));
        [bag[j], bag[i]] = [bag[i], bag[j]];
      }
      if (bag.at(-1) === this.previous[index]) bag.unshift(bag.pop()!);
    }
    return (this.previous[index] = bag.pop()!);
  }
}
