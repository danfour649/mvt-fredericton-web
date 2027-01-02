import { describe, expect, it } from 'vitest';
import { Bone, Group, Vector3 } from 'three';
import { bindMiniRob, miniRobScale, miniRobYaw, poseMiniRob } from './miniRob';

function fakeRig() {
  const root = new Group();
  const names = [
    'pelvis',
    'spine_01',
    'thigh_l',
    'thigh_r',
    'calf_l',
    'calf_r',
    'upperarm_l',
    'upperarm_r',
    'lowerarm_l',
    'lowerarm_r',
  ];
  for (const name of names) {
    const bone = new Bone();
    bone.name = name;
    root.add(bone);
  }
  root.getObjectByName('pelvis')!.position.y = 0.95;
  return bindMiniRob(root);
}

describe('mini Rob street avatar', () => {
  it('faces street heading 0 toward +X and heading π/2 toward +Z', () => {
    const east = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), miniRobYaw(0));
    expect(east.x).toBeCloseTo(1);
    expect(east.z).toBeCloseTo(0);
    const south = new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), miniRobYaw(Math.PI / 2));
    expect(south.x).toBeCloseTo(0);
    expect(south.z).toBeCloseTo(1);
  });

  it('draws Rob 1.4 times the old box player readability scale', () => {
    expect(miniRobScale(20)).toBeCloseTo(1.4);
    expect(miniRobScale(4)).toBeCloseTo(1.4 * 16 / (4 * 1.35));
  });

  it('holds an idle pose when standing and swings a thigh when walking', () => {
    const rig = fakeRig();
    poseMiniRob(rig, 0, 0, 0);
    const idle = rig.bones.thigh_l.quaternion.clone();
    const idleArm = rig.bones.upperarm_l.quaternion.clone();
    poseMiniRob(rig, 0.25, 5.4, 0.2);
    expect(rig.bones.thigh_l.quaternion.angleTo(idle)).toBeGreaterThan(0.2);
    expect(rig.bones.upperarm_l.quaternion.angleTo(idleArm)).toBeGreaterThan(0.05);
    poseMiniRob(rig, 0.25, 0, 0.2);
    expect(rig.bones.thigh_l.quaternion.angleTo(idle)).toBeLessThan(1e-5);
  });
});
