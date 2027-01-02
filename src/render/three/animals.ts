import * as T from 'three';
import { BEAST_SIZE, type Animal } from '../../core/wildlife';
import { BeastRig, blend, pose, REST, type Pose } from './beast';
import { cloneBody, freeBody, loadModel, yawFor } from './models';

/** Life size, times the same licence people get at this distance. */
const SIZE = { ...BEAST_SIZE, eagle: 1.9, gull: 1.55 };
/** Metres covered by one walk cycle, at life size. */
const STRIDE = { moose: 2.5, bear: 1.5 };

const GRAZE = pose({ neckPitch: 1.05, headPitch: 0.35 });
const WATCH = pose({ neckPitch: -0.12 });
const HUFF = pose({ neckPitch: 0.55, headPitch: 0.5, armL: 0.5, foldL: 0.9 });
const FLEE = pose({ walk: 1, neckPitch: 0.1 });
const WALK = pose({ walk: 1, neckPitch: 0.16 });
const DAZED = pose({ neckPitch: 0.8, headRoll: 0.4, squat: 0.5, lift: -0.3, foldL: 0.6, foldR: 0.7 });

interface Beastly {
  rig: BeastRig;
  now: Pose;
}

/** Draws core/wildlife.ts: the moose, the bear, the eagle and the gulls. */
export class Animals {
  /** True once load() has been asked for, so the street asks only once. */
  ready = false;
  shown = 0;
  private beasts = new Map<string, Beastly>();
  private birds = new Map<string, T.Object3D>();
  private scene: T.Scene;
  private last = 0;

  constructor(scene: T.Scene) {
    this.scene = scene;
  }

  /** The street works without them, so a missing file only costs one animal. */
  async load(animals: readonly Animal[]) {
    this.ready = true;
    await Promise.all(animals.map(async ({ id, kind }) => {
      try {
        const model = await loadModel(`/street/${kind}.glb`), body = cloneBody(model);
        const root = kind === 'moose' || kind === 'bear' ? new BeastRig(kind, body, model.clips) : null;
        if (root) this.beasts.set(id, { rig: root, now: { ...REST } });
        else this.birds.set(id, body);
        const top = root ? root.root : body;
        top.visible = false;
        this.scene.add(top);
      } catch (error) {
        console.warn(`street ${kind} failed to load`, error);
      }
    }));
  }

  sync(animals: readonly Animal[], near: (x: number, z: number) => boolean, time: number) {
    const dt = T.MathUtils.clamp(time - this.last, 0, 0.1);
    this.last = time;
    this.shown = 0;
    for (const b of this.beasts.values()) b.rig.root.visible = false;
    for (const b of this.birds.values()) b.visible = false;
    animals.forEach((a, i) => {
      const beast = this.beasts.get(a.id), bird = this.birds.get(a.id);
      const top = beast?.rig.root ?? bird;
      if (!top) return;
      // A bird is drawn where it is in the air, which is up the screen.
      top.visible = near(a.pos.x, a.pos.z - a.height);
      if (!top.visible) return;
      this.shown++;
      top.position.set(a.pos.x, a.height, a.pos.z);
      top.scale.setScalar(SIZE[a.kind]);
      if (beast && (a.kind === 'moose' || a.kind === 'bear')) {
        top.rotation.y = yawFor(a.heading);
        beast.now = blend(beast.now, this.mood(a, time), Math.min(1, dt * 3.5));
        beast.rig.apply(beast.now, a.walkM / (STRIDE[a.kind] * SIZE[a.kind]));
      } else if (bird) {
        const turn = Math.atan2(Math.sin(a.heading - (bird.userData.was ?? a.heading)), Math.cos(a.heading - (bird.userData.was ?? a.heading)));
        bird.userData.was = a.heading;
        bird.userData.bank = T.MathUtils.lerp(bird.userData.bank ?? 0, T.MathUtils.clamp((turn / Math.max(dt, 0.01)) * 0.5, -0.6, 0.6), 0.1);
        bird.rotation.set(a.mood === 'dive' ? 0.35 : 0, yawFor(a.heading), bird.userData.bank, 'YXZ');
        flap(bird, time, i, a);
      }
    });
  }

  private mood(a: Animal, time: number): Pose {
    switch (a.mood) {
      case 'walk': case 'leave': return WALK;
      case 'bolt': return FLEE;
      case 'watch': return { ...WATCH, headYaw: Math.sin(time * 0.6) * 0.12 };
      case 'huff': return { ...HUFF, headPitch: 0.4 + Math.abs(Math.sin(time * 4)) * 0.3, armL: 0.3 + Math.max(0, Math.sin(time * 5)) * 0.5 };
      case 'down': return { ...DAZED, headRoll: Math.sin(time * 3) * 0.4 };
      default: {
        // Head down to browse, up every so often for a look around.
        const look = T.MathUtils.smoothstep(Math.sin(time * 0.42 + a.home.x), 0.55, 0.8);
        return blend({ ...GRAZE, headPitch: 0.35 + Math.sin(time * 2.4) * 0.08 }, { ...WATCH, headYaw: Math.sin(time * 0.8) * 0.4 }, look);
      }
    }
  }

  dispose() {
    for (const b of this.beasts.values()) {
      freeBody(b.rig.body);
      b.rig.root.removeFromParent();
    }
    for (const b of this.birds.values()) freeBody(b);
  }
}

// Wingbeat from the PC game's Bird Mode: a long downstroke, with the hand
// folded on the quicker upstroke. Each bird has its own phase and glides
// between bursts, so the flock does not beat in step.
function flap(root: T.Object3D, time: number, index: number, a: Animal) {
  const eagle = a.kind === 'eagle', rate = eagle ? 1.5 : 3, t = time + index * 0.8;
  const glide = a.mood === 'dive' ? true : t % (eagle ? 7 : 3.8) > (eagle ? 2 : 2.5);
  let lift = eagle ? 0.1 : 0.05, fold = 0;
  if (a.mood === 'dive') { lift = 0.5; fold = 0.7; }
  else if (!glide) {
    const f = (t * rate) % 1, down = f < 0.58, k = down ? f / 0.58 : (f - 0.58) / 0.42, e = k * k * (3 - 2 * k);
    lift = down ? 0.76 - 1.26 * e : -0.5 + 1.26 * e;
    fold = down ? 0 : Math.sin(Math.PI * k);
  }
  const wing = (name: string, axis: 'y' | 'z', angle: number) => {
    const b = root.getObjectByName(name);
    if (b) b.rotation[axis] = angle;
  };
  wing('ShoulderL', 'z', -lift);
  wing('ShoulderR', 'z', lift);
  wing('HandL', 'y', 0.22 + fold * 0.8);
  wing('HandR', 'y', -0.22 - fold * 0.8);
  wing('HandL', 'z', 0.6 * fold);
  wing('HandR', 'z', -0.6 * fold);
}
