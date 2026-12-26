// Imported first: it upgrades three's shader code before any material is compiled.
import './atmosphere.js';
import { WorldLight } from './light.js';

export { moods } from './moods.js';

let current = null;

/** Light team: lighting, shadows, atmosphere. Owns every light, the sky and the fog of a stage. */
export async function apply(stage) {
  const light = new WorldLight(stage);
  current = light;
  await light.prepare();
  const shafts = stage.pieces?.world?.anchors?.shafts;
  if (shafts && !stage.pieces.world.drawsSky) light.setShafts(shafts);
  return {
    light,
    update: (dt, t) => light.update(dt, t, stage.focus),
    dispose() {
      light.dispose();
      if (current === light) current = null;
    },
  };
}

/** Changes the mood of the scene being played: golden, morning, day or dusk. A world that draws its own sky ignores it. */
export function setMood(name, seconds = 4) {
  current?.setMood(name, seconds);
}
