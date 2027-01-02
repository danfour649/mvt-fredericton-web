export type Phase =
  | 'ready'
  | 'aim'
  | 'cast'
  | 'wait'
  | 'strike'
  | 'fight'
  | 'land'
  | 'caught'
  | 'cook'
  | 'meal'
  | 'release'
  | 'lost'
  | 'raid'
  | 'stolen'
  | 'break'
  | 'toast';

// Both the unattended break and the toast after a tap play three sips or puffs.
export const BREAK_BEATS = 3;
export const BREAK_BEAT_SECONDS = 10;
export const BREAK_SECONDS = BREAK_BEATS * BREAK_BEAT_SECONDS;

export const levels = [
  {
    species: 'Yellow perch',
    place: 'Killarney Lake',
    kg: 0.65,
    size: 0.66,
    bite: 1.75,
    reel: 3.4,
    gear: 'Worm & float',
    base: 4,
    span: 10,
    tolerance: 1,
    style: 'Dock',
  },
  {
    species: 'Smallmouth bass',
    place: 'Grand Lake',
    kg: 2.4,
    size: 0.82,
    bite: 1.35,
    reel: 3,
    gear: 'Crankbait',
    base: 6,
    span: 13,
    tolerance: 0.44,
    style: 'Dock',
  },
  {
    species: 'Atlantic salmon',
    place: 'Nashwaak River',
    kg: 6,
    size: 1,
    bite: 0.97,
    reel: 2.45,
    gear: 'Black Dose fly',
    base: 7,
    span: 13,
    tolerance: 0.18,
    style: 'Wading',
  },
  {
    species: 'Atlantic sturgeon',
    place: 'Saint John River',
    kg: 15,
    size: 1.15,
    bite: 0.86,
    reel: 2.35,
    gear: 'Bottom rig',
    base: 9,
    span: 15,
    tolerance: 0.145,
    style: 'Canoe',
  },
  {
    species: 'Blue shark',
    place: 'Bay of Fundy',
    kg: 26,
    size: 1.26,
    bite: 0.76,
    reel: 2.25,
    gear: 'Wire & mackerel',
    base: 12,
    span: 18,
    tolerance: 0.12,
    style: 'Offshore',
  },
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
  photographed = false;
  slipped = false;

  // Give a first-time player extra time to find the camera. The landing
  // already counted, so an escape only ends the photo opportunity.
  get photoWindow() {
    return this.catches <= 1 ? 22 : 14;
  }
  get remaining() {
    return Math.max(0, this.photoWindow - this.age);
  }
  get guiding() {
    return this.phase === 'ready' && this.level === 0 && this.catches === 0;
  }
  get idleTime() {
    if (this.phase !== 'ready' && this.phase !== 'lost') return 0;
    // After the tutorial, leave more time to line up a jumping fish
    // before Rob turns away from the water.
    return this.guiding ? this.age % 12 : Math.max(0, (this.age % 20) - 4);
  }
  get wriggle() {
    if (this.phase !== 'caught' || this.photographed) return 0;
    const beat = this.age % 2.4;
    return this.remaining < 3 ? 1 : Math.sin(Math.PI * clamp((beat - 0.65) / 0.75)) ** 2 * 0.67;
  }
  takePhoto() {
    if (this.phase === 'caught') this.photographed = true;
  }
  best = 0;
  turn = 0;
  runOffset = 0;

  level = 0;
  unlocked = 0;
  score = 0;
  points = 0;
  completed = false;
  highScore = 0;
  record = false;
  aimX = 0.68;
  riseX = 0.68;
  risePower = 0.55;
  defended = false;
  fightTime = 0;
  reeling = 0;
  crank = 0;
  get stroke() {
    return this.fightTime * (3.95 - this.level * 0.24);
  }
  keyboard = false;
  private attacked = false;
  private easing = false;
  windup = 0;
  private attackAt = 0;
  breaksEnabled = false;
  souvenirs = new Set<string>();
  timed = false;
  get beer() {
    return this.level % 2 === 0;
  }
  get brand() {
    return this.beer ? 'Alpine' : 'Player’s';
  }
  get marker() {
    return 0.5 - 0.5 * Math.cos(this.age * 3.6);
  }
  get predator() {
    return this.level === lastLevel ? 'Orca' : this.level === 2 ? 'Black bear' : 'Bald eagle';
  }
  // One chance to pull away as the animal reaches the line.
  raidCenter = 0.63;
  get raidRadius() {
    return Math.min(1 - this.raidCenter, 0.2 - 0.022 * this.level + (this.keyboard ? 0.08 : 0));
  }
  get canDefend() {
    return Math.abs(this.age / this.raidWindow - this.raidCenter) <= this.raidRadius;
  }
  get dining() {
    return this.phase === 'cook' || this.phase === 'meal';
  }
  keep() {
    if (this.phase !== 'caught') return;
    this.held = false;
    this.enter('cook');
  }
  private finishCatch() {
    if (this.level < lastLevel && this.breaksEnabled) this.enter('break');
    else this.advance();
  }
  get raidWindow() {
    return 2.1 - 0.23 * this.level;
  }
  get flightTime() {
    return 0.68 + this.power * 0.43 + [0, 0.08, 0.33, 0.17, 0.28][this.level];
  }
  get releaseTime() {
    return [0.35, 0.32, 0.64, 0.46, 0.51][this.level];
  }
  get targetDistance() {
    return this.stage.base + this.risePower * this.stage.span;
  }
  get accuracy() {
    return Math.hypot(this.power - this.risePower, (this.aimX - this.riseX) * 1.55);
  }
  get onTarget() {
    return this.accuracy <= this.stage.tolerance;
  }
  get startRun() {
    return 2.35 - this.level * 0.13;
  }
  get runDuration() {
    return 1.25 + 0.05 * this.level;
  }
  get jump() {
    return this.running ? Math.sin((Math.PI * (this.runTime - this.startRun)) / this.runDuration) : 0;
  }
  aimAt(x: number) {
    // Aiming interrupts the reminder, but never reset a held cast's power clock.
    if (this.phase === 'ready' || this.phase === 'lost') this.age = 0;
    if (['ready', 'lost', 'aim'].includes(this.phase)) this.aimX = clamp(x, 0.49, 0.88);
  }
  private newRise() {
    this.aimX = 0.68;
    this.riseX = 0.525 + Math.random() * 0.32;
    this.risePower = 0.28 + 0.5 * Math.random();
  }
  skipBreak() {
    if (this.phase === 'break' || this.phase === 'toast') this.advance();
  }
  beginBreak(level = this.level) {
    this.breaksEnabled = true;
    this.level = level;
    this.enter('break');
  }
  private advance() {
    this.enter('ready');
    this.select(Math.min(lastLevel, this.level + 1));
  }

  get stage() {
    return levels[this.level];
  }
  get size() {
    return this.stage.size * (0.87 + (0.13 * this.weight) / this.stage.kg);
  }
  get range() {
    return this.stage.base + this.power * this.stage.span;
  }

  select(level: number) {
    if (!Number.isInteger(level) || level < 0 || level > this.unlocked || level > lastLevel) return;
    if (this.phase !== 'ready' && this.phase !== 'lost') return;
    this.level = level;
    this.newRise();
    this.enter('ready');
  }

  get runTime() {
    return (this.fightTime + this.runOffset) % (this.startRun + this.runDuration);
  }
  get easeOff() {
    return this.easing;
  }
  get running() {
    return this.phase === 'fight' && this.runTime > this.startRun;
  }

  private enter(phase: Phase) {
    this.age = 0;
    this.phase = phase;
  }

  private saveFish() {
    this.defended = true;
    this.tension = 0.43;
    this.enter('fight');
  }

  press(keyboard = false) {
    if (this.held) return;
    // Keep the timing band fixed for the whole encounter.
    if (this.phase !== 'raid') this.keyboard = keyboard;
    this.held = true;
    switch (this.phase) {
      case 'ready':
      case 'lost':
        this.power = 0;
        this.attacked = this.defended = false;
        this.fightTime = 0;
        this.easing = false;
        this.enter('aim');
        break;
      case 'wait':
        this.fail('Too soon! Wait for the dip.');
        break;
      case 'strike':
        this.reeling = this.crank = 0;
        this.tension = 0.37;
        this.runOffset = Math.random() * 0.55;
        this.attackAt = this.castLength * (0.35 + 0.25 * Math.random());
        this.enter('fight');
        break;
      case 'meal':
        this.finishCatch();
        break;
      case 'raid':
        if (!this.canDefend) {
          this.enter('stolen');
          break;
        }
        this.saveFish();
        break;
      case 'break':
        this.timed = Math.abs(this.marker - 0.5) < 0.15;
        if (this.timed) this.souvenirs.add(this.brand);
        this.enter('toast');
        break;
      case 'caught':
        this.enter('release');
        break;
    }
  }

  lift(cancel = false) {
    // If the reel key was already down, its release is a deliberate edge.
    // Blur, pause and pointer cancellation never count as a defence.
    if (this.held && this.keyboard && !cancel && this.phase === 'raid' && this.canDefend)
      this.saveFish();
    this.held = false;
    if (this.phase !== 'aim') return;
    if (cancel) return this.enter('ready');
    this.windup = this.age;
    this.distance = this.castLength = this.range;
    this.wait = 1.1 + 1.65 * Math.random();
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
        this.power = 0.5 - 0.5 * Math.cos((this.age / 1.3) * Math.PI);
        break;
      case 'cast':
        if (this.age >= this.releaseTime + this.flightTime) this.enter('wait');
        break;
      case 'wait':
        if (!this.onTarget && this.age > 0.86) {
          if (Math.abs(this.aimX - this.riseX) * 1.55 > this.stage.tolerance)
            this.fail('Off line · Tap the rise to aim');
          else
            this.fail(
              this.power > this.risePower ? 'Too far · Release earlier' : 'Too short · Hold longer',
            );
        } else if (this.age >= this.wait) this.enter('strike');
        break;
      case 'strike':
        if (this.age >= this.stage.bite) this.fail('Missed the bite!');
        break;
      case 'raid':
        if (this.age >= this.raidWindow) this.enter('stolen');
        break;
      case 'stolen':
        if (this.age >= 1.35) this.fail(this.predator + ' stole the catch!');
        break;
      case 'break':
      case 'toast':
        if (this.age >= BREAK_SECONDS) this.advance();
        break;
      case 'fight': {
        this.fightTime += dt;
        const run = this.running;
        this.reeling += (Number(this.held) - this.reeling) * (1 - Math.exp(-dt * 9));
        // Wind faster on the downstroke, slower while lifting against the fish.
        this.crank += dt * this.reeling * (run ? 3.7 : 8.4 - 4.6 * Math.sin(this.stroke));
        const difficulty = this.level / lastLevel;
        const pull = this.held
          ? run
            ? 0.46 + difficulty * 0.46
            : 0.12 + difficulty * (0.13 + 0.05 * Math.sin(this.fightTime * 5))
          : run
            ? -0.15 - difficulty * 0.11
            : -0.27 - difficulty * 0.22;
        this.tension += dt * pull;
        // Separate switch points give the player time to respond without
        // flashing between reel and ease cues around a single threshold.
        this.easing = run
          ? this.tension > (this.easing ? 0.22 : 0.44)
          : this.tension > (this.easing ? 0.51 : 0.72);
        if (this.tension >= 1) return this.fail('Line snapped! Ease off on a run.');
        if (this.tension <= 0) return this.fail('Slack line! Reel a little sooner.');
        const gain = this.held
          ? run
            ? 0.24 - difficulty * 0.48
            : this.stage.reel
          : run
            ? -0.42 - difficulty * 0.6
            : -0.12;
        this.distance = Math.min(this.castLength + 2, this.distance - dt * gain);
        this.turn += dt * gain * 4.2;
        if (this.level > 0 && !this.attacked && this.distance <= this.attackAt) {
          this.attacked = true;
          this.raidCenter = 0.53 + 0.22 * Math.random();
          this.enter('raid');
          break;
        }
        if (this.distance <= 0.8) {
          this.catches++;
          this.slipped = this.photographed = false;
          this.points = Math.round(
            (this.level + 1) *
              (100 +
                (100 * this.weight) / this.stage.kg +
                this.power * 50 +
                (this.defended ? 50 : 0) +
                75 * clamp(1 - this.accuracy / 0.13)),
          );
          this.score += this.points;
          this.record = this.score > this.highScore;
          this.highScore = Math.max(this.highScore, this.score);
          this.unlocked = Math.max(this.unlocked, Math.min(lastLevel, this.level + 1));
          if (this.level === lastLevel) this.completed = true;
          this.best = Math.max(this.weight, this.best);
          this.enter('land');
        }
        break;
      }
      case 'cook':
        if (this.age >= 4.8) this.enter('meal');
        break;
      case 'land':
        if (this.age >= 0.85) this.enter('caught');
        break;
      case 'caught':
        if (!this.photographed && this.remaining <= 0) {
          this.slipped = true;
          this.enter('release');
        }
        break;
      case 'release':
        if (this.age >= 1.25) this.finishCatch();
        break;
    }
  }
}
