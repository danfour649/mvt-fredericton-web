import * as T from 'three';
import type { Motion } from './motion';
import { kitchen } from './kitchen';
import { breakMotion, intermission } from './break';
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

// The model's local Y points along an open hand. The palm normal is
// mirrored across the rig, so define each grip using a contact normal and
// finger direction, then solve the arm back from the wrist.
type Hold = 'fish' | 'can' | 'pack' | 'pinch' | 'loose' | 'point' | 'rod';
type Grip = { hold: Hold; normal: T.Vector3; blend: number };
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
  const fingers = ['index', 'middle', 'ring', 'pinky'].map((name) =>
    [1, 2, 3].map((i) => {
      const bone = joint(name + '_0' + i);
      return { bone, base: bone.quaternion.clone() };
    }),
  );
  const thumb = joint('thumb_01'),
    neutral = thumb.quaternion.clone();
  const thumbAxis = joint('thumb_02').position.clone().normalize().applyQuaternion(neutral);
  const curls = {
    fish: [0.57, 0.42, 0.31],
    can: [0.89, 0.61, 0.55],
    pack: [1.27, 0.27, 0.18],
    pinch: [0.2, 0.25, 0.15],
    rod: [1.16, 0.86, 0.72],
    point: [0.07, 0.04, 0.06],
    loose: [0.31, 0.35, 0.18],
  };
  let lastHold: Hold | undefined,
    lastBlend = -1;
  function curl({ hold, blend }: Grip) {
    if (lastHold === hold && lastBlend === blend) return;
    lastHold = hold;
    lastBlend = blend;
    fingers.forEach((chain, f) =>
      chain.forEach(({ bone, base }, i) => {
        const rod = i === 0 ? 0.68 : 0.78;
        const bend =
          (hold === 'point' && f > 0) || (hold === 'pinch' && f >= 2)
            ? 0.92
            : curls[hold][i] + (hold === 'pinch' ? 0 : f * 0.029);
        bone.quaternion
          .copy(base)
          .multiply(new T.Quaternion().setFromAxisAngle(v(1), rod + (bend - rod) * blend));
      }),
    );
    // Keep thumbs behind the fish and containers, opposite the fingers.
    const thumbDirection =
      hold === 'pinch' || hold === 'loose' || hold === 'point'
        ? v(sign * 0.76, 0.52, -0.2)
        : v(sign * 0.85, hold === 'fish' ? 0.12 : 0.04, 0.39);
    thumb.quaternion
      .copy(neutral)
      .slerp(
        new T.Quaternion().setFromUnitVectors(thumbAxis, thumbDirection.normalize()).multiply(neutral),
        blend,
      );
  }
  return (palm: T.Vector3, direction: T.Vector3, grip: Grip) => {
    const { blend, normal } = grip;
    curl(grip);
    direction.normalize();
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
    const inward = v(-1, 0, 0)
      .transformDirection(rob.matrixWorld)
      .lerp(normal.clone().multiplyScalar(sign), blend);
    const across = inward.clone().cross(direction).normalize();
    const up = direction.clone().cross(across).normalize();
    const basis = new T.Matrix4().makeBasis(up, direction, across);
    const q = fore
      .getWorldQuaternion(new T.Quaternion())
      .invert()
      .multiply(new T.Quaternion().setFromRotationMatrix(basis));
    hand.quaternion.slerp(q, 0.72 + 0.28 * blend);
  };
}

