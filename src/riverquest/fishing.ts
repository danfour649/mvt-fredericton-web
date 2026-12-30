export type Phase =
  'ready' | 'aim' | 'cast' | 'wait' | 'strike' | 'fight' | 'land' | 'caught' | 'release' | 'lost';

export const biteWindow = 1;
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

  get running() {
    return this.phase === 'fight' && (this.age + this.runOffset) % 3.6 > 2.35;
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
    this.distance = this.castLength = 4 + 10 * this.power;
    this.wait = 1.7 + 2 * Math.random();
    this.weight = Math.round((0.7 + this.power * 2 + Math.random() * 2.8) * 100) / 100;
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
        if (this.age >= biteWindow) this.fail('Missed the bite!');
        break;
      case 'fight': {
        const run = this.running;
        const pull = this.held ? (run ? 0.68 : 0.155) : run ? -0.19 : -0.38;
        this.tension += dt * pull;
        if (this.tension >= 1) return this.fail('Line snapped! Ease off on a run.');
        if (this.tension <= 0) return this.fail('Slack line! Reel a little sooner.');
        const gain = this.held ? (run ? 0.24 : 2.45) : run ? -0.82 : -0.12;
        this.distance = Math.min(this.castLength + 2, this.distance - dt * gain);
        this.turn += dt * gain * 4.2;
        if (this.distance <= 0.8) {
          this.catches++;
          this.best = Math.max(this.weight, this.best);
          this.enter('land');
        }
        break;
      }
      case 'land':
        if (this.age >= 0.85) this.enter('caught');
        break;
      case 'release':
        if (this.age >= 1.25) this.enter('ready');
        break;
    }
  }
}
