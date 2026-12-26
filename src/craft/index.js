import * as camera from './camera/index.js';
import * as form from './form/index.js';
import * as light from './light/index.js';
import * as motion from './motion/index.js';
import * as surface from './surface/index.js';
import * as world from './world/index.js';

/**
 * Each craft team has one entry point, `apply(stage)`, called once for every stage after its
 * pieces are in the scene, in this order: shapes, then materials, then scenery, then light,
 * then movement, then the picture. It may return { update(dt, t), dispose() }.
 *
 * `stage` holds { name, scene, camera, focus, look, env, renderer, quality, store, breathe, pieces }.
 * `focus` is the hero's position, kept up to date.
 * `pieces` has whichever of { world, hero, dragon } the stage uses.
 */
const teams = { form, surface, world, light, motion, camera };

export async function applyCraft(stage) {
  const only = new URLSearchParams(location.search).get('craft')?.split(',');
  const results = [];
  for (const [name, team] of Object.entries(teams)) {
    if (only && !only.includes(name)) continue;
    const assets = stage.store.forPiece(() => {});
    results.push(await team.apply({ ...stage, assets }));
    await stage.breathe();
  }
  const active = results.filter(Boolean);
  return {
    update(dt, t) {
      for (const part of active) part.update?.(dt, t);
    },
    dispose() {
      for (const part of active) part.dispose?.();
    },
  };
}
