export type Phase =
  'ready' | 'aim' | 'cast' | 'wait' | 'strike' | 'fight' | 'land' | 'caught' | 'release' | 'lost';

export const levels = [
  { species: 'Yellow perch', place: 'Killarney Lake', kg: 0.65, size: 0.66, bite: 1.85, reel: 3.4 },
  { species: 'Smallmouth bass', place: 'Grand Lake', kg: 2.4, size: 0.82, bite: 1.55, reel: 3.0 },
  { species: 'Atlantic salmon', place: 'Nashwaak River', kg: 6, size: 1, bite: 1.3, reel: 2.7 },
  { species: 'Atlantic sturgeon', place: 'Saint John River', kg: 15, size: 1.15, bite: 1.1, reel: 2.5 },
  { species: 'Blue shark', place: 'Bay of Fundy', kg: 26, size: 1.26, bite: 0.95, reel: 2.35 },
] as const;
export const lastLevel = levels.length - 1;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Distances in metres. Input edges drive the transitions so a held cast
// cannot strike a fish, and a held reel cannot release a catch.
export class Fishing {
  phase: Phase = 'ready';
  age = 0;
  held = false;
  power = 0;
  wait = 0;
  distance = 0;
  castLength = 0;
  tension = 0;
  weight = 0;
  lost = '';
  catches = 0;
  best = 0;
  turn = 0;
  runOffset = 0;

  level = 0;
  unlocked = 0;
  score = 0;
  points = 0;
  completed = false;

  get stage() {
    return levels[this.level];
  }
  get size() {
    return this.stage.size * (0.87 + (0.13 * this.weight) / this.stage.kg);
  }
  get range() {
    return 4 + this.level * 1.1 + this.power * 10;
  }

  select(level: number) {
    if (!Number.isInteger(level) || level < 0 || level > this.unlocked || level > lastLevel) return;
    if (this.phase !== 'ready' && this.phase !== 'lost') return;
    this.level = level;
    this.enter('ready');
  }

  get runTime() {
    return (this.age + this.runOffset) % 3.6;
  }
  get easeOff() {
    return this.tension > 0.73 || (this.running && this.tension > 0.25);
  }
  get running() {
    return this.phase === 'fight' && this.runTime > 2.35;
  }

  private enter(phase: Phase) {
    this.age = 0;
    this.phase = phase;
  }

  press() {
    if (this.held) return;
    this.held = true;
    switch (this.phase) {
      case 'ready':
      case 'lost':
        this.power = 0;
        this.enter('aim');
        break;
      case 'wait':
        this.fail('Too soon! Wait for the dip.');
        break;
      case 'strike':
        this.tension = 0.37;
        this.runOffset = Math.random() * 0.55;
        this.enter('fight');
        break;
      case 'caught':
        this.enter('release');
        break;
    }
  }

  lift(cancel = false) {
    this.held = false;
    if (this.phase !== 'aim') return;
    if (cancel) return this.enter('ready');
    this.distance = this.castLength = this.range;
    this.wait = 1.7 + 2 * Math.random();
    this.weight =
      Math.round(this.stage.kg * (0.35 + this.power * 0.35 + Math.random() * 0.3) * 100) / 100;
    this.enter('cast');
  }

  private fail(reason: string) {
    this.lost = reason;
    this.enter('lost');
  }

  step(dt: number) {
    this.age += dt;
    switch (this.phase) {
      case 'aim':
        this.power = 0.5 - 0.5 * Math.cos((Math.min(this.age, 1.3) / 1.3) * Math.PI);
        break;
      case 'cast':
        if (this.age >= 1) this.enter('wait');
        break;
      case 'wait':
        if (this.age >= this.wait) this.enter('strike');
        break;
      case 'strike':
        if (this.age >= this.stage.bite) this.fail('Missed the bite!');
        break;
      case 'fight': {
        const run = this.running;
        const difficulty = this.level / lastLevel;
        const pull = this.held
          ? run
            ? 0.45 + difficulty * 0.3
            : 0.12 + difficulty * 0.06
          : run
            ? -0.15 - difficulty * 0.05
            : -0.27 - difficulty * 0.13;
        this.tension += dt * pull;
        if (this.tension >= 1) return this.fail('Line snapped! Ease off on a run.');
        if (this.tension <= 0) return this.fail('Slack line! Reel a little sooner.');
        const gain = this.held ? (run ? 0.24 : this.stage.reel) : run ? -0.42 - difficulty * 0.6 : -0.12;
        this.distance = Math.min(this.castLength + 2, this.distance - dt * gain);
        this.turn += dt * gain * 4.2;
        if (this.distance <= 0.8) {
          this.catches++;
          this.points = Math.round(
            (this.level + 1) * (100 + (100 * this.weight) / this.stage.kg + this.power * 50),
          );
          this.score += this.points;
          this.unlocked = Math.max(this.unlocked, Math.min(lastLevel, this.level + 1));
          if (this.level === lastLevel) this.completed = true;
          this.best = Math.max(this.weight, this.best);
          this.enter('land');
        }
        break;
      }
      case 'land':
        if (this.age >= 0.85) this.enter('caught');
        break;
      case 'release':
        if (this.age >= 1.25) {
          this.enter('ready');
          this.select(Math.min(lastLevel, this.level + 1));
        }
        break;
    }
  }
}
