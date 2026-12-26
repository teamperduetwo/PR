import { Color, Vector3 } from 'three';
import { cloudShadeAt } from './valley/shading.js';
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
    /** The valley itself, for the opening film, which is shot in it. */
    valley,
    title: { title: 'Rowanstead', text: 'The village under the old rowan' },
    heightAt,
    collide: valley.collide,
    /** Houses and trunks as plain shapes, so that the camera can keep out of them. */
    solids: valley.solids,
    walkable: (x, z) => heightAt(x, z) > waterLevel - DEEPEST_WADE,
    // On the path at the top of the rise, instead of among the barley beside it.
    spawn: { position: new Vector3(10, heightAt(10, 101), 101), heading: Math.PI + 0.1 },
    // The first dragon waits on the path that new players see when they arrive.
    anchors: { ...valley.anchors, meet: { position: new Vector3(4, heightAt(4, 92), 92), heading: 0.76 } },
    /** The valley draws its own sky and haze, and takes its shadows from a map made at the start. */
    drawsSky: true,
    /** That map, so that trees and houses shade the characters too. */
    fixedSunMap: {
      texture: valley.uniforms.uShadow.value,
      matrix: valley.uniforms.uShadowM.value,
      size: valley.uniforms.uShadow.value.image.width,
    },
    /** How much sun the drifting clouds let through at a place, 0 to 1. */
    cloudShadeAt: (x, z) => cloudShadeAt(x, heightAt(x, z), z),
    /** It also keeps its own ground, plants and water: they are part of the look that was chosen. */
    keepsScenery: true,
    // Its shaders multiply colour by light directly, while three divides by pi.
    environment: {
      ...environment,
      sunColor: new Color(1, 0.777, 0.491),
      sunIntensity: 3.5 * Math.PI,
      skyColor: new Color(0.42, 0.53, 0.64),
      groundColor: new Color(0.28, 0.3, 0.18),
      ambientIntensity: Math.PI,
    },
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
