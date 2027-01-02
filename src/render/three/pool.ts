import * as T from 'three';

/**
 * Instanced draws of one shape, refilled every frame. Pages are added only at
 * a new high-water mark, so a crowded street never silently drops anything.
 * Besides its colour each instance carries one number, `aux`, for its
 * material to use as it likes (a tree's fade, a car's burnt-out flag).
 */
export class Pool {
  private pages: T.InstancedMesh[] = [];
  private size = 0;
  private dummy = new T.Object3D();
  private tint = new T.Color();
  private scene: T.Scene;
  private geometry: T.BufferGeometry;
  private material: T.Material;
  private capacity: number;
  private shadow: boolean;
  private order: number;

  constructor(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, capacity = 64, shadow = true, order = 0) {
    this.scene = scene;
    this.geometry = geometry;
    this.material = material;
    this.capacity = capacity;
    this.shadow = shadow;
    this.order = order;
  }

  start() {
    this.size = 0;
  }

  put(at: { x: number; y?: number; z: number }, turn: { x?: number; y?: number; z?: number },
    scale: number | [number, number, number], color: T.ColorRepresentation, aux = 1) {
    const page = Math.floor(this.size / this.capacity), slot = this.size++ % this.capacity;
    if (!this.pages[page]) this.addPage();
    const mesh = this.pages[page], o = this.dummy;
    o.position.set(at.x, at.y ?? 0, at.z);
    o.rotation.set(turn.x ?? 0, turn.y ?? 0, turn.z ?? 0, 'YXZ');
    if (typeof scale === 'number') o.scale.setScalar(scale);
    else o.scale.set(...scale);
    o.updateMatrix();
    mesh.setMatrixAt(slot, o.matrix);
    mesh.setColorAt(slot, this.tint.set(color));
    (mesh.geometry.getAttribute('aux') as T.InstancedBufferAttribute).setX(slot, aux);
  }

  private addPage() {
    // Pages share vertex data and differ only in their aux column.
    const geometry = new T.BufferGeometry();
    geometry.setIndex(this.geometry.getIndex());
    for (const [name, attr] of Object.entries(this.geometry.attributes)) geometry.setAttribute(name, attr);
    const aux = new T.InstancedBufferAttribute(new Float32Array(this.capacity), 1);
    geometry.setAttribute('aux', aux.setUsage(T.DynamicDrawUsage));
    const mesh = new T.InstancedMesh(geometry, this.material, this.capacity);
    mesh.frustumCulled = false;
    mesh.renderOrder = this.order;
    mesh.castShadow = this.shadow;
    mesh.receiveShadow = this.shadow;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.pages.push(mesh);
    this.scene.add(mesh);
  }

  finish() {
    this.pages.forEach((mesh, i) => {
      mesh.count = Math.max(0, Math.min(this.capacity, this.size - i * this.capacity));
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.geometry.getAttribute('aux').needsUpdate = true;
    });
  }

  dispose() {
    for (const mesh of this.pages) {
      mesh.geometry.dispose();
      mesh.dispose();
      mesh.removeFromParent();
    }
    this.geometry.dispose();
    this.material.dispose();
  }
}
