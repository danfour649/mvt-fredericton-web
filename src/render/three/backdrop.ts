import * as T from 'three';
import type { Vec2 } from '../../core/geo';
import { SUN } from './light';
import { underlay } from './surfaces';

const HAZE = '#cfdde8';
const RADIUS = 420;

/** Sky, haze and far ground, for when the camera comes down to eye level. */
export class Backdrop {
  private sky: T.Mesh;
  private plain: T.Mesh;
  private fog = new T.Fog(HAZE, 50, 210);
  private scene: T.Scene;

  constructor(scene: T.Scene) {
    this.scene = scene;
    const geometry = new T.SphereGeometry(RADIUS, 32, 20);
    const material = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { sun: { value: SUN }, haze: { value: new T.Color(HAZE) }, high: { value: new T.Color('#2c74c6') }, hills: { value: new T.Color('#64705a') } },
      vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        uniform vec3 sun, haze, high, hills; varying vec3 way;
        float speck(vec2 p) { p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
          return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.), f.x), f.y); }
        void main() {
          vec3 d = normalize(way);
          vec3 c = mix(haze * 1.08, high, smoothstep(-.02, .4, d.y));
          // Long thin cloud, lit from under.
          vec2 p = d.xz / max(d.y + .12, .05) * vec2(1.1, 2.6);
          float cloud = soft(p) * .5 + soft(p * 2.3 + 4.) * .3 + soft(p * 5.1) * .2;
          c = mix(c, vec3(1.1, 1.0, .88), smoothstep(.46, .74, cloud) * smoothstep(.03, .2, d.y) * .8);
          float near = max(dot(d, sun), 0.);
          c += vec3(1., .78, .45) * (pow(near, 8.) * .25 + pow(near, 300.) * 2.);
          // Wooded hills across the river, two ridges deep.
          float turn = atan(d.x, d.z);
          float far = .03 + .022 * soft(vec2(turn * 5., 3.)) + .004 * soft(vec2(turn * 90., 1.));
          float close = .012 + .018 * soft(vec2(turn * 8., 9.)) + .007 * soft(vec2(turn * 120., 5.));
          c = mix(c, mix(hills, haze, .55), smoothstep(far + .002, far - .002, d.y));
          c = mix(c, mix(hills, haze, .2), smoothstep(close + .002, close - .002, d.y));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new T.Mesh(geometry, material);
    this.sky.renderOrder = -100;
    this.sky.frustumCulled = false;
    // Ground for everywhere the town has not been built.
    this.plain = new T.Mesh(new T.CircleGeometry(RADIUS * 0.96, 48).rotateX(-Math.PI / 2), underlay(new T.MeshLambertMaterial({ color: '#5a6638' })));
    this.plain.renderOrder = -50;
    scene.add(this.sky, this.plain);
  }

  show(at: Vec2) {
    for (const m of [this.sky, this.plain]) {
      m.visible = true;
      m.position.set(at.x, 0, at.z);
    }
    this.scene.fog = this.fog;
  }

  hide() {
    this.sky.visible = this.plain.visible = false;
    this.scene.fog = null;
  }

  dispose() {
    for (const m of [this.sky, this.plain]) {
      m.geometry.dispose();
      (m.material as T.Material).dispose();
    }
  }
}
