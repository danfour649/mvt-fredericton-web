import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Pool } from './pool';

const painted = (g: T.BufferGeometry, hex: string) => {
  const c = new T.Color(hex), n = g.getAttribute('position').count, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) rgb.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return g;
};

/** The black heritage posts along downtown's sidewalks. */
export class Lamps {
  private pool: Pool;

  constructor(scene: T.Scene) {
    const iron = '#1d2321';
    const g = mergeGeometries([
      painted(new T.CylinderGeometry(0.16, 0.22, 0.5, 8).translate(0, 0.25, 0), iron),
      painted(new T.CylinderGeometry(0.05, 0.085, 3.1, 8).translate(0, 1.9, 0), iron),
      painted(new T.CylinderGeometry(0.19, 0.08, 0.16, 8).translate(0, 3.5, 0), iron),
      painted(new T.SphereGeometry(0.25, 12, 8).scale(1, 1.15, 1).translate(0, 3.82, 0), '#fff3d2'),
      painted(new T.ConeGeometry(0.2, 0.22, 8).translate(0, 4.16, 0), iron),
    ]);
    this.pool = new Pool(scene, g, new T.MeshLambertMaterial({ vertexColors: true }), 48);
  }

  start() {
    this.pool.start();
  }
  put(l: { x: number; z: number; turn: number }) {
    this.pool.put(l, { y: l.turn }, 1, '#ffffff');
  }
  finish() {
    this.pool.finish();
  }
  dispose() {
    this.pool.dispose();
  }
}
