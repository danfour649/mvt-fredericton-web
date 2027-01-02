// Build-output checks (same pattern as maps-of-nb web/test/build.test.mjs):
// run after `npm run build`; asserts the dist bundle is complete and the
// game data shipped with the right shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

test('dist has an index.html that loads a module bundle', () => {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.match(html, /MVT Fredericton/);
  assert.match(html, /type="module"/);
  const assets = readdirSync(join(dist, 'assets'));
  assert.ok(assets.some((f) => f.endsWith('.js')), 'expected a JS bundle in dist/assets');
});

test('dist ships downtown.json with buildings and roads', () => {
  const p = join(dist, 'data', 'downtown.json');
  assert.ok(existsSync(p), 'missing dist/data/downtown.json');
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  assert.ok(doc.buildings.features.length > 1000, `buildings: ${doc.buildings.features.length}`);
  assert.ok(doc.roads.features.length > 150, `roads: ${doc.roads.features.length}`);
  const b = doc.buildings.features[0];
  assert.equal(b.geometry.type, 'Polygon');
  assert.ok('max_b_elev' in b.properties && 'min_g_elev' in b.properties);
});

test('dist ships the Saint John River as water features (v0.28)', () => {
  const p = join(dist, 'data', 'downtown.json');
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  assert.ok(doc.water, 'downtown.json has no water collection');
  assert.ok(doc.water.features.length >= 1, `water features: ${doc.water.features.length}`);
  // Stage 1: the expanded extract also ships the Nashwaak River,
  // Nashwaaksis Stream and Kaine Creek — the Saint John River must
  // still be present, and every feature must be a water polygon.
  assert.ok(
    doc.water.features.some((f) => f.properties.NAME1 === 'Saint John River'),
    'no Saint John River water feature',
  );
  for (const f of doc.water.features) {
    assert.ok(f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon');
  }
  assert.equal(doc.meta.counts.water, doc.water.features.length);
});

// Exercise the actual shipping player, with repeatable randomness and no
// requests to the audio CDN. Audio decoding is checked in the browser.
function radioPlayer(seed, saved) {
  const math = Object.create(Math);
  math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32);
  class Audio {
    paused = true;
    currentTime = 0;
    addEventListener() {}
    play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  const listeners = new Map();
  const window = {
    addEventListener: (event, fn) => listeners.set(event, fn),
    removeEventListener: event => listeners.delete(event),
    sessionStorage: {
      getItem: () => JSON.stringify(saved),
      setItem: (_, value) => { saved = JSON.parse(value); },
    },
  };
  const document = { documentElement: { classList: { toggle() {} } } };
  runInNewContext(readFileSync(join(dist, 'radio.js'), 'utf8'),
    { window, document, navigator: {}, Audio, Math: math });
  const radio = window.MVTRadio.init();
  return { radio, state: () => saved, listeners };
}

test('dist radio.js preserves existing presets and ships the full MVTF rotation', () => {
  const { radio } = radioPlayer(1);
  assert.equal(radio.station().call, 'CFOR');
  const { stations } = radio;
  assert.equal(Array.from(stations.slice(0, 11), s => s.call).join(' '),
    'CFOR CROC CHSR CFHA CFLO CFSE CKCH CXMS CHOP CTRP CBAS');
  const station = stations[11];
  assert.equal(station.call, 'MVTF');
  assert.equal(station.freq, '99.9');
  const files = Array.from(station.tracks, t => t[1]);
  assert.equal(files.length, 27);
  assert.equal(new Set(files).size, files.length);
  const folder = 'audio/mvtf';
  assert.deepEqual(files.sort(),
    readdirSync(join(dist, folder)).filter(f => f.endsWith('.mp3')).map(f => '/' + folder + '/' + f).sort());
  for (const file of files) {
    const bytes = readFileSync(join(dist, file));
    assert.equal(bytes.toString('ascii', 0, 3), 'ID3', file);
    assert.ok(bytes.length > 50000, 'short recording ' + file);
  }
});

test('MVTF mixes all nine breaks into each rotation and preloads the right opener', () => {
  const { radio } = radioPlayer(42);
  radio.tune(11, false);
  const seen = new Set();
  let previousKind;
  for (let loop = 0; loop < 24; loop++) {
    const tracks = radio.station().tracks;
    const kinds = ['Breaking news', 'Weather', 'Time signal'];
    const breaks = [];
    let gap = 0;
    for (const [, , label] of tracks) {
      if (!kinds.includes(label)) { gap++; continue; }
      assert.ok(gap === 1 || gap === 2);
      assert.notEqual(label, previousKind);
      previousKind = label;
      gap = 0;
      breaks.push(label);
    }
    assert.equal(gap, 1);
    assert.equal(breaks.length, 9);
    for (let i = 0; i < 9; i += 3) {
      assert.deepEqual(new Set(breaks.slice(i, i + 3)), new Set(kinds));
    }
    seen.add(tracks.map(t => t[1]).join(','));
    radio.select(tracks.length - 1, true);
    assert.equal(radio._nextIndex(), 0);
    if (loop % 2 === 0) {
      radio.audio.currentTime = 5;
      radio._tick();
      assert.equal(radio._spare.src, '/audio/mvtf/market.mp3');
      radio._spare.readyState = 3;
      radio._onEnded();
      radio._finishHandoff();
    } else {
      radio._spare.readyState = 0;
      radio._onEnded();
    }
    assert.equal(radio.ti, 0);
    assert.equal(radio.audio.src, radio.track()[1]);
    assert.equal(radio.track()[1], '/audio/mvtf/market.mp3');
    radio.step(-1);
    assert.equal(radio.track()[1], '/audio/mvtf/lost.mp3');
  }
  assert.ok(seen.size > 1);
});

test('MVTF resumes a shuffled break by file and recognizes original four-clip saves', () => {
  const { radio, state } = radioPlayer(2);
  radio.tune(11, false);
  radio.select(1, false);
  radio.audio.currentTime = 3.5;
  radio._saveState();
  const restored = radioPlayer(23, state()).radio;
  assert.equal(restored.track()[1], radio.track()[1]);
  assert.equal(restored._resumeT, 3.5);
  for (const [ti, stem] of ['calls', 'river', 'queen', 'traffic'].entries()) {
    const old = radioPlayer(ti, { si: 11, ti, ts: Date.now(), t: 7 }).radio;
    assert.equal(old.track()[1], '/audio/mvtf/' + stem + '.mp3');
    assert.equal(old._resumeT, 7);
  }
});

test('the first Play click on a restored time signal is not double-handled by autostart', () => {
  const saved = { si: 11, ti: 1, file: '/audio/mvtf/time-snooze.mp3', ts: Date.now(), t: 2 };
  const { radio, listeners } = radioPlayer(8, saved);
  // Simulate a browser that denies playback until the first gesture.
  const play = radio.audio.play;
  radio.audio.play = () => {};
  radio.init({ autoplay: true });
  radio.audio.play = play;
  const target = { closest: selector => selector.includes('#hu-play') ? target : null };
  for (const event of ['pointerdown', 'click']) listeners.get(event)({ target });
  assert.equal(radio.playing(), false);
  radio.toggle();
  assert.equal(radio.playing(), true);
  assert.equal(listeners.has('pointerdown'), false);
});

test('dist radio.js keeps the fresh autostart out of Maps/Models/3D', () => {
  // Daniel 2026-11-30: clicking About → Maps started the radio.
  // The guard lives in the shared radio engine; pin its presence
  // in the shipped file so it can't silently regress.
  const js = readFileSync(join(dist, 'radio.js'), 'utf8');
  assert.match(js, /_autoplayBlocked/);
  assert.match(js, /showcase-open/);
});

test('dist radio.js hands off to a preloaded next song before the end', () => {
  // Daniel 2026-12-06: in the background on Android Chrome the radio
  // stopped at every song change until Chrome was reopened. The
  // engine keeps a second element with the next song preloaded and
  // starts it before the current one ends, so playback never gaps.
  // Pin it in the shipped file so it can't silently regress.
  const js = readFileSync(join(dist, 'radio.js'), 'utf8');
  assert.match(js, /HANDOFF_LEAD/);
  assert.match(js, /_prepareSpare/);
  assert.match(js, /_finishHandoff/);
  assert.match(js, /preload = 'auto'/);
});

test('dist ships the full-city PMTiles archive', () => {
  const p = join(dist, 'fredericton.pmtiles');
  assert.ok(existsSync(p), 'missing dist/fredericton.pmtiles');
  assert.ok(statSync(p).size > 1_000_000, 'pmtiles suspiciously small');
});

test('River Quest loads independently and stays off the public navigation and sitemap', () => {
  const html = readFileSync(join(dist, 'riverquest/index.html'), 'utf8');
  assert.match(html, /name="robots" content="noindex/);
  const bundle = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(bundle && existsSync(join(dist, bundle)));
  const preview = readFileSync(join(dist, '3d/index.html'), 'utf8');
  assert.match(html, /href="\/3d\/#fishing-mode-v3"/);
  assert.match(preview, /id="fishing-mode-v3"[\s\S]*?fishing-mode-v3\.mp4[\s\S]*?href="\/riverquest" target="_top"/);
  const main = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.ok(!main.includes(bundle));
  assert.doesNotMatch(main + readFileSync(join(dist, 'sitemap.xml'), 'utf8'), /riverquest/i);
  for (const asset of ['rob', 'salmon']) {
    const bytes = readFileSync(join(dist, 'riverquest', asset + '.glb'));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    assert.equal(bytes.readUInt32LE(8), bytes.length);
    assert.ok(bytes.length < 2_000_000);
  }
});

function rewriteDestination(path) {
  const { rewrites } = JSON.parse(readFileSync(join(dist, '..', 'vercel.json'), 'utf8'));
  return rewrites.find(({ source }) => new RegExp('^' + source + '$').test(path))?.destination;
}

test('3D preview fallback leaves the Meta video URLs for the dynamic media function', () => {
  const preview = readFileSync(join(dist, '3d/index.html'), 'utf8');
  const sources = [...preview.matchAll(/<source src="\/videos\/([^"]+\.mp4)"/g)];
  assert.ok(sources.length > 0);
  for (const [, name] of sources) {
    assert.equal(rewriteDestination('/api/media/' + name), undefined, name);
  }
  assert.equal(rewriteDestination('/riverquest'), '/riverquest/index.html');
  assert.equal(rewriteDestination('/old-preview-link'), '/3d/index.html');
});

test('River Quest advertises one static catch image to social crawlers', () => {
  const html = readFileSync(join(dist, 'riverquest/index.html'), 'utf8');
  const head = html.split('</head>')[0].replace(/\s+/g, ' ');
  const page = 'https://www.mvtfredericton.ca/riverquest';
  const image = page + '/rob-bass.jpg';
  assert.ok(head.includes(`rel="canonical" href="${page}"`));
  assert.ok(head.includes(`property="og:url" content="${page}"`));
  assert.equal(head.match(/property="og:image"/g)?.length, 1);
  assert.ok(head.includes(`property="og:image" content="${image}"`));
  assert.ok(head.includes(`name="twitter:image" content="${image}"`));
  assert.match(head, /property="og:image:alt" content="Rob holding a smallmouth bass/);
  assert.match(head, /property="og:image:width" content="1200"/);
  assert.match(head, /property="og:image:height" content="630"/);
  const jpeg = readFileSync(join(dist, new URL(image).pathname));
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  assert.ok(jpeg.length < 1_000_000);
});

test('River Quest boots FM before the game and ships the local song and sound bank', () => {
  const html = readFileSync(join(dist, 'riverquest/index.html'), 'utf8');
  const radio = readFileSync(join(dist, 'radio.js'), 'utf8');
  assert.match(html, /<script defer src="\/radio\.js"><\/script>[\s\S]*<script type="module"/);
  assert.match(radio, /\['One More Cast', '\/audio\/one-more-cast\.mp3'\]/);
  assert.ok(statSync(join(dist, 'audio/one-more-cast.mp3')).size > 1_000_000);
  const cues = ['cast', 'fly', 'boot', 'plop', 'strike', 'reel', 'snap', 'wriggle', 'splash', 'bear', 'eagle', 'drink', 'inhale'];
  for (const cue of cues) {
    const size = statSync(join(dist, 'riverquest/audio', cue + '.mp3')).size;
    assert.ok(size > 1000 && size < 60000, cue);
  }
});

test('River Quest ships five printable recipes with meal photos', () => {
  for (const dish of ['perch', 'bass', 'salmon', 'sturgeon', 'shark']) {
    const bytes = readFileSync(join(dist, 'riverquest/recipes', dish + '.pdf'));
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.ok(bytes.includes('/Subtype /Image'));
  }
});

test('Blitz ships independently and the main game does not preload it', () => {
  const html = readFileSync(join(dist, 'blitz/index.html'), 'utf8');
  assert.match(html, /name="robots" content="noindex/);
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script && existsSync(join(dist, script)));
  const main = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.ok(!main.includes(script));
  assert.doesNotMatch(main + readFileSync(join(dist, 'sitemap.xml'), 'utf8'), /\/(?:blitz|gnb)/);
  assert.ok(html.includes('rel="canonical" href="https://www.mvtfredericton.ca/gnb"'));
  for (const path of ['/gnb', '/gnb/', '/blitz', '/blitz/']) {
    assert.equal(rewriteDestination(path), '/blitz/index.html');
  }
  for (const f of [
    'sue.webp',
    'runner.png',
    'sue.glb',
    'scene.webp',
    'board.webp',
    'assembly.glb',
    'credits.txt',
  ]) {
    assert.ok(statSync(join(dist, 'blitz', f)).size > 1000);
  }
});

test('Blitz shares a single static preview on Facebook, Messenger and X', () => {
  const head = readFileSync(join(dist, 'blitz/index.html'), 'utf8').split('</head>')[0];
  const image = 'https://www.mvtfredericton.ca/blitz/sue-holt.jpg';
  assert.equal(head.match(/property="og:image"/g)?.length, 1);
  assert.ok(head.includes('property="og:url" content="https://www.mvtfredericton.ca/gnb"'));
  assert.ok(head.includes('property="og:image" content="' + image + '"'));
  assert.ok(head.includes('name="twitter:image" content="' + image + '"'));
  assert.match(head, /property="og:image:alt" content="Sue Holt/);
  assert.match(head, /property="og:image:width" content="1200"/);
  assert.match(head, /property="og:image:height" content="630"/);
  const jpeg = readFileSync(join(dist, new URL(image).pathname));
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  assert.ok(jpeg.length < 1_000_000);
});

test('Blitz runner carries a skinned mesh and both looping poses', () => {
  const bytes = readFileSync(join(dist, 'blitz/sue.glb'));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  const actor = model.nodes.find((n) => n.skin !== undefined && n.mesh !== undefined);
  assert.ok(actor);
  const joints = model.skins[actor.skin].joints;
  const primitive = model.meshes[actor.mesh].primitives[0];
  for (const key of ['JOINTS_0', 'WEIGHTS_0', 'COLOR_0']) assert.ok(key in primitive.attributes);
  for (const name of ['Idle', 'Run']) {
    const clip = model.animations.find((a) => a.name === name);
    assert.ok(clip?.channels.some((c) => joints.includes(c.target.node) && c.target.path === 'rotation'));
  }
});
