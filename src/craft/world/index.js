import { U } from '../../pieces/village/valley/shading.js';
import { createClumps } from './clumps.js';
import { clearFarLand, createMountains, levelled } from './mountains.js';
import { createWoods } from './woods.js';

const dressed = new WeakMap();

/**
 * World team: terrain, foliage, water. In the village, the valley's own land, trees and water are the approved
 * look. Drawn anew here: the grass nearest to the camera, the mountains, and how trees change with distance.
 * `nature.js` grows a full landscape for other places.
 */
export async function apply({ scene, renderer, quality, pieces }) {
  const village = pieces.world;
  if (village?.object.name !== 'village') return undefined; // the stand-in has ground of its own
  // The opening film and the village stage both show this land, so it is dressed once and handed on.
  if (!dressed.has(village.object)) dressed.set(village.object, dress(village, renderer, quality));
  const { clumps, mountains, woods, undress } = dressed.get(village.object);
  scene.add(clumps.object, mountains.object, woods.object);
  // Laid just before each picture, around whichever camera draws it.
  scene.onBeforeRender = (_renderer, _scene, eye) => { clumps.update(eye.position); woods.update(eye, U.uTime.value); };
  return {
    dispose() {
      scene.onBeforeRender = () => {};
      dressed.delete(village.object);
      undress();
    },
  };
}

function dress(village, renderer, quality) {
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
  return {
    clumps, mountains, woods,
    undress() {
      if (nearGrass) nearGrass.visible = true;
      for (const m of oldTrees) m.visible = true;
      for (const part of [clumps, mountains, woods]) { part.object.removeFromParent(); part.dispose(); }
    },
  };
}
