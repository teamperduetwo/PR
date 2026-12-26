import { rememberRest } from '../../craft/motion/rig.js';
import { Harrowhorn, prepare } from './harrowhorn/harrowhorn.js';

/** Connects the dragon thread's Harrowhorn, in ./harrowhorn/, to the game. */
export async function create({ assets }) {
  const model = prepare(await assets.gltf('dragon/harrowhorn.glb'));
  rememberRest(model.scene);
  return { spawn: (options) => new Harrowhorn(model, options) };
}
