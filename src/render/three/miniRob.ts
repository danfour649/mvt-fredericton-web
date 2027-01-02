import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { RenderEntity } from '../../core/renderer';

// River Quest's angler, reused as the on-foot street avatar. The GLB
// has no clips, so idle and walk are posed on the existing bones.
export const ROB_URL = '/riverquest/rob.glb';

const AXIS_X = new T.Vector3(1, 0, 0);
const AXIS_Z = new T.Vector3(0, 0, 1);
const ARM_DOWN_L = -1.28;
const ARM_DOWN_R = 1.28;
const WALK_SPEED = 0.25;
const RUN_SPEED = 7.2;

// Daniel asked for Rob a little bigger than life size on the street.
export const MINI_ROB_SIZE = 1.4;

export function miniRobScale(ppm: number) {
  // Match the old box player's readability scale at wide street zooms.
  return MINI_ROB_SIZE * Math.max(1, 16 / (Math.max(ppm, 0.001) * 1.35));
}

// The model faces +Z. Street heading 0 is +X, clockwise toward +Z.
export function miniRobYaw(heading: number) {
  return Math.PI / 2 - heading;
}

export type MiniRobRig = {
  root: T.Object3D;
  bones: Record<string, T.Bone>;
  rest: Record<string, T.Quaternion>;
  pelvisY: number;
};

const BONE_NAMES = [
  'pelvis',
  'spine_01',
  'thigh_l',
  'thigh_r',
  'calf_l',
  'calf_r',
  'upperarm_l',
  'upperarm_r',
  'lowerarm_l',
  'lowerarm_r',
] as const;

export function bindMiniRob(root: T.Object3D): MiniRobRig {
  const bones: Record<string, T.Bone> = {};
  const rest: Record<string, T.Quaternion> = {};
  for (const name of BONE_NAMES) {
    const bone = root.getObjectByName(name);
    if (!bone) throw new Error(`mini Rob is missing bone ${name}`);
    bones[name] = bone as T.Bone;
    rest[name] = bone.quaternion.clone();
  }
  return { root, bones, rest, pelvisY: bones.pelvis.position.y };
}

function turn(bone: T.Bone, rest: T.Quaternion, axis: T.Vector3, angle: number) {
  bone.quaternion.copy(rest).multiply(new T.Quaternion().setFromAxisAngle(axis, angle));
}

function turn2(
  bone: T.Bone,
  rest: T.Quaternion,
  axisA: T.Vector3,
  angleA: number,
  axisB: T.Vector3,
  angleB: number,
) {
  bone.quaternion
    .copy(rest)
    .multiply(new T.Quaternion().setFromAxisAngle(axisA, angleA))
    .multiply(new T.Quaternion().setFromAxisAngle(axisB, angleB));
}

export function poseMiniRob(rig: MiniRobRig, walkPhase: number, speedMps: number, timeSec: number) {
  const moving = speedMps > WALK_SPEED;
  const run = T.MathUtils.clamp((speedMps - 5.4) / (RUN_SPEED - 5.4), 0, 1);
  const swing = moving ? Math.sin(walkPhase * Math.PI * 2) : 0;
  const stride = moving ? 0.38 + run * 0.16 : 0;
  const armSwing = moving ? 0.34 + run * 0.16 : 0;
  const breath = Math.sin(timeSec * 2.05);
  const bob = moving ? Math.abs(Math.sin(walkPhase * Math.PI * 2)) * (0.018 + run * 0.012) : breath * 0.008;

  const { bones, rest } = rig;
  turn(bones.thigh_l, rest.thigh_l, AXIS_X, -swing * stride);
  turn(bones.thigh_r, rest.thigh_r, AXIS_X, swing * stride);
  turn(bones.calf_l, rest.calf_l, AXIS_X, moving ? Math.max(0.05, -swing) * (0.52 + run * 0.12) : 0.04);
  turn(bones.calf_r, rest.calf_r, AXIS_X, moving ? Math.max(0.05, swing) * (0.52 + run * 0.12) : 0.04);
  turn2(bones.upperarm_l, rest.upperarm_l, AXIS_Z, ARM_DOWN_L, AXIS_X, swing * armSwing);
  turn2(bones.upperarm_r, rest.upperarm_r, AXIS_Z, ARM_DOWN_R, AXIS_X, -swing * armSwing);
  turn(bones.lowerarm_l, rest.lowerarm_l, AXIS_X, 0.22 + (moving ? Math.max(0, swing) * 0.18 : 0));
  turn(bones.lowerarm_r, rest.lowerarm_r, AXIS_X, 0.22 + (moving ? Math.max(0, -swing) * 0.18 : 0));
  turn(bones.spine_01, rest.spine_01, AXIS_X, moving ? 0.06 + run * 0.05 : breath * 0.018);
  bones.pelvis.quaternion.copy(rest.pelvis);
  bones.pelvis.position.y = rig.pelvisY + bob;
  rig.root.updateMatrixWorld(true);
}

