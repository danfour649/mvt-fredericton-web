import * as T from 'three';
import { mulberry } from '../dressing';
import { SLOPE } from './view';

/**
 * Every ground and wall surface, in one texture array, so a whole block of
 * street or a whole building is a single draw.
 *
 * The first eight layers are photographs packed by tools/assets/surfaces.py.
 * They are stored near neutral and take their colour from the vertices. The
 * rest are painted here: window types, doors and fallen leaves.
 */
export const LAYER = {
  grass: 0, asphalt: 1, paving: 2, concrete: 3, brick: 4, siding: 5, shingle: 6, stone: 7,
  plain: 8, litter: 9, sash: 10, shop: 11, office: 12, door: 13,
  /** Asphalt again, but its faded edge is drawn as a broken, worn one. */
  lot: 1.25,
} as const;
export type Layer = keyof typeof LAYER;

/** How much ground one repeat covers, in metres. */
export const TILE_M: Record<Layer, number> = {
  grass: 5.5, asphalt: 4.6, paving: 3.4, concrete: 4.4, brick: 2.5, siding: 2.3, shingle: 2.4, stone: 3.4,
  plain: 1, litter: 3.2, sash: 1, shop: 1, office: 1, door: 1, lot: 4.6,
};

const SIZE = 256;
const PHOTOS = 8;
const URL = '/street/surfaces.webp';

/** Undoes the strip's stored brightness, so a tint comes out as given. */
export const GAIN = 2.1;
/** Vertex colour that leaves a painted layer as it was painted. */
export const AS_PAINTED: [number, number, number] = [1 / GAIN, 1 / GAIN, 1 / GAIN];

type Paint = (c: CanvasRenderingContext2D, rng: () => number) => void;

function glass(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, dark = '#18242e', sky = '#8fb0c4') {
  const g = c.createLinearGradient(x, y, x + w * 0.35, y + h);
  g.addColorStop(0, sky);
  g.addColorStop(0.42, '#4d6b7d');
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
}

const PAINTED: Paint[] = [
  (c) => { // plain
    c.fillStyle = '#b8b8b8';
    c.fillRect(0, 0, SIZE, SIZE);
  },
  (c, rng) => { // litter: loose leaves on nothing
    c.clearRect(0, 0, SIZE, SIZE);
    const hues = ['#c9642a', '#d98a2b', '#a63d22', '#e0b040', '#8a5a2a', '#b5502a'];
    for (let i = 0; i < 260; i++) {
      c.save();
      c.translate(rng() * SIZE, rng() * SIZE);
      c.rotate(rng() * 7);
      c.fillStyle = hues[Math.floor(rng() * hues.length)];
      c.beginPath();
      c.ellipse(0, 0, 3 + rng() * 3.4, 1.8 + rng() * 2, 0, 0, 7);
      c.fill();
      c.restore();
    }
  },
  (c) => { // sash: two-over-two with a white frame, a blind and a sill
    c.fillStyle = '#e9e4d8';
    c.fillRect(0, 0, SIZE, SIZE);
    glass(c, 26, 22, 204, 196);
    c.fillStyle = 'rgba(238,228,205,.5)';
    c.fillRect(26, 22, 204, 52);
    c.fillStyle = '#f3efe6';
    c.fillRect(120, 22, 16, 196);
    c.fillRect(26, 112, 204, 16);
    c.fillStyle = 'rgba(10,14,20,.45)';
    c.fillRect(26, 22, 204, 9);
    c.fillRect(26, 128, 204, 6);
    c.fillStyle = '#cfc8b8';
    c.fillRect(0, 226, SIZE, 30);
    c.fillStyle = 'rgba(40,34,30,.4)';
    c.fillRect(0, 248, SIZE, 8);
  },
  (c, rng) => { // shop: plate glass, lit goods behind, dark kick-plate
    c.fillStyle = '#23282b';
    c.fillRect(0, 0, SIZE, SIZE);
    glass(c, 10, 10, 236, 200, '#3a3326', '#a8bdc8');
    for (let i = 0; i < 16; i++) {
      c.fillStyle = ['#c98b4a', '#7e9aa0', '#d8c7a0', '#8c4a3a', '#e6b765'][Math.floor(rng() * 5)];
      c.globalAlpha = 0.55;
      const w = 12 + rng() * 22, h = 22 + rng() * 62;
      c.fillRect(18 + rng() * 206, 206 - h, w, h);
    }
    c.globalAlpha = 1;
    const sheen = c.createLinearGradient(0, 0, SIZE, SIZE);
    sheen.addColorStop(0.2, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.32, 'rgba(235,245,255,.34)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    c.fillStyle = sheen;
    c.fillRect(10, 10, 236, 200);
    c.fillStyle = '#2b3135';
    c.fillRect(124, 10, 8, 200);
    c.fillStyle = '#3b3f40';
    c.fillRect(0, 210, SIZE, 46);
  },
  (c) => { // office: dark ribbon glazing
    c.fillStyle = '#3c4348';
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 3; i++) glass(c, 8 + i * 83, 14, 74, 214, '#1b2a35', '#9dbccb');
    c.fillStyle = '#9aa0a0';
    c.fillRect(0, 236, SIZE, 20);
  },
  (c) => { // door with a transom
    c.fillStyle = '#e4ddce';
    c.fillRect(0, 0, SIZE, SIZE);
    glass(c, 34, 18, 188, 42);
    c.fillStyle = '#6a3a2c';
    c.fillRect(34, 72, 188, 184);
    c.fillStyle = 'rgba(0,0,0,.24)';
    c.fillRect(56, 92, 62, 62);
    c.fillRect(138, 92, 62, 62);
    c.fillRect(56, 172, 62, 66);
    c.fillRect(138, 172, 62, 66);
    c.fillStyle = '#d9b45a';
    c.fillRect(196, 160, 12, 12);
  },
];

