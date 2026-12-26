import { Marigale, prepare } from './marigale/marigale.js';

/** Connects the dragon thread's Marigale, in ./marigale/, to the game. */
export async function create({ assets }) {
  const model = prepare(await assets.gltf('dragon/marigale.glb'));
  return { spawn: (options) => new Marigale(model, options) };
}
