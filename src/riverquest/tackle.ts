import * as T from 'three';
import { clamp } from './fishing';
import { forms } from './outdoors';
import { randomStream } from './river';

function lures(parent: T.Group) {
  const { tube, oval, finish, add } = forms();
  const gold = 0xf3b640,
    red = 0xfe4116,
    silver = 0xbcd5d8,
    black = 0x151928;
  function hook(x: number, y: number, r: number) {
    tube(silver, 0.004, [
      [x, y, 0],
      [x, y - 1.7 * r, 0],
      [x + r, y - 2 * r, 0],
      [x + 1.4 * r, y - r, 0],
    ]);
  }
  // Chartreuse diving plug with a clear bill and two trebles.
  oval(0xbabe29, 0.045, 0.011, 0, 0.133, 0.059, 0.04, -0.12);
  oval(0xffdb4a, 0.039, -0.008, 0, 0.121, 0.041, 0.041, -0.12);
  oval(red, -0.043, 0.007, 0, 0.05, 0.048, 0.04);
  oval(silver, -0.098, -0.044, 0, 0.058, 0.009, 0.038, 0.29);
  for (const s of [-1, 1]) oval(black, -0.048, 0.021, s * 0.038, 0.015, 0.015, 0.005);
  hook(0.01, -0.04, 0.032);
  hook(0.137, -0.02, 0.029);
  const bass = finish(parent);
  // Black Dose salmon fly, tinsel rib, scarlet tag and swept wing.
  tube(silver, 0.006, [
    [-0.08, 0, 0],
    [0.068, 0, 0],
    [0.092, -0.04, 0],
    [0.06, -0.066, 0],
    [0.019, -0.046, 0],
  ]);
  oval(black, -0.006, 0, 0, 0.076, 0.018, 0.019);
  for (let i = 0; i < 6; i++)
    add(new T.TorusGeometry(0.019, 0.003, 5, 14).rotateY(Math.PI / 2), gold, -0.05 + i * 0.018, 0, 0);
  oval(red, -0.079, 0, 0, 0.021, 0.021, 0.021);
  for (let i = 0; i < 14; i++) {
    oval(
      i % 3 === 0 ? 0xf4d988 : i % 2 ? black : 0x14816c,
      0.042,
      0.044,
      0.004 * (i - 7),
      0.12,
      0.007,
      0.006,
      0.136 + i * 0.034,
    );
    oval(i % 2 ? red : gold, 0.105, 0.014, 0, 0.048, 0.004, 0.004, 0.04 * i);
  }
  const salmon = finish(parent);
  // Pyramid sinker, bead and a cluster of salmon roe.
  add(new T.CylinderGeometry(0.01, 0.049, 0.098, 6), 0x737986, 0, -0.018, 0);
  tube(silver, 0.003, [
    [0, 0.082, 0],
    [0.063, 0.02, 0],
    [0.102, -0.072, 0],
  ]);
  hook(0.102, -0.055, 0.042);
  for (let i = 0; i < 13; i++)
    oval(
      i % 2 ? red : 0xff7919,
      0.111 + 0.032 * Math.sin(i * 2),
      -0.096 + 0.032 * Math.cos(i * 2),
      0.024 * Math.cos(i * 5),
      0.018,
      0.018,
      0.018,
    );
  const bottom = finish(parent);
  // Stainless leader, red skirt, oily baitfish and circle hook.
  tube(silver, 0.005, [
    [0, 0.09, 0],
    [0, -0.02, 0],
    [0.161, -0.04, 0],
  ]);
  oval(0x236486, 0.059, -0.027, 0, 0.152, 0.064, 0.045, -0.12);
  oval(silver, 0.055, -0.048, 0.002, 0.144, 0.045, 0.045, -0.1);
  for (const s of [-1, 1]) {
    oval(black, -0.058, -0.017, s * 0.032, 0.012, 0.012, 0.009);
    oval(0x19465c, 0.223, -0.05 + s * 0.028, 0, 0.064, 0.022, 0.012, s * 0.66);
  }
  for (let i = 0; i < 8; i++)
    tube(red, 0.005, [
      [0, 0.046, 0],
      [0.063, 0.014, (i - 4) * 0.012],
      [0.136, 0.028 * Math.sin(i), 0.05 * Math.cos(i)],
    ]);
  hook(0.013, -0.053, 0.05);
  const shark = finish(parent);
  tube(silver, 0.002, [
    [0, -0.116, 0],
    [0, -0.16, 0],
    [0, -0.204, 0],
  ]);
  hook(0, -0.186, 0.025);
  tube(0xc25746, 0.009, [
    [-0.027, -0.195, 0],
    [0.01, -0.192, 0.008],
    [0.023, -0.226, 0],
    [0.053, -0.224, 0],
    [0.075, -0.262, 0.009],
  ]);
  return [finish(parent), bass, salmon, bottom, shark];
}
export function tackle(scene: T.Scene) {
  const float = new T.Group();
  const red = 0xff3516,
    ink = 0x182337,
    brass = 0xffbc3d,
    ivory = 0xfff9e3;
  function band(color: number, ...profile: number[][]) {
    const shape = new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      24,
    );
    const mat = new T.MeshStandardMaterial({
      color,
      roughness: 0.23,
      metalness: color === brass ? 0.34 : 0.04,
      emissive: color,
      emissiveIntensity: color === red ? 0.53 : 0.12,
    });
    float.add(new T.Mesh(shape, mat));
  }
  band(
    ink,
    [0.003, -0.119],
    [0.015, -0.116],
    [0.018, -0.069],
    [0.042, -0.046],
    [0.058, -0.021],
    [0.059, -0.009],
  );
  band(brass, [0.059, -0.009], [0.061, -0.004], [0.061, 0.003]);
  band(ivory, [0.061, 0.003], [0.061, 0.022], [0.058, 0.032]);
  band(red, [0.058, 0.032], [0.051, 0.047], [0.033, 0.064], [0.012, 0.072], [0.012, 0.084]);
  band(ink, [0.012, 0.084], [0.011, 0.124]);
  band(ivory, [0.011, 0.124], [0.011, 0.147]);
  band(red, [0.011, 0.147], [0.016, 0.151], [0.016, 0.19], [0.009, 0.197], [0, 0.199]);
  const eye = new T.Mesh(
    new T.TorusGeometry(0.012, 0.003, 6, 16),
    new T.MeshStandardMaterial({ color: brass }),
  );
  eye.position.y = 0.208;
  float.add(eye);
  scene.add(float);
  const bobber = new T.Group();
  bobber.add(...float.children.filter((c) => c !== eye));
  float.add(bobber);
  const rigs = lures(float);
  let level = 0;
  function setRig(i: number) {
    level = i;
    bobber.visible = i === 0;
    rigs.forEach((m, k) => (m.visible = k === i));
    eye.position.set([0, -0.088, -0.096, 0, 0][i], [0.208, 0.018, 0, 0.083, 0.089][i], 0);
    eye.scale.setScalar(i === 2 ? 0.47 : 1);
    line.material.color.set(i === 2 ? 0xffdf76 : 0xfffbe2);
  }
  // A small tube keeps the line visible on high-density screens where a GL line is just one pixel.
  const segments = 68;
  const geo = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(new Float32Array((segments + 1) * 4 * 3), 3);
  const indices = [];
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < 4; j++) {
      const a = i * 4 + j,
        b = i * 4 + ((j + 1) % 4);
      indices.push(a, b, b + 4, a, b + 4, a + 4);
    }
  geo.setIndex(indices);
  geo.setAttribute('position', positions);
  const line = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ color: 0xfffbe2, transparent: true, opacity: 0.81, side: T.DoubleSide }),
  );
  line.frustumCulled = false;
  scene.add(line);
  const point = new T.Vector3(),
    end = new T.Vector3();
  const leader = new T.Mesh(
    new T.CylinderGeometry(0.004, 0.004, 1, 6).rotateX(Math.PI / 2),
    line.material,
  );
  scene.add(leader);
  function thread(tip: T.Vector3, sag: number, flight: number, mouth?: T.Vector3) {
    leader.visible = !!mouth && float.visible;
    if (mouth) {
      float.localToWorld(point.set(0, -0.11, 0));
      leader.position.lerpVectors(point, mouth, 0.5);
      leader.scale.set(float.scale.x, float.scale.x, point.distanceTo(mouth));
      leader.lookAt(mouth);
    }
    line.visible = float.visible;
    if (!line.visible) return;
    eye.getWorldPosition(end);
    for (let i = 0; i <= segments; i++) {
      const u = i / segments,
        arc = Math.sin(Math.PI * u);
      point.lerpVectors(tip, end, u);
      // The nose of the loop rolls down the line as the leader straightens.
      const bell = Math.sin(flight * Math.PI);
      const roll = (u - flight) * 6;
      const wave = bell * arc * (level === 2 ? 1.44 : 0.68);
      point.y += wave * Math.cos(roll) - sag * arc;
      point.z -= wave * 0.88 * Math.sin(roll);
      point.x += wave * 0.25 * Math.cos(roll);
      const r = (level === 2 ? 0.005 : level === 4 ? 0.0048 : 0.0032) * (1 + u * (float.scale.x - 1));
      positions.setXYZ(4 * i, point.x + r, point.y, point.z);
      positions.setXYZ(4 * i + 1, point.x, point.y + r, point.z + r);
      positions.setXYZ(4 * i + 2, point.x - r, point.y, point.z);
      positions.setXYZ(4 * i + 3, point.x, point.y - r, point.z - r);
    }
    positions.needsUpdate = true;
  }
  return { float, thread, setRig };
}

