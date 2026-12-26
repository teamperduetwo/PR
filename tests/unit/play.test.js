import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Progress } from '../../src/core/progress.js';
import { Companion } from '../../src/play/companion.js';
import { turnTo } from '../../src/play/angles.js';
import { Walker } from '../../src/play/walker.js';
import { ResolutionGovernor } from '../../src/render/quality.js';

const flat = { heightAt: () => 0, collide() {}, walkable: () => true };
const run = (seconds, frame) => { for (let i = 0; i < seconds * 60; i += 1) frame(1 / 60); };

test('progress is weighted and never goes down', () => {
  const progress = new Progress();
  const big = progress.add('big', 3);
  const small = progress.add('small', 1);
  small(1);
  assert.equal(progress.value, 0.25);
  big(0.5);
  big(0.2);
  assert.equal(progress.value, 0.625);
  big(1);
  assert.equal(progress.value, 1);
});

test('turning takes the short way round', () => {
  assert.ok(Math.abs(turnTo(3, -3) - (2 * Math.PI - 6)) < 1e-9);
});

test('a walker reaches the wanted speed and faces where it goes', () => {
  const walker = new Walker(flat, { radius: 0.3 });
  run(2, (dt) => walker.update(dt, 3, 0));
  assert.ok(Math.abs(walker.speed - 3) < 0.01);
  assert.ok(Math.abs(walker.heading - Math.PI / 2) < 0.01);
});

test('a walker stops at a wall and stops moving its legs', () => {
  const wall = { heightAt: () => 0, collide: (p) => { p.x = Math.min(p.x, 1); }, walkable: () => true };
  const walker = new Walker(wall, { radius: 0.3 });
  run(2, (dt) => walker.update(dt, 4, 0));
  assert.equal(walker.position.x, 1);
  assert.ok(walker.speed < 0.7);
});

test('a jump leaves the ground and lands', () => {
  const walker = new Walker(flat, { radius: 0.3 });
  walker.update(1 / 60, 0, 0, 6);
  assert.equal(walker.grounded, false);
  run(1, (dt) => walker.update(dt, 0, 0));
  assert.equal(walker.grounded, true);
  assert.equal(walker.position.y, 0);
});

test('a dragon waits until greeted, then follows', async () => {
  const { Object3D, Vector3 } = await import('three');
  const dragon = { object: new Object3D(), play() {}, setMotion() {}, update() {} };
  const companion = new Companion(dragon, flat, { position: { x: 0, z: 0 } });
  const leader = { position: new Vector3(20, 0, 0), heading: Math.PI / 2 };
  run(1, (dt) => companion.update(dt, 0, leader));
  assert.equal(companion.walker.position.x, 0);
  companion.greet();
  run(12, (dt) => companion.update(dt, 0, leader));
  // Beside its friend, who looks along +x: about level in x, and to one side in z.
  const { x, z } = companion.walker.position;
  assert.ok(Math.abs(x - 19.6) < 0.8, `x ${x}`);
  assert.ok(Math.abs(z) > 2.8 && Math.abs(z) < 4.2, `z ${z}`);
});

test('resolution drops on slow frames, recovers on fast ones and ignores pauses', () => {
  const governor = new ResolutionGovernor();
  for (let i = 0; i < 100; i += 1) governor.frame(1 / 30);
  const slow = governor.scale;
  assert.ok(slow < 0.9);
  governor.frame(5);
  assert.equal(governor.scale, slow);
  for (let i = 0; i < 1000; i += 1) governor.frame(1 / 60);
  assert.ok(governor.scale > slow);
});
