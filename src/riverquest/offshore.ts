import * as T from 'three';
import { clamp, type Fishing } from './fishing';
import { forms } from './outdoors';

function orca(parent: T.Scene) {
  const group = new T.Group();
  parent.add(group);
  const { oval, add, finish } = forms();
  const black = 0x101724,
    white = 0xfffbed;
  // Successive transverse sections from tail stock to rounded melon.
  const sections = [
    [-2.34, 0, 0.095, 0.12],
    [-2, 0.02, 0.16, 0.2],
    [-1.4, 0, 0.27, 0.34],
    [-0.82, 0, 0.4, 0.47],
    [-0.3, 0, 0.47, 0.52],
    [0.17, 0, 0.49, 0.5],
    [0.5, 0.025, 0.45, 0.445],
    [0.77, 0.09, 0.39, 0.318],
    [1, 0.084, 0.3, 0.222],
    [1.17, 0.055, 0.175, 0.134],
    [1.23, 0.048, 0.012, 0.024],
  ];
  const verts: number[] = [],
    indices: number[] = [];
  const steps = 24;
  sections.forEach(([z, y, w, h], j) => {
    for (let i = 0; i < steps; i++) {
      const a = (i * 2 * Math.PI) / steps;
      verts.push(w * Math.sin(a), y + h * Math.cos(a), z);
      const k = j * steps + i,
        n = j * steps + ((i + 1) % steps);
      if (j) indices.push(k - steps, k, n, n, n - steps, k - steps);
    }
  });
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  skin.setIndex(indices);
  skin.computeVertexNormals();
  add(skin, black, 0, 0, 0);
  oval(white, 0, -0.326, -0.05, 0.384, 0.205, 0.97);
  oval(0x8995a1, 0, 0.356, -0.87, 0.27, 0.103, 0.36);
  const dorsal = new T.Shape();
  dorsal.moveTo(0.3, 0);
  dorsal.bezierCurveTo(-0.08, 0.3, -0.23, 1.04, -0.58, 1.13);
  dorsal.bezierCurveTo(-0.43, 0.65, -0.58, 0.24, -0.75, 0);
  add(
    new T.ExtrudeGeometry(dorsal, {
      depth: 0.068,
      bevelThickness: 0.025,
      bevelSize: 0.022,
      bevelSegments: 2,
    }),
    black,
    0.034,
    0.374,
    -0.27,
    0,
    -Math.PI / 2,
  );
  for (const s of [-1, 1]) {
    oval(white, s * 0.437, 0.131, 0.325, 0.061, 0.108, 0.225, 0, -s * 0.25, 0.24);
    oval(black, s * 0.4, -0.013, 0.625, 0.026, 0.034, 0.036);
    oval(white, s * 0.421, -0.003, 0.636, 0.009, 0.009, 0.011);
    oval(black, s * 0.593, -0.305, 0.084, 0.21, 0.083, 0.55, s * -0.41, s * -0.9);
    oval(white, s * 0.27, -0.219, -0.88, 0.119, 0.121, 0.38, 0, s * 0.16, 0.38);
  }
  finish(group);
  const tail = new T.Group(),
    jaw = new T.Group();
  group.add(tail, jaw);
  tail.position.z = -2.3;
  for (const s of [-1, 1]) oval(black, s * 0.384, 0, -0.12, 0.476, 0.063, 0.232, 0, s * 0.39);
  finish(tail);
  jaw.position.set(0, -0.187, 0.496);
  oval(white, 0, -0.082, 0.274, 0.325, 0.134, 0.441);
  oval(0x582633, 0, -0.006, 0.303, 0.284, 0.074, 0.366);
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const a = i * 0.207;
      add(
        new T.ConeGeometry(0.027, 0.077, 6),
        white,
        s * 0.263 * Math.cos(a),
        0.07,
        0.305 + 0.34 * Math.sin(a),
      );
    }
  finish(jaw);
  return { group, tail, jaw };
}

