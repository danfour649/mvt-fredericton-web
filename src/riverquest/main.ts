import './game.css';
import { watchViewport } from './viewport';
import { Fishing, biteWindow, clamp } from './fishing';
import { createScene } from './scene';

const el = (id: string) => document.getElementById(id)!;
const play = el('play') as HTMLButtonElement,
  menu = el('menu') as HTMLDialogElement;
const game = new Fishing();
const recordKey = 'mvtf:riverquest:best';
try {
  const best = Number(localStorage.getItem(recordKey));
  if (Number.isFinite(best) && best > 0) game.best = best;
} catch {
  /* Private browsing may block storage. */
}

let audio: AudioContext | undefined;
let sound = false;
function quiet() {
  sound = false;
  el('sound').setAttribute('aria-pressed', 'false');
}
el('sound').onclick = () => {
  if (sound) return quiet();
  try {
    const Context =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) throw new Error('Audio unavailable');
    audio ??= new Context();
    sound = true;
    el('sound').setAttribute('aria-pressed', 'true');
    void audio.resume().catch(quiet);
    splash(0.12, 900);
  } catch {
    quiet();
    el('sound').hidden = true;
  }
};
// Short filtered noise bursts for the line, reel and splash.
function splash(duration: number, freq: number) {
  if (!sound || !audio) return;
  const data = audio.createBuffer(1, Math.floor(audio.sampleRate * duration), audio.sampleRate);
  const samples = data.getChannelData(0);
  for (let i = 0; i < samples.length; i++)
    samples[i] = (Math.random() - 0.5) * 0.55 * (1 - i / samples.length) ** 2;
  const src = audio.createBufferSource(),
    filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  src.buffer = data;
  src.connect(filter).connect(audio.destination);
  src.start();
}

let key = '',
  pointer: number | null = null;
