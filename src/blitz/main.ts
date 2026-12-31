import './style.css';
import { watchViewport } from './viewport';
import { City, pins, point, routes } from './city';
import { BAND, GOAL, Run, dollars, stops, time } from './run';

const el = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector<E>(q)!;
const main = el('main');
watchViewport();
const run = new Run();
const canvas = el<HTMLCanvasElement>('#world');
const pov = el<HTMLInputElement>('#pov');
const track = el<HTMLButtonElement>('#track');
const follow = el<HTMLInputElement>('#follow');
const props = el<HTMLInputElement>('#props');
const dialog = el<HTMLDialogElement>('dialog');
const view = el<HTMLButtonElement>('#view');
const action = el<HTMLButtonElement>('#action');
const start = el<HTMLButtonElement>('#start');
const meter = el('#meter');
const feedback = el('#feedback');
const storageKey = 'mvtf.blitz.best.v1';
let lastWidth = 0,
  lastHeight = 0;
let best = 0,
  last = performance.now(),
  muted = false;
try {
  const saved = Number(localStorage.getItem(storageKey));
  if (saved > 0 && Number.isFinite(saved)) best = saved;
} catch {
  /* A private window can keep a session record. */
}

let context: AudioContext | undefined;
function cue(hz: number, end = hz * 1.4) {
  if (muted || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const t = context.currentTime;
    const osc = context.createOscillator(),
      gain = context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + 0.13);
    gain.gain.setValueAtTime(0.105, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(gain).connect(context.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  } catch {
    // In-app browsers can reject audio even on a tap. Keep the race playable.
    context = undefined;
  }
}

let city: City | undefined;
const still = document.createElement('img');
still.src = '/blitz/runner.png';
still.alt = '';
still.className = 'still';
el('#pins').append(still);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (reduce) {
  track.disabled = true;
  track.title = 'Sue Holt';
  follow.parentElement!.hidden = true;
}
function flatMode() {
  main.classList.add('flat');
  main.classList.remove('pov', 'tracking');
  follow.checked = false;
  track.disabled = true;
  track.title = 'Sue Holt';
  follow.parentElement!.hidden = true;
  city = undefined;
  pov.checked = false;
  view.hidden = true;
  pov.parentElement!.hidden = true;
  props.parentElement!.hidden = true;
}
canvas.addEventListener('webglcontextlost', flatMode);
try {
  city = new City(canvas);
} catch {
  // On devices without WebGL the map is a still of the same board.
  flatMode();
}
// A stalled GLB request must not strand a run on an empty board.
if (city) {
  setTimeout(() => {
    if (city && (canvas.dataset.loaded !== 'true' || canvas.dataset.runner !== 'ready')) flatMode();
  }, 15000);
}
const labels = ['Home', 'Public workers', 'Teachers', 'Health care'];
const keys = ['↩︎', '1', '2', '3'];
const buttons = stops.map((stop, i) => {
  const btn = document.createElement('button');
  btn.className = 'pin';
  btn.innerHTML = '<kbd>' + keys[i] + '</kbd><span>' + stop.name + '</span><b></b>';
  btn.addEventListener('click', () => leave(i));
  el('#pins').append(btn);
  if (i) {
    const shortcut = document.createElement('button');
    shortcut.innerHTML = '<b>' + labels[i] + '</b><span></span>';
    shortcut.addEventListener('click', () => leave(i));
    el('#shortcuts').append(shortcut);
  }
  return btn;
});
const shortcuts = Array.from(document.querySelectorAll<HTMLElement>('#shortcuts span'));
meter.style.setProperty('--start', BAND[0] * 100 + '%');
meter.style.setProperty('--end', BAND[1] * 100 + '%');

function updateView() {
  track.setAttribute('aria-pressed', String(follow.checked));
  main.classList.toggle('tracking', follow.checked && run.moving && run.phase !== 'ready');
  view.setAttribute('aria-pressed', String(pov.checked));
  main.classList.toggle('pov', pov.checked && run.moving && run.phase !== 'ready');
}
function chooseView(option: HTMLInputElement) {
  if (option === follow && follow.checked) pov.checked = false;
  if (option === pov && pov.checked) follow.checked = false;
  updateView();
}
view.onclick = () => pov.click();
track.onclick = () => follow.click();
pov.onchange = () => chooseView(pov);
follow.onchange = () => chooseView(follow);
function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h || (w === lastWidth && h === lastHeight)) return;
  lastWidth = w;
  lastHeight = h;
  city?.resize(w, h);
  pins.forEach(([x, z], i) => {
    const [left, top] = city?.project(x, z) ?? [50 + (x * 100) / 32, 50 + (z * 100) / 24];
    buttons[i].style.setProperty('--x', left + '%');
    buttons[i].style.left = left + '%';
    buttons[i].style.top = top + '%';
  });
}
new ResizeObserver(resize).observe(canvas);

