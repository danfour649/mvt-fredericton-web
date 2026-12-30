import * as T from 'three';
import { clamp, type Fishing } from './fishing';

const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const world = (obj: T.Object3D) => obj.getWorldPosition(v());

function aim(bone: T.Object3D, child: T.Object3D, target: T.Vector3) {
  const start = world(bone);
  const delta = new T.Quaternion().setFromUnitVectors(
    world(child).sub(start).normalize(),
    target.clone().sub(start).normalize(),
  );
  const q = bone.getWorldQuaternion(new T.Quaternion());
  bone.quaternion.copy(
    bone.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(delta).multiply(q),
  );
}

// Two-link IK. Keep the elbow below and outside the line of the wrist.
function arm(rob: T.Object3D, side: 'r' | 'l') {
  const joint = (name: string) => rob.getObjectByName(name + '_' + side)!;
  const upper = joint('upperarm'),
    fore = joint('lowerarm'),
    hand = joint('hand');
  const a = world(upper).distanceTo(world(fore)),
    b = world(fore).distanceTo(world(hand));
  const rest = [upper, fore, hand].map((bone) => bone.quaternion.clone());
  const sign = side === 'r' ? -1 : 1;
  for (const name of ['index', 'middle', 'ring', 'pinky']) {
    for (const segment of [1, 2, 3]) joint(name + '_0' + segment).rotateX(segment === 1 ? 0.68 : 0.78);
  }
  return (palm: T.Vector3, direction: T.Vector3, show: number) => {
    upper.quaternion.copy(rest[0]);
    fore.quaternion.copy(rest[1]);
    hand.quaternion.copy(rest[2]);
    const start = world(upper);
    const wrist = palm.clone().addScaledVector(direction, -0.086);
    const axis = wrist.clone().sub(start);
    const dist = clamp(axis.length(), 0.06, a + b - 0.001);
    axis.normalize();
    const reach = (a * a - b * b + dist * dist) / (2 * dist);
    const pole = v(sign * 0.8, -1, -0.45).transformDirection(rob.matrixWorld);
    pole.addScaledVector(axis, -axis.dot(pole)).normalize();
    const elbow = start
      .clone()
      .addScaledVector(axis, reach)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - reach * reach)));
    aim(upper, fore, elbow);
    aim(fore, hand, wrist);
    aim(hand, joint('middle_01'), palm);
    // The UE rig's hand Y follows the fingers. Roll the palm under
    // the belly so the fingers close upwards, regardless of elbow roll.
    const inward = v(-1, 0, 0)
      .lerp(v(0, sign, 0), show)
      .transformDirection(rob.matrixWorld);
    const across = inward.clone().cross(direction).normalize();
    const up = direction.clone().cross(across).normalize();
    const basis = new T.Matrix4().makeBasis(up, direction, across);
    const q = fore
      .getWorldQuaternion(new T.Quaternion())
      .invert()
      .multiply(new T.Quaternion().setFromRotationMatrix(basis));
    hand.quaternion.slerp(q, 0.72 + 0.28 * show);
  };
}

