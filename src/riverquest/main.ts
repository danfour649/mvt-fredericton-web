import { setupAudio } from './audio';
import './game.css';
import { watchViewport } from './viewport';
import { Fishing, levels, lastLevel, clamp } from './fishing';
import { setupAlbum } from './album';
import { readSnapshot } from './snapshot';
import { dishes } from './kitchen';
import { createScene } from './scene';
import { reminderWeight } from './motion';

const el = (id: string) => document.getElementById(id)!;
const play = el('play') as HTMLButtonElement,
  menu = el('menu') as HTMLDialogElement;
const game = new Fishing();
const picker = el('levels') as HTMLSelectElement;
const album = el('album') as HTMLDialogElement;
const victory = el('victory') as HTMLDialogElement;
el('claim').onclick = () => victory.close();
const championKey = 'mvtf:riverquest:champion';
const progressKey = 'mvtf:riverquest:unlocked';
const highKey = 'mvtf:riverquest:highScore';
const choice = el('choice') as HTMLDialogElement;
const adult = el('adult') as HTMLInputElement;
let chosen = false;
adult.onchange = () => {
  chosen = true;
  game.breaksEnabled = adult.checked;
  if (!adult.checked) game.souvenirs.clear();
};
function choose(enabled: boolean) {
  chosen = true;
  game.breaksEnabled = adult.checked = enabled;
  choice.close();
  game.press();
  game.lift();
}
choice.oncancel = (e) => {
  e.preventDefault();
  choose(false);
};
el('decline').onclick = () => choose(false);
el('accept').onclick = () => choose(true);
el('skip').onclick = () => {
  cancelInput();
  game.skipBreak();
};
const recordKey = 'mvtf:riverquest:best';
try {
  game.completed = localStorage.getItem(championKey) === 'yes';
  const unlocked = Number(localStorage.getItem(progressKey));
  if (Number.isInteger(unlocked) && unlocked > 0 && unlocked <= lastLevel) game.unlocked = unlocked;
  const high = Number(localStorage.getItem(highKey));
  if (Number.isSafeInteger(high) && high > 0) game.highScore = high;
  const best = Number(localStorage.getItem(recordKey));
  if (Number.isFinite(best) && best > 0) game.best = best;
} catch {
  /* Private browsing may block storage. */
}

const fm = el('fm') as HTMLDialogElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const audio = setupAudio();
const blocked = () => menu.open || victory.open || album.open || choice.open || fm.open;
el('sound').onclick = () => {
  if (blocked()) return;
  cancelInput();
  audio.stop();
  fm.showModal();
};
el('fmDone').onclick = () => fm.close();

let key = '',
  pointer: number | null = null;
