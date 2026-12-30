import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dock } from './dock';
import { clamp, type Fishing } from './fishing';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
// Merge the rigid parts of each moving assembly into one draw call.
export function forms() {
  const parts: T.BufferGeometry[] = [];
  function add(
    g: T.BufferGeometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
  ) {
    const col = new T.Color(hex);
    const n = g.getAttribute('position').count,
      attr = new T.BufferAttribute(new Float32Array(n * 3), 3);
    for (let i = 0; i < n; i++) attr.setXYZ(i, col.r, col.g, col.b);
    g.setAttribute('color', attr);
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    parts.push(g.rotateX(pitch).rotateZ(roll).rotateY(yaw).translate(x, y, z));
  }
  function oval(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
  ) {
    add(new T.SphereGeometry(1, 13, 10).scale(w, h, d), c, x, y, z, roll, yaw, pitch);
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    yaw = 0,
    pitch = 0,
  ) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z, roll, yaw, pitch);
  }
  function tube(c: number, r: number, points: number[][]) {
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map(([x, y, z]) => v(x, y, z))),
        Math.max(2, points.length * 3),
        r,
        8,
      ),
      c,
      0,
      0,
      0,
    );
  }
  function finish(parent: T.Object3D) {
    const m = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.61 }),
    );
    parent.add(m);
    parts.forEach((g) => g.dispose());
    parts.length = 0;
    return m;
  }
  return { add, box, oval, finish, tube };
}
function canoe(parent: T.Object3D) {
  const { box, tube, add, oval, finish } = forms();
  const wood = 0xb0662a,
    edge = 0xf6c980;
  for (const side of [-1, 1]) {
    const rail = [],
      stripe = [];
    // A swept cedar hull with a raised stem at either end.
    const pos = [],
      ix = [];
    for (let i = 0; i <= 36; i++) {
      const u = i / 18 - 1;
      const x = u * 2.13,
        y = 0.235 + 0.29 * u ** 6,
        w = side * 0.51 * (1 - u * u);
      rail.push([x, y, w]);
      stripe.push([x * 0.998, y - 0.074, w * 0.99]);
      const k = pos.length / 3;
      pos.push(x, y, w, x * 0.985, y - 0.19, w * 0.94, x * 0.91, -0.17, w * 0.64, x * 0.85, -0.19, 0);
      if (i) for (let n = k; n < k + 3; n++) ix.push(n - 4, n, n + 1, n - 4, n + 1, n - 3);
    }
    const skin = new T.BufferGeometry();
    skin.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    skin.setIndex(ix);
    skin.computeVertexNormals();
    add(skin, 0xb32b1c, 0, 0, 0);
    tube(wood, 0.035, rail);
    tube(edge, 0.012, stripe);
    for (let j = 0; j < 3; j++) box(wood, side * 0.91 + j * 0.11 - 0.11, 0.18, 0, 0.097, 0.048, 0.84);
    for (let i = -5; i < 6; i++)
      box(0x814221, i * 0.27, -0.024, 0, 0.042, 0.04, 0.72 * (1 - (i * 0.16) ** 2));
  }
  box(wood, 0, -0.023, 0, 3.43, 0.045, 0.53);
  tube(edge, 0.025, [
    [-1.4, 0.25, 0.29],
    [0.29, 0.27, 0.45],
  ]);
  oval(wood, -1.43, 0.25, 0.29, 0.31, 0.031, 0.094, 0, -0.15);
  oval(wood, 0.29, 0.27, 0.45, 0.055, 0.03, 0.08);
  const m = finish(parent);
  m.rotation.y = -0.34;
  return m;
}
function trawler(parent: T.Object3D) {
  const { box, add, tube, finish } = forms();
  const white = 0xebe9da,
    navy = 0x102e46,
    steel = 0x99b2bd,
    red = 0xeb3918,
    teak = 0xb47b47;
  box(navy, 0, -0.22, 0.65, 3, 0.42, 2.85);
  for (let j = 0; j < 25; j++) box(teak, 0, -0.021, -0.68 + j * 0.106, 2.91, 0.042, 0.1);
  for (const s of [-1, 1]) {
    box(white, s * 1.45, 0.16, 0.65, 0.12, 0.58, 2.9);
    box(white, s * 0.89, 0.17, -0.73, 1.17, 0.43, 0.15);
    box(navy, s * 0.89, 0.32, -0.73, 1.18, 0.055, 0.16);
    box(white, s * 0.89, 0.41, -0.73, 1.25, 0.065, 0.24);
    for (const x of [0.34, 1.3])
      tube(steel, 0.018, [
        [s * x, 0.42, -0.73],
        [s * x, 0.68, -0.73],
      ]);
    tube(steel, 0.023, [
      [s * 0.32, 0.68, -0.73],
      [s * 1.26, 0.68, -0.73],
      [s * 1.42, 0.69, -0.58],
      [s * 1.42, 0.72, 1.7],
    ]);
    // Outriggers, spare rod and line guides.
    tube(steel, 0.049, [
      [s * 1.07, 0.42, -0.7],
      [s * 1.18, 0.85, -0.64],
    ]);
    tube(navy, 0.012, [
      [s * 1.18, 0.81, -0.64],
      [s * 1.72, 2.63, -0.62],
    ]);
    add(new T.CylinderGeometry(0.069, 0.069, 0.094, 12).rotateZ(1.57), 0xe5a731, s * 1.19, 0.91, -0.58);
    for (let i = 0; i < 5; i++)
      add(
        new T.TorusGeometry(0.025, 0.005, 5, 9),
        steel,
        s * (1.25 + i * 0.101),
        1.12 + i * 0.34,
        -0.62,
      );
  }
  box(white, 0, 0.09, -0.73, 0.61, 0.18, 0.14);
  add(new T.TorusGeometry(0.208, 0.052, 9, 36), red, 0.82, 0.42, -0.54);
  for (let i = 0; i < 4; i++)
    add(
      new T.TorusGeometry(0.208, 0.055, 9, 7, 0.36).rotateZ((i * Math.PI) / 2 + 0.5),
      white,
      0.82,
      0.42,
      -0.54,
    );
  box(white, -0.84, 0.18, 0.66, 0.72, 0.36, 0.44);
  box(navy, -0.84, 0.34, 0.66, 0.74, 0.039, 0.45);
  box(white, -0.84, 0.4, 0.66, 0.75, 0.08, 0.46);
  box(navy, 0.83, 0.13, 0.89, 0.58, 0.26, 0.46);
  box(steel, 0.83, 0.27, 0.89, 0.6, 0.04, 0.48);
  for (let i = 0; i < 3; i++) box(white, 0.83, 0.07 + i * 0.065, 1.13, 0.22, 0.019, 0.02);
  return finish(parent);
}
export function waterHeight(level: number) {
  return level === 2 ? 0.61 : level === 3 ? -0.078 : -0.3;
}
export function settings(scene: T.Scene) {
  const pier = new T.Group();
  scene.add(pier);
  dock(pier);
  const craft = new T.Group();
  scene.add(craft);
  const red = canoe(craft),
    boat = trawler(craft);
  const stones = forms();
  for (let i = 0; i < 15; i++) {
    const x = (i % 2 ? -1 : 1) * (0.96 + (i % 5) * 0.62);
    stones.oval(
      i % 2 ? 0x384848 : 0x5d564d,
      x,
      0.53,
      -0.4 - i * 0.57,
      0.19 + i * 0.027,
      0.15 + 0.09 * Math.sin(i * 4),
      0.41,
      0,
      i,
    );
  }
  const rock = stones.finish(scene);
  const ripples = Array.from({ length: 5 }, () => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.979, 1, 60).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xd1ffef, transparent: true, depthWrite: false }),
    );
    scene.add(ring);
    return ring;
  });
  return (level: number, t: number) => {
    pier.visible = level < 2;
    rock.visible = level === 2;
    red.visible = level === 3;
    boat.visible = level === 4;
    craft.rotation.z = Math.sin(t * 1.53) * 0.013;
    craft.rotation.x = Math.cos(t * 1.86) * 0.01;
    craft.position.y = 0.014 * Math.sin(t * 1.84);
    ripples.forEach((m, i) => {
      m.visible = level >= 2;
      const p = (i / 5 + t * 0.42) % 1;
      const r = (level === 2 ? 0.18 : 0.48) + p * 0.96;
      m.scale.set(r * (level === 3 ? 2.28 : 1), 1, r);
      m.position.set(0.08 * Math.sin(i), waterHeight(level) + 0.009, p * 0.17);
      m.material.opacity = 0.66 * (1 - p);
    });
  };
}