export function angler(scene: T.Scene, rob: T.Group) {
  const right = arm(rob, 'r'),
    left = arm(rob, 'l');
  const spine = rob.getObjectByName('spine_01')!,
    head = rob.getObjectByName('Head')!;
  head.scale.multiplyScalar(1.085);
  const rest = spine.quaternion.clone(),
    face = head.quaternion.clone();
  rob.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.frustumCulled = false;
  });
  scene.add(rob);
  const handle = new T.Group(),
    spool = new T.Group();
  scene.add(handle);
  function piece(parent: T.Object3D, geo: T.BufferGeometry, c: number, y: number, z = 0) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: c, roughness: 0.62 }));
    m.position.set(0, y, z);
    parent.add(m);
    return m;
  }
  piece(handle, new T.CylinderGeometry(0.022, 0.018, 0.41, 12), 0xd7944b, -0.085);
  for (const y of [0.115, -0.1, -0.285])
    piece(handle, new T.CylinderGeometry(0.024, 0.024, 0.024, 12), 0x29232a, y);
  handle.add(spool);
  spool.position.set(0, -0.165, 0.062);
  piece(spool, new T.CylinderGeometry(0.071, 0.071, 0.063, 20).rotateZ(Math.PI / 2), 0x1c2632, 0);
  for (const x of [-0.035, 0.035])
    piece(spool, new T.TorusGeometry(0.056, 0.007, 6, 22).rotateY(Math.PI / 2), 0xee9c37, 0).position.x =
      x;
  piece(
    spool,
    new T.CylinderGeometry(0.01, 0.01, 0.07).rotateZ(Math.PI / 2),
    0x673d27,
    0.037,
  ).position.x = 0.065;
  const shaft = new T.Group();
  handle.add(shaft);
  const sticks = Array.from({ length: 12 }, (_, i) => {
    const r = 0.013 - i * 0.0008;
    const segment = piece(shaft, new T.CylinderGeometry(r - 0.0008, r, 0.204, 7), 0x221e25, 0);
    piece(segment, new T.CylinderGeometry(r + 0.001, r + 0.001, 0.028, 7), 0xe59729, 0.075);
    return segment;
  });
  const tip = v();
  return (game: Fishing, t: number, aspect: number, show: number, size: number, intro: number) => {
    const { phase, age } = game;
    const wind =
      phase === 'aim'
        ? 0.43 * clamp(age / 0.24) + 0.57 * game.power
        : phase === 'cast'
          ? (0.43 + 0.57 * game.power) * (1 - clamp(age / 0.37) ** 2) ** 2
          : 0;
    const cast = phase === 'cast' ? Math.sin(clamp((age - 0.12) / 0.58) * Math.PI) : 0;
    const fighting = phase === 'fight';
    const load = fighting ? game.tension : 0;
    const up =
      phase === 'land'
        ? clamp(age / 0.7)
        : phase === 'caught'
          ? 1
          : phase === 'release'
            ? 1 - clamp(age / 0.6)
            : 0;
    const breath = Math.sin(t * 1.85) * 0.012;
    const portrait = clamp((1.1 - aspect) / 0.62);
    rob.rotation.y =
      (2.13 + portrait * 0.49 + 0.16 * cast - 0.24 * wind) * (1 - show) * (1 - intro) - intro * 0.17;
    handle.visible = show < 0.09;
    spine.quaternion
      .copy(rest)
      .multiply(
        new T.Quaternion().setFromEuler(
          new T.Euler(0.055 + breath - 0.15 * wind + 0.15 * cast - 0.11 * load, 0.08 * wind, 0),
        ),
      );
    head.quaternion.copy(face);
    head.rotateY(
      0.14 * (1 - show) + 0.06 * Math.sin(t * 0.68) + intro * (0.078 - 0.18 * Math.cos(t * 3.1)),
    );
    head.rotateX(0.09 + breath + intro * (0.13 * Math.sin(t * 5.7) - 0.09));
    rob.updateMatrixWorld(true);
    const pitch =
      0.49 +
      0.1 * portrait +
      intro * 0.44 +
      breath +
      wind * 1.35 -
      0.42 * cast +
      load * 0.65 +
      up * 0.52;
    const palm = rob.localToWorld(
      v(
        -0.06 - intro * 0.16,
        1.22 + wind * 0.46 + load * 0.19 + breath + up * 0.13,
        0.411 - 0.38 * wind + 0.037 * cast,
      ),
    );
    handle.position.copy(palm);
    handle.quaternion
      .copy(rob.quaternion)
      .multiply(new T.Quaternion().setFromAxisAngle(v(1), Math.PI / 2 - pitch));
    spool.rotation.x = game.turn;
    handle.updateMatrixWorld(true);
    const catchCenter = rob.localToWorld(v(0, 1.12 + breath, 0.37));
    const support = (x: number, y: number) =>
      rob.localToWorld(v(x * size, 1.12 + breath + y, x < 0 ? 0.447 : 0.422));
    right(
      palm.clone().lerp(support(-0.164, -0.018), show),
      v(0.15, 0.18 + 0.04 * show, 1).transformDirection(rob.matrixWorld),
      show,
    );
    left(
      spool.localToWorld(v(0.089, 0.037, 0)).lerp(support(0.215, 0.028), show),
      v(-0.24, 0.12 + 0.1 * show, 1).transformDirection(rob.matrixWorld),
      show,
    );
    tip.set(0, 0.115, 0);
    for (let i = 0; i < sticks.length; i++) {
      const whip =
        phase === 'cast' ? Math.sin((age - 0.26) * 19) * Math.exp(-Math.abs(age - 0.27) * 5) * 0.88 : 0;
      const angle = (0.065 + 1.21 * load + whip + 0.12 * Math.sin(t * 9) * load) * (i / 11) ** 1.65;
      const d = v(0, Math.cos(angle), Math.sin(angle));
      sticks[i].rotation.x = angle;
      sticks[i].position.copy(tip).addScaledVector(d, 0.1);
      tip.addScaledVector(d, 0.2);
    }
    return { tip: handle.localToWorld(tip), catchCenter };
  };
}
