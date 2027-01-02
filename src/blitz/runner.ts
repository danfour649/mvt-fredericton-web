import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Run } from './run';

// A small orthographic stage keeps Sue upright when the phone layout squeezes
// the map. Her feet are pinned to the same projected point as the shadow.
export class Runner {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-1.05, 1.05, 1.05, -1.05, 0.05, 12);
  private mixer?: T.AnimationMixer;
  private actor = new T.Group();
  private idle?: T.AnimationAction;
  private jog?: T.AnimationAction;
  private current?: T.AnimationAction;
  private facing = -0.25;
  private readonly anchor = new T.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.camera.position.set(0, 1.97, 6);
    this.camera.lookAt(0, 0.89, 0);
    const key = new T.DirectionalLight(0xffefdc, 2.1);
    key.position.set(-3, 6, 5);
    const rim = new T.DirectionalLight(0xffdb9a, 2.4);
    rim.position.set(3, 4, -4);
    this.scene.add(this.actor, key, rim, new T.HemisphereLight(0xfffaff, 0xffdfed, 1.55));
    canvas.dataset.runner = 'loading';
    new GLTFLoader().load(
      '/blitz/sue.glb',
      ({ scene, animations }) => {
        const idle = T.AnimationClip.findByName(animations, 'Idle');
        const jog = T.AnimationClip.findByName(animations, 'Run');
        if (!idle || !jog) {
          canvas.dataset.runner = 'failed';
          return;
        }
        this.actor.add(scene);
        this.mixer = new T.AnimationMixer(scene);
        this.idle = this.mixer.clipAction(idle);
        this.jog = this.mixer.clipAction(jog);
        canvas.dataset.runner = 'ready';
      },
      undefined,
      () => {
        canvas.dataset.runner = 'failed';
      },
    );
  }

  draw(
    renderer: T.WebGLRenderer,
    map: T.OrthographicCamera,
    pos: T.Vector3,
    heading: number,
    run: Run,
    dt: number,
    scale: number,
    reduced: boolean,
  ) {
    if (!this.mixer) return;
    const delta = run.phase === 'playing' && !reduced ? Math.min(dt, 0.15) : 0;
    const next = run.moving && !reduced ? this.jog! : this.idle!;
    if (next !== this.current) {
      this.current?.fadeOut(0.09);
      this.current = next.reset().fadeIn(0.09).play();
    }
    this.mixer.update(delta * (run.moving && run.sprint === 'hit' ? 1.6 : 1));
    const angle = run.moving ? heading : -0.25;
    const diff = angle - this.facing;
    this.facing += Math.atan2(Math.sin(diff), Math.cos(diff)) * (reduced ? 1 : 1 - Math.exp(-delta * 18));
    this.actor.rotation.y = Math.PI + this.facing;

    const canvas = renderer.domElement;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const size = Math.min(w * 0.48, h * 0.39, Math.max(h * 0.174, Math.min(w * 0.2, 96)) * scale);
    const p = this.anchor.copy(pos).project(map);
    renderer.setViewport(((1 + p.x) * w) / 2 - size * 0.5, ((1 + p.y) * h) / 2 - size * 0.085, size, size);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
    renderer.setViewport(0, 0, w, h);
  }
}
