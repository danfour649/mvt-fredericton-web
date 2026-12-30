import './game.css';
import { watchViewport } from './viewport';
import { Fishing, levels, lastLevel, clamp } from './fishing';
import { postcard } from './photo';
import { createScene } from './scene';

const el = (id: string) => document.getElementById(id)!;
const play = el('play') as HTMLButtonElement,
  menu = el('menu') as HTMLDialogElement;
const game = new Fishing();
const picker = el('levels') as HTMLSelectElement;
const album = el('album') as HTMLDialogElement;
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
  const unlocked = Number(localStorage.getItem(progressKey));
  if (Number.isInteger(unlocked) && unlocked > 0 && unlocked <= lastLevel) game.unlocked = unlocked;
  const high = Number(localStorage.getItem(highKey));
  if (Number.isSafeInteger(high) && high > 0) game.highScore = high;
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
  if (menu.open || album.open || choice.open) return;
  cancelInput();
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
el('close').onclick = () => album.close();
album.onclose = () => {
  el('postcard').removeAttribute('src');
  el('download').removeAttribute('href');
};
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
  if (['ready', 'lost', 'aim'].includes(game.phase)) {
    game.aimAt(e.clientX / canvas.clientWidth);
    return;
  }
  if (['strike', 'fight', 'raid', 'break'].includes(game.phase)) start(e);
};
play.oncontextmenu = (e) => e.preventDefault();
play.onpointerdown = start;
function showChoice() {
  if (game.phase !== 'caught' || chosen || game.level === lastLevel) return false;
  choice.showModal();
  return true;
}
function start(e: PointerEvent) {
  if (
    menu.open ||
    album.open ||
    choice.open ||
    key ||
    pointer !== null ||
    e.button !== 0 ||
    play.disabled
  )
    return;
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
  if (menu.open || album.open || choice.open || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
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
    e.target instanceof HTMLButtonElement &&
    e.target !== play &&
    e.target.matches(':focus-visible')
  )
    return;
  e.preventDefault();
  if (key || pointer !== null || play.disabled) return;
  if (showChoice()) return;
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
    fight: game.easeOff ? 'Ease off' : held ? 'Reeling' : 'Hold to reel',
    land: 'Landed!',
    caught: 'Release',
    release: 'Released!',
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
      msg = game.stage.gear + ' · Tap the rise to aim';
      break;
    case 'raid':
      msg = game.predator + '! Lift & tap';
      progress = 1 - age / game.raidWindow;
      break;
    case 'stolen':
      msg = game.predator + ' got away!';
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
        (Math.abs(game.aimX - game.riseX) > 0.06 ? 'Tap the rise' : 'Release in green');
      progress = power;
      break;
    case 'wait':
      msg = game.onTarget
        ? game.accuracy < 0.08
          ? 'Perfect cast · Watch the line'
          : 'Watch for the strike'
        : 'Outside the rise';
      break;
    case 'strike':
      msg = 'Fish on! Tap now';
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
      if (held && Math.abs(game.turn - lastTick) > 0.85) {
        lastTick = game.turn;
        splash(0.045, 2100);
      }
      break;
    case 'lost':
      msg = game.lost;
      break;
  }
  if (phase === 'ready' || phase === 'aim' || phase === 'lost') {
    el('sight').style.left = game.aimX * 100 + '%';
    el('rise').style.left = game.riseX * 100 + '%';
    el('sight').classList.toggle('lined', Math.abs(game.riseX - game.aimX) < 0.06);
  }
  if (previous !== phase) {
    if (phase === 'land') {
      try {
        localStorage.setItem(highKey, String(game.highScore));
        localStorage.setItem(recordKey, String(best));
        localStorage.setItem(progressKey, String(game.unlocked));
      } catch {
        /* Session score is still available. */
      }
      splash(0.54, 770);
    }
    if (phase === 'strike' || phase === 'raid') {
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
    el('award').textContent =
      game.completed && game.level === lastLevel
        ? 'Quest complete!'
        : 'Next · ' + (levels[game.level + 1]?.species ?? '');
    el('species').textContent = game.stage.species;
    el('score').textContent = el('total').textContent = String(game.score);
    el('photo').hidden = phase !== 'caught';
    document.querySelector<HTMLElement>('.stats')!.hidden = phase === 'caught';
    el('count').textContent = String(catches);
    el('best').textContent = String(game.highScore);
    el('records').textContent =
      'High score ' + game.highScore + ' · Best fish ' + (best ? best.toFixed(2) + ' kg' : '—');
    if (phase === 'caught' && game.record)
      el('award').textContent =
        game.level === lastLevel
          ? 'Quest complete · Record!'
          : 'Record ' +
            game.highScore +
            ' · Next ' +
            levels[game.level + 1].species.replace(/^Atlantic |^Smallmouth /, '');
    el('weight').textContent = weight.toFixed(2) + ' kg  ·  +' + game.points + ' pts';
    el('landing').hidden = phase !== 'caught';
    el('track').hidden = !['fight', 'strike', 'aim', 'raid', 'break'].includes(phase);
    el('track').classList.toggle('timed', phase === 'aim' || phase === 'break');
    const center = rest ? 0.5 : game.risePower;
    const width = rest ? 0.15 : Math.min(0.21, game.stage.tolerance * 0.84);
    el('zone').style.left = 100 * (center - width) + '%';
    el('zone').style.width = 200 * width + '%';
    el('track').classList.toggle('tension', phase === 'fight');
    el('guide').classList.toggle('emphasis', phase === 'strike' || phase === 'raid');
    el('guide').hidden = !msg;
    previous = phase;
  }
  if (el('message').textContent !== msg) el('message').textContent = msg;
  if (el('label').textContent !== label) el('label').textContent = label;
  if (['fight', 'aim', 'break'].includes(phase))
    el('track').querySelector('i')!.style.left = clamp(progress) * 100 + '%';
  else if (phase === 'raid' || phase === 'strike')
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
  .then(({ draw, portrait }) => {
    clearTimeout(stalled);
    el('error').hidden = true;
    let time = 0,
      last = performance.now();
    play.disabled = false;
    el('photo').onclick = () => {
      if (game.phase !== 'caught' || menu.open || album.open || choice.open) return;
      cancelInput();
      const link = el('download') as HTMLAnchorElement;
      const image = el('postcard') as HTMLImageElement;
      try {
        const data = postcard(portrait(game, time), game);
        image.src = data;
        image.alt =
          'Rob with a ' +
          game.weight.toFixed(2) +
          ' kg ' +
          game.stage.species +
          ' · Score ' +
          game.score;
        link.download =
          'river-quest-' +
          game.stage.species.toLowerCase().replaceAll(' ', '-') +
          '-' +
          game.score +
          '.png';
        link.href = data;
        image.hidden = link.hidden = false;
        el('saveHint').textContent = 'You can also press and hold the photo to save it.';
      } catch {
        image.hidden = link.hidden = true;
        el('saveHint').textContent =
          'This browser couldn’t save the photo. Go back to your catch and take a screenshot.';
      }
      album.showModal();
    };
    function frame(now: number) {
      const dt = clamp((now - last) / 1000, 0, 0.12);
      last = now;
      if (!menu.open && !album.open && !choice.open && !document.hidden) {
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
