import { Walker } from './walker.js';

const FOLLOW_NEAR = 3.2;
const FOLLOW_FAR = 5;
const WALK_SPEED = 1.6;
const RUN_SPEED = 5.2;

/** A dragon that waits to be greeted, then follows its friend around the village. */
export class Companion {
  constructor(dragon, world, { position, heading = 0 }) {
    this.dragon = dragon;
    this.walker = new Walker(world, { radius: 0.7, turnRate: 5, acceleration: 4 });
    this.walker.place(position, heading);
    this.walker.applyTo(dragon.object);
    this.friend = false;
    this.moving = false;
  }

  greet() {
    this.friend = true;
    this.dragon.play('happy');
  }

  update(dt, t, player) {
    const { walker, dragon } = this;
    const dx = player.x - walker.position.x;
    const dz = player.z - walker.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > FOLLOW_FAR) this.moving = this.friend;
    if (distance < FOLLOW_NEAR) this.moving = false;

    let speed = 0;
    if (this.moving) speed = Math.min(RUN_SPEED, WALK_SPEED + (distance - FOLLOW_NEAR) * 1.2);
    walker.update(dt, (dx / distance) * speed || 0, (dz / distance) * speed || 0);
    if (!this.moving && distance < 12 && distance > 0.5) walker.face(Math.atan2(dx, dz), dt);
    walker.applyTo(dragon.object);
    dragon.setMotion({ speed: walker.speed, flying: false });
    dragon.update(dt, t);
  }
}
