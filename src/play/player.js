import { Vector2 } from 'three';
import { Walker } from './walker.js';

const RUN_SPEED = 4.5;
const WALK_SPEED = 1.4;
const JUMP_SPEED = 6;

/** The hero under the player's control: WASD relative to the camera, Shift to walk, Space to jump. */
export class Player {
  constructor(hero, world, input) {
    this.hero = hero;
    this.input = input;
    this.walker = new Walker(world, { radius: 0.35 });
    this.move = new Vector2();
    this.walker.place(world.spawn.position, world.spawn.heading);
    this.walker.applyTo(hero.object);
  }

  get position() {
    return this.walker.position;
  }

  update(dt, t, cameraHeading) {
    const { walker, input, hero } = this;
    const move = input.readMove(this.move);
    const speed = input.walking ? WALK_SPEED : RUN_SPEED;
    const sin = Math.sin(cameraHeading);
    const cos = Math.cos(cameraHeading);
    const x = (sin * move.y - cos * move.x) * speed;
    const z = (cos * move.y + sin * move.x) * speed;
    walker.update(dt, x, z, input.jumping ? JUMP_SPEED : 0);
    walker.applyTo(hero.object);
    hero.setMotion({ speed: walker.speed, turning: walker.turning, grounded: walker.grounded });
    hero.update(dt, t);
  }
}
