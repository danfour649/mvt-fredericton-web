import * as T from 'three';
import { mulberry } from '../dressing';
import { Pool } from './pool';
import type { Planting, TreeKind } from './ground';

/** Fredericton in late October: most of the maples have turned. */
const LEAVES: Record<TreeKind, string[]> = {
  maple: ['#b95a28', '#a4452a', '#c98432', '#98402c', '#c4933a', '#75803a', '#b36a30', '#5c7036'],
  birch: ['#c9a440', '#d2b355', '#bb9a3e', '#9a9848'],
  spruce: ['#3d5a3c', '#35513a', '#46603a'],
  shrub: ['#6a7a35', '#8a6a2c', '#9c3f22', '#55692f'],
};
const BARK: Record<TreeKind, string> = { maple: '#5d4a3a', birch: '#cfc8ba', spruce: '#4d3d30', shrub: '#54452f' };

/** Leaf clusters on the left, a spruce spray on the right, bark below. */
function leafAtlas() {
  const S = 512, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d')!;
  const rng = mulberry(77);
  const leaf = (x: number, y: number, r: number, turn: number, light: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = `rgb(${light},${light},${light})`;
    g.beginPath();
    // Five points, near enough a maple leaf at this size.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, d = i % 2 ? r * 0.55 : r;
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.fill();
    g.restore();
  };
  for (let i = 0; i < 150; i++) {
    const a = rng() * 7, d = Math.sqrt(rng()) * 104;
    leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 13 + rng() * 9, rng() * 7, 130 + (i / 150) * 105 + rng() * 20);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const t = rng(), side = rng() < 0.5 ? -1 : 1, v = 130 + rng() * 120;
    const x = 384 + side * 3, y = 18 + t * 220, l = (22 + t * 78) * (0.6 + rng() * 0.4);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + side * l, y + l * 0.42);
    g.stroke();
  }
  for (let y = 256; y < S; y += 2) {
    const v = 190 + rng() * 60;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, y, S, 2);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Vertex columns for one tree of unit canopy radius, standing at y = 0. */
