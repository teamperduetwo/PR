// The whole landscape of a place, built from a plain description of its land.
import * as THREE from 'three';
import { createShared, MAX_PUSH } from './shared.js';
import { advanceWind } from './wind.js';
import { bakeLand } from './land.js';
import { createAtlases } from './atlas.js';
import { createGround } from './ground.js';
import { createGrass } from './grass.js';
import { createUndergrowth } from './undergrowth.js';
import { createForest } from './forest.js';
import { createWater } from './water.js';
import { createHorizon } from './horizon.js';

/**
 * land: see land.js, plus optional
 *   plants [{ species, x, z, scale, turn?, hue? }], rivers [{ points: [[x, z]], width, level }],
 *   lakes [{ x, z, radius, level }], farHeightAt(x, z),
 *   horizon: false when the place draws its own distance
 */
export async function createNature({ land, env, renderer, quality = 'medium', breathe = async () => {} }) {
  env.windTravel ||= new THREE.Vector2();
  const shared = createShared(env), object = new THREE.Group(); object.name = 'nature';
  const baked = bakeLand(land, shared, land.resolution); await breathe();
  const atlases = createAtlases(); await breathe();
  const plants = (land.plants || []).map((p, i) => ({ turn: (i * 2.39996) % 6.283, hue: (i * 0.6180339) % 1, scale: 1, ...p, y: p.y ?? land.heightAt(p.x, p.z) - 0.05 }));
  const forest = createForest({ plants, shared, renderer, atlas: atlases.leaves, quality }); await breathe();
  for (const p of forest.list) { const m = forest.models[p.model]; baked.addCanopy(p.x, p.z, m.extent * p.scale, p.y + m.height * p.scale); }
  baked.commit();
  const ground = createGround(land, baked, shared), grass = createGrass(land, baked, shared, quality), under = createUndergrowth(land, baked, shared, atlases, quality);
  const water = createWater(land, shared), horizon = land.horizon === false ? null : createHorizon(land, shared);
  object.add(ground.object, grass.object, under.object, forest.object); for (const part of [water, horizon]) if (part) object.add(part.object);

  const frustum = new THREE.Frustum(), m = new THREE.Matrix4(), rings = [...grass.rings, ...under.rings];
  return {
    object, shared, forest, ground, grass, under, water, horizon, baked,
    /** Presses the grass down around up to four things: [{ position, radius }]. */
    setPushers(list) { for (let i = 0; i < MAX_PUSH; i++) { const v = shared.uPush.value[i], p = list[i]; if (p) v.set(p.position.x, p.position.y, p.position.z, p.radius); else v.w = 0; } },
    update(dt, camera) {
      advanceWind(env.windTravel, env.wind, dt);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, m.copy(camera.matrixWorld).invert()));
      ground.cull(camera, frustum); forest.cull(camera, frustum);
      for (const r of rings) r.cull(camera, frustum);
    },
    dispose() {
      ground.dispose(); forest.dispose(); water?.dispose(); horizon?.dispose();
      for (const r of rings) { for (const t of r.tiles) t.geometry.dispose(); r.tiles[0].material.dispose(); }
      atlases.leaves.dispose(); atlases.flowers.dispose();
      for (const k of ['uNoise', 'uLand', 'uMaskA', 'uMaskB']) shared[k].value?.dispose();
    },
  };
}