function bear(parent: T.Object3D) {
  const group = new T.Group();
  parent.add(group);
  const { oval, finish } = forms();
  const hide = 0x251f21,
    brown = 0x392d29;
  oval(hide, 0, 0.44, -0.39, 0.39, 0.44, 0.78);
  oval(brown, 0, 0.56, 0.06, 0.356, 0.39, 0.39);
  oval(hide, 0, 0.77, 0.31, 0.27, 0.26, 0.28);
  oval(0x966744, 0, 0.702, 0.533, 0.155, 0.116, 0.154);
  oval(0x100e12, 0, 0.751, 0.658, 0.082, 0.051, 0.053);
  oval(0x211718, 0, 0.654, 0.636, 0.088, 0.013, 0.028);
  for (const s of [-1, 1]) {
    oval(hide, 0.193 * s, 0.964, 0.295, 0.08, 0.091, 0.066);
    oval(0x79503a, 0.193 * s, 0.966, 0.33, 0.054, 0.057, 0.033);
    oval(0x0c0b0b, 0.123 * s, 0.8, 0.548, 0.031, 0.028, 0.021);
    oval(0xffd99b, 0.123 * s, 0.807, 0.566, 0.008, 0.008, 0.006);
    oval(brown, 0.126 * s, 0.84, 0.527, 0.068, 0.025, 0.049, s * 0.2);
  }
  finish(group);
  const legs = [-1, 1].flatMap((s) =>
    [0, 1].map((i) => {
      oval(hide, 0, -0.16, 0, 0.126, 0.295, 0.153);
      oval(hide, 0, -0.356, 0.067, 0.126, 0.11, 0.17);
      const limb = finish(group);
      limb.position.set(0.226 * s, 0.43, 0.08 - i * 0.8);
      return limb;
    }),
  );
  return { group, legs };
}
function eagle(parent: T.Object3D) {
  const group = new T.Group();
  parent.add(group);
  const { oval, finish, add, tube } = forms();
  const gold = 0xffad23;
  oval(0x452e20, 0, 0, 0, 0.134, 0.137, 0.368);
  oval(0xfff7df, 0, 0.082, 0.29, 0.133, 0.137, 0.182);
  oval(0xffedd6, 0, 0.029, -0.35, 0.24, 0.036, 0.217);
  oval(gold, 0, 0.061, 0.475, 0.056, 0.045, 0.073);
  add(new T.ConeGeometry(0.033, 0.069, 8), gold, 0, 0.036, 0.52, Math.PI);
  for (const s of [-1, 1]) {
    oval(0x191411, s * 0.113, 0.102, 0.371, 0.02, 0.019, 0.016);
    tube(gold, 0.022, [
      [s * 0.062, -0.06, 0.01],
      [s * 0.084, -0.184, 0.093],
      [s * 0.085, -0.208, 0.179],
    ]);
    for (let j = 0; j < 3; j++)
      tube(0x6e4824, 0.008, [
        [s * (0.069 + 0.018 * j), -0.19, 0.15],
        [s * (0.069 + 0.018 * j), -0.23, 0.196],
      ]);
  }
  finish(group);
  const wings = [-1, 1].map((s) => {
    oval(0x583e29, s * 0.35, 0, 0, 0.46, 0.063, 0.217, 0, s * 0.08);
    for (let i = 0; i < 13; i++) {
      const x = 0.165 + i * 0.056;
      oval(i % 2 ? 0x392c27 : 0x291f1a, s * x, 0, -0.13, 0.067, 0.022, 0.207, 0, -s * 0.29);
    }
    for (let i = 0; i < 7; i++)
      oval(
        0x251f20,
        s * 0.834,
        0.005,
        0.107 - i * 0.066,
        0.326 - i * 0.018,
        0.021,
        0.061,
        0,
        s * (i * 0.113 - 0.25),
      );
    return finish(group);
  });
  return { group, wings };
}
export function wildlife(scene: T.Scene) {
  const bird = eagle(scene),
    bruin = bear(scene);
  const perch = v(),
    start = v(),
    dest = v();
  return (
    game: Fishing,
    t: number,
    fish: T.Object3D,
    camera: T.PerspectiveCamera,
    photo: boolean,
    coaching: number,
  ) => {
    const { level, phase, age } = game;
    const raid = phase === 'raid',
      stolen = phase === 'stolen',
      trophy = photo || phase === 'caught';
    const isBear = level === 2;
    const y = waterHeight(level);
    const p = raid ? clamp(age / game.raidWindow) : stolen ? 1 : 0;
    const active = raid || stolen;
    const scale = active ? Math.max(0.76, (camera.position.z - fish.position.z) * 0.093) : 1;
    const animal = isBear ? bruin.group : bird.group;
    bruin.group.visible = isBear;
    bird.group.visible = !isBear && phase !== 'break' && phase !== 'toast';
    if (phase === 'break' || phase === 'toast' || game.dining) {
      bird.group.visible = bruin.group.visible = false;
      return;
    }
    animal.scale.setScalar(active ? scale : isBear ? 0.72 : 0.54);
    const a = camera.aspect;
    if (isBear) {
      bruin.legs.forEach(
        (leg, i) => (leg.rotation.x = 0.46 * Math.sin(t * 6 + (i === 1 || i === 2 ? Math.PI : 0))),
      );
      const flank = game.riseX > 0.705 ? -1 : 1;
      start.set(camera.position.x + flank * a * (camera.position.z + 5.8) * 0.29, y - 0.2, -5.8);
      dest.copy(fish.position);
      dest.y = y - 0.23;
      dest.z -= 0.48 * scale;
      animal.rotation.y = -0.53 * flank;
      animal.position.lerpVectors(start, dest, p);
      animal.position.y += 0.027 * Math.sin(t * 6);
      if (stolen) animal.position.x += age * 3 * flank;
      if (trophy) {
        animal.position.set(photo ? 1.16 : 1.12, y - 0.15, -2.45);
        animal.rotation.y = -0.65;
        animal.scale.setScalar(photo ? 0.94 : 0.68);
      }
    } else {
      bird.wings.forEach(
        (wing, i) => (wing.rotation.z = (i ? 1 : -1) * (0.19 + 0.52 * Math.sin(t * (active ? 9 : 4)))),
      );
      animal.rotation.y = active ? -0.79 : -0.74;
      animal.rotation.z = 0.1 * Math.cos(t * 2);
      start.set(
        camera.position.x + a * 2.72 * Math.cos(t * 0.61),
        2.74 + 0.27 * Math.sin(t * 1.4) + coaching * 1.75,
        -4.7,
      );
      dest.copy(fish.position);
      dest.y += scale * 0.24;
      animal.position.lerpVectors(start, dest, p);
      if (stolen) {
        animal.position.x -= age * 3.1;
        animal.position.y += age * 2.35;
      }
      if (trophy) {
        animal.position.set(photo ? 1.01 : 0.67, photo && level >= 3 ? 1.6 : 1.92, -1.47);
        animal.scale.setScalar(photo ? 0.53 : 0.36);
        animal.rotation.y = -0.58;
      }
    }
    if (stolen) {
      perch.set(0, isBear ? 0.55 : -0.29, isBear ? 0.78 : 0.14);
      fish.position.copy(animal.localToWorld(perch));
      fish.rotation.z = -0.18;
    }
  };
}
