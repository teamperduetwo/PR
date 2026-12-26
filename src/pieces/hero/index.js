import { rememberRest } from '../../craft/motion/rig.js';
import { create as createSvala } from './svala/index.js';

/** Connects the character thread's hero, in ./svala/, to the game. */
export async function create(context) {
  const hero = await createSvala(context, { file: 'hero/hero.glb' });
  rememberRest(hero.object);
  return hero;
}
