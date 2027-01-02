import * as T from 'three';
import type { Shot } from './actors';

/** Over Rob's right shoulder: how far round from his back. */
export const AROUND = 0.5;
/** Room kept for the plates at the top and the meter at the bottom, as
 *  fractions of the half-screen. */
const FRAME = { left: -0.98, right: 0.98, bottom: -0.8, top: 0.68 };

/** Where the camera stands and what it looks at. */
interface Framing {
  eye: T.Vector3;
  aim: T.Vector3;
}

/**
 * The fight camera. It works out how far back it has to stand for both
 * fighters to be wholly in the picture, on any shape of screen, then adds
 * the life: a slow drift, shakes, and a push in when something lands.
 */
export class Lens {
  readonly camera = new T.PerspectiveCamera(42, 1, 0.3, 900);
  private shots: Record<Shot, Framing> | null = null;
  private now: Framing = { eye: new T.Vector3(), aim: new T.Vector3() };
  private back = new T.Vector3();
  private shake = 0;
  private push = 0;
  private v = new T.Vector3();
  private look = new T.Vector3();

  /** What each kind of shot has to hold, in world space. `turn` is the
   *  ring's heading. */
  fit(points: Record<Shot, T.Vector3[]>, turn: number, w: number, h: number) {
    const { camera } = this, tall = h > w, above = tall ? 0.27 : 0.2;
    camera.fov = tall ? 62 : 38;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    this.back.set(-Math.sin(AROUND) * Math.cos(above), Math.sin(above), -Math.cos(AROUND) * Math.cos(above)).applyAxisAngle(Y, turn);
    this.shots = { close: this.frame(points.close), away: this.frame(points.away), floor: this.frame(points.floor) };
    this.now.eye.copy(this.shots.close.eye);
    this.now.aim.copy(this.shots.close.aim);
  }

  private frame(points: T.Vector3[]): Framing {
    const ty = Math.tan((this.camera.fov * Math.PI) / 360), tx = ty * this.camera.aspect;
    const ahead = this.back.clone().negate(), right = new T.Vector3().crossVectors(ahead, Y).normalize(), up = new T.Vector3().crossVectors(right, ahead);
    const mid = points.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(points.length);
    const local = points.map((p) => {
      const q = p.clone().sub(mid);
      return { x: q.dot(right), y: q.dot(up), z: q.dot(ahead) };
    });
    // Where the camera may stand sideways for every point to be in frame.
    const room = (d: number, axis: 'x' | 'y', t: number, lo: number, hi: number) => {
      let least = -Infinity, most = Infinity;
      for (const p of local) {
        const reach = (d + p.z) * t;
        least = Math.max(least, p[axis] - hi * reach);
        most = Math.min(most, p[axis] - lo * reach);
      }
      return [least, most];
    };
    let near = 2.5, far = 40;
    for (let i = 0; i < 20; i++) {
      const d = (near + far) / 2, x = room(d, 'x', tx, FRAME.left, FRAME.right), y = room(d, 'y', ty, FRAME.bottom, FRAME.top);
      if (x[0] <= x[1] && y[0] <= y[1]) far = d;
      else near = d;
    }
    const x = room(far, 'x', tx, FRAME.left, FRAME.right), y = room(far, 'y', ty, FRAME.bottom, FRAME.top);
    // Tall screens have height to spare: leave it at the bottom, for thumbs.
    const aim = mid.add(right.multiplyScalar((x[0] + x[1]) / 2)).add(up.multiplyScalar(T.MathUtils.lerp(y[0], y[1], 0.36)));
    return { aim, eye: aim.clone().addScaledVector(this.back, far) };
  }

  jolt(by: number) {
    this.shake = Math.min(1, this.shake + by);
  }
  lunge(by: number) {
    this.push = Math.min(1, this.push + by);
  }

  /** `drop` runs 0 to 1 as it comes down from the street's overhead view. */
  update(dt: number, time: number, drop: number, shot: Shot) {
    this.shake = Math.max(0, this.shake - dt * 3.2);
    this.push = Math.max(0, this.push - dt * 2.4);
    const { camera, v, look, now } = this, goal = this.shots![shot], ease = Math.min(1, dt * 7);
    v.copy(now.eye.lerp(goal.eye, ease));
    look.copy(now.aim.lerp(goal.aim, ease));
    v.addScaledVector(this.back, -this.push * 0.08 * v.distanceTo(look));
    v.x += Math.sin(time * 0.5) * 0.07;
    v.y += Math.sin(time * 0.37) * 0.04;
    if (drop < 1) {
      const k = drop * drop * (3 - 2 * drop);
      v.lerpVectors(new T.Vector3(look.x, 27, look.z + 26), v, k);
    }
    const s = this.shake * this.shake;
    v.x += Math.sin(time * 71) * 0.11 * s;
    v.y += Math.sin(time * 83 + 1) * 0.11 * s;
    look.y += Math.sin(time * 77 + 2) * 0.05 * s;
    camera.position.copy(v);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }
}

const Y = new T.Vector3(0, 1, 0);