/** Shared uniforms of every surface material. */
const time = { value: 0 };
/** The opening in the walls: ground point (x, z), the line south of which
 *  walls give way, and its radius. */
const peek = { value: new T.Vector4(0, 0, 1e9, 0) };

/** Cheap value noise, 0..1. */
const CLOUD = /* glsl */ `
  float speck(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float cloud(vec2 p) {
    vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
    return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.), f.x), f.y);
  }`;

/** Lie flat under everything else. Blended, but kept in three's opaque list,
 *  where renderOrder alone decides what covers what. */
export function underlay<M extends T.Material>(material: M): M {
  material.blending = T.CustomBlending;
  material.depthWrite = false;
  material.depthTest = false;
  return material;
}
let strip: T.DataArrayTexture | null = null;

/** Load the photographs, paint the rest, and hand back one array. */
export async function loadSurfaces(): Promise<T.DataArrayTexture> {
  if (strip) return strip;
  const image = await new T.ImageLoader().loadAsync(URL);
  const canvas = document.createElement('canvas');
  const layers = PHOTOS + PAINTED.length;
  canvas.width = SIZE;
  canvas.height = SIZE * layers;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0);
  const rng = mulberry(0xfa11);
  PAINTED.forEach((paint, i) => {
    c.save();
    c.beginPath();
    c.rect(0, (PHOTOS + i) * SIZE, SIZE, SIZE);
    c.clip();
    c.translate(0, (PHOTOS + i) * SIZE);
    paint(c, rng);
    c.restore();
  });
  const { data } = c.getImageData(0, 0, SIZE, SIZE * layers);
  strip = new T.DataArrayTexture(new Uint8Array(data.buffer), SIZE, SIZE, layers);
  strip.colorSpace = T.SRGBColorSpace;
  strip.wrapS = strip.wrapT = T.RepeatWrapping;
  strip.minFilter = T.LinearMipmapLinearFilter;
  strip.magFilter = T.LinearFilter;
  strip.generateMipmaps = true;
  strip.anisotropy = 4;
  strip.needsUpdate = true;
  return strip;
}

