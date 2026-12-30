import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { angler } from './angler';
import { river } from './river';
import { shoal } from './fish';
import { tackle, wake } from './tackle';
import { dock } from './dock';
import { clamp, type Fishing } from './fishing';

export async function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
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
  dock(scene);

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
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65, Math.sqrt(budget / (w * h))));
    renderer.setSize(w, h, false);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  renderer.render(scene, camera);
  const loader = new GLTFLoader();
  const [model, catchModel] = await Promise.all(
    ['rob', 'salmon'].map((name) => loader.loadAsync('/riverquest/' + name + '.glb')),
  );
  const pose = angler(scene, model.scene);
  const display = shoal(scene, catchModel.scene);
  const { float, thread } = tackle(scene);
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
  let push = 0;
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
    const night = level === 3;
    sun.color.set([0xffe8b4, 0xffc176, 0xffb460, 0x94baff, 0xe4f9ff][level]);
    hemi.intensity = night ? 1.19 : level === 0 ? 1.95 : 1.55;
    fill.intensity = 1.48 + 0.53 * intro;
    const fight = phase === 'fight',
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
    const { tip, catchCenter } = pose(game, t, a, s, size, intro);
    const flight = cast ? clamp((age - 0.33) / 0.67) : 1;
    // Follow the cast toward the surface and pull back as the fish comes in.
    const follow = !reduced && (wet || cast) ? smooth(flight) * clamp((distance - 1) / 4) : 0;
    push += (follow - push) * (1 - Math.exp(-dt * 5));
    const zoom = Math.max(2.04, 0.44 + (size * 1.31) / a);
    camera.position.copy(view);
    camera.position.x += push * a * 0.34;
    camera.position.z -= 1.63 * push;
    camera.position.y -= 0.31 * push;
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
    if (photo) {
      camera.position.set(0, 1.36, Math.max(2.32, 0.5 + size * 1.62));
      camera.rotation.x = -0.062;
    }
    const z = Math.max(0.8, distance);
    const swing = fight
      ? 0.045 * Math.sin(t * 3.4) + 0.015 * Math.sin(t * 6.3)
      : 0.009 * Math.sin(t * 1.5);
    const depth = view.z + z;
    surface.set(view.x + (0.123 + swing) * a * depth, -0.3, -z);
    const scale = clamp((camera.position.z + z) * 0.185, 1, 3.6);
    const jump = fight && game.running ? Math.sin((Math.PI * (game.runTime - 2.35)) / 1.25) : 0;
    const wiggle = Math.sin(t * 14);
    float.visible = !(land || release || caught || intro > 0.04);
    float.rotation.z = 0.13 * Math.sin(t * 2);
    let dip = 0;
    if (cast && flight > 0) {
      if (!airborne) from.copy(float.position);
      airborne = true;
      float.position.lerpVectors(from, surface, flight);
      float.position.y += (0.95 + game.power * 0.54) * 4 * flight * (1 - flight);
      float.rotation.z = -0.87 * Math.sin(flight * Math.PI);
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
      if (cast) float.position.z += 0.61 * smooth(age / 0.33);
    }
    float.scale.setScalar((wet || cast ? 1 + (scale - 1) * flight : 1) * (fight ? 0.54 : 1));

    if (!fight) thread(tip, wet ? 0.28 : cast ? 0.11 : 0.018, cast ? Math.sin(flight * Math.PI) : 0);
    const fish = display(
      level,
      t * 5 + game.turn * 1.06 + (fight ? age * 10 : 0),
      fight ? 0.34 : 0.068 + 0.041 * Math.sin(t * 3),
    );
    fish.visible = fight || land || caught || (release && age < 0.8);
    if (release) surface.set(view.x + a * 1.11, -0.3, -2.6);
    if (fish.visible) {
      const magnify = 1 + (scale - 1) * 0.55;
      const length = size * (1 + (magnify - 1) * (1 - s));
      const breach = jump * 0.76 + 0.125 + 0.046 * wiggle;
      fish.position.copy(surface);
      // Keep the tip of the tail in-frame even on a very narrow phone.
      const edge = camera.position.x + 0.33 * a * (camera.position.z + z) - length * 0.422;
      fish.position.x = Math.min(edge, surface.x + length * 0.125);
      fish.position.y += length * (breach - 0.19);
      fish.position.lerp(catchCenter, s);
      fish.position.y += 0.41 * Math.sin(s * Math.PI);
      fish.rotation.set(
        0.045 * Math.sin(t * 5),
        Math.PI / 2 + model.scene.rotation.y * s + 0.135 * Math.sin(t * 6) * (1 - s),
        (0.16 * wiggle - 0.68 * jump * Math.cos((Math.PI * (game.runTime - 2.35)) / 1.25)) * (1 - s) +
          0.023 * Math.sin(t * 4) * s,
        'ZXY',
      );
      fish.scale.setScalar(length);
      if (fight) {
        const mouth = fish.localToWorld(target.set(0, 0.1, -0.39));
        float.position.x = mouth.x - 0.045 * scale;
        float.position.y = Math.max(float.position.y, mouth.y + 0.084 * scale);
        float.position.z = mouth.z;
        thread(tip, 0.03, 0, mouth);
      }
    }
    splash(
      surface,
      scale,
      wet ? age : release ? age - 0.74 : -1,
      fight ? 0.81 + 0.19 * (1 - jump) : strike ? 1 : 1 - smooth((age - (release ? 0.92 : 0.28)) / 0.38),
      fight,
    );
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