export function wake(scene: T.Scene) {
  const rand = randomStream();
  const group = new T.Group();
  scene.add(group);
  const rings = Array.from({ length: 4 }, (_, i) => {
    const shape = new T.RingGeometry(0.945, 1, 84).rotateX(-Math.PI / 2);
    const attr = shape.attributes.position;
    for (let k = 0; k < attr.count; k++) {
      const a = Math.atan2(attr.getZ(k), attr.getX(k));
      const r = 1 + 0.04 * Math.sin(a * 7 + i) + 0.017 * Math.cos(a * 19) + rand() * 0.019;
      attr.setXYZ(k, r * attr.getX(k), rand() * 0.008, r * attr.getZ(k));
    }
    const ring = new T.Mesh(
      shape,
      new T.MeshBasicMaterial({
        color: 0xe4fdff,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    group.add(ring);
    return ring;
  });
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshStandardMaterial({ color: 0xb8eeff, roughness: 0.16, emissive: 0x658b9d }),
    54,
  );
  drops.frustumCulled = false;
  group.add(drops);
  const seeds = Array.from({ length: drops.count }, () => ({
    angle: rand() * 6.28,
    height: 0.095 + rand() ** 2 * 0.46,
    radius: 0.09 + rand() * 0.5,
    lag: rand(),
  }));
  const droplet = new T.Object3D();
  return (surface: T.Vector3, scale: number, age: number, burst: number, continuous: boolean) => {
    group.visible = age >= 0;
    if (!group.visible) return;
    group.position.copy(surface);
    group.scale.setScalar(scale);
    rings.forEach((ring, i) => {
      const p = (age * (continuous ? 1.35 : 0.64) + i / 4) % 1;
      ring.scale.setScalar(0.09 + p * (continuous ? 0.97 : 0.67));
      ring.material.opacity = clamp((1 - p) * 1.4) * (0.68 + 0.32 * burst);
      ring.rotation.y = p * (i % 2 ? 1 : -1);
    });
    drops.visible = burst > 0;
    if (!drops.visible) return;
    seeds.forEach(({ angle, height, radius, lag }, i) => {
      const p = continuous ? (age * 2.35 + lag) % 1 : clamp(age * 1.95 - lag * 0.18);
      const size = burst * (0.005 + 0.01 * lag) * Math.sin(p * Math.PI);
      const r = 0.053 + p * radius;
      droplet.position.set(Math.sin(angle) * r, 4 * p * (1 - p) * height * burst, Math.cos(angle) * r);
      droplet.scale.set(size, size * (1.1 + Math.abs(p - 0.5) * 4), size);
      droplet.rotation.set(0, angle, 1.9 * p - 0.8, 'YXZ');
      droplet.updateMatrix();
      drops.setMatrixAt(i, droplet.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
  };
}
