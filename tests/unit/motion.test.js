import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bone, Object3D, Vector2, Vector3 } from 'three';
import { DragonMotion } from '../../src/craft/motion/dragon.js';
import { HeroMotion } from '../../src/craft/motion/hero.js';
import { Rig, X, rememberRest } from '../../src/craft/motion/rig.js';
import { advanceWind, windAt } from '../../src/craft/world/wind.js';

/** Builds a skeleton from lines of `name parent x y z`; a name ending in * is made for both sides. */
function skeleton(lines) {
  const object = new Object3D();
  const bones = new Map();
  const add = (name, parent, x, y, z) => {
    const bone = new Bone();
    bone.name = name;
    bone.at = new Vector3(x, y, z);
    const above = bones.get(parent);
    bone.position.copy(bone.at).sub(above?.at ?? new Vector3());
    (above ?? object).add(bone);
    bones.set(name, bone);
  };
  for (const line of lines.trim().split('\n')) {
    const [name, parent, ...at] = line.trim().split(/\s+/);
    const [x, y, z] = at.map(Number);
    if (!name.endsWith('*')) add(name, parent, x, y, z);
    else for (const [side, sign] of [['L', 1], ['R', -1]]) add(name.replace('*', side), parent.replace('*', side), x * sign, y, z);
  }
  return object;
}

const hero = () => skeleton(`
  hips - 0 0.66 0
  spine hips 0 0.76 0
  chest spine 0 0.88 0
  neck chest 0 1.07 0
  head neck 0 1.14 0.01
  shoulder* chest 0.05 1.03 0
  uarm* shoulder* 0.15 1.01 0
  farm* uarm* 0.29 0.86 0
  hand* farm* 0.42 0.72 0.01
  thigh* hips 0.085 0.63 0
  shin* thigh* 0.095 0.35 0.012
  foot* shin* 0.1 0.08 -0.02
  toe* foot* 0.105 0.025 0.09
  braid1 head 0.12 1.2 -0.16
  braid2 braid1 0.14 1.08 -0.16
  braid3 braid2 0.15 0.97 -0.15
`);

const dragon = () => skeleton(`
  Hips - 0 0.76 -0.28
  Spine Hips 0 0.79 -0.02
  Chest Spine 0 0.86 0.18
  Neck Chest 0 1.02 0.36
  Neck2 Neck 0 1.155 0.445
  Neck3 Neck2 0 1.29 0.525
  Head Neck3 0 1.42 0.6
  Tail1 Hips 0 0.75 -0.4
  Tail2 Tail1 0 0.67 -0.67
  Tail3 Tail2 0 0.53 -0.97
  WingA* Chest 0.17 0.98 0.04
  WingB* WingA* 0.52 1.4 -0.14
  Hand* WingB* 0.93 1.6 0.12
  Fin0a* Hand* 0.93 1.6 0.12
  Fin0b* Fin0a* 1.38 1.84 0.05
  Fin1a* Hand* 0.93 1.6 0.12
  Fin1b* Fin1a* 1.34 1.7 -0.32
  Fin2a* Hand* 0.93 1.6 0.12
  Fin2b* Fin2a* 1.14 1.54 -0.48
  Fin3a* Hand* 0.93 1.6 0.12
  Fin3b* Fin3a* 0.88 1.44 -0.42
  Fore* Chest 0.235 0.76 0.24
  ForeB* Fore* 0.298 0.38 0.225
  ForePaw* ForeB* 0.295 0.15 0.3
  ForeToe* ForePaw* 0.3 0.055 0.455
  Hind* Hips 0.235 0.62 -0.28
  HindB* Hind* 0.295 0.4 -0.34
  HindC* HindB* 0.325 0.22 -0.5
  HindPaw* HindC* 0.33 0.1 -0.4
  HindToe* HindPaw* 0.335 0.055 -0.215
`);

/** Runs something forward and calls `look` after every frame. */
function travel(object, motion, { speed, seconds, rate = 60, look }) {
  const dt = 1 / rate;
  for (let i = 0; i < seconds * rate; i++) {
    object.position.z += speed * dt;
    motion.setMotion({ speed, turning: 0, grounded: true, flying: false });
    motion.update(dt);
    object.updateMatrixWorld(true);
    look?.((i + 1) * dt);
  }
}

