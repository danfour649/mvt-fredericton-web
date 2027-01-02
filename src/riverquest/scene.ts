import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { motion, reminderWeight, swell } from './motion';
import { angler } from './angler';
import { river } from './river';
import { shoal } from './fish';
import { tackle, wake } from './tackle';
import { settings, waterHeight, wildlife } from './outdoors';
import { offshore } from './offshore';
import { clamp, type Fishing } from './fishing';
import { attachEyes } from './eyes';
import { breakMotion } from './break';

export async function createScene(canvas: HTMLCanvasElement) {
  const params = new URLSearchParams(location.search);
  const eyeCapture = params.has('eyeCapture');
  // Face framing for a break recording. Blink gaps stay on the shipped timing.
  const breakCapture = params.has('breakCapture');
  // Close camera only. Normal play timing and the shipped blink gaps stay put.
  const faceCam = params.has('faceCam');
  const recordCapture = eyeCapture || breakCapture || faceCam;
  const captureHead = new T.Vector3();
  const captureForward = new T.Vector3();
  const captureQuat = new T.Quaternion();
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: recordCapture,
  });
  // Hide submerged parts behind the same water plane used by the wake.
  renderer.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), 0.31)];
  const camera = new T.PerspectiveCamera(40, 1, 0.035, 80);
  const scene = new T.Scene();
  const sky = river(scene);
  const hemi = new T.HemisphereLight(0xffecdb, 0x8ba5bc, 1.48);
  const sun = new T.DirectionalLight(0xffb460, 3.7);
  sun.position.set(3, 2, -4);
  const fill = new T.DirectionalLight(0xffe0cc, 1.16);
  fill.position.set(3, 2, 2);
  scene.add(sun, fill, hemi);
  const deck = new T.Group();
  scene.add(deck);
  const setting = settings(scene, deck),
    animals = wildlife(scene);
  let marine: ReturnType<typeof offshore> | undefined;
  const sight = document.getElementById('sight')!,
    rise = document.getElementById('rise')!;

  const view = new T.Vector3();
  // Keep high-DPI screens from drawing several million water fragments per frame.
  let budget = 1450000;
  let slowFrames = 0;
  let lastTime = 0;
  let pitch = 0;
  function resize() {
    const w = canvas.clientWidth,
      h = Math.max(1, canvas.clientHeight);
    camera.aspect = w / h;
    const mobile = clamp((1.12 - camera.aspect) / 0.66);
    view.set(
      Math.min(1.55, (0.73 + mobile * 0.15) * camera.aspect),
      1.42 + mobile * 0.1,
      4.02 + mobile * 1.26,
    );
    pitch = -0.068 - mobile * 0.022;
    camera.position.copy(view);
    camera.rotation.x = pitch;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      recordCapture ? 1 : Math.min(devicePixelRatio, 1.65, Math.sqrt(budget / (w * h))),
    );
    renderer.setSize(w, h, false);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  renderer.render(scene, camera);
  const loader = new GLTFLoader();
  const [model, catchModel] = await Promise.all(
    ['rob', 'salmon'].map((name) => loader.loadAsync('/riverquest/' + name + '.glb')),
  );
  const pose = angler(deck, model.scene);
  const eyes = attachEyes(model.scene);
  const fishRoll = new T.Quaternion();
  const display = shoal(scene, catchModel.scene);
  const { float, thread, setRig } = tackle(scene);
  const splash = wake(scene);
  const surface = new T.Vector3(),
    from = new T.Vector3(),
    target = new T.Vector3();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = (n: number) => {
    const x = clamp(n);
    return x * x * (3 - 2 * x);
  };
  let airborne = false,
    opening = !reduced,
    intro = opening ? 1 : 0;
  let push = 0,
    coaching = 0;
  function draw(game: Fishing, t: number, photo = false) {
    const { phase, age, distance, level, size } = game;
    const dt = t - lastTime;
    if (dt > 0.039) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (!photo && slowFrames >= 24 && budget > 480000) {
      budget = Math.max(480000, budget * 0.66);
      slowFrames = 0;
      resize();
    }
    lastTime = t;
    const a = camera.aspect;
    if (!photo) sky.update(t, level, a);
    const water = waterHeight(level);
    renderer.clippingPlanes[0].constant = 0.01 - water;
    setting(level, t);
    setRig(level);
    const rest = game.dining || phase === 'break' || phase === 'toast';
    const looking = phase === 'ready' || phase === 'lost' || phase === 'aim';
    const night = level === 3;
    sun.color.set([0xffe8b4, 0xffc176, 0xffb460, 0x94baff, 0xe4f9ff][level]);
    hemi.intensity = night ? 1.19 : level === 0 ? 1.95 : 1.55;
    fill.intensity = 1.48 + 0.53 * intro;
    const fight = phase === 'fight' || phase === 'raid' || phase === 'stolen',
      cast = phase === 'cast',
      caught = phase === 'caught',
      land = phase === 'land',
      release = phase === 'release',
      wait = phase === 'wait',
      strike = phase === 'strike';
    const wet = wait || strike || fight;
    if (phase !== 'ready' || t > 3.5) opening = false;
    intro = opening ? 1 - smooth((t - 1.06) / 2.38) : Math.max(0, intro - dt * 3.9);
    const s = land ? smooth(age / 0.85) : caught ? 1 : release ? 1 - smooth(age / 0.8) : 0;
    // Blend back to the water when the player aims or starts casting.
    coaching = Math.max(reminderWeight(game.idleTime, reduced), coaching - Math.max(0, dt) * 4.5);
    const move = motion(game, reduced || photo, coaching);
    // Solve the hands in level deck space, then rock Rob, the hull and
    // his equipment together. The water, camera and free fish stay level.
    deck.position.y = 0;
    deck.rotation.set(0, 0, 0);
    deck.updateWorldMatrix(true, false);
    const { tip, catchCenter } = pose(game, t, a, s, size, intro, move);
    const wave = swell(level, t, reduced || photo);
    deck.position.y = wave.lift;
    deck.rotation.set(wave.pitch, 0, wave.roll);
    deck.updateMatrix();
    tip.applyMatrix4(deck.matrix);
    catchCenter.applyMatrix4(deck.matrix);
    const flight = cast ? clamp((age - game.releaseTime) / game.flightTime) : 1;
    // Follow the cast toward the surface and pull back as the fish comes in.
    const follow = !reduced && (wet || cast) ? smooth(flight) * clamp((distance - 1) / 4) : 0;
    push += (follow - push) * (1 - Math.exp(-dt * 5));
    const zoom = Math.max(2.04, 0.44 + (size * 1.31) / a);
    camera.position.copy(view);
    // Keep Rob in the left quarter as we move in. A sideways dolly
    // towards the line used to crop his whole body on wide screens.
    camera.position.z -= 1.27 * push;
    camera.position.x = Math.min(view.x, 0.21 * a * camera.position.z);
    camera.position.y -= 0.12 * push;
    camera.position.lerp(target.set(0, 1.35, zoom), s);
    camera.position.lerp(
      target.set(
        -0.024 + 0.017 * Math.cos(t * 1.7),
        1.672 + 0.013 * Math.sin(t * 2),
        Math.max(0.91, 0.46 / a) + t * 0.067,
      ),
      intro,
    );
    camera.rotation.x = (pitch * (1 - s) - 0.052 * s) * (1 - intro) - 0.017 * intro;
    if (!reduced && (phase === 'aim' || cast)) {
      // Give the backswing headroom, then ease into the shoulder shot.
      const room = cast
        ? (1 - smooth(flight * 1.52)) * smooth((game.windup + age) / 0.5)
        : smooth(age / 0.5);
      camera.position.z += room * 1.22;
      camera.rotation.x += room * 0.046;
    }
    if (level === 2) camera.rotation.x += 0.054 * (1 - s) * (1 - intro);
    if (coaching > 0) {
      const close = smooth((game.idleTime - 5.46) / 0.9);
      camera.position.lerp(target.set(0.035, 1.37, 4.14 - close * 1.68), coaching);
      camera.rotation.x = T.MathUtils.lerp(camera.rotation.x, -0.128 + close * 0.051, coaching);
    }
    if (rest) {
      camera.position.set(0, 1.52, Math.max(1.62, 1.02 / a));
      camera.rotation.x = -0.04;
    }
    if (game.dining) {
      camera.position.set(0, 1.61, Math.max(1.94, 1.29 / a));
      camera.rotation.x = -0.13;
      fill.intensity = 2.65;
    }
    if (photo) {
      camera.position.set(0, level >= 3 ? 1.94 : 1.21, level >= 3 ? 4.48 : level === 2 ? 2.96 : 2.61);
      camera.rotation.x = level >= 3 ? -0.289 : -0.032;
    }
    camera.updateMatrixWorld();
    const z = looking ? game.targetDistance : Math.max(0.8, distance);
    const swing = fight
      ? 0.045 * Math.sin(t * 3.4) + 0.015 * Math.sin(t * 6.3)
      : 0.009 * Math.sin(t * 1.5);
    const depth = (looking ? camera.position.z : view.z) + z;
    const lane = looking ? game.riseX : game.aimX;
    const offset = (lane - 0.5) * 0.728;
    surface.set(
      (looking ? camera.position.x : view.x) + (offset + (looking ? 0 : swing)) * a * depth,
      water,
      -z,
    );
    const scale = clamp(Math.pow((camera.position.z + z) * 0.185, 0.73), 1, 3.35);
    const jump = game.jump;
    const wiggle = Math.sin(t * 14);
    float.visible = !(rest || land || release || caught || phase === 'stolen' || intro > 0.04);
    float.rotation.y = 0;
    float.rotation.z = 0.13 * Math.sin(t * 2);
    let dip = 0;
    if (cast && flight > 0) {
      if (!airborne) from.copy(float.position);
      airborne = true;
      // Horizontal air drag slows the lure toward the landing. Match the
      // arc to flight time, including a flatter presentation on the fly.
      const travel = flight * (1 + 0.27 * (1 - flight));
      float.position.lerpVectors(from, surface, travel);
      const arc = flight * (1 - flight);
      float.position.y += (level === 2 ? 1.6 : 4.9) * game.flightTime ** 2 * arc;
      float.position.x += a * arc * Math.sin(flight * 4.1) * 0.87;
      float.rotation.z = -0.87 * Math.sin(flight * Math.PI);
      float.rotation.y = flight * Math.PI * 2;
    } else if (wet) {
      airborne = false;
      float.position.copy(surface);
      dip = strike
        ? smooth(age / 0.18) * 0.2
        : fight
          ? 0.062 + 0.038 * wiggle
          : 0.125 * Math.sin(age * 17) * Math.exp(-age * 4);
      float.position.y += scale * (0.018 * Math.sin(t * 5) - dip);
      float.rotation.z += fight
        ? 0.49 * Math.sin(t * 11)
        : strike
          ? -0.56
          : 0.34 * Math.cos(age * 15) * Math.exp(-age * 3);
    } else {
      airborne = false;
      float.position.copy(tip);
      float.position.y -= 0.64;
      float.position.x += Math.sin(t * 2) * 0.083;
      if (cast) float.position.z += 0.49 * smooth(age / game.releaseTime);
      // Keep the preview of the rig in view on narrow screens.
      if (looking && phase !== 'aim') {
        float.position.x = Math.min(
          float.position.x,
          camera.position.x + 0.29 * a * (camera.position.z - float.position.z),
        );
      }
    }
    const rigScale = wet || cast ? 1 + (scale - 1) * flight : 1;
    float.scale.setScalar(rigScale * (fight ? 0.49 : level === 2 ? 1.28 : 1));

    if (photo) {
      float.visible = true;
      float.position.set(level >= 3 ? -0.82 : -0.557, level >= 3 ? 1.48 : 1.56, 0.19);
      float.scale.setScalar(level === 2 ? 1.22 : 0.83);
      float.rotation.set(0, 0, -0.22);
    }
    if (!fight) thread(tip, wet ? 0.28 : cast ? 0.11 : 0.018, cast ? flight : 0);
    const fish = display(
      level,
      t * 5 + game.turn * 1.06 + (fight ? age * 10 : caught ? age * 12 : 0),
      fight ? 0.34 : caught ? 0.03 + move.wriggle * 0.42 : 0.068 + 0.041 * Math.sin(t * 3),
      s,
    );
    const rising = looking && intro < 0.04 && coaching < 0.05;
    const cycle = (t % 2.65) / 2.65;
    const breach = Math.sin(Math.PI * clamp(cycle * 2.7));
    fish.visible = fight || land || caught || rising || (release && age < 0.8);
    if (looking) {
      sight.hidden = rise.hidden = !rising;
      const point = target.copy(surface).project(camera);
      rise.style.top = 50 - 50 * point.y + '%';
      rise.style.left = 50 + 50 * point.x + '%';
      rise.style.marginTop = -Math.min(75, canvas.clientHeight * 0.092) + 'px';
      const range = phase === 'aim' ? game.range : game.targetDistance;
      point
        .set(
          camera.position.x + (game.aimX - 0.5) * 0.728 * a * (camera.position.z + range),
          water,
          -range,
        )
        .project(camera);
      sight.style.top = 50 - 50 * point.y + '%';
    }
    if (release) surface.set(view.x + a * 1.11, water, -2.6);
    if (rising) {
      fish.scale.setScalar(scale * game.stage.size * 0.75);
      fish.position.copy(surface);
      fish.position.y += scale * (breach * 0.4 - 0.129);
      fish.rotation.set(0.06, Math.PI / 2, -0.65 * Math.cos(cycle * 2.7 * Math.PI), 'ZXY');
    } else if (fish.visible) {
      const magnify = 1 + (scale - 1) * 0.55;
      const length = size * (1 + (magnify - 1) * (1 - s));
      const breach = jump * 0.76 + 0.125 + 0.046 * wiggle;
      fish.position.copy(surface);
      // Keep the tip of the tail in-frame even on a very narrow phone.
      const edge = camera.position.x + 0.33 * a * (camera.position.z + z) - length * 0.422;
      fish.position.x = Math.min(edge, surface.x + length * 0.125);
      fish.position.y += length * (breach - 0.19);
      fish.position.lerp(catchCenter, s);
      const escape = release && game.slipped && !reduced ? Math.sin(s * Math.PI) : 0;
      fish.position.y += (0.41 + 0.32 * escape) * Math.sin(s * Math.PI);
      fish.rotation.set(
        0.045 * Math.sin(t * 5),
        Math.PI / 2 + model.scene.rotation.y * s + 0.135 * Math.sin(t * 6) * (1 - s),
        (0.16 * wiggle -
          0.68 * jump * Math.cos((Math.PI * (game.runTime - game.startRun)) / game.runDuration)) *
          (1 - s) +
          0.023 * Math.sin(t * 4) * s +
          move.tilt -
          escape * 0.96,
        'ZXY',
      );
      fish.scale.setScalar(length);
      if (s) fish.quaternion.premultiply(fishRoll.identity().slerp(deck.quaternion, s));
      if (fight) {
        const mouth = fish.localToWorld(target.set(0, 0.1, -0.39));
        float.position.x = mouth.x - 0.045 * scale;
        float.position.y = Math.max(float.position.y, mouth.y + 0.084 * scale);
        float.position.z = mouth.z;
        thread(tip, 0.03, 0, mouth);
      }
    }
    animals(game, t, fish, camera, photo, coaching);
    if (level === 4) marine ??= offshore(scene);
    marine?.(game, t, fish, camera, photo, water, reduced);
    const pause = phase === 'break' || phase === 'toast' ? breakMotion(game) : null;
    eyes.update({
      t,
      dt: Math.max(0, dt),
      camera,
      target: surface,
      reduced,
      photo,
      night: night,
      towardCamera: pause ? pause.towardCamera : Math.max(intro, s, rest ? 1 : 0),
      squint: pause ? pause.exhale * 0.34 : 0,
      shut: pause ? pause.lift : 0,
    });
    const orcaAttack = level === 4 && (phase === 'raid' || phase === 'stolen');
    if (orcaAttack) surface.set(fish.position.x, water, fish.position.z);
    splash(
      surface,
      orcaAttack ? scale * 1.48 : scale,
      rising ? cycle * 2.65 : wet ? age : release ? age - 0.74 : -1,
      rising
        ? 0.63 * breach
        : fight
          ? 0.81 + 0.19 * (1 - jump)
          : strike
            ? 1
            : 1 - smooth((age - (release ? 0.92 : 0.28)) / 0.38),
      fight,
    );
    if (recordCapture) {
      const head = model.scene.getObjectByName('Head');
      if (head) {
        head.getWorldPosition(captureHead);
        head.getWorldQuaternion(captureQuat);
        // Head local +Z points out through the face on this rig.
        captureForward.set(0, 0, 1).applyQuaternion(captureQuat);
        camera.position.copy(captureHead).addScaledVector(captureForward, 0.92);
        camera.position.y += 0.06;
        camera.lookAt(captureHead.x, captureHead.y + 0.02, captureHead.z);
        camera.updateMatrixWorld();
      }
    }
    renderer.render(scene, camera);
  }
  // Render a fresh portrait in the same WebGL context. Copy the buffer before
  // the browser presents it, so normal play needs no preserveDrawingBuffer.
  function portrait(game: Fishing, t: number) {
    const image = document.createElement('canvas');
    image.width = 1080;
    image.height = 1350;
    const ctx = image.getContext('2d')!;
    try {
      camera.aspect = image.width / image.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(image.width, image.height, false);
      sky.update(t, game.level, camera.aspect);
      draw(game, t, true);
      ctx.drawImage(canvas, 0, 0);
    } finally {
      resize();
      draw(game, t);
    }
    return image;
  }
  return { draw, portrait };
}
