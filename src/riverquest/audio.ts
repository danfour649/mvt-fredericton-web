import { taps } from './motion';
import type { Fishing } from './fishing';
import { breakSipStarted } from './break';

type Radio = {
  init(opts: {
    autoplay: boolean;
    startOnRelease: boolean;
    start: { call: string; file: string };
  }): void;
  stations: { call: string; freq: string; name: string }[];
  si: number;
  on(fn: () => void): void;
  track(): [string, string] | undefined;
  playing(): boolean;
  failed: boolean;
  stateLabel(): string;
  muted(): boolean;
  setMuted(m: boolean): void;
  volumeControllable: boolean;
  volume(): number;
  setVolume(n: number): void;
  play(): void;
  pause(): void;
  step(n: number): void;
  tune(i: number, play: boolean): void;
};

const el = (id: string) => document.getElementById(id)!;
function tuneIn() {
  const radio = (window as Window & { MVTRadio?: Radio }).MVTRadio;
  if (!radio) throw new Error('Radio unavailable');
  radio.init({
    autoplay: true,
    startOnRelease: true,
    start: { call: 'CFHA', file: '/audio/one-more-cast.mp3' },
  });
  const station = el('station') as HTMLSelectElement;
  const volume = el('musicVolume') as HTMLInputElement;
  const listen = el('listen');
  for (const s of radio.stations) station.add(new Option(s.freq + ' · ' + s.call + ' · ' + s.name));
  const unmute = () => {
    if (radio.muted()) radio.setMuted(false);
    if (radio.volumeControllable && radio.volume() === 0) radio.setVolume(65);
  };
  station.onchange = () => {
    unmute();
    radio.tune(station.selectedIndex, true);
  };
  el('backTrack').onclick = () => {
    unmute();
    radio.step(-1);
  };
  el('nextTrack').onclick = () => {
    unmute();
    radio.step(1);
  };
  listen.onclick = () => {
    if (radio.playing() && !radio.muted() && radio.volume() > 0 && !radio.failed) radio.pause();
    else {
      unmute();
      radio.play();
    }
  };
  el('volumeRow').hidden = !radio.volumeControllable;
  volume.oninput = () => {
    radio.setVolume(Number(volume.value));
    if (Number(volume.value)) radio.setMuted(false);
  };
  radio.on(() => {
    station.selectedIndex = radio.si;
    el('song').textContent = radio.track()?.[0] ?? 'No tracks';
    const audible = radio.playing() && !radio.muted() && radio.volume() > 0;
    el('air').textContent = radio.volume() === 0 ? 'MUTED' : radio.stateLabel();
    listen.textContent = radio.failed
      ? 'Retry'
      : audible
        ? 'Pause'
        : radio.muted() || radio.volume() === 0
          ? 'Unmute'
          : 'Play';
    el('sound').classList.toggle('onAir', audible && !radio.failed);
    volume.value = String(radio.volume());
  });
  return radio;
}

const levels = {
  boot: 0.25,
  cast: 0.72,
  fly: 0.55,
  plop: 0.72,
  strike: 0.82,
  reel: 0.38,
  snap: 0.7,
  eagle: 0.47,
  bear: 0.55,
  drink: 0.73,
  inhale: 0.36,
  splash: 0.62,
  wriggle: 0.52,
};
type Cue = keyof typeof levels;