let toast = 0;
function announce(text: string) {
  clearTimeout(toast);
  feedback.textContent = text;
  toast = window.setTimeout(() => (feedback.textContent = ''), 770);
}
function layout() {
  const ready = run.phase === 'ready',
    home = !run.moving && !run.station;
  main.dataset.phase = run.phase;
  updateView();
  el('#cover').hidden = !ready;
  el('#session').hidden = ready;
  el('#record').textContent = best ? time(best) : '—';
  el('#help').setAttribute('aria-label', ready ? 'How to play' : 'Pause and view controls');
  el('#help use').setAttribute('href', ready ? '#question' : '#pause');
  resize();
  if (ready) return;
  el('#cash').textContent = dollars(run.spent);
  el('.track i').style.width = (run.spent * 100) / GOAL + '%';
  buttons.forEach((btn, i) => {
    btn.disabled = run.moving || (home ? i === 0 : i !== 0);
    btn.classList.toggle('active', run.moving ? i === run.target : !home && i === 0);
    btn.querySelector('b')!.textContent = i ? '$' + run.amount(i) + ' million' : 'Run back';
    if (i) shortcuts[i - 1].textContent = '$' + run.amount(i) + ' million';
    btn.setAttribute('aria-label', stops[i].name + ', ' + btn.querySelector('b')!.textContent);
  });
  el('#shortcuts').hidden = !home;
  meter.hidden = !run.moving || run.sprint !== 'open';
  action.hidden = home;
  action.disabled = run.moving && run.sprint !== 'open';
  action.textContent = !run.moving
    ? 'Run back'
    : run.sprint === 'open'
      ? 'Sprint'
      : run.sprint === 'hit'
        ? 'Sprint!'
        : 'Missed';
  const goal = stops[run.target];
  const route = stops[run.route];
  let title = 'Pick a stop',
    detail = 'Run there and back to spend the money. Tap Sprint in green to go faster.';
  if (run.moving) {
    title = 'To ' + goal.name;
    detail = run.target ? route.purpose : run.line;
    if (run.sprint === 'open') title += ' · Sprint in green';
  } else if (run.station) {
    title = route.place + ' · $' + run.amount(run.station) + ' million';
    detail = run.line;
  } else if (run.trips) {
    title = 'Pick a stop · ' + dollars(GOAL - run.spent) + ' left';
    detail = run.line;
  }
  el('#prompt').textContent = title;
  el('#detail').textContent = detail;
}