function cancelInput() {
  pointer = null;
  key = '';
  game.lift(true);
}
function pause() {
  if (blocked()) return;
  cancelInput();
  audio.pause();
  el('badge').hidden = !game.completed;
  el('picker').hidden = !['lost', 'ready'].includes(game.phase);
  picker.replaceChildren(
    ...levels.map(({ species }, i) => {
      const option = new Option(
        i + 1 + ' · ' + species + (i > game.unlocked ? ' (locked)' : ''),
        String(i),
      );
      option.disabled = i > game.unlocked;
      return option;
    }),
  );
  picker.value = String(game.level);
  menu.showModal();
}
el('pause').onclick = pause;
picker.onchange = () => {
  game.select(Number(picker.value));
  previous = '';
};
function resume() {
  menu.close();
  audio.resume();
}
el('resume').onclick = resume;
menu.oncancel = (e) => {
  e.preventDefault();
  resume();
};
el('keep').onclick = () => {
  if (blocked()) return;
  cancelInput();
  game.keep();
};
window.addEventListener('pagehide', pause);
window.addEventListener('blur', cancelInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.stop();
    pause();
  }
});
const canvas = el('game') as HTMLCanvasElement;
canvas.onpointerdown = (e) => {
  if (['ready', 'lost', 'aim'].includes(game.phase)) {
    game.aimAt(e.clientX / canvas.clientWidth);
    return;
  }
  if (['strike', 'fight', 'raid', 'break'].includes(game.phase)) start(e);
};
play.oncontextmenu = (e) => e.preventDefault();
play.onpointerdown = start;
function showChoice() {
  if (!['caught', 'meal'].includes(game.phase) || chosen || game.level === lastLevel) return false;
  choice.showModal();
  return true;
}
function start(e: PointerEvent) {
  if (blocked() || key || pointer !== null || e.button !== 0 || play.disabled) return;
  e.preventDefault();
  if (showChoice()) return;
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
  if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.repeat) {
    if (e.code === key) e.preventDefault();
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    game.aimAt(game.aimX + (e.key === 'ArrowLeft' ? -0.025 : 0.025));
    return;
  }
  if (e.key === 'Escape') {
    pause();
    return;
  }
  if (e.code !== 'Space' && e.code !== 'KeyT' && !(e.key === 'Enter' && e.target === play)) return;
  if (
    e.code === 'Space' &&
    game.phase !== 'raid' &&
    e.target instanceof HTMLButtonElement &&
    e.target !== play &&
    e.target.matches(':focus-visible')
  )
    return;
  e.preventDefault();
  if (key || pointer !== null || play.disabled) return;
  if (showChoice()) return;
  key = e.code;
  game.press(true);
});
window.addEventListener('keyup', (e) => {
  if (key !== e.code) return;
  key = '';
  game.lift();
});

