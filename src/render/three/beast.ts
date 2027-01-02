import * as T from 'three';

/**
 * Posing for the two big animals. Neither model ships with more than a walk,
 * so looking, grazing, rearing and every blow in a fight are built here, by
 * turning named parts about the animal's own axes on top of the walk clip.
 *
 * Axes: +X is the animal's left, +Y up, +Z the way it faces. A positive
 * `pitch` takes the nose down; a positive `yaw` turns it to its left; a
 * positive `roll` drops its right side.
 */
export interface Pose {
  /** Whole body, metres: toward what it faces, sideways, up. */
  ahead: number;
  aside: number;
  lift: number;
  /** Whole body turn. */
  spin: number;
  /** Nose-up angle of the trunk, pivoting on the hind hooves. */
  rear: number;
  /** Trunk roll. */
  lean: number;
  neckPitch: number;
  neckYaw: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** Front legs swung forward from the shoulder, and folded at the knee. */
  armL: number;
  armR: number;
  foldL: number;
  foldR: number;
  /** Hind legs. */
  squat: number;
  /** How much of the walk cycle shows. */
  walk: number;
  jaw: number;
}

export const REST: Pose = {
  ahead: 0, aside: 0, lift: 0, spin: 0, rear: 0, lean: 0, neckPitch: 0, neckYaw: 0, headPitch: 0, headYaw: 0, headRoll: 0,
  armL: 0, armR: 0, foldL: 0, foldR: 0, squat: 0, walk: 0, jaw: 0,
};

export const pose = (p: Partial<Pose>): Pose => ({ ...REST, ...p });

export function blend(a: Pose, b: Pose, t: number): Pose {
  const out = { ...a };
  for (const k in out) out[k as keyof Pose] = a[k as keyof Pose] + (b[k as keyof Pose] - a[k as keyof Pose]) * t;
  return out;
}

interface Parts {
  neck: string[];
  head: string[];
  armL: string;
  armR: string;
  kneeL: string;
  kneeR: string;
  hipL: string;
  hipR: string;
  hockL: string;
  hockR: string;
  jaw?: string;
  /** Which way the front knee folds. */
  fold: number;
  /** Where the hind hooves are, behind the origin. */
  heel: number;
}

const PARTS: Record<'moose' | 'bear', Parts> = {
  moose: {
    neck: ['Shoulder_01', 'Neck_02'], head: ['Head_03'],
    armL: 'Shoulder_left_05', armR: 'Shoulder_right_010', kneeL: 'Knee_front_left_07', kneeR: 'Knee_front_right_012',
    hipL: 'Hip_left_021', hipR: 'Hip_right_016', hockL: 'Ankle_left_023', hockR: 'Ankle_right_018', fold: 1, heel: -0.58,
  },
  bear: {
    neck: ['chest', 'neck'], head: ['head'],
    armL: 'leg_front_upperL', armR: 'leg_front_upperR', kneeL: 'leg_front_lowerL', kneeR: 'leg_front_lowerR',
    hipL: 'leg_hind_upperL', hipR: 'leg_hind_upperR', hockL: 'leg_hind_lowerL', hockR: 'leg_hind_lowerR', jaw: 'jaw', fold: -1, heel: -0.56,
  },
};

const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);

export class BeastRig {
  /** Place and face this; the pose works inside it. */
  readonly root = new T.Group();
  readonly body: T.Object3D;
  private parts: Parts;
  private bones = new Map<string, { bone: T.Object3D; rest: T.Quaternion; at: T.Vector3 }>();
  private mixer: T.AnimationMixer;
  private walk: T.AnimationAction | null = null;
  private beat = 0;
  private trunk = new T.Group();

  constructor(kind: 'moose' | 'bear', body: T.Object3D, clips: T.AnimationClip[]) {
    this.parts = PARTS[kind];
    this.body = body;
    // The trunk turns about the hind hooves, so rearing plants them.
    this.trunk.position.z = this.parts.heel;
    body.position.z -= this.parts.heel;
    this.trunk.add(body);
    this.root.add(this.trunk);
    body.traverse((o) => {
      if ((o as T.Bone).isBone) this.bones.set(o.name, { bone: o, rest: o.quaternion.clone(), at: o.position.clone() });
    });
    this.mixer = new T.AnimationMixer(body);
    const clip = T.AnimationClip.findByName(clips, 'walk');
    if (clip) {
      this.walk = this.mixer.clipAction(clip);
      this.walk.play();
      this.walk.timeScale = 0;
    }
  }

  bone(name: string) {
    return this.bones.get(name)?.bone;
  }
  get headBone() {
    return this.bones.get(this.parts.head[0])!.bone;
  }

  /** `stride` is the walk-cycle clock, in cycles. */
  apply(p: Pose, stride: number) {
    for (const { bone, rest, at } of this.bones.values()) {
      bone.quaternion.copy(rest);
      bone.position.copy(at);
    }
    if (this.walk && p.walk > 0.001) {
      this.beat = stride - Math.floor(stride);
      this.walk.time = this.beat * this.walk.getClip().duration;
      this.walk.setEffectiveWeight(1);
      this.mixer.update(0);
      if (p.walk < 1) {
        for (const { bone, rest, at } of this.bones.values()) {
          bone.quaternion.slerpQuaternions(rest, bone.quaternion.clone(), p.walk);
          bone.position.lerpVectors(at, bone.position.clone(), p.walk);
        }
      }
    }
    this.trunk.rotation.set(-p.rear, p.spin, -p.lean, 'YXZ');
    this.trunk.position.set(p.aside, p.lift, this.parts.heel + p.ahead);
    this.body.updateWorldMatrix(true, true);
    const { parts } = this;
    const share = (names: string[], axis: T.Vector3, angle: number) => names.forEach((n) => this.turn(n, axis, angle / names.length));
    share(parts.neck, Y, p.neckYaw);
    share(parts.neck, X, p.neckPitch);
    share(parts.head, Y, p.headYaw);
    share(parts.head, X, p.headPitch);
    share(parts.head, Z, p.headRoll);
    this.turn(parts.armL, X, -p.armL);
    this.turn(parts.armR, X, -p.armR);
    this.turn(parts.kneeL, X, p.foldL * parts.fold);
    this.turn(parts.kneeR, X, p.foldR * parts.fold);
    // Hind legs stay planted: undo the trunk's turn, then bend to squat.
    const stay = p.rear * 0.82;
    this.turn(parts.hipL, X, stay - p.squat);
    this.turn(parts.hipR, X, stay - p.squat);
    this.turn(parts.hockL, X, p.squat * 1.5);
    this.turn(parts.hockR, X, p.squat * 1.5);
    if (parts.jaw) this.turn(parts.jaw, X, p.jaw);
  }

  /** Turn one bone about an axis of the animal, keeping what it has. */
  private turn(name: string, axis: T.Vector3, angle: number) {
    const entry = this.bones.get(name);
    if (!entry || Math.abs(angle) < 1e-4) return;
    const { bone } = entry;
    // The animal's axis, seen from the bone's parent.
    this.trunk.getWorldQuaternion(q0);
    bone.parent!.getWorldQuaternion(q1);
    v.copy(axis).applyQuaternion(q0).applyQuaternion(q1.invert());
    bone.quaternion.premultiply(q2.setFromAxisAngle(v.normalize(), angle));
    bone.updateWorldMatrix(false, true);
  }
}

const q0 = new T.Quaternion(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), v = new T.Vector3();
