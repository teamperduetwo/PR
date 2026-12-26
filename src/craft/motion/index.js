/** Motion team: rigging, animation, simulation (cloth, hair, wind). */
import { Vector2, Vector3 } from 'three';
import { advanceWind, windAt } from '../world/wind.js';
import { DragonMotion } from './dragon.js';
import { HeroMotion } from './hero.js';

export { DragonMotion, HeroMotion };

const hasBone = (object, name) => {
  let found = false;
  object.traverse((node) => (found ||= node.isBone && node.name === name));
  return found;
};

/**
 * Lets `motion` move a piece's skeleton from now on. The game keeps calling setMotion and
 * play as before. `piece.motion` tells the piece that it can stop posing its own bones.
 */
export function drive(piece, motion) {
  const { setMotion, play } = piece;
  piece.motion = motion;
  piece.setMotion = (state) => {
    motion.setMotion(state);
    setMotion?.call(piece, state);
  };
  piece.play = (clip, ...options) => {
    motion.play(clip);
    play?.call(piece, clip, ...options);
  };
  return motion;
}

export async function apply({ env, pieces }) {
  const { world, hero, dragon } = pieces;
  // The World team moves the wind along. Without it, for example with ?craft=motion, we do.
  const ownWind = !env.windTravel;
  env.windTravel ??= new Vector2();
  const surroundings = {
    heightAt: world ? (x, z) => world.heightAt(x, z) : () => 0,
    windAt: (x, z, out) => windAt(x, z, env.wind, env.windTravel, out),
  };

  const moving = [];
  const heroMotion = hero && hasBone(hero.object, 'hips') && drive(hero, new HeroMotion(hero.object, surroundings));
  const dragonMotion = dragon && hasBone(dragon.object, 'Hips') && drive(dragon, new DragonMotion(dragon.object, surroundings));
  if (heroMotion) moving.push(heroMotion);
  if (dragonMotion) moving.push(dragonMotion);

  // Friends look at each other.
  if (hero && dragonMotion) dragonMotion.lookAt = new Vector3();
  if (dragon && heroMotion) heroMotion.lookAt = new Vector3();
  const eyes = (object, height, out) => out.copy(object.position).setY(object.position.y + height);

  return {
    update(dt) {
      if (ownWind) advanceWind(env.windTravel, env.wind, dt);
      if (dragonMotion?.lookAt) eyes(hero.object, 1.35, dragonMotion.lookAt);
      if (heroMotion?.lookAt) eyes(dragon.object, dragonMotion ? dragonMotion.eyeHeight : 1.2, heroMotion.lookAt);
      for (const motion of moving) motion.update(dt);
    },
  };
}
