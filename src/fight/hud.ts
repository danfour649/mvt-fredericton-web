/** Everything drawn over the fight: health, the cue for a blow on its way,
 *  a word when something good or bad happens, and the cards at each end. */
import './fight.css';
import type { Foe, Swipe } from './foes';
import { countLeft, risen, type Bout } from './rules';

const TURN: Record<Swipe, number> = { left: 180, right: 0, up: -90, down: 90 };
const SAY: Record<Swipe, string> = { left: 'SLIP LEFT', right: 'SLIP RIGHT', up: 'WIND UP', down: 'HOP BACK' };

const PAGE = /* html */ `
  <div class="f-hurt"></div>
  <div class="f-top">
    <div class="f-plate f-you"><b>ROB</b><div class="f-bar"><i class="f-ghost"></i><i class="f-fill"></i></div><div class="f-wind"><i></i></div></div>
    <div class="f-plate f-them"><b></b><div class="f-bar"><i class="f-ghost"></i><i class="f-fill"></i></div></div>
  </div>
  <button type="button" class="f-leave" aria-label="Back off from the fight">Back off</button>
  <div class="f-cue" hidden>
    <svg viewBox="-60 -60 120 120" aria-hidden="true">
      <circle class="f-ring" r="52"/><circle class="f-hub" r="34"/>
      <path class="f-arrow" d="M-16 -7H2V-19L22 0L2 19V7H-16Z"/>
    </svg>
    <span></span>
  </div>
  <p class="f-word" aria-live="polite"></p>
  <p class="f-tip" aria-live="polite"></p>
  <div class="f-meter"><span>GIV'ER</span><div><i></i></div></div>
  <div class="f-card"><h2></h2><p></p></div>`;

export class Hud {
  readonly root = document.createElement('section');
  onLeave: () => void = () => {};
  private at = (s: string) => this.root.querySelector<HTMLElement>(s)!;
  private ghosts = { you: 1, them: 1 };
  private wordTimer = 0;
  private foe: Foe;

  constructor(foe: Foe) {
    this.foe = foe;
    this.root.id = 'fight';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', `Fight: Rob against ${foe.name.toLowerCase()}`);
    this.root.innerHTML = PAGE;
    this.at('.f-them b').textContent = foe.name;
    this.at('.f-leave').addEventListener('click', () => this.onLeave());
  }

  /** Put the picture under the words. */
  mount(canvas: HTMLCanvasElement) {
    this.root.prepend(canvas);
  }

  card(title: string, line: string, tone: 'plain' | 'good' | 'bad' = 'plain') {
    const card = this.at('.f-card');
    this.at('.f-card h2').textContent = title;
    this.at('.f-card p').textContent = line;
    card.dataset.tone = tone;
    card.classList.add('on');
  }
  hideCard() {
    this.at('.f-card').classList.remove('on');
  }

  intro() {
    this.card(this.foe.name, this.foe.tag);
  }

  /** The bars and plates come in once the fight is on. */
  begin() {
    this.hideCard();
    this.root.classList.add('on');
  }
  end() {
    this.root.classList.remove('on');
    this.tip('');
  }

  word(text: string, tone: 'good' | 'great' | 'bad' = 'good') {
    const w = this.at('.f-word');
    w.textContent = text;
    w.dataset.tone = tone;
    w.classList.remove('on');
    void w.offsetWidth; // restart the animation
    w.classList.add('on');
    clearTimeout(this.wordTimer);
    this.wordTimer = window.setTimeout(() => w.classList.remove('on'), 850);
  }

  tip(text: string) {
    const t = this.at('.f-tip');
    if (t.textContent === text) return;
    t.textContent = text;
    t.classList.toggle('on', !!text);
  }

  ouch(hard: number) {
    const h = this.at('.f-hurt');
    h.style.setProperty('--hard', String(hard));
    h.classList.remove('on');
    void h.offsetWidth;
    h.classList.add('on');
  }

  /** The wrong answer to a frozen lesson. */
  nudge() {
    const c = this.at('.f-cue');
    c.classList.remove('no');
    void c.offsetWidth;
    c.classList.add('no');
  }

  update(bout: Bout, dt: number, frozen: boolean) {
    const you = bout.health / 100, them = bout.theirHealth / this.foe.health;
    // A pale copy of the bar lags behind, so a hit can be seen for its size.
    this.ghosts.you += (you - this.ghosts.you) * (you > this.ghosts.you ? 1 : Math.min(1, dt * 2.6));
    this.ghosts.them += (them - this.ghosts.them) * Math.min(1, dt * 2.6);
    const wide = (s: string, k: number) => (this.at(s).style.transform = `scaleX(${Math.max(0, k).toFixed(4)})`);
    wide('.f-you .f-fill', you);
    wide('.f-you .f-ghost', this.ghosts.you);
    wide('.f-them .f-fill', them);
    wide('.f-them .f-ghost', this.ghosts.them);
    wide('.f-wind i', bout.stamina / 100);
    wide('.f-meter i', bout.meter / 100);
    this.root.classList.toggle('low', you < 0.3);
    this.root.classList.toggle('full', bout.meter >= 100);

    const cue = this.at('.f-cue'), { them: foe, rob } = bout;
    if (rob.act === 'down') {
      cue.hidden = false;
      cue.dataset.kind = 'rise';
      cue.style.setProperty('--near', String(1 - risen(rob)));
      this.at('.f-cue span').textContent = `TAP TO GET UP · ${Math.ceil(countLeft(rob))}`;
      return;
    }
    cue.hidden = foe.act !== 'tell' || !!bout.result;
    if (foe.act !== 'tell') return;
    const way = foe.blow.beats[0];
    cue.dataset.kind = 'blow';
    cue.dataset.now = String(frozen || foe.lands - foe.t < 0.36);
    cue.style.setProperty('--turn', `${TURN[way]}deg`);
    cue.style.setProperty('--near', String(Math.max(0, 1 - foe.t / foe.lands)));
    this.at('.f-cue span').textContent = SAY[way];
  }

  remove() {
    clearTimeout(this.wordTimer);
    this.root.remove();
  }
}