function cheapMaterial(material: T.Material) {
  if (material instanceof T.MeshBasicMaterial) return material;
  const src = material as T.MeshStandardMaterial;
  const next = new T.MeshLambertMaterial({
    color: src.color?.clone() ?? new T.Color(0xffffff),
    map: src.map ?? null,
    alphaMap: src.alphaMap ?? null,
    transparent: src.transparent,
    opacity: src.opacity,
    alphaTest: src.alphaTest,
    side: src.side,
    vertexColors: src.vertexColors,
  });
  next.name = src.name;
  material.dispose();
  return next;
}

export function prepareMiniRob(root: T.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(cheapMaterial);
    else if (mesh.material) mesh.material = cheapMaterial(mesh.material);
  });
}

export class MiniRob {
  readonly group = new T.Group();
  ready = false;
  failed = false;
  showing = false;
  private rig: MiniRobRig | null = null;
  private loading: Promise<void> | null = null;
  private disposed = false;
  private scene: T.Scene;

  constructor(scene: T.Scene) {
    this.scene = scene;
    this.group.visible = false;
    this.scene.add(this.group);
  }

  load(url = ROB_URL) {
    if (this.loading) return this.loading;
    this.loading = new GLTFLoader()
      .loadAsync(url)
      .then((gltf) => {
        if (this.disposed) {
          disposeObject(gltf.scene);
          return;
        }
        prepareMiniRob(gltf.scene);
        this.rig = bindMiniRob(gltf.scene);
        poseMiniRob(this.rig, 0, 0, 0);
        this.group.add(gltf.scene);
        this.ready = true;
      })
      .catch((error) => {
        this.failed = true;
        console.warn('mini Rob failed to load, keeping the box player', error);
      });
    return this.loading;
  }

  sync(player: RenderEntity | undefined, ppm: number, timeSec: number) {
    this.showing = false;
    if (!this.ready || !this.rig || !player || player.kind !== 'player') {
      this.group.visible = false;
      return;
    }
    const scale = miniRobScale(ppm);
    this.group.position.set(player.pos.x, 0, player.pos.z);
    this.group.rotation.set(0, miniRobYaw(player.heading), 0);
    this.group.scale.setScalar(scale);
    poseMiniRob(this.rig, player.walkPhase ?? 0, player.speedMps ?? 0, timeSec);
    this.group.visible = true;
    this.showing = true;
  }

  dispose() {
    this.disposed = true;
    this.group.visible = false;
    this.showing = false;
    this.ready = false;
    disposeObject(this.group);
    this.scene.remove(this.group);
    this.rig = null;
  }
}

function disposeObject(root: T.Object3D) {
  const textures = new Set<T.Texture>();
  root.traverse((obj) => {
    const mesh = obj as T.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of materials) {
      const mapped = material as T.MeshLambertMaterial;
      if (mapped.map) textures.add(mapped.map);
      if (mapped.alphaMap) textures.add(mapped.alphaMap);
      material.dispose();
    }
  });
  for (const texture of textures) texture.dispose();
}
