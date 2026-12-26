import { Color, FogExp2 } from 'three';
import { QUALITY } from '../../render/quality.js';
import { SunRig } from './sun.js';

/** Light team: lighting, shadows, atmosphere. Owns every light, the sky and the fog of a stage. */
export async function apply({ scene, env, quality, focus, pieces }) {
  if (!pieces.world?.drawsSky) scene.background = new Color().copy(env.fogColor);
  scene.fog = new FogExp2(env.fogColor, env.fogDensity);
  const sun = new SunRig(scene, env, { shadowSize: QUALITY[quality].shadowSize });
  sun.update(focus);
  return { update: () => sun.update(focus) };
}