export function setSurfaceTime(seconds: number) {
  time.value = seconds;
}

/** Open a window of radius `r` through the walls in front of a point. */
export function openWalls(x: number, z: number, r: number) {
  peek.value.set(x, z - 1, z - 0.3, r);
}

/**
 * The one material for ground and buildings. Geometry supplies `tile`
 * (u, v, layer) and an RGBA vertex colour. Ground is painted in order with
 * depth writes off, so overlapping ribbons never fight.
 */
export function surfaceMaterial(surfaces: T.DataArrayTexture, ground: boolean) {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  if (ground) underlay(material);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.surfaces = { value: surfaces };
    shader.uniforms.peek = peek;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tile; varying vec3 vTile, vPlace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTile = tile; vPlace = (modelMatrix * vec4(position, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray surfaces; uniform vec4 peek; varying vec3 vTile, vPlace;
        ${CLOUD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (lot >= 0.) diffuseColor.a = lot;`)
      .replace('#include <map_fragment>', `
        float lot = -1.;
        float layer = floor(vTile.z + .5);
        vec4 skin = texture(surfaces, vec3(vTile.xy, layer));
        // Loose surfaces get a second, turned and stretched copy mixed in, so
        // the repeat does not show across a big lot.
        if (layer < 1.5 || layer == 3.) {
          vec2 other = mat2(.57, .42, -.42, .57) * vTile.xy + .37;
          skin = mix(skin, texture(surfaces, vec3(other, layer)), cloud(vTile.xy * .9));
        }
        diffuseColor *= vec4(skin.rgb * ${GAIN.toFixed(2)}, skin.a);
        ${ground ? `
        // Grass creeps over the edge of a paved lot, with dirt along the line.
        if (vTile.z > 1.1 && vTile.z < 1.4) {
          float reach = vColor.a + (cloud(vPlace.xz * .55) - .5) * .34 + (cloud(vPlace.xz * 2.6) - .5) * .16;
          lot = smoothstep(.44, .5, reach);
          diffuseColor.rgb *= mix(vec3(.62, .55, .44), vec3(1.), smoothstep(.47, .66, reach));
        }
        // Large soft stains, so no two stretches of road look alike.
        float stain = cloud(vPlace.xz * .11) * .6 + cloud(vPlace.xz * .43) * .4;
        diffuseColor.rgb *= mix(.8, 1.16, stain);` : `
        // A soft round hole in whatever stands between the camera and Rob.
        // The view slides a point north by its height, so undo that first.
        float gap = length(vec2(vPlace.x, vPlace.z - vPlace.y * ${SLOPE}) - peek.xy);
        float solid = vPlace.z < peek.z ? 1. : smoothstep(peek.w * .62, peek.w, gap);
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= solid) discard;`}`);
  };
  material.customProgramCacheKey = () => `surface-${ground}`;
  return material;
}

/** The Saint John River: slow swell, sky sheen and a little glitter. */
export function waterMaterial() {
  const material = underlay(new T.MeshLambertMaterial({ color: '#2f5a6b' }));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSpot; uniform float clock; ${CLOUD}`)
      .replace('#include <color_fragment>', `
        // Slow broad drifts, then ripples that run across them downstream.
        float drift = cloud(vSpot * .045 + clock * .02);
        vec2 w = vSpot * vec2(.5, 1.7) + drift * 2.;
        float a = cloud(w + vec2(clock * .5, clock * .16)), b = cloud(w * 2.6 - vec2(clock * .7, clock * .3));
        float swell = a * .6 + b * .4;
        diffuseColor.rgb *= mix(.66, 1.12, drift) * mix(.8, 1.2, swell);
        diffuseColor.rgb += vec3(.05, .08, .10) * smoothstep(.5, .85, swell) * drift;
        diffuseColor.rgb += vec3(1., .88, .66) * smoothstep(.8, .95, b) * smoothstep(.66, .9, a) * .42;`);
  };
  return material;
}
