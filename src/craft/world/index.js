import { createClumps } from './clumps.js';

/**
 * World team: terrain, foliage, water. In the village, the valley's own land, trees and water are the approved
 * look, so only its grass nearest to the camera is replaced. `nature.js` grows a full landscape for other places.
 */
export async function apply({ scene, quality, pieces }) {
  const village = pieces.world;
  if (village?.object.name !== 'village') return undefined; // the stand-in has ground of its own
  const nearGrass = village.object.children.find((m) => m.material?.defines?.LOD === 0)?.material;
  if (!nearGrass) return undefined;
  const clumps = createClumps({ heightAt: village.heightAt, quality });
  nearGrass.visible = false;
  scene.add(clumps.object);
  // Laid just before each picture, around whichever camera draws it.
  scene.onBeforeRender = (_renderer, _scene, eye) => clumps.update(eye.position);
  return {
    dispose() { nearGrass.visible = true; scene.onBeforeRender = () => {}; scene.remove(clumps.object); clumps.dispose(); },
  };
}
