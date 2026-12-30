import * as T from 'three';
import { forms } from './outdoors';
import { clamp, type Fishing } from './fishing';

export const dishes = [
  ['perch', 'Lemon-butter perch'],
  ['bass', 'Cajun bass & corn'],
  ['salmon', 'Maple mustard salmon'],
  ['sturgeon', 'Sturgeon & mushrooms'],
  ['shark', 'Blue shark with lime'],
];
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const crust = [0xe49832, 0x874321, 0xe97040, 0xbf7c44, 0xd69655];

// The pan, fish and fork all have their own pivots. Rob's hands follow the
// handles, so the same rig can be photographed at the top of a bite.
export function kitchen(scene: T.Group) {
  const set = new T.Group(),
    pan = new T.Group(),
    food = new T.Group(),
    fork = new T.Group();
  scene.add(set);
  set.add(pan, fork);
  pan.add(food);
  const { box, add, oval, finish } = forms();
  const ring = (r: number, width: number, y: number, color: number) =>
    add(new T.TorusGeometry(r, width, 8, 44).rotateX(Math.PI / 2), color, 0, y, 0);
  for (let i = 0; i < 5; i++)
    box(i % 2 ? 0x79452a : 0x975c35, 0, 0.891, 0.23 + i * 0.126, 2, 0.048, 0.124);
  box(0x15453c, 0, 0.964, 0.404, 0.54, 0.095, 0.38);
  box(0x273039, 0, 1.013, 0.404, 0.56, 0.018, 0.39);
  for (const x of [-0.19, 0.19])
    add(new T.CylinderGeometry(0.026, 0.026, 0.022, 18).rotateX(Math.PI / 2), 0x181e24, x, 0.965, 0.61);
  box(0xe4b466, 0, 0.963, 0.597, 0.128, 0.042, 0.012);
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11;
    add(
      new T.ConeGeometry(0.018, 0.071, 7),
      i % 2 ? 0x4ad8ff : 0x4288f5,
      0.121 * Math.sin(a),
      1.054,
      0.404 + 0.121 * Math.cos(a),
    );
  }
  finish(set);
  add(new T.CylinderGeometry(0.198, 0.17, 0.044, 48), 0x20252b, 0, 0, 0);
  ring(0.193, 0.009, 0.023, 0x596166);
  box(0x2a3035, 0.26, 0.021, 0, 0.2, 0.023, 0.046);
  box(0x9e5123, 0.335, 0.022, 0, 0.15, 0.032, 0.052);
  ring(0.144, 0.005, 0.023, 0xe29c34);
  finish(pan);
  // Garnishes and char marks vary with the recipe.
  const plates = dishes.map((_, level) => {
    for (let j = 0; j < 2; j++) {
      const z = (j - 0.5) * 0.094;
      oval(crust[level], 0, 0.018, z, 0.125, 0.029, 0.047);
      for (let i = -2; i <= 2; i++)
        box(
          level === 2 ? 0x942d13 : 0x593016,
          i * 0.035,
          0.046 - 0.002 * i * i,
          z,
          0.006,
          0.003,
          0.063,
          0,
          0.38,
        );
    }
    const lime = level === 4;
    for (const z of [-0.064, 0.061]) {
      const x = z < 0 ? -0.129 : 0.129;
      for (const [r, y, color] of [
        [0.039, 0.042, lime ? 0x70ac21 : 0xe49b18],
        [0.034, 0.046, 0xfff4c2],
        [0.03, 0.049, lime ? 0xbad638 : 0xffda43],
      ])
        add(new T.CylinderGeometry(r, r, 0.006, 22), color, x, y, z);
      for (let i = 0; i < 3; i++) box(0xffffbc, x, 0.053, z, 0.058, 0.002, 0.002, 0, i * 1.047);
    }
    for (let j = 0; j < 27; j++) {
      const a = j * 2.4;
      const x = Math.sin(a) * 0.15,
        z = Math.cos(a) * 0.123;
      if (level === 3 && j % 3 === 0) oval(0x975632, x, 0.025, z, 0.019, 0.016, 0.019);
      else oval(level === 1 ? 0xffcb33 : j % 3 ? 0x60942e : 0xb22c13, x, 0.02, z, 0.01, 0.009, 0.009);
      if (j % 2) oval(0x38751a, x * 0.68, 0.05, z * 0.55, 0.009, 0.004, 0.005);
    }
    return finish(food);
  });
  // Fork tip is the origin. The handle runs towards Rob's right palm.
  box(0x784426, -0.192, 0, 0, 0.16, 0.023, 0.028);
  box(0xd2d8d1, -0.084, 0, 0, 0.085, 0.009, 0.012);
  box(0xd2d8d1, -0.044, 0, 0, 0.018, 0.006, 0.042);
  for (let i = -1; i <= 1; i++) box(0xe7edf0, -0.02, 0, i * 0.017, 0.05, 0.005, 0.005);
  finish(fork);
  const bite = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshStandardMaterial());
  bite.scale.set(0.03, 0.021, 0.027);
  bite.position.y = 0.01;
  fork.add(bite);
  const steam = Array.from({ length: 10 }, () => {
    const puff = new T.Mesh(
      new T.SphereGeometry(1, 8, 6),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    );
    pan.add(puff);
    return puff;
  });
  return (game: Fishing, t: number, head: T.Object3D) => {
    const cooking = game.phase === 'cook',
      age = game.age;
    plates.forEach((plate, i) => (plate.visible = i === game.level));
    const flip = clamp((age - 1.75) / 0.87);
    const toss = cooking ? Math.sin(flip * Math.PI) : 0;
    const lift = cooking ? 0 : Math.sin(Math.PI * clamp(age / 2.55)) ** 2;
    pan.position.set(0, 1.097 + toss * 0.065, 0.404);
    pan.rotation.x = 0.18 + toss * 0.19 + lift * 0.1;
    pan.rotation.z = 0.032 * Math.sin(t * 3) - toss * 0.13;
    food.position.y = 0.029 + toss * 0.216;
    food.rotation.x = cooking ? 2 * Math.PI * flip : 0;
    const mouth = head.getWorldPosition(v(0, 0, 0)).add(v(0.005, 0.026, 0.19));
    const start = pan.localToWorld(v(-0.06, 0.085, 0.027));
    if (cooking) {
      start.x += 0.077 * Math.sin(age * 3.4) - 0.16 * toss;
      start.z += 0.05 * Math.cos(age * 3.4);
      start.y += 0.014 * Math.sin(age * 6) + toss * 0.062;
    }
    fork.position.lerpVectors(start, mouth, lift);
    fork.rotation.set(0, 0.39, 0.17 * lift - 0.71 * (1 - lift));
    bite.visible = !cooking && age < 1.4;
    bite.material.color.setHex(crust[game.level]);
    steam.forEach((puff, i) => {
      const u = (i / 10 + t * 0.74) % 1;
      puff.position.set(
        0.11 * Math.sin(i * 7) + 0.035 * Math.sin(t * 3 + i) * u,
        0.08 + 0.29 * u,
        0.084 * Math.cos(i * 3),
      );
      puff.scale.setScalar(0.018 + 0.047 * u);
      puff.material.opacity = (1 - u) * 0.095;
    });
    return { fork, pan };
  };
}
