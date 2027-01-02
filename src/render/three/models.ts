import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

/** A loaded GLB. The files come from tools/assets/build.sh: metres, facing
 *  +Z, feet or wheels at y = 0. */
export interface Model {
  scene: T.Group;
  clips: T.AnimationClip[];
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Model>>();

/** Each file is fetched once and shared by the street and the fight. */
export function loadModel(url: string): Promise<Model> {
  let model = cache.get(url);
  if (!model) {
    model = loader.loadAsync(url).then((g) => ({ scene: g.scene, clips: g.animations }));
    model.catch(() => cache.delete(url)); // let a later visit try again
    cache.set(url, model);
  }
  return model;
}

/** Matte, shadow-casting copy of a skinned body with its own skeleton. */
export function cloneBody(model: Model): T.Object3D {
  const root = clone(model.scene);
  root.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as T.MeshStandardMaterial;
    mesh.material = new T.MeshLambertMaterial({ map: src.map, color: src.color, side: src.side });
    mesh.castShadow = true;
    mesh.frustumCulled = false; // posed bones can leave the bind-pose bounds
  });
  return root;
}

/** Free what cloneBody() made. Geometry and textures belong to the cache. */
export function freeBody(root: T.Object3D) {
  root.traverse((o) => {
    const mesh = o as T.SkinnedMesh;
    if (!mesh.isMesh) return;
    (mesh.material as T.Material).dispose();
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
  });
  root.removeFromParent();
}

/** Street heading (0 = +X, clockwise) to the turn of a model facing +Z. */
export const yawFor = (heading: number) => Math.PI / 2 - heading;