export function angler(scene: T.Object3D, rob: T.Group) {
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
  const takeBreak = intermission(scene);
  const stove = new T.Group();
  scene.add(stove);
  let cook: ReturnType<typeof kitchen> | undefined;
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
  piece(spool, new T.BoxGeometry(0.014, 0.064, 0.014), 0xe0a34a, 0.032).position.x = 0.05;
  piece(
    spool,
    new T.CylinderGeometry(0.01, 0.01, 0.07).rotateZ(Math.PI / 2),
    0x673d27,
    0.064,
  ).position.x = 0.065;
  const shaft = new T.Group();
  handle.add(shaft);
  const sticks = Array.from({ length: 12 }, (_, i) => {
    const r = 0.013 - i * 0.0008;
    const segment = piece(shaft, new T.CylinderGeometry(r - 0.0008, r, 0.204, 7), 0x221e25, 0);
    piece(segment, new T.CylinderGeometry(r + 0.001, r + 0.001, 0.028, 7), 0xe59729, 0.075);
    return segment;
  });
  // Short, padded offshore fighting butt. Its end sits just behind the
  // reel and braces in front of Rob's belt instead of crossing his torso.
  const butt = piece(handle, new T.CylinderGeometry(0.036, 0.041, 0.105, 16), 0x112638, -0.253);
  const gear = new T.Group();
  handle.add(gear);
  for (const y of [-0.28, -0.215, 0.15, 0.31])
    piece(gear, new T.CylinderGeometry(0.043, 0.043, 0.035, 16), 0xe89520, y);
  piece(gear, new T.CylinderGeometry(0.038, 0.038, 0.24, 16), 0x163444, 0.242);
  for (let i = 0; i < sticks.length; i += 3) {
    const guide = piece(
      sticks[i],
      new T.TorusGeometry(0.023, 0.004, 6, 14).rotateX(1.57),
      0xb9bdc3,
      0.064,
      0.027,
    );
    guide.scale.setScalar(1 - i * 0.047);
  }
  const foot = rob.getObjectByName('foot_r')!;
  const hips = rob.getObjectByName('pelvis')!;
  const stance = hips.quaternion.clone();
  const planted = world(foot);
  const legs = ['l', 'r'].flatMap((side) =>
    ['thigh', 'calf', 'foot'].map((name, i) => {
      const bone = rob.getObjectByName(name + '_' + side)!;
      return { bone, base: bone.quaternion.clone(), ratio: [-1, 1.94, -0.94][i] };
    }),
  );
  const watch = new T.Group();
  rob.getObjectByName('hand_l')!.add(watch);
  piece(watch, new T.CylinderGeometry(0.049, 0.049, 0.039, 20), 0x231b18, -0.013);
  const dial = new T.Group();
  dial.position.set(-0.05, -0.013, 0);
  dial.rotation.z = Math.PI / 2;
  watch.add(dial);
  piece(dial, new T.CylinderGeometry(0.035, 0.033, 0.014, 20), 0xe4ad51, 0);
  piece(dial, new T.CylinderGeometry(0.028, 0.028, 0.004, 20), 0x142736, 0.009);
  piece(dial, new T.BoxGeometry(0.004, 0.003, 0.022), 0xffffd1, 0.012, 0.008);
  piece(dial, new T.BoxGeometry(0.014, 0.003, 0.004), 0xffffd1, 0.012).position.x = 0.006;
  const tip = v();
  return (
    game: Fishing,
    t: number,
    aspect: number,
    show: number,
    size: number,
    intro: number,
    move: Motion,
  ) => {
    const { coaching, look, point, tap, sway, bounce, heave, tilt } = move;
    watch.visible = coaching > 0.05;
    const { phase, age, level } = game;
    stove.visible = game.dining;
    const resting = game.dining || phase === 'break' || phase === 'toast';
    const heavy = level === 4,
      fly = level === 2;
    const swing = (age * 0.35) / game.releaseTime;
    const rodLength = [0.92, 1, 1.16, 1.04, 1.21][level];
    const diameter = [0.87, 1, 0.84, 1.25, 2.27][level];
    spool.scale.setScalar([0.83, 0.93, 1.08, 1.13, 1.53][level]);
    butt.visible = heavy;
    gear.visible = heavy;
    const backcast = fly ? Math.sin(age * 6) * 0.21 : 0;
    const wind =
      phase === 'aim'
        ? (0.43 + backcast) * clamp(age / 0.24) + 0.57 * game.power
        : phase === 'cast'
          ? ((0.43 + (fly ? 0.21 * Math.sin(game.windup * 6) : 0)) *
              clamp((game.windup + age * 2.8) / 0.24) +
              0.57 * game.power) *
            (1 - clamp(swing / 0.37) ** 2) ** 2
          : 0;
    const cast = phase === 'cast' ? Math.sin(clamp((swing - 0.12) / 0.58) * Math.PI) : 0;
    const fighting = phase === 'fight' || phase === 'raid';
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
      (2.13 + portrait * (heavy ? 0.625 : fly ? 0.57 : 0.49) + 0.16 * cast - 0.24 * wind) *
        (1 - show) *
        (1 - intro) -
      intro * 0.17;
    if (resting) rob.rotation.y = 0;
    rob.rotation.y *= 1 - coaching;
    // Feet stay planted. The hips lead the forward sweep and the chest
    // follows, then rocks back under load as Rob works the reel.
    const { bend, lean, rotation, pump } = move;
    const twist = wind * 0.43 - cast * 0.34 + load * 0.16 + rotation;
    hips.quaternion.copy(stance);
    hips.rotateY((fighting ? 0 : twist * 0.34) + 0.085 * sway);
    for (const { bone, base, ratio } of legs) {
      bone.quaternion.copy(base);
      bone.rotateX(ratio * bend);
    }
    rob.position.set(0, 0, 0);
    // Lower the pelvis by the actual shortening of the bent leg.
    if (bend) {
      const ankle = world(foot);
      rob.position.copy(planted).applyQuaternion(rob.quaternion).sub(ankle);
    }
    foot.rotateX(-0.45 * tap);
    handle.visible = !resting && (show < 0.09 || phase === 'caught');
    spine.quaternion
      .copy(rest)
      .multiply(
        new T.Quaternion().setFromEuler(
          new T.Euler(
            0.055 +
              breath -
              0.15 * wind +
              0.15 * cast -
              0.17 * load +
              lean +
              0.08 * look -
              0.09 * bounce,
            twist * (fighting ? 1 : 0.66) + 0.11 * sway,
            -0.12 * sway - 0.065 * point - rotation * 0.34,
          ),
        ),
      );
    head.quaternion.copy(face);
    head.rotateY(
      0.14 * (1 - show) + 0.06 * Math.sin(t * 0.68) + intro * (0.078 - 0.18 * Math.cos(t * 3.1)),
    );
    head.rotateX((resting ? -0.095 : 0.09) + breath + intro * (0.13 * Math.sin(t * 5.7) - 0.09));
    head.rotateX(0.48 * look + 0.32 * point - 0.22 * bounce - 0.7 * lean);
    head.rotateY(-0.48 * twist + 0.24 * point - 0.14 * sway);
    if (game.dining) head.rotateX(phase === 'cook' ? 0.45 : 0.09 + 0.08 * Math.cos(age * 4));
    if (phase === 'break' || phase === 'toast') {
      const pause = breakMotion(game);
      head.rotateY(pause.glance);
      head.rotateX(pause.glance * 0.35);
    }
    rob.updateMatrixWorld(true);
    const pause = takeBreak(game, t, head);
    const pitch =
      (heavy ? 0.34 : fly ? 0.41 : 0.49) +
      0.1 * portrait +
      intro * 0.44 +
      breath +
      wind * [1.31, 0.91, 1.54, 1.16, 1.04][level] -
      (fly ? 0.3 : 0.42) * cast +
      load * 0.65 +
      pump +
      up * 0.52;
    const palm = rob.localToWorld(
      v(
        (heavy ? -0.16 : -0.06) - intro * 0.16,
        1.22 +
          wind * [0.46, 0.24, 0.46, 0.38, 0.35][level] +
          load * 0.19 +
          breath +
          up * 0.13 +
          pump * 0.63,
        0.411 - 0.38 * wind + 0.037 * cast - 0.35 * pump,
      ),
    );
    // Keep the rod in his right hand while the left checks the watch and points.
    palm.lerp(rob.localToWorld(v(-0.33, 1.14, 0.245)), coaching);
    if (twist)
      palm
        .sub(rob.position)
        .applyAxisAngle(v(0, 1, 0), twist * 0.72)
        .add(rob.position);
    handle.quaternion
      .copy(rob.quaternion)
      .multiply(
        new T.Quaternion().setFromAxisAngle(v(1), Math.PI / 2 - T.MathUtils.lerp(pitch, 1.43, coaching)),
      );
    // Sidearm sweep for a plug, compact lob for a heavy bottom rig.
    const sweep = level === 1 ? 0.58 * wind - 0.14 * cast : level === 3 ? -0.21 * wind : 0;
    handle.rotateZ(((game.aimX - 0.68) * 0.66 + sweep) * (1 - show));
    handle.rotateZ(0.32 * coaching);
    handle.rotateY(twist * 0.72);
    if (heavy) {
      // Constrain the back end along Rob's forward axis for every aim
      // angle, including the low point of the cast and the watch pose.
      const forward = v(0, 0, 1).applyQuaternion(rob.quaternion);
      const end = v(0, -0.306, 0).applyQuaternion(handle.quaternion).add(palm).sub(rob.position);
      palm.addScaledVector(forward, Math.max(0, 0.235 - end.dot(forward)));
    }
    handle.position.copy(palm);
    if (phase === 'caught') {
      handle.position.set(-0.48, heavy ? 0.77 : fly ? 0.68 : 0.28, -0.31);
      handle.rotation.set(-0.21, 0.17, 0.17);
    }
    spool.rotation.x =
      phase === 'cast'
        ? -clamp((age - game.releaseTime) / game.flightTime) * game.castLength * 2.1
        : fighting
          ? game.crank
          : game.turn;
    handle.updateMatrixWorld(true);
    const centerY = 1.12 + breath + heave;
    const catchCenter = rob.localToWorld(v(0.065 * sway, centerY, 0.37));
    // Belly height and radius at the forward and trailing hand, in the
    // same local frame as the animated fish. Rob’s hand size stays constant.
    const support = (front: boolean) => {
      const height = (
        front ? [-0.003, 0.002, 0.004, 0.016, 0.014] : [0.083, 0.084, 0.073, 0.064, 0.064]
      )[level];
      const radius = (front ? [0.068, 0.068, 0.085, 0.053, 0.066] : [0.022, 0.022, 0.053, 0.02, 0.022])[
        level
      ];
      const offset = (front ? -0.211 : 0.235) * size;
      return rob.localToWorld(
        v(
          offset * Math.cos(tilt) + 0.065 * sway,
          centerY + offset * Math.sin(tilt) + height * size - 0.028,
          0.37 + radius * size - 0.035,
        ),
      );
    };
    const fishGrip: Grip = { hold: 'fish', normal: v(0, 1, 0), blend: show };
    if (game.dining) {
      cook ??= kitchen(stove);
      const { fork, pan } = cook(game, t, head);
      right(fork.localToWorld(v(-0.187, -0.038, -0.026)), v(0, 0, 1).applyQuaternion(fork.quaternion), {
        hold: 'rod',
        normal: v(0, 1, 0).applyQuaternion(fork.quaternion),
        blend: 1,
      });
      left(pan.localToWorld(v(0.31, 0.062, -0.02)), v(0, 0, 1).applyQuaternion(pan.quaternion), {
        hold: 'rod',
        normal: v(0, -1, 0).applyQuaternion(pan.quaternion),
        blend: 1,
      });
    } else if (resting) {
      const { can, stick, pack } = pause;
      if (game.beer) {
        right(can.localToWorld(v(-0.067, -0.043, 0.012)), v(0, 0, 1).applyQuaternion(can.quaternion), {
          hold: 'can',
          normal: v(1, 0, 0).applyQuaternion(can.quaternion),
          blend: 1,
        });
        left(v(0.25, 0.94, 0.16), v(0.13, -1, 0.12), { hold: 'loose', normal: v(-1, 0, 0), blend: 1 });
      } else {
        // The cigarette runs between index and middle finger, close to the filter.
        const normal = v(0, 0, -1).applyQuaternion(stick.quaternion);
        const along = v(0.84, 0.54, 0).normalize().applyQuaternion(stick.quaternion);
        const index = along.clone().cross(normal);
        const contact = stick
          .localToWorld(v(0, 0, 0.045))
          .addScaledVector(along, -0.081)
          .addScaledVector(index, -0.028)
          .addScaledVector(normal, -0.024);
        right(contact, along, { hold: 'pinch', normal, blend: 1 });
        left(pack.localToWorld(v(0.066, -0.05, 0.005)), v(0, 0, 1).applyQuaternion(pack.quaternion), {
          hold: 'pack',
          normal: v(-1, 0, 0).applyQuaternion(pack.quaternion),
          blend: 1,
        });
      }
    } else {
      const rodHand = palm.clone().lerp(support(true), show);
      const alongRod = v(0.15, 0.18, 1)
        .lerp(v(0.1, 0.045, 1), show)
        .transformDirection(rob.matrixWorld);
      if (coaching > 0) {
        rodHand.lerp(handle.localToWorld(v(-0.04, 0.018, -0.009)), coaching);
        alongRod.lerp(v(0, 0, 1).applyQuaternion(handle.quaternion), coaching);
        right(rodHand, alongRod, {
          hold: 'rod',
          normal: v(1, 0, 0).applyQuaternion(handle.quaternion),
          blend: coaching,
        });
      } else right(rodHand, alongRod, fishGrip);
      const grip = spool.localToWorld(v(0.089, 0.064, 0)).lerp(support(false), show);
      const direction = v(-0.24, 0.12, 1).lerp(v(-0.1, 0.045, 1), show);
      let leftGrip = fishGrip;
      if (coaching > 0) {
        const reach = v(0.3, 0.97, 0.17)
          .lerp(v(-0.015, 1.329, 0.344), look)
          .lerp(v(0.233, 1.02, 0.4), point);
        grip.lerp(rob.localToWorld(reach), coaching);
        direction.lerp(
          v(0.17, -1, 0.1)
            .lerp(v(-1, 0.14, 0.08), look)
            .lerp(v(0.31, -0.93, 0.24), point),
          coaching,
        );
        const normal = v(-1, 0, 0)
          .lerp(v(0, -0.89, 0.45), look)
          .lerp(v(-0.15, -0.1, -1), point);
        leftGrip = {
          hold: point > 0.35 ? 'point' : 'loose',
          normal: normal.transformDirection(rob.matrixWorld),
          blend: coaching,
        };
      }
      left(grip, direction.transformDirection(rob.matrixWorld), leftGrip);
    }
    tip.set(0, 0.115, 0);
    for (let i = 0; i < sticks.length; i++) {
      const whip =
        phase === 'cast'
          ? Math.sin((swing - 0.26) * 19) *
            Math.exp(-Math.abs(swing - 0.27) * 5) *
            (fly ? 1.16 : heavy ? 0.51 : 0.88)
          : 0;
      const angle = (0.065 + 1.21 * load + whip + 0.12 * Math.sin(t * 9) * load) * (i / 11) ** 1.65;
      const d = v(0, Math.cos(angle), Math.sin(angle));
      sticks[i].scale.set(diameter, rodLength, diameter);
      sticks[i].material.color.set([0x234641, 0x70261d, 0x112b29, 0x392e4b, 0x133961][level]);
      sticks[i].rotation.x = angle;
      sticks[i].position.copy(tip).addScaledVector(d, 0.1 * rodLength);
      tip.addScaledVector(d, 0.2 * rodLength);
    }
    return { tip: handle.localToWorld(tip), catchCenter };
  };
}
