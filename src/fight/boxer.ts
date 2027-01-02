import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { freeBody, type Model } from '../render/three/models';
import { rimLit } from './rim';

/** A person in the ring: one skinned body and its boxing clips. */
export class Boxer {
  readonly root = new T.Group();
  /** Leans and turns about the feet, inside whatever places the root. */
  private body: T.Object3D;
  private mixer: T.AnimationMixer;
  private acts = new Map<string, T.AnimationAction>();
  private now = '';
  private bent: { bone: T.Object3D; was: T.Quaternion }[] = [];

  constructor(model: Model) {
    this.body = clone(model.scene);
    this.body.traverse((o) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as T.MeshStandardMaterial;
      mesh.material = new T.MeshStandardMaterial({ map: src.map, color: src.color, roughness: 0.72, metalness: 0, side: src.side });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    });
    rimLit(this.body, 0.2);
    this.root.add(this.body);
    this.mixer = new T.AnimationMixer(this.body);
    for (const clip of model.clips) {
      const act = this.mixer.clipAction(clip);
      act.setLoop(clip.name === 'win' ? T.LoopRepeat : T.LoopOnce, Infinity);
      act.clampWhenFinished = true;
      this.acts.set(clip.name, act);
    }
  }

  length(name: string) {
    return this.acts.get(name)?.getClip().duration ?? 1;
  }

  /** Cut to a clip. Asking for the one already on does nothing unless `again`. */
  play(name: string, { fade = 0.12, speed = 1, from = 0, again = false } = {}) {
    const next = this.acts.get(name);
    if (!next || (this.now === name && !again)) return;
    const last = this.acts.get(this.now);
    next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1);
    next.time = from;
    next.play();
    if (last && last !== next) last.crossFadeTo(next, fade, false);
    this.now = name;
  }

  /** Hold a clip at a chosen moment: a wind-up, drawn out. */
  scrub(name: string, at: number, fade = 0.16) {
    this.play(name, { fade, speed: 0 });
    const act = this.acts.get(name);
    if (act) act.time = at;
  }

  lean(x: number, y: number, z: number) {
    this.body.rotation.set(x, y, z);
  }

  /** Push the fists out from the face by this angle at the shoulder. Lasts
   *  for one frame. */
  open(angle: number) {
    for (const name of ['LeftArm', 'RightArm']) {
      const bone = this.body.getObjectByName(name);
      if (!bone?.parent) continue;
      this.bent.push({ bone, was: bone.quaternion.clone() });
      this.body.updateWorldMatrix(true, false);
      bone.parent.updateWorldMatrix(true, false);
      const own = bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(this.body.getWorldQuaternion(new T.Quaternion()));
      bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0).applyQuaternion(own), angle));
    }
  }

  update(dt: number) {
    // The mixer skips bones it thinks have not moved, so undo ours first.
    for (const { bone, was } of this.bent.splice(0)) bone.quaternion.copy(was);
    this.mixer.update(dt);
  }

  free() {
    this.mixer.stopAllAction();
    freeBody(this.body);
    this.root.removeFromParent();
  }
}