// A building itself is also a touch target. Use the same projection as the sign above it.
canvas.addEventListener('click', (e) => {
  if (run.phase !== 'playing' || run.moving) return;
  const x = e.offsetX / canvas.clientWidth,
    y = e.offsetY / canvas.clientHeight;
  pins.forEach(([px, pz], i) => {
    const dy = y - (0.5 + pz / 24);
    if (Math.abs(x - (0.5 + px / 32)) < 0.105 && dy > 0.01 && dy < 0.235) leave(i);
  });
});
function race() {
  dialog.close();
  announce('');
  run.start();
  el('#clock').textContent = time(0);
  layout();
  cue(330);
  last = performance.now();
}
function finish() {
  const record = !best || run.seconds < best;
  if (record) {
    best = run.seconds;
    try {
      localStorage.setItem(storageKey, String(best));
    } catch {
      /* session only */
    }
  }
  cue(590, 1510);
  el('#heading').textContent = record ? 'New best time!' : 'Billion spent!';
  el('#rules').hidden = true;
  el('#summary').hidden = false;
  el('#summary>strong').textContent = time(run.seconds);
  el('#summary>p').textContent = run.trips + ' round trips · ' + run.boosts + ' sprints';
  const rows = labels.slice(1).map((label, i) => [label, run.paid[i + 1]] as const);
  el('#receipt').innerHTML =
    rows.map(([label, n]) => '<p>' + label + '<b>' + dollars(n) + '</b></p>').join('') +
    '<p>Total spent<b>' +
    dollars(run.spent) +
    '</b></p>';
  el('#summary small').textContent = 'Best time ' + time(best);
  const lines = el('#lines');
  lines.replaceChildren();
  for (const text of run.headlines) {
    const p = document.createElement('p');
    p.textContent = text;
    lines.append(p);
  }
  el<HTMLDetailsElement>('details').open = false;
  el('#go').textContent = 'Run again';
  el('#menu').hidden = false;
  dialog.showModal();
  dialog.scrollTop = 0;
}
function clock(now: number) {
  const dt = Math.max(0, (now - last) / 1000);
  last = now;
  if (run.phase === 'playing') {
    const pending = run.amount(run.route);
    if (run.advance(dt)) {
      layout();
      if (!run.station) announce('+$' + pending + ' MILLION');
      else announce('FILE PICKED UP');
      if (run.spent === GOAL) finish();
      else cue(run.station ? 465 : 720);
    }
    el('#clock').textContent = time(run.seconds);
    el('#meter i').style.left = run.marker * 100 + '%';
  }
  return dt;
}
function leave(index: number) {
  if (run.moving || dialog.open || run.phase !== 'playing') return;
  clock(performance.now());
  if (run.leave(index)) {
    announce('');
    layout();
    cue(300);
  }
}
function act() {
  if (run.phase !== 'playing') return;
  if (!run.moving) {
    if (run.station) leave(0);
    return;
  }
  if (run.sprint !== 'open') return;
  clock(performance.now());
  if (!run.moving) return;
  const hit = run.dash();
  cue(hit ? 520 : 190, hit ? 1140 : 85);
  announce(hit ? 'SPEED UP!' : 'MISSED!');
  layout();
}
function pause() {
  if (dialog.open) return;
  clock(performance.now());
  if (run.phase === 'won') return;
  if (run.phase === 'playing') run.phase = 'paused';
  const paused = run.phase === 'paused';
  el('#heading').textContent = paused ? 'Run paused' : 'How to play';
  el('#rules').hidden = false;
  el('#summary').hidden = true;
  el('#go').textContent = paused ? 'Resume' : 'Start run';
  el('#menu').hidden = false;
  el('#menu').textContent = 'Title screen';
  dialog.showModal();
  dialog.scrollTop = 0;
}
function resume() {
  dialog.close();
  if (run.phase === 'paused') {
    run.phase = 'playing';
    last = performance.now();
    layout();
  }
}
function title() {
  dialog.close();
  run.phase = 'ready';
  layout();
}
start.onclick = race;
action.onclick = act;
el('#help').onclick = pause;
el('#menu').onclick = title;
el('#go').onclick = () => (run.phase === 'paused' ? resume() : race());
dialog.oncancel = (e) => {
  e.preventDefault();
  if (run.phase === 'won') title();
  else resume();
};
el('#sound').onclick = () => {
  muted = !muted;
  el('#sound use').setAttribute('href', muted ? '#mute' : '#volume');
  el('#sound').setAttribute('aria-label', muted ? 'Enable sound effects' : 'Mute sound effects');
  cue(460);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
});
function suspend() {
  if (run.phase === 'playing') pause();
}
window.addEventListener('blur', suspend);
window.addEventListener('pagehide', suspend);
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || dialog.open) return;
  if (e.repeat) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  if (e.code === 'KeyF' && city) {
    track.click();
    return;
  }
  if (e.code === 'KeyC' && city) {
    view.click();
    return;
  }
  if (e.key === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    pause();
    return;
  }
  if (e.code === 'Space' || e.code === 'KeyT') {
    if (
      e.code === 'Space' &&
      e.target instanceof HTMLButtonElement &&
      e.target.matches(':focus-visible') &&
      e.target.closest('header') &&
      run.phase === 'ready'
    )
      return;
    e.preventDefault();
    if (run.phase === 'ready') race();
    else act();
    return;
  }
  const slot = ['0', '1', '2', '3'].indexOf(e.key);
  if (slot >= 0) leave(slot);
});
layout();
function tick() {
  const dt = clock(performance.now());
  if (city && (canvas.dataset.runner === 'failed' || canvas.dataset.loaded === 'failed')) flatMode();
  if (city) city.draw(run, dt, props.checked, pov.checked, follow.checked);
  const modelReady = !!city && canvas.dataset.runner === 'ready';
  if (still.hidden !== modelReady) still.hidden = modelReady;
  if (!still.hidden && run.phase === 'playing') {
    const t = run.moving ? (run.target ? run.progress : 1 - run.progress) : run.station ? 1 : 0;
    const pos = point(routes[run.route], t);
    still.style.left = 50 + (100 * pos.x) / 32 + '%';
    still.style.top = 50 + (100 * pos.z) / 24 + '%';
  }
  requestAnimationFrame(tick);
}
tick();
main.dataset.started = 'true';
el('#retry').hidden = true;
