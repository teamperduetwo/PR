import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FollowCamera } from '../../src/craft/camera/followCamera.js';

const flat = { heightAt: () => 0 };
const still = { takeLook: (target) => Object.assign(target, { x: 0, y: 0, zoom: 0 }) };
const board = { centre: new Vector3(0, 0, 0), width: 14, depth: 14, heading: 0 };

const hero = (at = [0, 0, 0]) => ({
  position: new Vector3(...at), velocity: new Vector3(), heading: 0, turning: 0, get speed() { return this.velocity.length(); },
});
function run(follow, subject, seconds, { fps = 60, input = still, each } = {}) {
  for (let i = 0; i < seconds * fps; i += 1) {
    subject.position.addScaledVector(subject.velocity, 1 / fps);
    follow.update(1 / fps, input, subject);
    follow.camera.updateMatrixWorld();
    each?.();
  }
}
const onScreen = (follow, x, y, z) => new Vector3(x, y, z).project(follow.camera);

test('on foot, the hero stands left of the middle and the way ahead is open', () => {
  const follow = new FollowCamera(flat);
  const subject = hero();
  follow.camera.aspect = 16 / 9;
  follow.snap(subject.position, 0);
  run(follow, subject, 1);
  const head = onScreen(follow, 0, 1.45, 0);
  assert.ok(head.x < -0.05 && head.x > -0.35, `x ${head.x}`);
  assert.ok(Math.abs(head.y) < 0.25, `y ${head.y}`);
  assert.ok(follow.camera.position.z < -3);
});

test('the camera stays above rising ground', () => {
  const hill = { heightAt: (x, z) => Math.max(0, -z * 0.7) };
  const follow = new FollowCamera(hill);
  follow.snap(new Vector3(), 0);
  const { position } = follow.camera;
  assert.ok(position.y > hill.heightAt(position.x, position.z) + 0.3);
});

test('the camera comes in front of a house behind the hero', () => {
  const box = { x: 0, z: -6, rotationY: 0, halfX: 5, halfZ: 3 };
  const follow = new FollowCamera({ ...flat, solids: { boxes: [box], circles: [], walls: [] } });
  const subject = hero();
  follow.snap(subject.position, 0);
  run(follow, subject, 0.5);
  assert.ok(follow.camera.position.z > -3, `z ${follow.camera.position.z}`);
});

test('a dragon behind the hero never covers the hero', () => {
  const follow = new FollowCamera(flat);
  const subject = hero();
  follow.seeOver({ position: new Vector3(0, 0, -3.5), radius: 1.1, height: 2.1 });
  follow.snap(subject.position, 0);
  run(follow, subject, 2);
  const { position } = follow.camera;
  const share = (3.5 - 0.55) / -position.z;
  assert.ok(1.45 + (position.y - 1.45) * share > 2.05);
});

test('moving between views has no jumps, even when it is interrupted', () => {
  const follow = new FollowCamera(flat);
  const subject = hero([0, 0, 40]);
  subject.velocity.set(0, 0, 4.5);
  follow.snap(subject.position, 0);
  run(follow, subject, 1);
  let last = follow.camera.position.clone();
  let fastest = 0;
  const each = () => {
    fastest = Math.max(fastest, follow.camera.position.distanceTo(last) * 60);
    last = follow.camera.position.clone();
  };
  follow.setView('fly', subject);
  run(follow, subject, 0.7, { each });
  follow.setView('board', subject, { board });
  run(follow, subject, 0.9, { each });
  follow.setView('walk', subject);
  run(follow, subject, 2, { each });
  assert.ok(fastest < 140, `${fastest} m/s`);
  assert.equal(follow.travel, 1);
});

test('arriving holds the composed view, then settles behind the hero, sooner if the player moves', () => {
  const shot = { x: 0, z: -15, above: 5, lookAt: [0, 5, 80], fov: 37 };
  const settled = (subject) => {
    const follow = new FollowCamera(flat);
    follow.snap(subject.position, 0);
    follow.arrive(shot);
    run(follow, subject, 0.5);
    let seconds = 0.5;
    if (!subject.speed) assert.equal(follow.camera.position.z, -15);
    for (; follow.travel < 1; seconds += 0.1) run(follow, subject, 0.1);
    return seconds;
  };
  assert.ok(settled(hero()) > 5);
  const running = hero();
  running.velocity.set(0, 0, 4.5);
  assert.ok(settled(running) < 2);
});

test('less camera motion: views cut, and nothing turns or widens by itself', () => {
  const follow = new FollowCamera(flat, { reducedMotion: true });
  const subject = hero();
  follow.snap(subject.position, 1);
  subject.velocity.set(0, 0, 4.5);
  run(follow, subject, 3);
  assert.equal(follow.heading, 1);
  assert.equal(follow.camera.fov, 48);
  follow.setView('fly', subject);
  assert.equal(follow.travel, 1);
});

for (const aspect of [4 / 3, 16 / 9, 21 / 9]) {
  test(`the whole battle board fits at ${aspect.toFixed(2)}`, () => {
    const follow = new FollowCamera(flat);
    const subject = hero();
    follow.snap(subject.position, 0);
    follow.camera.aspect = aspect;
    follow.camera.updateProjectionMatrix();
    follow.setView('board', subject, { board });
    run(follow, subject, 2.5);
    for (const x of [-7, 7]) for (const z of [-7, 7]) for (const y of [0, 1.6]) {
      const p = onScreen(follow, x, y, z);
      assert.ok(Math.abs(p.x) <= 0.841 && p.y <= 0.801 && p.y >= -0.561, `${x} ${y} ${z}: ${p.x} ${p.y}`);
    }
    // The player's side is at the bottom, and left stays left of someone looking along +z.
    assert.ok(onScreen(follow, 0, 0, -7).y < onScreen(follow, 0, 0, 7).y);
    assert.ok(onScreen(follow, 7, 0, 0).x < 0);
  });
}

test('the picture moves the same at 30 and 144 frames a second', () => {
  const ends = [30, 144].map((fps) => {
    const follow = new FollowCamera(flat);
    const subject = hero();
    subject.heading = 0.8;
    follow.snap(subject.position, 0);
    subject.velocity.set(3, 0, 3);
    run(follow, subject, 3, { fps });
    return follow.camera.position.clone();
  });
  assert.ok(ends[0].distanceTo(ends[1]) < 0.25, `${ends[0].distanceTo(ends[1])}`);
});
