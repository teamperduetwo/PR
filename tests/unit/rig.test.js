import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Group, Quaternion, Vector3 } from 'three';
import { Rig, rememberRest } from '../../src/craft/motion/rig.js';

test('a cloned model still knows the pose it was made in', () => {
  const model = new Group();
  const bone = new Bone();
  bone.position.set(0, 1, 0);
  bone.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.5);
  model.add(bone);
  rememberRest(model);
  const copy = model.clone();
  copy.children[0].quaternion.set(0, 1, 0, 0);
  new Rig(copy);
  const expected = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5);
  assert.ok(copy.children[0].quaternion.angleTo(expected) < 1e-6);
});
