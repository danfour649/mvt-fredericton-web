import * as T from 'three';

/** Late October, mid-afternoon: a low warm sun over the camera's left
 *  shoulder, so facades are lit and shadows rake across the street. */
export const SUN = new T.Vector3(-0.66, 0.8, 0.52).normalize();
export const SUN_COLOR = '#ffdfb0';
export const SKY_COLOR = '#b9d2ee';
const BOUNCE_COLOR = '#8a7a62';

/** A WebGL renderer whose canvas has no alpha channel at all. Ours are always
 *  opaque, and blending into an alpha channel would let the page shine
 *  through every soft edge. */
export function opaqueRenderer() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!context) throw new Error('WebGL 2 is not available');
  return new T.WebGLRenderer({ canvas, context });
}

export function tone(renderer: T.WebGLRenderer, exposure = 1.14) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
}

/** A small sky to reflect in car paint and glass. */
export function skyReflection(renderer: T.WebGLRenderer) {
  const scene = new T.Scene();
  const geometry = new T.SphereGeometry(10, 24, 16);
  const colors: number[] = [];
  const low = new T.Color('#6f6455'), rim = new T.Color('#f3e3c8'), high = new T.Color('#5f8fc4'), c = new T.Color();
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y < 0) c.copy(rim).lerp(low, Math.min(1, -y * 5));
    else c.copy(rim).lerp(high, Math.min(1, y * 1.5));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const sky = new T.Mesh(geometry, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }));
  const sun = new T.Mesh(new T.SphereGeometry(1.5), new T.MeshBasicMaterial({ color: new T.Color(30, 24, 15) }));
  sun.position.copy(SUN).multiplyScalar(8);
  scene.add(sky, sun);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  geometry.dispose();
  (sky.material as T.Material).dispose();
  sun.geometry.dispose();
  (sun.material as T.Material).dispose();
  return target;
}

/** The sun, the sky's fill, and a shadow map that follows the view. */
export class Daylight {
  readonly sun = new T.DirectionalLight(SUN_COLOR, 3.5);
  readonly fill = new T.HemisphereLight(SKY_COLOR, BOUNCE_COLOR, 1.55);
  private right = new T.Vector3();
  private up = new T.Vector3();

  constructor(scene: T.Scene, mapSize = 2048) {
    const { shadow } = this.sun;
    this.sun.castShadow = true;
    shadow.mapSize.set(mapSize, mapSize);
    shadow.radius = 2.4;
    shadow.bias = -0.0006;
    shadow.normalBias = 0.05;
    shadow.intensity = 0.86;
    this.right.crossVectors(new T.Vector3(0, 1, 0), SUN).normalize();
    this.up.crossVectors(SUN, this.right);
    scene.add(this.sun, this.sun.target, this.fill);
  }

  resize(mapSize: number) {
    const { shadow } = this.sun;
    if (shadow.mapSize.x === mapSize) return;
    shadow.mapSize.set(mapSize, mapSize);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Cover a width by depth patch of ground, and whatever stands on it. */
  cover(x: number, z: number, width: number, depth: number, tall = 11) {
    const cam = this.sun.shadow.camera;
    const reach = (axis: T.Vector3) =>
      (Math.abs(axis.x) * width + Math.abs(axis.z) * depth) / 2 + Math.abs(axis.y) * tall;
    const w = reach(this.right), h = reach(this.up);
    cam.left = -w;
    cam.right = w;
    cam.top = h;
    cam.bottom = -h;
    const far = (width + depth) * 0.7 + 40;
    cam.near = 1;
    cam.far = far * 2;
    cam.updateProjectionMatrix();
    // Move in whole texels, so edges hold still while the camera glides.
    const size = this.sun.shadow.mapSize.x;
    const at = new T.Vector3(x, 0, z);
    for (const [axis, span] of [[this.right, w * 2], [this.up, h * 2]] as const) {
      const step = span / size, d = at.dot(axis);
      at.addScaledVector(axis, Math.round(d / step) * step - d);
    }
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(SUN, far);
  }
}
