import { createNature } from './nature.js';

/** World team: terrain, foliage, water. Any world piece with a `land` description gets the full landscape. */
export async function apply({ scene, camera, focus, env, renderer, quality, breathe, pieces }) {
  const { world, dragon } = pieces, land = world?.land;
  if (!land) return undefined;
  const nature = await createNature({ land, env, renderer, quality, breathe });
  scene.add(nature.object);
  const pushers = [{ position: focus, radius: 0.75 }];
  if (dragon) pushers.push({ position: dragon.object.position, radius: 1.7 });
  nature.setPushers(pushers); nature.update(0, camera);
  return {
    update(dt) { nature.setPushers(pushers); nature.update(dt, camera); },
    dispose() { scene.remove(nature.object); nature.dispose(); },
  };
}
