// A bare viewer for looking at the landscape without the rest of the game. Open through `npm run dev`.
import * as THREE from 'three';
import { createEnvironment } from '../../src/core/env.js';
import { createNature } from '../../src/craft/world/nature.js';
import { landFromVillage } from '../../src/craft/world/villageLand.js';
import * as light from '../../src/craft/light/index.js';

const q = new URLSearchParams(location.search), village = await import(/* @vite-ignore */ q.get('village') || '../../src/pieces/village/valley/world.js');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.15, 6000), env = createEnvironment(), focus = new THREE.Vector3();
const t0 = performance.now(), land = landFromVillage(village);
const nature = await createNature({ land, env, renderer, quality: q.get('quality') || 'high' }); scene.add(nature.object);
const sun = await light.apply({ scene, env, quality: 'high', focus, camera, renderer, pieces: {} });
const views = {
  meadow: [[-6, 1.9, 118], [30, 3.5, 60]], barley: [[14, 2.0, 122], [-20, 6, 40]], river: [[50, 2.4, 40], [75, -1.2, 4]], woods: [[2, 1.8, -108], [-14, 4.5, -140]],
  oak: [[-7.5, 2.0, 122], [-7.5, 6, 100]], spruce: [[-40, 2.2, -30], [-50, 7, -50]], birch: [[42, 1.8, -8], [51, 5.5, -22]], wide: [[-84, 11, -44], [40, 0, 30]], over: [[0, 70, 170], [0, 0, 0]], grass: [[30, 0.9, 100], [18, 0.8, 90]], shore: [[60, 1.4, 26], [66, -1.2, 14]],
};
window.lab = {
  THREE, scene, camera, renderer, env, nature, land, views, ready: performance.now() - t0,
  shot(name, seconds = 0) {
    const [p, a] = Array.isArray(name) ? name : views[name];
    camera.position.set(p[0], land.heightAt(p[0], p[2]) + p[1], p[2]); camera.lookAt(a[0], land.heightAt(a[0], a[2]) + a[1], a[2]);
    focus.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 14); focus.y = land.heightAt(focus.x, focus.z);
    env.time.value += seconds; nature.update(seconds, camera); sun.update?.(0, 0); renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
};
if (!q.has('still')) {
  let yaw = 0.6, pitch = -0.05; const keys = {}, clock = new THREE.Clock(); camera.position.set(-6, land.heightAt(-6, 118) + 1.8, 118);
  addEventListener('keydown', (e) => { keys[e.code] = 1; }); addEventListener('keyup', (e) => { keys[e.code] = 0; }); addEventListener('mousemove', (e) => { if (e.buttons) { yaw -= e.movementX * 0.004; pitch -= e.movementY * 0.004; } });
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.05, clock.getDelta()), s = (keys.ShiftLeft ? 30 : 7) * dt, f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), p = camera.position;
    p.x += (-Math.sin(yaw) * f + Math.cos(yaw) * r) * s; p.z += (-Math.cos(yaw) * f - Math.sin(yaw) * r) * s; p.y = land.heightAt(p.x, p.z) + 1.8; camera.rotation.set(pitch, yaw, 0, 'YXZ');
    focus.copy(p); env.time.value += dt; nature.update(dt, camera); sun.update?.(dt, env.time.value); renderer.render(scene, camera);
  });
}