// FM owns its media elements. Effects use one independent Web Audio bus,
// so a blocked context or a missing clip cannot interrupt the station.
export function setupAudio() {
  let fm: Radio | undefined;
  try {
    fm = tuneIn();
  } catch {
    el('tuner').hidden = true;
    el('noRadio').hidden = false;
  }
  const toggle = el('effects') as HTMLInputElement;
  const pref = 'mvtf:riverquest:effects';
  try {
    toggle.checked = (localStorage.getItem(pref) ?? localStorage.getItem('mvt-audio')) !== 'off';
  } catch {
    /* in memory */
  }
  let ctx: AudioContext | undefined;
  const buffers = new Map<Cue, AudioBuffer>();
  const active = new Set<AudioBufferSourceNode>();
  let winding: AudioBufferSourceNode | undefined;
  function unlock() {
    if (!toggle.checked) return;
    try {
      if (!ctx) {
        const Audio =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) throw new Error('No audio');
        const context = (ctx = new Audio());
        for (const name of Object.keys(levels) as Cue[]) {
          void fetch('/riverquest/audio/' + name + '.mp3')
            .then((r) => {
              if (!r.ok) throw new Error();
              return r.arrayBuffer();
            })
            .then((data) => context.decodeAudioData(data))
            .then((clip) => buffers.set(name, clip))
            .catch(() => {
              /* one unavailable effect */
            });
        }
      }
      if (ctx.state !== 'running')
        void ctx.resume().catch(() => {
          /* retry on next gesture */
        });
    } catch {
      toggle.checked = false;
      toggle.disabled = true;
    }
  }
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'click'])
    window.addEventListener(event, unlock, true);
  function stop() {
    for (const voice of active) voice.stop();
    active.clear();
    winding = undefined;
  }
  toggle.onchange = () => {
    try {
      localStorage.setItem(pref, toggle.checked ? 'on' : 'off');
    } catch {
      /* in memory */
    }
    if (toggle.checked) unlock();
    else stop();
  };
  function play(name: Cue, rate = 1) {
    const buffer = buffers.get(name);
    if (!toggle.checked || !ctx || ctx.state !== 'running' || !buffer) return;
    const voice = ctx.createBufferSource(),
      gain = ctx.createGain();
    voice.buffer = buffer;
    voice.playbackRate.value = rate;
    gain.gain.value = levels[name];
    voice.connect(gain).connect(ctx.destination);
    voice.onended = () => active.delete(voice);
    active.add(voice);
    voice.start();
    return voice;
  }
  let phase = '',
    age = 0,
    idle = 0,
    flap = false;
  function update(game: Fishing, reduced: boolean) {
    const changed = game.phase !== phase;
    if (changed) age = -1;
    const crossed = (when: number) => age < when && game.age >= when;
    if (changed) {
      if (game.phase === 'wait') play('plop', 1.1 - game.level * 0.08);
      if (game.phase === 'strike') play('strike');
      if (game.phase === 'raid') play(game.level === 4 ? 'splash' : game.level === 2 ? 'bear' : 'eagle');
      if (game.phase === 'land') play('splash');
      if (game.phase === 'lost' && game.tension >= 1) play('snap');
      if (game.phase === 'toast') play(game.beer ? 'drink' : 'inhale');
    }
    if (game.phase === 'break' && breakSipStarted(age, game.age)) {
      play(game.beer ? 'drink' : 'inhale');
    }
    if (game.phase === 'cast' && crossed(game.releaseTime * 0.58))
      play(game.level === 2 ? 'fly' : 'cast', 1.08 - game.level * 0.065);
    if (game.phase === 'release' && crossed(0.72)) play('splash', 1.2 - game.level * 0.09);
    if (!reduced && taps.some((t) => idle < t && game.idleTime >= t)) play('boot');
    idle = game.idleTime;
    const shaken = !reduced && game.wriggle > 0.3;
    if (shaken && !flap) play('wriggle', 1.1 - game.level * 0.065);
    flap = shaken;
    if (game.phase === 'fight' && game.held) {
      if (!winding || !active.has(winding)) winding = play('reel', game.running ? 0.8 : 1.1);
    } else if (winding) {
      winding.stop();
      winding = undefined;
    }
    phase = game.phase;
    age = game.age;
  }
  let resumeMusic = false;
  function pause() {
    stop();
    resumeMusic = !!fm?.playing();
    if (resumeMusic) fm!.pause();
  }
  function resume() {
    if (resumeMusic) fm?.play();
    resumeMusic = false;
  }
  return { update, stop, pause, resume };
}
