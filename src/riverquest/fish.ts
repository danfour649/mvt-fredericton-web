import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './fishing';
import { randomStream } from './river';

// All species share a local spine from snout (-Z) to tail (+Z).
// Bake details into a single mesh so fins, eyes and barbels bend with the body.
function specimen(level: number) {
  const perch = level === 0,
    bass = level === 1,
    shark = level === 4,
    sturgeon = level === 3;
  const rand = randomStream();
  const parts: T.BufferGeometry[] = [];
  const back = new T.Color(shark ? 0x123568 : sturgeon ? 0x483f3c : 0x304023);
  const flank = new T.Color(shark ? 0x528ec6 : sturgeon ? 0x998375 : bass ? 0xaa994d : 0xeeb636);
  const belly = new T.Color(shark ? 0xe9f8ff : 0xffedc4);
  const finColor = perch ? 0xd85213 : bass ? 0x77612d : sturgeon ? 0x67554c : 0x234f82;
  function part(g: T.BufferGeometry, hex: number) {
    const colors = [],
      c = new T.Color(hex);
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function oval(z: number, y: number, x: number, r: number, h: number, d: number, c: number) {
    part(new T.SphereGeometry(1, 10, 7).scale(d, h, r).translate(x, y, z), c);
  }
  // Cross sections are sampled along a smooth taper. The sturgeon has a long, flattened rostrum.
  const tall = perch ? 0.124 : bass ? 0.118 : shark ? 0.079 : 0.073;
  const center = sturgeon ? 0.077 : shark ? 0.085 : 0.113;
  const profile = sturgeon
    ? [0.02, 0.28, 0.38, 0.69, 0.93, 1, 0.95, 0.84, 0.7, 0.59, 0.49, 0.36, 0.25, 0.19]
    : [0.04, 0.48, 0.72, 0.89, 0.98, 1, 0.96, 0.86, 0.72, 0.57, 0.41, 0.29, 0.22, 0.19];
  const spline = new T.CatmullRomCurve3(profile.map((r, i) => new T.Vector3(i, r, 0)));
  function section(u: number) {
    const r = spline.getPoint(clamp(u)).y;
    return {
      z: u * 0.68 - 0.4,
      y: center + (sturgeon ? -0.018 * (1 - u) ** 5 : 0),
      h: r * tall,
      w: r * (shark ? 0.067 : sturgeon ? 0.056 : 0.069),
    };
  }
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const around = 44,
    rows = 116;
  for (let i = 0; i <= rows; i++) {
    const u = i / rows,
      { z, y, h, w } = section(u);
    for (let j = 0; j < around; j++) {
      const theta = (j / around) * Math.PI * 2;
      const v = Math.cos(theta);
      positions.push(w * Math.sin(theta), y + v * h, z);
      const c = flank
        .clone()
        .lerp(back, clamp(v * 1.25))
        .lerp(belly, clamp((-v - 0.15) * (shark ? 9 : 1.5)));
      if (perch && u > 0.19 && u < 0.94)
        c.lerp(back, clamp((Math.cos(55 * u + v * 0.8) + 0.5 + v * 0.4) * 0.85) * clamp(1 + v * 1.8));
      if (bass && u > 0.18) c.lerp(back, clamp(0.8 - Math.abs(v - 0.05) * 4 + rand() * 0.4));
      if (!shark && Math.abs(v) < 0.8) c.multiplyScalar(0.73 + rand() * 0.54);
      colors.push(c.r, c.g, c.b);
      const a = i * around + j,
        b = i * around + ((j + 1) % around);
      if (i < rows) indices.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const body = new T.BufferGeometry();
  body.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  body.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  body.setIndex(indices);
  body.computeVertexNormals();
  parts.push(body);
  // Sweep a tapered foil through a series of leading/trailing edge pairs.
  function fin(ribs: number[][], color: number, side = 0) {
    const pos = [],
      ix = [],
      tint = [];
    for (const [i, [front, rear, height, depth = 0]] of ribs.entries()) {
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5;
        const thickness = 0.009 * (1 - (0.95 * i) / (ribs.length - 1)) * Math.sin(a);
        pos.push(
          side * depth + (side ? 0 : thickness),
          center + height + (side ? thickness : 0),
          (front + rear + (rear - front) * Math.cos(a)) / 2,
        );
        const c = new T.Color(color).multiplyScalar(0.62 + (0.6 * i) / ribs.length + 0.15 * Math.sin(a));
        tint.push(c.r, c.g, c.b);
        const k = i * 10 + j,
          l = i * 10 + ((j + 1) % 10);
        if (i) ix.push(k, l, k - 10, l, l - 10, k - 10);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    parts.push(g);
  }
  for (const sign of [-1, 1]) {
    const high = sign === 1;
    const len = shark || sturgeon ? (high ? 0.42 : 0.35) : 0.39;
    const ht = sign * (shark ? (high ? 0.173 : 0.094) : sturgeon ? (high ? 0.109 : 0.062) : 0.101);
    fin(
      [
        [0.235, 0.333, 0],
        [0.276, 0.357, ht * 0.41],
        [len - 0.055, len, ht * 0.85],
        [len - 0.004, len, ht],
      ],
      finColor,
    );
    fin(
      [
        [-0.186, -0.095, -0.018, 0.043],
        [-0.151, -0.058, -0.036, 0.078],
        [-0.047, shark ? 0.013 : -0.023, -0.088, shark ? 0.24 : 0.121],
      ],
      finColor,
      sign,
    );
    fin(
      [
        [0.051, 0.134, -0.043, 0.012],
        [0.105, 0.165, -0.072, 0.032],
        [0.159, 0.168, -0.106, 0.051],
      ],
      finColor,
      sign,
    );
    const eye = section(sturgeon ? 0.195 : 0.123),
      radius = shark ? 0.009 : sturgeon ? 0.008 : 0.015;
    const x = sign * eye.w * 0.96,
      y = eye.y + eye.h * 0.27;
    oval(eye.z, y, x, radius, radius, radius * 0.55, shark ? 0x97c4cc : 0xeaba5c);
    oval(eye.z, y, x + sign * radius * 0.29, radius * 0.75, radius * 0.76, radius * 0.56, 0x090e15);
    oval(eye.z - 0.003, y + 0.003, x + sign * radius * 0.82, 0.002, 0.002, 0.002, 0xffffff);
    function seam(u: number, v: number, end: number, c: number) {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const q = i / 9,
          s = section(u + Math.sin(q * Math.PI) * 0.012);
        const b = v + q * (end - v);
        return new T.Vector3(sign * s.w * Math.sqrt(1 - b * b), s.y + s.h * b, s.z);
      });
      part(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 10, 0.0018, 4), c);
    }
    for (let k = 0; k < (shark ? 5 : 1); k++) seam(0.21 + k * 0.018, 0.38, -0.49, 0x33292a);
    const lip = Array.from({ length: 14 }, (_, i) => {
      const q = i / 13,
        s = section(shark ? 0.05 + 0.12 * q : 0.16 * q),
        v = shark ? -0.74 + 0.34 * q : -0.15 - 0.29 * q;
      return new T.Vector3(sign * s.w * Math.sqrt(1 - v * v), s.y + s.h * v, s.z);
    });
    part(new T.TubeGeometry(new T.CatmullRomCurve3(lip), 13, 0.0028, 5), 0x302429);
    if (sturgeon) {
      for (let i = 0; i < 2; i++)
        part(
          new T.ConeGeometry(0.003, 0.054, 6)
            .rotateX(2.9)
            .translate(sign * (0.009 + 0.01 * i), 0.013, -0.32),
          0xbfa37a,
        );
      for (let i = 0; i < 21; i++) {
        const s = section(0.26 + i * 0.035);
        part(
          new T.OctahedronGeometry(0.009).scale(0.86, 0.79, 1.46).translate(sign * s.w, s.y, s.z),
          0xd3b991,
        );
        if (high)
          part(
            new T.OctahedronGeometry(0.012).scale(0.8, 1.28, 1.3).translate(0, s.y + s.h, s.z),
            0xb49778,
          );
      }
    }
  }
  if (shark)
    fin(
      [
        [-0.104, 0.051, 0.056],
        [-0.075, 0.02, 0.114],
        [-0.009, 0.026, 0.194],
        [0.025, 0.029, 0.217],
      ],
      finColor,
    );
  if (sturgeon || shark)
    fin(
      [
        [0.105, 0.219, 0.021],
        [0.16, 0.204, 0.066],
        [0.208, 0.214, sturgeon ? 0.109 : 0.084],
      ],
      finColor,
    );
  else {
    fin(
      [
        [-0.215, 0.028, 0.094],
        [-0.199, 0.01, 0.132],
        [-0.17, -0.067, 0.16],
        [-0.159, -0.133, 0.173],
      ],
      0x756023,
    );
    for (let i = 0; i < 8; i++) {
      const z = -0.215 + 0.025 * i;
      fin(
        [
          [z, z + 0.018, 0.108],
          [z + 0.034, z + 0.036, 0.182 - 0.006 * i],
        ],
        0x503e22,
      );
    }
    fin(
      [
        [-0.019, 0.161, 0.055],
        [0.028, 0.145, 0.111],
        [0.081, 0.11, 0.124],
      ],
      0x856930,
    );
  }
  const geometry = mergeGeometries(parts);
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.34 }),
  );
}

export function shoal(scene: T.Scene, salmon: T.Group) {
  const models = [specimen(0), specimen(1), salmon, specimen(3), specimen(4)];
  const wave = { value: 0 },
    speed = { value: 0 },
    held = { value: 0 };
  for (const model of models) {
    model.visible = false;
    scene.add(model);
    model.updateMatrixWorld();
    model.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.frustumCulled = false;
      const mat: T.MeshStandardMaterial = o.material;
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { wave, speed, held });
        shader.vertexShader =
          'uniform float wave, speed, held;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
         #include <begin_vertex>
         float u=clamp(position.z+.4,0.,.85);
         // Flex the spine between the palms and let the tail flick freely.
         float grip = min(abs(position.z + .211), abs(position.z - .235));
         float flex = wave * mix(1.,smoothstep(.015,.16,grip),held);
         transformed.x += flex * (0.054+u*u) * sin(speed-8.3*u);
         transformed.y += flex * u*u*.27 * sin(speed-6.*u+1.);
       `,
          );
      };
    });
  }
  return (level: number, t: number, amplitude: number, support: number) => {
    models.forEach((m, i) => (m.visible = i === level));
    held.value = support;
    speed.value = t;
    wave.value = amplitude;
    return models[level];
  };
}