test('a rig turns bones along the axes of the model, whichever way they point', () => {
  const object = new Object3D();
  const upper = new Bone();
  const lower = new Bone();
  upper.name = 'upper';
  lower.name = 'lower';
  upper.rotation.set(0.4, 1.1, -0.7);
  lower.position.set(0, 1, 0);
  object.add(upper.add(lower));
  const rig = new Rig(object);
  const before = lower.getWorldPosition(new Vector3());
  rig.turn(rig.find('upper'), X, 0.5);
  rig.solve();
  rig.apply();
  const after = lower.getWorldPosition(new Vector3());
  assert.ok(after.distanceTo(before.applyAxisAngle(X, 0.5)) < 1e-6);
  assert.ok(after.distanceTo(rig.at[rig.find('lower')]) < 1e-6);
});

test('a cloned model still remembers its rest pose', () => {
  const object = new Object3D();
  const bone = new Bone();
  bone.name = 'bone';
  bone.position.set(0.1, 1, 0.2);
  bone.rotation.set(0.4, 1.1, -0.7);
  object.add(bone);
  const copy = rememberRest(object).clone();
  copy.children[0].rotation.set(1, 0, 0);
  copy.children[0].position.set(0, 0, 0);
  new Rig(copy);
  assert.ok(copy.children[0].quaternion.angleTo(bone.quaternion) < 1e-6);
  assert.ok(copy.children[0].position.distanceTo(bone.position) < 1e-6);
});

for (const [name, make, Motion, feet, speeds] of [
  ['hero', hero, HeroMotion, ['toeL', 'toeR'], [1.4, 4.5]],
  ['dragon', dragon, DragonMotion, ['ForeToeL', 'ForeToeR', 'HindToeL', 'HindToeR'], [1.6, 5]],
]) {
  for (const speed of speeds) {
    test(`the feet of the ${name} don't slide at ${speed} m/s`, () => {
      const object = make();
      const motion = new Motion(object);
      const last = feet.map(() => null);
      let worst = 0;
      let steps = 0;
      travel(object, motion, {
        speed, seconds: 4,
        look: (t) => feet.forEach((foot, i) => {
          const state = motion.feet.feet[i];
          const down = state.swing < 0 && state.stance > 0.25 && state.stance < 0.75;
          const now = object.getObjectByName(foot).getWorldPosition(new Vector3());
          if (down && last[i] && t > 1) worst = Math.max(worst, now.distanceTo(last[i]));
          if (state.landed) steps += 1;
          last[i] = down ? now : null;
        }),
      });
      assert.ok(steps > 6, `only ${steps} steps`);
      assert.ok(worst < 0.012, `a foot moved ${(worst * 1000).toFixed(1)} mm in one frame`);
    });
  }

  test(`the ${name} ends in the same pose at 30 and 120 frames a second`, () => {
    const [slow, fast] = [30, 120].map((rate) => {
      const object = make();
      travel(object, new Motion(object), { speed: speeds[0], seconds: 3, rate });
      return object.getObjectByName(name === 'hero' ? 'head' : 'Head').getWorldPosition(new Vector3());
    });
    assert.ok(slow.distanceTo(fast) < 0.05, `${slow.distanceTo(fast).toFixed(3)} m apart`);
  });
}

test('a dragon takes off, flies and lands without breaking', () => {
  const object = dragon();
  const motion = new DragonMotion(object);
  const wing = object.getObjectByName('Fin0bL');
  let highest = -Infinity;
  let lowest = Infinity;
  for (let i = 0; i < 60 * 12; i++) {
    const t = i / 60;
    const flying = t > 0.5 && t < 10;
    const climb = t < 1 ? 0 : t < 3 ? 2.5 : t < 7 ? 0 : -1.7;
    if (flying) object.position.y = Math.max(0, object.position.y + climb / 60);
    else object.position.y = 0;
    object.position.z += flying ? 0.12 : 0;
    motion.setMotion({ speed: flying ? 7 : 0, flying });
    motion.update(1 / 60);
    object.updateMatrixWorld(true);
    const height = wing.getWorldPosition(new Vector3()).y - object.position.y;
    assert.ok(Number.isFinite(height));
    if (t > 1.2 && t < 2.6) [highest, lowest] = [Math.max(highest, height), Math.min(lowest, height)];
  }
  assert.ok(highest - lowest > 0.6, 'the wings beat');
  assert.ok(motion.air < 0.01 && motion.shut.value > 0.9, 'she stands with folded wings again');
});

test('the wind never jumps when it changes direction', () => {
  const wind = new Vector2(3, 1);
  const travelled = new Vector2(900, 300);
  const before = windAt(4, 7, wind, travelled, {});
  const gust = before.z;
  wind.set(2.9, 1.3);
  advanceWind(travelled, wind, 1 / 60);
  assert.ok(Math.abs(windAt(4, 7, wind, travelled, {}).z - gust) < 0.05);
});
