import { Walker } from './walker.js';

// The dragon walks at its friend's side, so that it never blocks the view from behind.
const SIDE = 3.6;
const BEHIND = 0.4;
const ARRIVED = 0.5;
const LEFT_BEHIND = 2.2;
const WALK_SPEED = 1.6;
const RUN_SPEED = 6;

/** A dragon that waits to be greeted, then follows its friend around the village. */
export class Companion {
  constructor(dragon, world, { position, heading = 0 }) {
    this.dragon = dragon;
    this.walker = new Walker(world, { radius: 1.1, turnRate: 3, acceleration: 4 });
    this.walker.place(position, heading);
    this.walker.applyTo(dragon.object);
    this.friend = false;
    this.moving = false;
    this.side = 1;
  }

  greet() {
    this.friend = true;
    this.dragon.play('happy');
  }

  /** `leader` is the Walker of the friend to follow. */
  update(dt, t, leader) {
    const { walker, dragon } = this;
    const dx = leader.position.x - walker.position.x;
    const dz = leader.position.z - walker.position.z;
    const distance = Math.hypot(dx, dz);

    const sin = Math.sin(leader.heading);
    const cos = Math.cos(leader.heading);
    // Stay on the side it is already on, unless it has clearly crossed over.
    const across = -dx * cos + dz * sin;
    if (Math.abs(across) > 1) this.side = Math.sign(across);
    const goX = dx + cos * this.side * SIDE - sin * BEHIND;
    const goZ = dz - sin * this.side * SIDE - cos * BEHIND;
    const toGo = Math.hypot(goX, goZ);
    if (toGo > LEFT_BEHIND) this.moving = this.friend;
    if (toGo < ARRIVED) this.moving = false;

    const speed = this.moving ? Math.min(RUN_SPEED, WALK_SPEED * Math.min(1, toGo) + toGo * 0.9) : 0;
    walker.update(dt, toGo > 0 ? (goX / toGo) * speed : 0, toGo > 0 ? (goZ / toGo) * speed : 0);
    if (!this.moving && distance < 12 && distance > 0.5) walker.face(Math.atan2(dx, dz), dt);
    walker.applyTo(dragon.object);
    dragon.setMotion({ speed: walker.speed, flying: false });
    dragon.update(dt, t);
  }
}
