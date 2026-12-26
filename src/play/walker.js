import { Vector3 } from 'three';
import { ease, turnTo } from './angles.js';

const GRAVITY = 18;

/** Moves something with feet over the ground of a world piece. Used by the hero and by dragons. */
export class Walker {
  constructor(world, { radius, turnRate = 12, acceleration = 9 }) {
    this.world = world;
    this.radius = radius;
    this.turnRate = turnRate;
    this.acceleration = acceleration;
    this.position = new Vector3();
    this.velocity = new Vector3();
    this.heading = 0;
    this.turning = 0;
    this.grounded = true;
  }

  place({ x, z }, heading) {
    this.position.set(x, this.world.heightAt(x, z), z);
    this.velocity.set(0, 0, 0);
    this.heading = heading;
    this.grounded = true;
  }

  /** Speed over the ground, in metres a second. */
  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  /** `wantX` and `wantZ` are the wanted velocity in metres a second. */
  update(dt, wantX, wantZ, jumpSpeed = 0) {
    const { position, velocity } = this;
    const blend = ease(this.acceleration, dt);
    velocity.x += (wantX - velocity.x) * blend;
    velocity.z += (wantZ - velocity.z) * blend;

    const fromX = position.x;
    const fromZ = position.z;
    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    this.world.collide(position, this.radius);
    if (!this.world.walkable(position.x, position.z)) {
      position.x = fromX;
      position.z = fromZ;
    }
    if (dt > 0) {
      // Walking into a wall stops you, so the legs stop too.
      const movedX = (position.x - fromX) / dt;
      const movedZ = (position.z - fromZ) / dt;
      if (Math.hypot(movedX, movedZ) < this.speed) {
        velocity.x = movedX;
        velocity.z = movedZ;
      }
    }

    const ground = this.world.heightAt(position.x, position.z);
    if (this.grounded && jumpSpeed > 0) {
      velocity.y = jumpSpeed;
      this.grounded = false;
    }
    if (this.grounded) {
      position.y = ground;
    } else {
      velocity.y -= GRAVITY * dt;
      position.y += velocity.y * dt;
      if (position.y <= ground) {
        position.y = ground;
        velocity.y = 0;
        this.grounded = true;
      }
    }

    this.turning = 0;
    if (Math.hypot(wantX, wantZ) > 0.1) this.face(Math.atan2(wantX, wantZ), dt);
  }

  face(heading, dt) {
    const turn = turnTo(this.heading, heading) * ease(this.turnRate, dt);
    this.heading += turn;
    this.turning = dt > 0 ? turn / dt : 0;
  }

  applyTo(object) {
    object.position.copy(this.position);
    object.rotation.y = this.heading;
  }
}
