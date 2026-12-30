import * as T from 'three';
import { clamp } from './fishing';
import { randomStream } from './river';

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
  // A small tube keeps the line visible on high-density screens where a GL line is just one pixel.
  const segments = 42;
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
  function thread(tip: T.Vector3, sag: number, loop: number, mouth?: T.Vector3) {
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
      point.y += arc * (loop * (1.05 + 0.65 * Math.cos(Math.PI * u)) - sag);
      point.x += loop * 0.24 * Math.sin(2 * Math.PI * u);
      const r = 0.0032 * (1 + u * (float.scale.x - 1));
      positions.setXYZ(4 * i, point.x + r, point.y, point.z);
      positions.setXYZ(4 * i + 1, point.x, point.y + r, point.z + r);
      positions.setXYZ(4 * i + 2, point.x - r, point.y, point.z);
      positions.setXYZ(4 * i + 3, point.x, point.y - r, point.z - r);
    }
    positions.needsUpdate = true;
  }
  return { float, thread };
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