let previous = '';
function updateHud() {
  const { phase, age, weight, best, catches, distance, tension, running, held, power } = game;
  const label = {
    ready: 'Hold to cast',
    aim: 'Let go',
    cast: 'Casting…',
    wait: 'Wait for it',
    strike: 'Strike!',
    fight: game.easeOff ? 'Ease off' : held ? 'Reeling' : 'Hold to reel',
    land: 'Landed!',
    caught: 'Release',
    cook: 'Cooking…',
    meal: 'Continue',
    release: game.slipped ? 'Slipped free!' : 'Released!',
    raid: 'Save fish!',
    stolen: 'Stolen!',
    break: game.beer ? 'Sip' : 'Puff',
    toast: game.timed ? 'Perfect!' : 'Missed!',
    lost: 'Cast again',
  }[phase];
  let msg = '',
    progress = 0;
  switch (phase) {
    case 'ready':
      msg = game.guiding
        ? game.idleTime > 6 && game.idleTime < 9
          ? 'Hold the gold button ↓'
          : 'Hold, then release in green'
        : 'Tap the jumping fish to aim';
      break;
    case 'caught': {
      const seconds = Math.ceil(game.remaining);
      const note = game.photographed
        ? 'Keep or release'
        : seconds <= 5
          ? 'Slipping! Photo, keep or release · ' + seconds + 's'
          : 'Photo, keep or release · ' + seconds + 's';
      const summary = 'Catch #' + catches + ' · ' + note;
      if (el('award').textContent !== summary) el('award').textContent = summary;
      el('landing').classList.toggle('urgent', !game.photographed && seconds <= 5);
      break;
    }
    case 'release':
      if (game.slipped) msg = 'Fish got free · Points kept';
      break;
    case 'raid': {
      const action = game.keyboard
        ? (held ? 'Release' : 'Press') + ' ' + (key || 'Space').replace('KeyT', 'T')
        : 'Tap';
      msg = game.predator + ' · ' + action + (game.canDefend ? ' now!' : ' in green');
      progress = age / game.raidWindow;
      break;
    }
    case 'stolen':
      msg = game.predator + ' took the fish!';
      break;
    case 'break':
      msg = game.brand + ' · Tap in green';
      progress = game.marker;
      break;
    case 'toast':
      msg = game.timed ? 'Photo stamp earned' : 'Next spot ahead';
      break;
    case 'aim':
      msg =
        game.range.toFixed(1) +
        ' / ' +
        game.targetDistance.toFixed(1) +
        ' m · ' +
        (game.level > 0 && Math.abs(game.aimX - game.riseX) > 0.06
          ? 'Tap the fish'
          : 'Release in green');
      progress = power;
      break;
    case 'wait':
      msg = game.onTarget
        ? game.level === 0
          ? 'Wait for “Strike!”'
          : game.accuracy < 0.08
            ? 'Perfect cast · Watch the line'
            : 'Watch for the strike'
        : 'Outside the rise';
      break;
    case 'strike':
      msg = 'Fish on! Tap, then hold';
      progress = 1 - age / game.stage.bite;
      break;
    case 'fight':
      msg =
        distance.toFixed(1) +
        ' m · ' +
        (tension < 0.18 || (running && !game.easeOff)
          ? 'Reel now!'
          : running
            ? 'Fish running'
            : game.easeOff
              ? 'Ease the line'
              : 'Line tension');
      progress = tension;
      if (game.level === 0)
        msg =
          distance.toFixed(1) +
          ' m · ' +
          (game.easeOff ? 'Let go now!' : held ? 'Keep holding' : 'Hold to reel');
      break;
    case 'lost':
      msg = game.lost;
      break;
  }
  const reminding = reminderWeight(game.idleTime, reduced.matches) > 0.05;
  if (reminding && !game.guiding) {
    msg = game.idleTime > 7 ? 'Hold the gold button ↓' : 'Tap the water to aim';
  }
  play.classList.toggle('startCue', reminding || game.guiding || (phase === 'lost' && catches === 0));
  if (phase === 'ready' || phase === 'aim' || phase === 'lost') {
    el('sight').style.left = game.aimX * 100 + '%';
    el('rise').style.left = game.riseX * 100 + '%';
    el('sight').classList.toggle('lined', Math.abs(game.riseX - game.aimX) < 0.06);
  }
  if (previous !== phase) {
    if (phase === 'land') {
      try {
        if (game.completed) localStorage.setItem(championKey, 'yes');
        localStorage.setItem(highKey, String(game.highScore));
        localStorage.setItem(recordKey, String(best));
        localStorage.setItem(progressKey, String(game.unlocked));
      } catch {
        /* Session score is still available. */
      }
    }
    if (phase === 'strike' || phase === 'raid') {
      try {
        navigator.vibrate?.([60, 30, 60]);
      } catch {
        /* optional in embedded browsers */
      }
    }
    el('location').textContent = game.stage.place + ', NB';
    const rest = phase === 'break' || phase === 'toast';
    el('skip').hidden = !rest;
    el('sight').hidden = el('rise').hidden = !['ready', 'aim', 'lost'].includes(phase);
    el('rise').textContent = game.targetDistance.toFixed(1) + ' m';
    el('target').textContent = rest
      ? game.brand + ' · 19+ break'
      : 'Lv ' + (game.level + 1) + ' · ' + game.stage.species;
    el('target').hidden = ['land', 'caught', 'release'].includes(phase);
    el('film').hidden = !['ready', 'lost', 'caught'].includes(phase);
    el('species').textContent = game.stage.species;
    el('score').textContent = el('total').textContent = String(game.score);
    if (phase === 'caught' && game.level === lastLevel) {
      cancelInput();
      el('result').textContent =
        weight.toFixed(2) +
        ' kg blue shark · ' +
        game.score +
        ' points. Your badge is on the catch photo and in Pause.';
      victory.showModal();
    }
    play.disabled = phase === 'cook';
    el('controls').classList.toggle('decide', phase === 'caught' || game.dining);
    el('photo').hidden = el('keep').hidden = phase !== 'caught';
    const recipe = el('recipe') as HTMLAnchorElement;
    recipe.hidden = !game.dining;
    if (game.dining) {
      const [slug, title] = dishes[game.level];
      el('target').textContent = title;
      recipe.href = '/riverquest/recipes/' + slug + '.pdf';
      recipe.setAttribute('aria-label', title + ' · Open printable recipe PDF');
    }
    document.querySelector<HTMLElement>('.stats')!.hidden = phase === 'caught' || game.dining;
    el('count').textContent = String(catches);
    el('best').textContent = String(game.highScore);
    el('records').textContent =
      'High score ' + game.highScore + ' · Best fish ' + (best ? best.toFixed(2) + ' kg' : '—');
    el('caughtCount').textContent = String(catches);
    el('weight').textContent =
      weight.toFixed(2) +
      ' kg · +' +
      game.points +
      ' pts' +
      (game.level === lastLevel ? ' · Quest complete!' : game.record ? ' · Record!' : '');
    el('landing').hidden = phase !== 'caught';
    el('track').hidden = !['fight', 'strike', 'aim', 'raid', 'break'].includes(phase);
    el('track').classList.toggle('timed', phase === 'aim' || phase === 'break' || phase === 'raid');
    const center = phase === 'raid' ? game.raidCenter : rest ? 0.5 : game.risePower;
    const width =
      phase === 'raid' ? game.raidRadius : rest ? 0.15 : Math.min(0.21, game.stage.tolerance * 0.84);
    el('zone').style.left = 100 * (center - width) + '%';
    el('zone').style.width = 200 * width + '%';
    el('track').classList.toggle('tension', phase === 'fight');
    el('guide').classList.toggle('emphasis', phase === 'strike' || phase === 'raid');
    el('guide').hidden = !msg;
    previous = phase;
  }
  if (el('message').textContent !== msg) el('message').textContent = msg;
  if (el('label').textContent !== label) el('label').textContent = label;
  if (['fight', 'aim', 'break', 'raid'].includes(phase))
    el('track').querySelector('i')!.style.left = clamp(progress) * 100 + '%';
  else if (phase === 'strike') el('fill').style.transform = 'scaleX(' + clamp(progress) + ')';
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
  .then(({ draw, portrait }) => {
    clearTimeout(stalled);
    el('error').hidden = true;
    let time = 0,
      last = performance.now();
    play.disabled = false;
    const showCard = setupAlbum(album, portrait);
    el('photo').onclick = () => {
      if (game.phase !== 'caught' || blocked()) return;
      cancelInput();
      showCard(game, time);
    };
    const shared = readSnapshot(location.hash);
    if (shared && !blocked()) {
      // Skip the entrance for a restored photo. Draw only once the web
      // fonts have loaded so the score and species fit the card.
      time = 4;
      const openShared = () => {
        if (!blocked() && game.guiding) showCard(shared.game, time, shared.date);
      };
      void document.fonts.ready.then(openShared);
    }
    const captureParams = new URLSearchParams(location.search);
    if (captureParams.has('breakCapture')) {
      // Recording hook only. Shipped blink gaps stay 2 to 5 seconds.
      game.beginBreak(1);
    }
    const captureStep =
      captureParams.has('eyeCapture') || captureParams.has('breakCapture') ? 1 / 30 : 0;
    function frame(now: number) {
      // Capture recordings advance one 30 fps frame at a time, even if the
      // machine draws slowly. Normal play still follows the wall clock.
      const dt = captureStep || clamp((now - last) / 1000, 0, 0.12);
      last = now;
      if (!blocked() && !document.hidden) {
        time += dt;
        game.step(dt);
        updateHud();
        draw(game, time);
        if (captureStep) {
          const w = window as unknown as {
            __eyeFrame?: number;
            __eyeFrames?: string[];
            __eyeGrab?: boolean;
            __eyeSamples?: { frame: number; t: number; closure: number }[];
            __eyeBlink?: { times: number[]; closure: number };
          };
          w.__eyeFrame = (w.__eyeFrame || 0) + 1;
          if (w.__eyeGrab) {
            w.__eyeFrames ??= [];
            w.__eyeFrames.push(canvas.toDataURL('image/jpeg', 0.82));
            w.__eyeSamples ??= [];
            w.__eyeSamples.push({
              frame: w.__eyeFrame,
              t: time,
              closure: w.__eyeBlink?.closure ?? 0,
            });
          }
        }
        audio.update(game, reduced.matches);
      } else audio.stop();
      requestAnimationFrame(frame);
    }
    frame(last);
  })
  .catch((error) => {
    clearTimeout(stalled);
    console.error(error);
    el('error').hidden = false;
  });
