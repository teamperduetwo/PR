import { Vector3 } from 'three';
import { create as createValley } from './valley/village.js';

const DEEPEST_WADE = 0.55;
const CAMERA_CLEARING = 2.2;
// The valley was composed with all of its grass and trees, so only Low thins them out.
const DETAIL = { low: 'medium', medium: 'high', high: 'high' };

/** Connects the village thread's valley, in ./valley/, to the game. */
export async function create({ renderer, assets, quality, onProgress }) {
  const [gi, ao] = await Promise.all([assets.binary('village/gi.bin'), assets.binary('village/ao.bin')]);
  const valley = await createValley({
    renderer, onProgress, quality: DETAIL[quality], bake: { gi, ao },
  });
  const { heightAt, waterLevel, environment } = valley;

  return {
    object: valley.object,
    heightAt,
    collide: valley.collide,
    walkable: (x, z) => heightAt(x, z) > waterLevel - DEEPEST_WADE,
    // On the path at the top of the rise, instead of among the barley beside it.
    spawn: { position: new Vector3(10, heightAt(10, 101), 101), heading: Math.PI + 0.1 },
    // The first dragon waits on the path that new players see when they arrive.
    anchors: { ...valley.anchors, meet: { position: new Vector3(4, heightAt(4, 92), 92), heading: 0.76 } },
    /** The valley keeps its own ground, plants and water: they are part of the look that was chosen. */
    keepsScenery: true,
    /** The sun map of the scenery, drawn once at the start. The Light team shades characters with it. */
    fixedSunMap: {
      texture: valley.uniforms.uShadow.value,
      matrix: valley.uniforms.uShadowM.value,
      size: valley.uniforms.uShadow.value.image.width,
    },
    environment: { wind: environment.wind },
    // The finish that the valley was painted under.
    look: {
      toneMapping: 'film',
      exposure: 0.8,
      bloomStrength: 0.14,
      bloomThreshold: 1.5,
      saturation: 1.1,
      curve: 0,
      shadowTint: [0.93, 0.99, 1.1],
      highlightTint: [1, 1, 1],
      vignette: 0.2,
    },
    /** How much of the grass to draw, 0 to 1. */
    setDetail: valley.setGrassDensity,
    update(dt, t, { camera, walkers }) {
      // Wheat bends away from everyone who walks through it, and from the camera.
      valley.setParting([...walkers, { x: camera.position.x, z: camera.position.z, radius: CAMERA_CLEARING }]);
      valley.update(dt, t, camera.position);
    },
    dispose: valley.dispose,
  };
}