function build(kind: TreeKind, seed: number) {
  const rng = mulberry(seed);
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], shade: number[] = [], leafy: number[] = [], index: number[] = [];
  const quad = (at: T.Vector3, right: T.Vector3, up: T.Vector3, n: T.Vector3, box: number[], light: number, isLeaf: number) => {
    const k = pos.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = at.clone().addScaledVector(right, s).addScaledVector(up, t);
      pos.push(p.x, p.y, p.z);
      nrm.push(n.x, n.y, n.z);
      uv.push(box[0] + ((s + 1) / 2) * box[2], box[1] + ((t + 1) / 2) * box[3]);
      shade.push(light);
      leafy.push(isLeaf);
    }
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const CLUSTER = [0.0, 0.5, 0.5, 0.5], SPRAY = [0.52, 0.52, 0.46, 0.46], WOOD = [0.1, 0.1, 0.3, 0.3];
  const up = new T.Vector3(0, 1, 0);
  const trunk = (h: number, r: number) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, n = new T.Vector3(Math.cos(a), 0, Math.sin(a));
      const side = new T.Vector3(-n.z, 0, n.x).multiplyScalar(r * 0.75);
      quad(n.clone().multiplyScalar(r * 0.8).setY(h / 2), side, new T.Vector3(0, h / 2, 0), n, WOOD, 1, 0);
    }
  };
  if (kind === 'spruce') {
    trunk(1, 0.09);
    const tiers = 9;
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1), y = 0.5 + k * 2.9, r = (1 - k) * 0.92 + 0.1, n = Math.round(9 - k * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 0.7 + rng() * 0.3;
        const out = new T.Vector3(Math.cos(a), 0, Math.sin(a));
        // The spray hangs from the trunk outward and down.
        const arm = out.clone().multiplyScalar(r * 0.55).setY(-r * 0.24);
        const across = new T.Vector3(-out.z, 0, out.x).multiplyScalar(r * 0.44);
        const normal = out.clone().multiplyScalar(0.7).setY(0.8).normalize();
        quad(out.clone().multiplyScalar(r * 0.52).setY(y), across, arm.multiplyScalar(-1), normal, SPRAY, 0.55 + k * 0.3 + rng() * 0.3, 1);
      }
    }
  } else {
    const low = kind === 'shrub' ? 0.55 : kind === 'birch' ? 1.9 : 1.72, tall = kind === 'birch' ? 1.25 : kind === 'shrub' ? 0.62 : 0.92;
    const wide = kind === 'birch' ? 0.78 : 1;
    if (kind !== 'shrub') trunk(low, kind === 'birch' ? 0.07 : 0.11);
    const cards = kind === 'shrub' ? 26 : 74;
    for (let i = 0; i < cards; i++) {
      // Even spread over a shell, more of it on top where the camera looks.
      const y = 1 - (i + 0.5) / cards * 1.75, ring = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + rng() * 0.4;
      const n = new T.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring);
      const depth = 0.58 + rng() * 0.42;
      const at = new T.Vector3(n.x * wide * depth, low + n.y * tall * depth, n.z * wide * depth);
      const face = n.clone().add(new T.Vector3(rng() - 0.5, rng() * 0.8, rng() - 0.5).multiplyScalar(0.9)).normalize();
      const right = new T.Vector3().crossVectors(Math.abs(face.y) > 0.9 ? new T.Vector3(1, 0, 0) : up, face).normalize();
      const over = new T.Vector3().crossVectors(face, right);
      const s = (0.3 + rng() * 0.17) * (kind === 'shrub' ? 1.15 : 1), spin = rng() * 6.3;
      const r2 = right.clone().multiplyScalar(Math.cos(spin) * s).addScaledVector(over, Math.sin(spin) * s);
      const u2 = right.clone().multiplyScalar(-Math.sin(spin) * s).addScaledVector(over, Math.cos(spin) * s);
      // Deep and low leaves sit in the crown's own shade.
      const light = (0.42 + 0.58 * ((y + 1) / 2)) * (0.55 + depth * 0.5) * (0.88 + rng() * 0.24);
      quad(at, r2, u2, n.clone().setY(n.y * 0.8 + 0.25).normalize(), CLUSTER, light, 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('shade', new T.Float32BufferAttribute(shade, 1));
  g.setAttribute('leafy', new T.Float32BufferAttribute(leafy, 1));
  g.setIndex(index);
  return g;
}

/**
 * Trees of crossed leaf cards, lit as if each crown were one soft ball. An
 * instance's aux value fades it out in a dither, so a tree can step aside
 * for the player without popping.
 */
export class Trees {
  private pools = new Map<string, Pool>();
  private map = leafAtlas();
  private materials: T.Material[] = [];
  private wind = { value: 0 };

  constructor(scene: T.Scene) {
    for (const kind of ['maple', 'birch', 'spruce', 'shrub'] as const) {
      const material = this.material(BARK[kind]);
      for (let v = 0; v < (kind === 'maple' ? 3 : 1); v++) {
        this.pools.set(kind + v, new Pool(scene, build(kind, 41 + v * 17), material, 96));
      }
    }
  }

  private material(bark: string) {
    const material = new T.MeshLambertMaterial({ map: this.map, alphaTest: 0.5, alphaToCoverage: true, side: T.DoubleSide });
    const wood = new T.Color(bark);
    material.onBeforeCompile = (s) => {
      s.uniforms.wind = this.wind;
      s.uniforms.wood = { value: wood };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float shade, leafy, aux; uniform float wind; uniform vec3 wood; varying float vFade; varying vec3 vLeaf;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFade = aux;
          vLeaf = shade * mix(wood, instanceColor, leafy);
          float gust = sin(wind * 1.7 + instanceMatrix[3].x * .35 + position.y * 1.3) + .5 * sin(wind * 3.9 + position.x * 5.);
          transformed.xz += leafy * gust * .018 * position.y;`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade; varying vec3 vLeaf;')
        .replace('#include <color_fragment>', `diffuseColor.rgb *= vLeaf * 1.25;
          float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          if (dither > vFade) discard;`)
        // Both sides of a leaf card take the crown's light.
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    material.customProgramCacheKey = () => 'leaf';
    this.materials.push(material);
    return material;
  }

  start(seconds: number) {
    this.wind.value = seconds;
    for (const p of this.pools.values()) p.start();
  }

  put(t: Planting, fade = 1) {
    const hues = LEAVES[t.kind], variant = t.kind === 'maple' ? Math.floor(t.seed * 89) % 3 : 0;
    this.pools.get(t.kind + variant)!.put(t, { y: t.seed * 6.28 }, t.size, hues[Math.floor(t.seed * 997) % hues.length], fade);
  }

  finish() {
    for (const p of this.pools.values()) p.finish();
  }

  dispose() {
    for (const p of this.pools.values()) p.dispose();
    for (const m of this.materials) m.dispose();
    this.map.dispose();
  }
}
