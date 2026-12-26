import { Color, FogExp2 } from 'three';
import { QUALITY } from '../../render/quality.js';
import { MovingShadow } from './movingShadow.js';
import { SunRig } from './sun.js';

/** Light team: lighting, shadows, atmosphere. Owns every light, the sky and the fog of a stage. */
export async function apply({ renderer, scene, env, quality, focus, pieces }) {
  const { world, hero, dragon } = pieces;
  if (!world?.drawsSky) scene.background = new Color().copy(env.fogColor);
  scene.fog = new FogExp2(env.fogColor, env.fogDensity);
  const sun = new SunRig(scene, env, { shadowSize: QUALITY[quality].shadowSize });
  const moving = world?.setMovingShadow
    ? new MovingShadow({ renderer, scene, env, world, movers: [hero.object, dragon.object] })
    : null;

  const update = () => {
    sun.update(focus);
    moving?.update(focus);
  };
  update();
  return { update, dispose: () => moving?.dispose() };
}
