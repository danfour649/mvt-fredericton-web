import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Run } from './run';

// Queen Street runs along the river. The hill and the two King Street blocks
// are shortened to fit a single arcade board. Coordinates are in board units.
type Point = [number, number];
export const routes: Point[][] = [
  [[5.8, -0.38]],
  [
    [5.8, -0.38],
    [-5.8, -0.38],
  ],
  [
    [5.8, -0.38],
    [-2.6, -0.38],
    [-2.6, 6.3],
    [-10.3, 6.3],
  ],
  [
    [5.8, -0.38],
    [2.6, -0.38],
    [2.6, 2.9],
    [6, 2.9],
    [6, 6.3],
    [10.3, 6.3],
  ],
];
export const pins = [
  [5.8, -7.1],
  [-5.8, -7.1],
  [-10.3, 0.94],
  [10.3, 0.94],
];
export function point(path: Point[], t: number) {
  const lengths = path.slice(1).map(([x, z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
  let d = t * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i];
    if (d <= length)
      return new T.Vector3(
        T.MathUtils.lerp(path[i][0], path[i + 1][0], d / length),
        0,
        T.MathUtils.lerp(path[i][1], path[i + 1][1], d / length),
      );
    d -= length;
  }
  const [x, z] = path.at(-1)!;
  return new T.Vector3(x, 0, z);
}

const cube = new T.BoxGeometry();
const ball = new T.IcosahedronGeometry(0.5, 0);
const post = new T.CylinderGeometry(0.5, 0.5, 1, 10);
const cone = new T.ConeGeometry(0.5, 1, 7);
const gable = new T.ExtrudeGeometry(
  new T.Shape([new T.Vector2(-0.5, 0), new T.Vector2(0.5, 0), new T.Vector2(0, 1)]),
  { depth: 1, bevelEnabled: false },
);
const paint = new Map<number, T.MeshLambertMaterial>();
function part(
  root: T.Object3D,
  geo: T.BufferGeometry,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!paint.has(c)) paint.set(c, new T.MeshLambertMaterial({ color: c, flatShading: true }));
  const m = new T.Mesh(geo, paint.get(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  root.add(m);
  return m;
}
function box(root: T.Object3D, c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return part(root, cube, c, x, y, z, w, h, d);
}
// Bake the static streetscape into a single vertex-coloured draw. Keep the
// moving pieces separate so a phone never has to rebuild the neighbourhood.
function batch(group: T.Group) {
  const geometries: T.BufferGeometry[] = [];
  group.updateMatrixWorld();
  group.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(obj.matrixWorld);
    const count = g.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) obj.material.color.toArray(colors, i * 3);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    geometries.push(g);
  });
  const mesh = new T.Mesh(
    mergeGeometries(geometries),
    new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const white = 0xfff3cf,
  ink = 0x273650,
  teal = 0x168287,
  brick = 0xb44c37;
function office(g: T.Group, x: number, z: number, type: number) {
  const hospital = type === 3;
  const width = hospital ? 5.1 : 4.4,
    height = hospital ? 2.0 : type === 1 ? 2.75 : 2.2;
  const face = hospital ? 0xfff1cc : type === 1 ? 0xeaa972 : 0xc35939;
  const glass = type === 2 ? 0x374964 : 0x297598;
  box(g, face, x, height / 2, z, width, height, 2.95);
  box(g, white, x, height, z, width + 0.17, 0.15, 3.08);
  box(g, ink, x, height + 0.09, z, width - 0.2, 0.05, 2.72);
  for (let i = 0; i < 3; i++)
    box(g, i === 0 ? teal : 0x8c9b9e, x - 0.8 + i * 0.85, height + 0.22, z - 0.4, 0.65, 0.3, 0.68);
  for (let j = 0; j < 3; j++) {
    box(g, glass, x, ((j + 0.47) * height) / 3, z, width + 0.014, height * 0.19, 2.97);
    box(g, white, x, ((j + 0.89) * height) / 3, z, width + 0.08, 0.09, 3.04);
  }
  for (let k = -4; k <= 4; k++) box(g, face, x + (k * width) / 8, height / 2, z, 0.11, height, 3.03);
  box(g, white, x, 0.56, z + 1.58, 1.07, 1.12, 0.35);
  box(g, ink, x, 0.44, z + 1.77, 0.86, 0.9, 0.1);
  box(g, hospital ? 0xf2332b : teal, x, 1.09, z + 1.8, 1.55, 0.12, 0.82);
  box(g, white, x, 0.09, z + 1.82, 1.47, 0.17, 0.55);
  if (hospital) {
    box(g, 0xf5eee1, x, 2.34, z + 1.28, 1.27, 1.26, 0.5);
    box(g, 0xef283a, x, 2.34, z + 1.56, 0.94, 0.31, 0.06);
    box(g, 0xef283a, x, 2.34, z + 1.56, 0.31, 0.94, 0.06);
  }
}

function car(g: T.Group, x: number, z: number, c: number, ambulance = false) {
  const shell = new T.Group();
  box(shell, c, 0, 0.23, 0, 1.27, 0.27, 0.62);
  box(shell, ink, -0.09, 0.44, 0, 0.74, 0.21, 0.555);
  box(shell, c, -0.09, 0.57, 0, 0.72, 0.06, 0.57);
  box(shell, c, -0.08, 0.45, 0, 0.07, 0.22, 0.57);
  if (ambulance) {
    box(shell, 0xffffff, -0.25, 0.55, 0, 0.85, 0.57, 0.67);
    box(shell, 0xe02735, -0.25, 0.53, 0, 0.86, 0.09, 0.69);
    box(shell, 0xf13b23, 0.27, 0.62, 0, 0.1, 0.1, 0.47);
  }
  for (const j of [-1, 1]) {
    for (const k of [-1, 1])
      part(shell, post, 0x1f2837, 0.4 * j, 0.15, k * 0.303, 0.28, 0.09, 0.28).rotation.x = Math.PI / 2;
    box(shell, 0xfff7ad, 0.64, 0.27, j * 0.19, 0.03, 0.09, 0.13);
  }
  shell.position.set(x, 0, z);
  g.add(shell);
}

function buildBoard() {
  const g = new T.Group();
  let seed = 726;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const tree = (x: number, z: number, s: number, evergreen = false) => {
    const colors = [0xec6b24, 0xe93622, 0xfbb82b, 0xf18430, 0x9abf32, 0x479b50];
    const c = colors[Math.floor(rand() * colors.length)];
    part(g, post, 0x6f4235, x, 0.6 * s, z, 0.16 * s, 1.4 * s, 0.16 * s);
    if (evergreen) {
      for (let j = 0; j < 3; j++)
        part(
          g,
          cone,
          [0x145449, 0x197052, 0x26935f][j],
          x,
          (1 + j * 0.41) * s,
          z,
          (1.4 - j * 0.27) * s,
          1.35 * s,
          (1.4 - j * 0.27) * s,
        );
    } else {
      for (let j = 0; j < 5; j++) {
        const a = (j * Math.PI) / 2,
          r = j === 4 ? 0 : 0.37 * s;
        part(
          g,
          ball,
          c,
          x + r * Math.cos(a),
          (j === 4 ? 1.87 : 1.48 + rand() * 0.22) * s,
          z + r * Math.sin(a),
          1.22 * s,
          1.3 * s,
          1.27 * s,
        ).rotation.y = rand();
      }
    }
  };
  box(g, 0x88be48, 0, -0.23, 10, 120, 0.38, 36);
  box(g, 0x0babc9, 0, -0.45, -12, 120, 0.22, 9);
  box(g, 0xffd892, 0, -0.24, -7.88, 92, 0.47, 0.25);
  for (let j = 0; j < 150; j++)
    box(
      g,
      j % 4 ? 0x48bad0 : 0xa5e4d9,
      rand() * 47 - 23,
      -0.318,
      -8.1 - rand() * 7.8,
      0.25 + rand() * 1.8,
      0.015,
      0.05,
    );
  box(g, 0x469560, 0, -0.26, -30, 116, 1, 28);
  for (let i = 0; i < 68; i++) tree(i * 0.8 - 26, -16.95 - rand() * 2, 1 + rand(), true);
  // Short section of the walking bridge and its steel trusses.
  box(g, 0xa27150, -10, 0.29, -12, 1, 0.2, 9);
  for (const edge of [-10.53, -9.47]) {
    box(g, 0x244065, edge, 0.46, -12, 0.09, 0.1, 9);
    box(g, 0x244065, edge, 1.05, -12, 0.09, 0.1, 9);
    for (let j = 0; j < 16; j++)
      box(g, 0x244065, edge, 0.73, -16.2 + j * 0.55, 0.065, 0.85, 0.065).rotation.x = j % 2 ? 0.79 : -0.79;
  }
  const road = (x: number, z: number, len: number, vertical = false) => {
    const stripe = (color: number, start: number, count: number, y: number, w: number, offset = 0) =>
      box(
        g,
        color,
        vertical ? x + offset : x + start,
        y,
        vertical ? z + start : z + offset,
        vertical ? w : count,
        0.016,
        vertical ? count : w,
      );
    stripe(0xdac99e, 0, len, -0.02, 2.14);
    stripe(0x435276, 0, len, vertical ? 0.002 : 0.001, 1.5);
    for (let j = -len / 2 + 0.47; j < len / 2; j += 1) stripe(0xffe7a3, j, 0.55, 0.015, 0.048);
    for (const side of [-0.69, 0.69]) stripe(0xeae2bf, 0, len, 0.013, 0.038, side);
  };
  road(0, -0.38, 58);
  road(0, 6.3, 58);
  road(0, 11, 58);
  for (const x of [-14.7, -2.6, 2.6, 14.7]) road(x, 10.4, 36, true);
  road(4.6, 2.9, 4.34);
  road(6, 4.33, 4.36, true);
  for (const x of [-2.6, 2.6])
    for (const z of [-0.38, 6.3])
      for (let j = -2; j <= 2; j++) {
        for (const s of [-1, 1]) box(g, white, x + s * 1.06, 0.027, z + j * 0.255, 0.34, 0.024, 0.11);
      }
  const building = (x: number, z: number, w: number, h: number, d: number) => {
    const c = [brick, 0xffc95e, 0xe89557, 0x61aaa8, 0xc67850][Math.floor(rand() * 5)];
    box(g, c, x, h / 2, z, w, h, d);
    box(g, 0x33425b, x, h, z, w + 0.12, 0.18, d + 0.15);
    box(g, 0x7a8797, x, h + 0.11, z, w - 0.08, 0.045, d - 0.06);
    if (x < 0) {
      box(g, 0xaab5af, x + 0.3, h + 0.21, z - 0.15, w * 0.31, 0.27, d * 0.36);
      box(g, 0x344860, x + 0.3, h + 0.35, z - 0.15, w * 0.24, 0.025, d * 0.24);
    } else {
      part(g, gable, c, x, h, z - d / 2, w, 0.46, d);
      for (const k of [-1, 1])
        box(g, 0x364f78, x + k * w * 0.235, h + 0.25, z, w * 0.56, 0.1, d + 0.15).rotation.z = -k * 0.44;
      box(g, 0xcc7154, x + 0.55, h + 0.38, z + 0.56, 0.23, 0.78, 0.28);
    }
    for (let j = 0; j < 3; j++) {
      box(g, 0x24465d, x + (j - 1) * w * 0.29, h * 0.57, z, w * 0.19, h * 0.49, d + 0.035);
      box(g, white, x + (j - 1) * w * 0.29, h * 0.83, z, w * 0.21, 0.07, d + 0.09);
    }
  };
  for (let i = -12; i < 13; i++) {
    const x = i * 2.15;
    if (Math.abs(x) > 15.7 || Math.abs(x) < 1.55 || (Math.abs(x) > 10.1 && Math.abs(x) < 13.55))
      building(x, -3.55, 1.91, 1.25 + rand() * 1.9, 2.7);
    if (Math.abs(x) > 15.7 || (x < -3.9 && x > -7.5)) building(x, 3.5, 1.83, 0.94 + rand(), 2.48);
    if (Math.abs(x) > 3.9) {
      if (i % 3 === 0) tree(x, 8.97, 1.02);
      else building(x, 9.52, 1.9, 0.75 + rand() * 0.5, 1.86);
    }
    tree(x + rand(), -6.6, 0.68 + rand() * 0.55);
  }
  office(g, -5.8, -3.6, 1);
  office(g, -10.3, 3.05, 2);
  office(g, 10.3, 3.05, 3);
  for (const [x, z, s] of [
    [-8.8, -2.26, 1],
    [-3.85, -1.9, 0.53],
    [8.9, -3.8, 1.08],
    [9.8, -2.4, 1.15],
    [3.63, -2.33, 0.55],
    [7.85, -2.45, 0.58],
    [-13.27, 3.6, 0.94],
    [-7.42, 1.64, 0.71],
    [13.5, 3.9, 0.83],
    [7.35, 4, 0.72],
    [-10, 1.5, 0.51],
    [0, 1.45, 0.88],
    [1.08, 1.41, 0.58],
    [-1.1, 4.59, 0.9],
    [0.5, 4.4, 0.6],
    [13.9, 1.65, 0.7],
  ])
    tree(x, z, s);
  // A fountain and flowering hedges on the green.
  for (const [c, y, w] of [
    [white, 0.12, 1.72],
    [0x2dc5de, 0.245, 1.55],
    [white, 0.4, 0.3],
    [0x2dbdd7, 0.68, 0.58],
  ])
    part(g, post, c, 0, y, 2.87, w, 0.23, w);
  for (let j = 0; j < 155; j++) {
    const x = rand() * 30 - 15,
      z = rand() * 18 - 7;
    if (Math.abs(x) < 1.4 || (Math.abs(x) > 3.82 && Math.abs(x) < 13.48)) {
      if ((z > 1 && z < 1.48) || (z > 7.68 && z < 8.22) || (z < -1.65 && z > -2.1 && Math.abs(x - 5.8) > 1)) {
        part(g, ball, 0x3a8644, x, 0.12, z, 0.63, 0.42, 0.54);
        part(g, ball, j % 2 ? 0xff727d : 0xffdd2c, x, 0.32, z, 0.19, 0.16, 0.19);
      }
    }
  }
  for (const x of [-12, -6.9, -4.65, 4.7, 6.9, 11.5]) {
    part(g, post, ink, x, 0.62, -1.66, 0.07, 1.28, 0.07);
    part(g, ball, 0xfff0ae, x, 1.33, -1.66, 0.24, 0.32, 0.24);
    part(g, cone, ink, x, 1.53, -1.66, 0.28, 0.16, 0.28);
  }
  car(g, -7, -1.28, 0xff5629);
  car(g, 11.6, 5.35, white, true);
  car(g, -12.4, 5.34, 0xfdbe21);
  car(g, 9.9, -1.3, 0x358cca);
  car(g, -3.95, 7.15, 0xeb4130);
  // Carry the streets up the hill beyond the map for the eye-level camera.
  for (let i = -11; i <= 11; i++) {
    const x = 2.18 * i;
    if (Math.abs(x) > 4 && Math.abs(x) < 13) building(x, 16.6, 2, 1 + rand() * 2.45, 3.4);
    tree(x, 21 + rand() * 2, 1.7 + rand() * 1.5, true);
    if (i >= -4 && i <= 9) for (const side of [-1, 1]) tree(27 * side, x, 1.3 + rand(), true);
    part(g, ball, 0x407961, x, 0, 34 + rand() * 2, 22, 9 + rand() * 7, 13);
  }
  return batch(g);
}

function makeCase() {
  const g = new T.Group();
  box(g, 0x412545, 0, 0.67, 0, 1.04, 0.75, 0.4);
  box(g, 0xffb21a, 0, 0.67, 0.04, 0.97, 0.68, 0.43);
  box(g, 0xd0771e, 0, 0.81, 0.26, 0.97, 0.09, 0.04);
  box(g, ink, 0, 1.21, 0, 0.44, 0.1, 0.14);
  box(g, 0xffcf3e, 0, 1.05, 0, 1.02, 0.05, 0.45);
  part(g, post, 0xffef69, 0, 0.69, 0.31, 0.36, 0.045, 0.36).rotation.x = Math.PI / 2;
  part(g, post, 0x864228, 0, 0.69, 0.35, 0.16, 0.06, 0.16).rotation.x = Math.PI / 2;
  for (const j of [-1, 1]) {
    box(g, ink, j * 0.49, 0.64, 0, 0.055, 0.68, 0.45);
    box(g, ink, j * 0.2, 0.73, 0.28, 0.086, 0.12, 0.06);
  }
  for (const s of [-1, 1]) {
    box(g, ink, 0.2 * s, 1.11, 0, 0.08, 0.2, 0.12);
    box(g, white, 0.31 * s, 0.8, 0.31, 0.11, 0.19, 0.06);
  }
  // The running case is the map piece. Its shoes pivot independently.
  const shoes = [-1, 1].map((s) => {
    const shoe = new T.Group();
    box(shoe, 0xf03928, 0.26 * s, -0.2, 0.07, 0.34, 0.2, 0.42);
    box(shoe, white, 0.26 * s, -0.32, 0.07, 0.37, 0.085, 0.45);
    shoe.position.y = 0.34;
    g.add(shoe);
    return shoe;
  });
  g.traverse((o) => (o.castShadow = true));
  return { g, shoes };
}

function picnic() {
  const g = new T.Group();
  box(g, 0x844631, 0, 0.62, 0, 1.5, 0.14, 0.88);
  for (const x of [-0.54, 0.54]) box(g, 0x603531, x, 0.29, 0, 0.16, 0.61, 0.72);
  part(g, post, 0x305331, -0.43, 0.97, 0, 0.23, 0.56, 0.23);
  part(g, post, 0x481730, -0.43, 1.36, 0, 0.105, 0.25, 0.105);
  part(g, post, white, -0.43, 0.96, 0, 0.236, 0.24, 0.236);
  part(g, post, white, 0, 0.86, 0, 0.045, 0.34, 0.045);
  part(g, post, 0x950f37, 0, 1.08, 0, 0.24, 0.22, 0.24);
  box(g, white, 0.39, 0.84, 0, 0.33, 0.32, 0.19);
  box(g, 0xcb316d, 0.39, 0.91, 0, 0.34, 0.12, 0.2);
  for (const x of [0.31, 0.39, 0.47]) {
    part(g, post, white, x, 1.08, 0, 0.046, 0.29, 0.046);
    part(g, post, 0xe7a236, x, 1.26, 0, 0.047, 0.094, 0.047);
  }
  return batch(g);
}

export const PIN_X = 32,
  PIN_Y = 24;
export class City {
  private render: T.WebGLRenderer;
  private world = new T.Scene();
  private street = new T.PerspectiveCamera(34, 1, 0.08, 130);
  private map = new T.OrthographicCamera(-16, 16, 9.6, -9.6, 0.1, 100);
  private player = makeCase();
  private stops: T.Group[] = [];
  private path = new T.Group();
  private trail = new T.Group();
  private props = picnic();
  private cards: T.Mesh[] = [];
  private aspect = 1;
  private width = 0;
  private height = 0;
  private lowPower = false;
  private fullResolution = true;
  private pov = new T.PerspectiveCamera(67, 1, 0.065, 120);
  private age = 0;
  private lastRoute = -1;
  private lastReturn = false;

  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(canvas: HTMLCanvasElement) {
    this.render = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    const gl = this.render.getContext();
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.lowPower =
      !!debug && /SwiftShader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    this.render.shadowMap.enabled = true;
    this.render.shadowMap.type = T.BasicShadowMap;
    this.render.shadowMap.autoUpdate = false;
    const sun = new T.DirectionalLight(0xffe3b5, 2.05);
    sun.position.set(-12, 20, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 20, bottom: -20, near: 0.5, far: 65 });
    sun.shadow.normalBias = 0.021;
    sun.shadow.bias = -0.0002;
    this.world.add(sun, new T.HemisphereLight(0xfff8ef, 0xffeee1, 1.61));
    this.world.fog = new T.FogExp2(0xffefc9, 0.002);
    this.world.add(buildBoard(), this.player.g, this.path, this.trail, this.props);
    this.props.position.set(-0.45, 0, 4.91);
    this.props.visible = false;
    this.player.g.traverse((o) => (o.castShadow = false));
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.55, 18),
      new T.MeshBasicMaterial({ color: 0x151334, transparent: true, opacity: 0.58 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.085;
    this.player.g.add(shadow);
    for (const [x, z] of routes.map((r) => r.at(-1)!)) {
      const beacon = new T.Group();
      const ring = new T.Mesh(
        new T.RingGeometry(0.47, 0.61, 36),
        new T.MeshBasicMaterial({ color: 0xffe556 }),
      );
      ring.rotation.x = -Math.PI * 0.5;
      beacon.position.set(x, 0.065, z);
      beacon.add(ring);
      this.stops.push(beacon);
      this.world.add(beacon);
    }
    const gold = new T.MeshBasicMaterial({ color: 0xffe05c });
    for (let i = 0; i < 46; i++) {
      const dot = new T.Mesh(new T.SphereGeometry(0.1, 7, 4), gold);
      this.path.add(dot);
    }
    for (let i = 0; i < 10; i++) this.trail.add(new T.Mesh(new T.SphereGeometry(0.095, 6, 4), gold));
    new GLTFLoader().load(
      '/blitz/assembly.glb',
      ({ scene }) => {
        scene.scale.setScalar(0.094);
        scene.position.set(5.8, 0, -4.09);
        scene.traverse((o) => {
          if (!(o instanceof T.Mesh)) return;
          o.castShadow = o.receiveShadow = true;
          const palette: Record<string, number> = {
            DomeMetal: 0x208785,
            CupolaTrim: 0xfff5cc,
            Sandstone: 0xf4b279,
            StoneTrim: 0xffdda2,
            Glass: 0x244368,
            Slate: 0x344566,
            Rusticated: 0xc6794e,
            Statue: 0x427568,
            Iron: 0x21294a,
            Granite: 0xe3c4a4,
          };
          o.material = new T.MeshLambertMaterial({ color: palette[o.material.name] ?? o.material.color });
        });
        this.world.add(scene);
        this.render.shadowMap.needsUpdate = true;
        canvas.dataset.loaded = 'true';
      },
      undefined,
      () => {
        canvas.dataset.loaded = 'failed';
      },
    );
    this.map.position.set(0, 40, 30);
    this.map.lookAt(0, 0, 0);
    this.render.shadowMap.needsUpdate = true;
    this.money();
  }
  private money() {
    const tex = document.createElement('canvas');
    tex.width = 256;
    tex.height = 120;
    const ctx = tex.getContext('2d')!;
    ctx.fillStyle = '#8dd978';
    ctx.fillRect(0, 0, 256, 120);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#155a44';
    ctx.strokeRect(3, 3, 250, 114);
    ctx.strokeRect(14, 14, 228, 92);
    ctx.fillStyle = '#358855';
    ctx.fillRect(26, 26, 204, 68);
    ctx.fillStyle = '#b6ef89';
    ctx.beginPath();
    ctx.arc(128, 60, 45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20563a';
    ctx.textAlign = 'center';
    ctx.font = '900 76px sans-serif';
    ctx.fillText('$', 128, 86);
    for (const x of [46, 210]) {
      ctx.fillStyle = '#82cd72';
      ctx.beginPath();
      ctx.arc(x, 60, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new T.CanvasTexture(tex);
    map.colorSpace = T.SRGBColorSpace;
    const mat = new T.MeshBasicMaterial({ map, side: T.DoubleSide });
    const plane = new T.PlaneGeometry(1, 0.47, 12, 1);
    const v = plane.attributes.position;
    for (let i = 0; i < v.count; i++) v.setZ(i, Math.sin(v.getX(i) * 7) * 0.085);
    for (let i = 0; i < 13; i++) {
      const card = new T.Mesh(plane, mat);
      this.street.add(card);
      this.cards.push(card);
    }
    this.world.add(this.street);
  }
  resize(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.aspect = w / h;
    const limit = this.fullResolution ? 1600 : 760;
    this.render.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65, limit / Math.max(w, h)));
    this.render.setSize(w, h, false);
    this.street.aspect = this.aspect;
    this.street.fov = this.aspect < 0.95 ? 46 : 34;
    this.street.position.set(4.55, 1.21, 5.38);
    this.street.lookAt(5.8 - (this.aspect < 0.95 ? 0.5 : 0.68), 1.87, -4.1);
    this.street.updateProjectionMatrix();
    // Static map positions match the pins and the native arcade board.
    this.pov.aspect = this.aspect;
    this.pov.updateProjectionMatrix();
  }
  project(x: number, z: number) {
    return [50 + (100 * x) / PIN_X, 50 + (100 * z) / PIN_Y];
  }
  draw(run: Run, dt: number, extras: boolean, streetView = false) {
    const cover = run.phase === 'ready';
    const first = streetView && !cover && run.moving;
    const fullResolution = cover || !run.moving || !this.lowPower;
    if (this.fullResolution !== fullResolution) {
      this.fullResolution = fullResolution;
      this.resize(this.width, this.height);
    }
    if (run.phase !== 'paused' && !this.reduced) this.age += dt;
    const t = this.age;
    this.street.visible = cover;
    this.props.visible = extras && !cover;
    this.path.visible = run.moving && !cover;
    this.trail.visible = run.moving && !first && !cover;
    this.player.g.visible = !cover && !first;
    this.stops.forEach((s, i) => {
      s.visible = !cover && (run.moving ? run.target === i : run.station === 0 ? i > 0 : i === 0);
      s.scale.setScalar(1 + Math.sin(t * 4) * 0.12);
    });
    if (cover) {
      const h = 2 * Math.tan((this.street.fov * Math.PI) / 360) * 3.8;
      const places = [
        [0.049, 0.25, 0.129],
        [0.29, 0.084, 0.098],
        [0.465, 0.569, 0.08],
        [0.895, 0.22, 0.105],
        [0.983, 0.57, 0.152],
        [0.066, 0.82, 0.172],
        [0.438, 0.775, 0.1],
        [0.521, 0.078, 0.072],
        [0.203, 0.94, 0.082],
        [0.928, 0.865, 0.086],
        [0.73, 0.42, 0.05],
        [0.41, 0.185, 0.061],
        [0.017, 0.52, 0.07],
      ];
      this.cards.forEach((card, i) => {
        const [u, v, w] = places[i];
        card.position.set(
          (u - 0.5 + 0.013 * Math.sin(i + t * 0.54)) * h * this.aspect,
          (0.5 - v + Math.cos(i * 2 + t * 0.72) * 0.028) * h,
          -3.8,
        );
        card.scale.setScalar(w * h);
        card.rotation.set(
          0.35 * Math.sin(i + t),
          0.52 * Math.cos(i + t * 0.8),
          i * 1.12 + 0.24 * Math.sin(t * 0.55 + i),
        );
      });
    } else {
      const route = routes[run.route];
      const returning = run.target === 0;
      const position = run.moving ? (returning ? 1 - run.progress : run.progress) : run.station ? 1 : 0;
      if (first) {
        // Eye-level run. Look a little ahead to lead the turns. Keep the
        // horizon level through the sprint, including on the hospital hill.
        const ahead = point(route, T.MathUtils.clamp(position + (returning ? -1 : 1) * 0.067, 0, 1));
        const eye = point(route, position);
        const turn = T.MathUtils.smoothstep(run.progress, 0.81, 1);
        const focus = ahead.lerp(
          new T.Vector3(route[returning ? 0 : route.length - 1][0], 0, eye.z - 2),
          turn,
        );
        this.pov.position.copy(eye);
        this.pov.position.y = 0.79 + (this.reduced ? 0 : 0.036 * Math.sin(run.legTime * 15));
        this.pov.lookAt(focus.x, 0.82 + turn * 0.35, focus.z);
      }
      const token = this.player;
      token.g.position.copy(point(route, position));
      const step = run.legTime * (run.sprint === 'hit' ? 26 : 16);
      token.g.position.y = 0.13 + (run.moving && !this.reduced ? Math.abs(Math.sin(step)) * 0.16 : 0);
      token.g.scale.set(this.aspect < 1 ? 1.92 : 1.13, this.aspect < 1 ? 1.18 : 1.13, 1.14);
      token.g.rotation.y = run.moving && run.target !== 3 ? (returning ? 0.48 : -0.48) : 0;
      token.shoes.forEach(
        (shoe, i) => (shoe.rotation.x = run.moving && !this.reduced ? Math.cos(step + i * Math.PI) * 1.1 : 0),
      );
      if (run.moving) {
        if (this.lastRoute !== run.route || this.lastReturn !== returning) {
          this.lastRoute = run.route;
          this.lastReturn = returning;
          this.path.children.forEach((dot, i) => {
            dot.position.copy(point(route, i / 45));
            dot.position.y = 0.1;
          });
        }
        this.path.children.forEach(
          (dot, i) => (dot.visible = returning ? i / 45 < position : i / 45 > position),
        );
        this.trail.children.forEach((dot, i) => {
          dot.position.copy(
            point(route, T.MathUtils.clamp(position + (returning ? 1 : -1) * i * 0.013, 0, 1)),
          );
          dot.position.y = 0.27 + i * 0.035;
          dot.scale.setScalar((10 - i) * 0.17);
        });
      }
    }

    this.render.render(this.world, cover ? this.street : first ? this.pov : this.map);
  }
}
