import { Color, Vector3 } from 'three';
import { SurfaceLibrary, surfaceInfo } from '../../craft/surface/library.js';
import { create as createValley } from './valley/village.js';

const DEEPEST_WADE = 0.55;
const CAMERA_CLEARING = 2.2;

/** The painted surfaces that the valley lays over its buildings, fences and stones. */
async function loadPaintings(assets) {
  const library = new SurfaceLibrary(assets);
  await library.load(['timber-beam', 'thatch', 'rock']);
  const take = (name) => ({ ...surfaceInfo(name), ...library.textures(name) });
  return { timber: take('timber-beam'), thatch: take('thatch'), stone: take('rock') };
}

/** Connects the village thread's valley, in ./valley/, to the game. */
export async function create({ renderer, assets, quality, onProgress }) {
  const [gi, ao, painted] = await Promise.all([
    assets.binary('village/gi.bin'),
    assets.binary('village/ao.bin'),
    quality === 'low' ? null : loadPaintings(assets),
  ]);
  const valley = await createValley({ renderer, onProgress, quality, painted, bake: { gi, ao } });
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
    /** The valley draws its own sky and haze, and takes its shadows from a map made at the start. */
    drawsSky: true,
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
      bloomThreshold: 1.5,
      saturation: 1.02,
      curve: 0.38,
      shadowTint: [0.93, 0.99, 1.1],
      highlightTint: [1, 1, 1],
      vignette: 0.34,
    },
    setMovingShadow(depthTexture, matrix) {
      valley.uniforms.uCast.value = depthTexture;
      valley.uniforms.uCastM.value = matrix;
    },
    update(dt, t, { camera, walkers }) {
      // Wheat bends away from everyone who walks through it, and from the camera.
      valley.setParting([...walkers, { x: camera.position.x, z: camera.position.z, radius: CAMERA_CLEARING }]);
      valley.update(dt, t, camera.position);
    },
    dispose: valley.dispose,
  };
}
