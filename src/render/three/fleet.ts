import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderEntity } from '../../core/renderer';
import { loadModel, yawFor, type Model } from './models';
import { Pool } from './pool';

export type CarModel = 'car' | 'hatch' | 'wagon' | 'sport' | 'pickup' | 'van' | 'police' | 'peugeot' | 'motorcycle';
const MODELS: CarModel[] = ['car', 'hatch', 'wagon', 'sport', 'pickup', 'van', 'police', 'peugeot', 'motorcycle'];

/** A shade over life size: cars are what you look for from this height. */
const SIZE: Partial<Record<CarModel, number>> = { motorcycle: 1.35, van: 1 };
const CAR_SIZE = 1.08;

const STREET_MIX: CarModel[] = ['car', 'hatch', 'wagon', 'peugeot', 'car', 'sport', 'hatch', 'wagon', 'peugeot', 'motorcycle', 'car'];

export function idHash(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  // Stir the last digit all the way through, or ped-10 to ped-19 are twins.
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Which body a street car wears. Stable for the life of the car. */
export function bodyFor(e: RenderEntity): CarModel {
  if (e.kind === 'car-cop') return 'police';
  if (e.bodyType === 'pickup') return 'pickup';
  if (e.bodyType === 'van') return 'van';
  if (e.bodyType === 'taxi') return 'car';
  if (e.id === 'demo-hero') return 'peugeot';
  return STREET_MIX[Math.floor(idHash(e.id) * STREET_MIX.length)];
}

/** Real paint is duller than the sprite palette it came from. */
const paints = new Map<string, T.Color>();
export function paintFor(hex: string) {
  let c = paints.get(hex);
  if (!c) {
    c = new T.Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    c.setHSL(hsl.h, Math.min(hsl.s, 0.62) * 0.92, Math.min(0.72, hsl.l * 0.82));
    paints.set(hex, c);
  }
  return c;
}

/** Weld a car's paint, glass and trim into one geometry. `finish` tells them
 *  apart: 0 trim, 1 paint, 2 glass. */
function oneDraw(model: Model) {
  const parts: T.BufferGeometry[] = [];
  model.scene.updateMatrixWorld(true);
  model.scene.traverse((o) => {
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.geometry, mat = mesh.material as T.MeshStandardMaterial, n = src.getAttribute('position').count;
    const g = new T.BufferGeometry();
    const plain = (name: string, size: number) => {
      const from = src.getAttribute(name), out = new Float32Array(n * size);
      for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = from ? from.getComponent(i, k) : 1;
      return new T.BufferAttribute(out, size);
    };
    g.setAttribute('position', plain('position', 3));
    g.setAttribute('normal', plain('normal', 3));
    g.setAttribute('color', plain('color', 3));
    g.setAttribute('uv', plain('uv', 2));
    const finish = mat.name.startsWith('paint') ? 1 : mat.name.startsWith('glass') ? 2 : 0;
    g.setAttribute('finish', new T.BufferAttribute(new Float32Array(n).fill(finish), 1));
    const index = src.getIndex();
    if (index) g.setIndex(Array.from(index.array));
    g.applyMatrix4(mesh.matrixWorld);
    parts.push(g);
  });
  return mergeGeometries(parts);
}

function coachwork(sky: T.Texture, map: T.Texture | null) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, envMap: sky, map, roughness: 0.5, metalness: 0.1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float finish, aux; varying float vFinish, vSound; varying vec3 vPaint;')
      // three would tint every part; only the painted ones should be.
      .replace('#include <color_vertex>', 'vColor = vec4(color, 1.); vPaint = instanceColor; vFinish = finish; vSound = aux;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFinish, vSound; varying vec3 vPaint;')
      .replace('#include <color_fragment>', `
        float painted = step(.5, vFinish) * step(vFinish, 1.5), glazed = step(1.5, vFinish);
        diffuseColor.rgb *= vColor.rgb * mix(vec3(1.), vPaint, painted);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .026, .034), glazed);
        diffuseColor.rgb = mix(vec3(.022, .02, .018), diffuseColor.rgb, vSound);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(.62, .26, painted), .07, glazed);
        roughnessFactor = mix(.95, roughnessFactor, vSound);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(mix(.05, .28, painted), .4, glazed) * vSound;');
  };
  m.customProgramCacheKey = () => `coachwork-${!!map}`;
  return m;
}

/** Every car on the street, one draw per model. */
export class Fleet {
  ready = false;
  shown = 0;
  private pools = new Map<CarModel, Pool>();
  private lamps: Pool;
  private glows: Pool;
  private scene: T.Scene;
  private sky: T.Texture;

  constructor(scene: T.Scene, sky: T.Texture) {
    this.scene = scene;
    this.sky = sky;
    this.lamps = new Pool(scene, new T.BoxGeometry(), new T.MeshBasicMaterial(), 32, false);
    const glow = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: spot() });
    this.glows = new Pool(scene, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow, 32, false);
  }

  async load() {
    await Promise.all(MODELS.map(async (name) => {
      try {
        const model = await loadModel(`/street/${name}.glb`);
        let map: T.Texture | null = null;
        model.scene.traverse((o) => { map ??= ((o as T.Mesh).material as T.MeshStandardMaterial)?.map ?? null; });
        this.pools.set(name, new Pool(this.scene, oneDraw(model), coachwork(this.sky, map), 24));
      } catch (error) {
        console.warn(`street car ${name} failed to load`, error);
      }
    }));
    if (!this.pools.has('car')) throw new Error('no car models');
    this.ready = true;
  }

  start() {
    this.shown = 0;
    for (const p of this.pools.values()) p.start();
    this.lamps.start();
    this.glows.start();
  }

  draw(e: RenderEntity, time: number) {
    let model = bodyFor(e);
    if (!this.pools.has(model)) model = 'car';
    const scale = SIZE[model] ?? CAR_SIZE, yaw = yawFor(e.heading), fast = e.speedMps ?? 0;
    // It leans out of a slide and shivers a little on the road.
    const lean = T.MathUtils.clamp((e.slip ?? 0) * 0.0022, -0.07, 0.07) * (model === 'motorcycle' ? -4 : 1);
    const shake = fast > 1 && !e.wrecked ? Math.sin(time * 31 + idHash(e.id) * 9) * 0.006 : 0;
    const at = { x: e.pos.x, y: e.wrecked ? -0.06 : shake, z: e.pos.z };
    this.pools.get(model)!.put(at, { y: yaw, z: lean, x: e.wrecked ? 0.02 : 0 }, scale, paintFor(e.color), e.wrecked ? 0 : 1);
    this.shown++;
    if (e.wrecked) return;
    const c = Math.cos(e.heading), s = Math.sin(e.heading);
    const place = (fwd: number, y: number, side: number) => ({ x: e.pos.x + c * fwd - s * side, y, z: e.pos.z + s * fwd + c * side });
    if (e.bodyType === 'taxi') {
      this.lamps.put(place(-0.1, 1.68, 0), { y: yaw }, [0.9, 0.24, 0.34], '#ffe9a8');
    } else if (model === 'police') {
      const on = Math.floor(time * 6) % 2;
      this.lamps.put(place(-0.1, 1.64, 0), { y: yaw }, [1.24, 0.1, 0.34], '#1b1d22');
      this.lamps.put(place(-0.1, 1.7, -0.36), { y: yaw }, [0.5, 0.16, 0.3], on ? '#ff2a30' : '#5a1216');
      this.lamps.put(place(-0.1, 1.7, 0.36), { y: yaw }, [0.5, 0.16, 0.3], on ? '#16306e' : '#4b8dff');
      this.glows.put(place(0, 0.05, on ? -1.4 : 1.4), {}, 7, on ? '#a01218' : '#1c49b4');
    }
    if (e.reversing && model !== 'motorcycle') {
      for (const side of [-0.66, 0.66]) this.lamps.put(place(-2.26, 0.74, side), { y: yaw }, [0.26, 0.12, 0.05], '#fff8e6');
    }
  }

  finish() {
    for (const p of this.pools.values()) p.finish();
    this.lamps.finish();
    this.glows.finish();
  }

  dispose() {
    for (const p of this.pools.values()) p.dispose();
    this.lamps.dispose();
    this.glows.dispose();
  }
}

/** A soft round falloff, for light on the ground and smoke. */
export function spot() {
  const S = 64, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d')!;
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,.4)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, S, S);
  return new T.CanvasTexture(c);
}
