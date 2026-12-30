import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { angler } from './angler';
import { river } from './river';
import { dock } from './dock';
import { clamp, type Fishing } from './fishing';

export async function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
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
    sky.resize(camera.aspect);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  renderer.render(scene, camera);
  const loader = new GLTFLoader();
  const [model, catchModel] = await Promise.all(
    ['rob', 'salmon'].map((name) => loader.loadAsync('/riverquest/' + name + '.glb')),
  );
  const pose = angler(scene, model.scene);
  const fish = catchModel.scene;
  scene.add(fish);
  const float = new T.Group();
  const red = new T.MeshBasicMaterial({ color: 0xff421e });
  const white = new T.MeshBasicMaterial({ color: 0xfff8cf });
  float.add(new T.Mesh(new T.SphereGeometry(0.041, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red));
  float.add(
    new T.Mesh(new T.SphereGeometry(0.041, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white),
  );
  const stem = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.103, 6), red);
  stem.position.y = 0.06;
  float.add(stem);
  scene.add(float);
  const circles = Array.from({ length: 3 }, () => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.94, 1, 48),
      new T.MeshBasicMaterial({ transparent: true, color: 0xfff6c0, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    return ring;
  });
  const positions = new T.Float32BufferAttribute(new Float32Array(26 * 3), 3);
  const line = new T.Line(
    new T.BufferGeometry().setAttribute('position', positions),
    new T.LineBasicMaterial({ color: 0xfff2ce, transparent: true, opacity: 0.83 }),
  );
  line.frustumCulled = false;
  scene.add(line);
  const point = new T.Vector3();
  const surface = new T.Vector3();
  const from = new T.Vector3();
  let airborne = false;
  return (game: Fishing, t: number) => {
    const { age, phase, distance } = game;
    if (t - lastTime > 0.039) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames >= 24 && budget > 480000) {
      budget = Math.max(480000, budget * 0.66);
      slowFrames = 0;
      resize();
    }
    lastTime = t;
    sky.update(t);

    const fight = phase === 'fight',
      cast = phase === 'cast',
      caught = phase === 'caught',
      land = phase === 'land',
      release = phase === 'release';
    const show = land ? clamp(age / 0.85) : caught ? 1 : release ? 1 - clamp(age / 0.8) : 0;
    const s = show * show * (3 - 2 * show);
    const size = 0.79 + game.weight * 0.038;
    const { tip, catchCenter } = pose(game, t, camera.aspect, s, size);
    const zoom = Math.max(1.98, 0.44 + (size * 1.31) / camera.aspect);
    camera.position.copy(view).lerp(new T.Vector3(0, 1.35, zoom), s);
    camera.rotation.x = pitch * (1 - s) - 0.052 * s;
    const wet = phase === 'wait' || phase === 'strike' || fight || land || release;
    const flight = cast ? clamp((age - 0.32) / 0.68) : 1;
    const sway = fight ? Math.sin(t * 2.9) * 0.055 : Math.sin(t * 1.5) * 0.009;
    const z = Math.max(0.8, distance);
    surface.set(view.x + (0.136 + sway) * camera.aspect * (z + view.z), -0.3, -z);
    if (cast && flight > 0) {
      if (!airborne) from.copy(float.position);
      airborne = true;
      float.position.lerpVectors(from, surface, flight);
      float.position.y += 1.12 * Math.sin(flight * Math.PI);
    } else if (wet) {
      float.position.copy(surface);
      float.position.y += phase === 'strike' ? -0.15 : 0.03 * Math.sin(t * 5);
      airborne = false;
    } else {
      airborne = false;
      float.position.copy(tip);
      float.position.y -= 0.63;
      float.position.x += Math.sin(t * 2) * 0.064;
    }
    float.scale.setScalar(wet ? Math.max(1, (camera.position.z + z) * 0.2) : 1);
    float.visible = line.visible = !(land || release || caught);
    for (let i = 0; i < positions.count; i++) {
      const u = i / (positions.count - 1);
      point.lerpVectors(tip, float.position, u);
      point.y -= (fight ? 0.035 : wet ? 0.31 : cast ? 0.14 : 0.01) * Math.sin(u * Math.PI);
      positions.setXYZ(i, point.x, point.y, point.z);
    }
    positions.needsUpdate = true;
    const jump =
      fight && game.running
        ? Math.max(0, Math.sin(((((age + game.runOffset) % 3.6) - 2.35) * Math.PI) / 1.25))
        : 0;
    fish.visible = land || caught || release || jump > 0.02;
    if (fish.visible) {
      if (release) surface.z = -2.6;
      fish.position.lerpVectors(surface, catchCenter, s);
      fish.position.y += jump * 0.81 + 0.39 * Math.sin(s * Math.PI) - 0.115 * (1 - s);
      fish.rotation.set(
        0.035 * Math.sin(t * 4),
        Math.PI / 2 + model.scene.rotation.y * s + 0.045 * Math.sin(t * 2),
        0.03 * Math.sin(t * 4) + jump * 0.41,
        'ZXY',
      );
      fish.scale.setScalar(size);
      if (release && age > 0.8) fish.visible = false;
    }
    circles.forEach((ring, i) => {
      ring.visible = wet && !land;
      const strong = fight || phase === 'strike' || release;
      const p = (age * (strong ? 1.8 : 0.69) + i / 3) % 1;
      ring.position.copy(surface);
      ring.scale.setScalar((0.09 + p * (strong ? 1.1 : 0.67)) * (1 + z * 0.056));
      ring.material.opacity = (1 - p) * (strong ? 1 : 0.74);
    });
    renderer.render(scene, camera);
  };
}
