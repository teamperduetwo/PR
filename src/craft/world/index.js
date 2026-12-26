import { U } from '../../pieces/village/valley/shading.js';
import { createClumps } from './clumps.js';
import { clearFarLand, createMountains, levelled } from './mountains.js';
import { createWoods } from './woods.js';

/**
 * World team: terrain, foliage, water. In the village, the valley's own land, trees and water are the approved
 * look. Drawn anew here: the grass nearest to the camera, the mountains, and how trees change with distance.
 * `nature.js` grows a full landscape for other places.
 */
export async function apply({ scene, renderer, quality, pieces }) {
  const village = pieces.world;
  if (village?.object.name !== 'village') return undefined; // the stand-in has ground of its own
  const meshes = village.object.children;
  const nearGrass = meshes.find((m) => m.material?.defines?.LOD === 0)?.material;
  const farLand = meshes.find((m) => m.geometry?.attributes.far && !m.frustumCulled);
  const clumps = createClumps({ heightAt: village.heightAt, quality });
  const mountains = createMountains({ renderer, quality });
  const oldTrees = meshes.filter((m) => m.geometry?.attributes.tone && m.geometry.attributes.iPos);
  const woods = createWoods({ renderer, quality, groundAt: levelled, leaf: oldTrees[0].material.uniforms.uLeaf.value });
  for (const m of oldTrees) m.visible = false; // their shade is already in the village's sun map
  if (nearGrass) nearGrass.visible = false;
  if (farLand) clearFarLand(farLand);
  scene.add(clumps.object, mountains.object, woods.object);
  // Laid just before each picture, around whichever camera draws it.
  scene.onBeforeRender = (_renderer, _scene, eye) => { clumps.update(eye.position); woods.update(eye, U.uTime.value); };
  return {
    dispose() {
      if (nearGrass) nearGrass.visible = true;
      for (const m of oldTrees) m.visible = true;
      scene.onBeforeRender = () => {};
      for (const part of [clumps, mountains, woods]) { scene.remove(part.object); part.dispose(); }
    },
  };
}