function puffin(parent: T.Scene) {
  const group = new T.Group();
  parent.add(group);
  const { oval, finish, add } = forms();
  const black = 0x16202c,
    white = 0xfff7df;
  oval(black, 0, 0, 0, 0.137, 0.142, 0.316);
  oval(white, 0, -0.053, 0.032, 0.13, 0.122, 0.251);
  oval(black, 0, 0.069, 0.227, 0.143, 0.16, 0.154);
  oval(black, 0, 0.007, -0.286, 0.112, 0.037, 0.125);
  for (const s of [-1, 1]) {
    oval(white, s * 0.083, 0.073, 0.257, 0.069, 0.11, 0.124);
    oval(0xe66226, s * 0.148, 0.095, 0.276, 0.01, 0.035, 0.03);
    oval(black, s * 0.154, 0.096, 0.277, 0.013, 0.021, 0.021);
    oval(0xff7c0b, s * 0.074, -0.07, -0.28, 0.05, 0.019, 0.1);
  }
  oval(0x465165, 0, 0.041, 0.347, 0.069, 0.102, 0.068);
  oval(0xffbe31, 0, 0.034, 0.389, 0.06, 0.093, 0.051);
  add(
    new T.ConeGeometry(0.084, 0.152, 12).scale(0.6, 1, 1).rotateX(Math.PI / 2),
    0xff5319,
    0,
    0.013,
    0.474,
    0,
    0,
    0.26,
  );
  finish(group);
  const wings = [-1, 1].map((s) => {
    oval(black, s * 0.178, 0, 0, 0.219, 0.041, 0.122);
    oval(black, s * 0.407, 0.016, -0.063, 0.164, 0.031, 0.074, 0, s * 0.44);
    const wing = finish(group);
    wing.position.set(s * 0.073, 0.065, 0.04);
    return wing;
  });
  return { group, wings };
}

export function offshore(scene: T.Scene) {
  const whale = orca(scene),
    bird = puffin(scene);
  const bite = new T.Vector3(),
    target = new T.Vector3();
  let approach = 0;
  return (
    game: Fishing,
    t: number,
    fish: T.Object3D,
    camera: T.PerspectiveCamera,
    photo: boolean,
    water: number,
    reduced: boolean,
  ) => {
    const { phase, age } = game;
    const stolen = phase === 'stolen';
    const retreat = phase === 'fight' && game.defended && age < 0.8;
    const attack = phase === 'raid' || stolen || retreat;
    const sea = game.level === 4 && !game.dining;
    const souvenir = photo || phase === 'caught';
    const fly = (t % 14) / 5.6;
    bird.group.visible = sea && !attack && (souvenir || (!reduced && fly < 1));
    if (bird.group.visible) {
      const a = camera.aspect;
      bird.group.position.set(
        camera.position.x + (fly - 0.5) * a * 8,
        2.57 + 0.19 * Math.sin(t * 2),
        -4.3,
      );
      bird.group.rotation.set(0.08, 1.26, 0.15 * Math.sin(t * 4));
      bird.group.scale.setScalar(0.86);
      if (souvenir) {
        bird.group.position.set(photo ? 1.12 : Math.min(0.83, a * 1.67), photo ? 1.6 : 1.91, -1.38);
        bird.group.rotation.set(-0.12, -1.1, 0.09);
        bird.group.scale.setScalar(photo ? 0.94 : 0.67);
      }
      bird.wings.forEach(
        (wing, i) =>
          (wing.rotation.z =
            (i ? 1 : -1) * (0.29 + (photo || reduced ? 0.22 : 0.74 * Math.sin(t * 23)))),
      );
    }
    const body = whale.group;
    body.visible = sea && attack;
    if (!body.visible) return;

    // The offshore rise is on the right. Surface from the left, then
    // turn towards the camera so the grab stays visible on a phone.
    // The mouth is the pivot, so the stolen fish stays inside the jaws.
    if (phase === 'raid') approach = clamp(age / game.raidWindow);
    const progress = stolen ? T.MathUtils.lerp(approach, 1, clamp(age / 0.16)) : approach;
    const dive = stolen ? clamp(age / 1.24) : retreat ? clamp(age / 0.8) : 0;
    const surge = stolen ? Math.sin(Math.PI * dive) : 0;
    const depth = camera.position.z - fish.position.z;
    const x = camera.position.x - 0.21 * camera.aspect * depth;
    const length = Math.max(0.8, depth * 0.089);
    body.scale.setScalar(length);
    body.rotation.set(
      0.18 - 0.32 * progress + 0.78 * dive * dive,
      1.05 + 0.23 * progress - 1.68 * dive,
      0,
      'YXZ',
    );
    whale.tail.rotation.x = 0.42 * Math.sin(t * 7);
    whale.jaw.rotation.x =
      0.05 + 0.54 * clamp((progress - 0.45) * 2) * (1 - clamp(dive * 6)) + 0.16 * surge;
    target.set(
      T.MathUtils.lerp(x, fish.position.x, progress * (1 - 0.56 * dive)),
      water + length * (-0.39 + 0.58 * progress + 0.73 * surge - 2.85 * dive ** 3),
      fish.position.z - 2.6 * length * (1 - progress) + length * dive * 1.45,
    );
    bite
      .set(-0.09 * surge, -0.118 - 0.08 * surge, 1.036 + 0.11 * surge)
      .multiplyScalar(length)
      .applyQuaternion(body.quaternion);
    body.position.copy(target).sub(bite);
    if (stolen) {
      fish.position.lerp(target, clamp(age / 0.16));
      fish.rotation.set(0.1, 1.68 + dive, -0.25 + surge * 0.35);
    }
  };
}