function cancelInput() {
  pointer = null;
  key = '';
  game.lift(true);
}
function pause() {
  if (menu.open) return;
  cancelInput();
  menu.showModal();
}
el('pause').onclick = pause;
el('resume').onclick = () => {
  if (sound && audio) void audio.resume().catch(quiet);
  menu.close();
};
window.addEventListener('pagehide', pause);
window.addEventListener('blur', cancelInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
const canvas = el('game') as HTMLCanvasElement;
canvas.onpointerdown = (e) => {
  if (game.phase === 'strike' || game.phase === 'fight') start(e);
};
play.oncontextmenu = (e) => e.preventDefault();
play.onpointerdown = start;
function start(e: PointerEvent) {
  if (menu.open || key || pointer !== null || e.button !== 0 || play.disabled) return;
  e.preventDefault();
  pointer = e.pointerId;
  // A WebView can withdraw capture during a toolbar change. Window
  // listeners still receive the release when capture was unavailable.
  try {
    play.setPointerCapture(pointer);
  } catch {
    /* use the window listener */
  }
  game.press();
}
window.addEventListener('pointerup', (e) => {
  if (pointer !== e.pointerId) return;
  pointer = null;
  game.lift();
});
function interrupted(e: PointerEvent) {
  if (pointer === e.pointerId) cancelInput();
}
window.addEventListener('pointercancel', interrupted);
play.addEventListener('lostpointercapture', interrupted);
window.addEventListener('keydown', (e) => {
  if (menu.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') {
    pause();
    return;
  }
  if (e.code !== 'Space' && e.code !== 'KeyT' && !(e.key === 'Enter' && e.target === play)) return;
  if (
    e.code === 'Space' &&
    e.target instanceof HTMLButtonElement &&
    e.target !== play &&
    e.target.matches(':focus-visible')
  )
    return;
  e.preventDefault();
  if (key || pointer !== null || play.disabled) return;
  key = e.code;
  game.press();
});
window.addEventListener('keyup', (e) => {
  if (key !== e.code) return;
  key = '';
  game.lift();
});

let previous = '',
  lastTick = 0;
function updateHud() {
  const { phase, age, weight, best, catches, distance, tension, running, held, power } = game;
  const label = {
    ready: 'Hold to cast',
    aim: 'Let go',
    cast: 'Casting…',
    wait: 'Wait for it',
    strike: 'Strike!',
    fight: running || tension > 0.73 ? 'Ease off' : held ? 'Reeling' : 'Hold to reel',
    land: 'Landed!',
    caught: 'Release',
    release: 'Released!',
    lost: 'Cast again',
  }[phase];
  let msg = '',
    progress = 0;
  switch (phase) {
    case 'aim':
      msg = 'Cast distance · ' + (4 + 10 * power).toFixed(1) + ' m';
      progress = power;
      break;
    case 'wait':
      msg = 'Tap when the float dips';
      break;
    case 'strike':
      msg = 'Fish on! Tap now';
      progress = 1 - age / biteWindow;
      break;
    case 'fight':
      msg =
        distance.toFixed(1) +
        ' m · ' +
        (tension < 0.18
          ? 'Reel now!'
          : running
            ? 'Fish running'
            : tension > 0.73
              ? 'High tension'
              : 'Line tension');
      progress = tension;
      if (held && Math.abs(game.turn - lastTick) > 0.85) {
        lastTick = game.turn;
        splash(0.045, 2100);
      }
      break;
    case 'lost':
      msg = game.lost;
      break;
  }
  if (previous !== phase) {
    if (phase === 'land') {
      try {
        localStorage.setItem(recordKey, String(best));
      } catch {
        /* Session score is still available. */
      }
      splash(0.54, 770);
    }
    if (phase === 'strike') {
      splash(0.37, 1600);
      try {
        navigator.vibrate?.([60, 30, 60]);
      } catch {
        /* optional in embedded browsers */
      }
    }
    if (phase === 'cast') splash(0.6, 2600);
    if (phase === 'wait' || phase === 'release') splash(0.55, 720);
    if (phase === 'lost') splash(0.15, 340);
    el('count').textContent = String(catches);
    el('best').textContent = best ? best.toFixed(2) + ' kg' : '—';
    el('weight').textContent = weight.toFixed(2) + ' kg';
    el('landing').hidden = phase !== 'caught';
    el('track').hidden = !['fight', 'strike', 'aim'].includes(phase);
    el('track').classList.toggle('tension', phase === 'fight');
    el('guide').classList.toggle('emphasis', phase === 'strike');
    el('guide').hidden = !msg;
    previous = phase;
  }
  if (el('message').textContent !== msg) el('message').textContent = msg;
  if (el('label').textContent !== label) el('label').textContent = label;
  if (phase === 'fight') el('track').querySelector('i')!.style.left = clamp(progress) * 100 + '%';
  else if (phase === 'aim' || phase === 'strike')
    el('fill').style.transform = 'scaleX(' + clamp(progress) + ')';
}
canvas.addEventListener('webglcontextlost', () => {
  cancelInput();
  el('error').hidden = false;
});
canvas.addEventListener('webglcontextrestored', () => location.reload());
// A file viewer may show the HTML while blocking the game script.
watchViewport();
el('startup').hidden = true;
document.querySelector('main')!.hidden = false;
// Offer a way out if the WebView stalls on a model download. A slow
// connection may still recover, so keep the original request alive.
const stalled = setTimeout(() => {
  el('error').hidden = false;
}, 20_000);
createScene(canvas)
  .then((draw) => {
    clearTimeout(stalled);
    el('error').hidden = true;
    let time = 0,
      last = performance.now();
    play.disabled = false;
    function frame(now: number) {
      const dt = clamp((now - last) / 1000, 0, 0.12);
      last = now;
      if (!menu.open && !document.hidden) {
        time += dt;
        game.step(dt);
        updateHud();
        draw(game, time);
      }
      requestAnimationFrame(frame);
    }
    frame(last);
  })
  .catch((error) => {
    clearTimeout(stalled);
    console.error(error);
    el('error').hidden = false;
  });
