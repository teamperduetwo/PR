import { Vector3 } from 'three';
import { clamp, ease, mix, shortTurn, wrap } from './ease.js';

const MOVING = 0.25; // metres a second
const _place = new Vector3();

/**
 * Decides where each foot is on the ground. A foot that carries weight stays exactly where
 * it was put down in the world, whatever the body does, and a lifted foot swings to where
 * the body will need it next. Works for any number of feet.
 *
 * Each foot offers, every frame:
 *   position  the foot's flat place in the world
 *   heading   which way it points, in the world
 *   stance    0 when it lands to 1 when it leaves, while carrying weight
 *   swing     0 when it leaves to 1 when it lands, while lifted (otherwise -1)
 *   lift      0 to 1, the height of the step
 */
export class Feet {
  constructor(homes, heightAt) {
    this.heightAt = heightAt;
    this.phase = 0;
    this.moving = false;
    this.velocity = new Vector3();
    this.last = new Vector3();
    this.lastHeading = 0;
    this.speed = 0;
    this.push = 0; // how quickly the body gains speed, below zero while braking
    this.turnSpeed = 0;
    this.started = false;
    this.feet = homes.map((home) => ({
      home: home.clone(),
      reach: Math.hypot(home.x, home.z),
      angle: Math.atan2(home.x, home.z),
      position: new Vector3(),
      from: new Vector3(),
      to: new Vector3(),
      heading: 0,
      fromHeading: 0,
      stance: 0.5,
      swing: -1,
      lift: 0,
      offset: 0,
      strength: 1,
      landed: false,
    }));
  }

  /** The place on the ground under a foot's hip, for a body at (x, z) with this heading. */
  #home(foot, x, z, heading, out) {
    out.x = x + Math.sin(heading + foot.angle) * foot.reach;
    out.z = z + Math.cos(heading + foot.angle) * foot.reach;
    out.y = this.heightAt(out.x, out.z);
    return out;
  }

  /** Puts every foot straight under the body, for example after a jump in place or a landing. */
  settle(position, heading) {
    for (const foot of this.feet) {
      this.#home(foot, position.x, position.z, heading, foot.position);
      foot.heading = heading;
      foot.swing = -1;
      foot.stance = 0.5;
      foot.lift = 0;
    }
    this.last.copy(position);
    this.lastHeading = heading;
    this.velocity.set(0, 0, 0);
  }

  /**
   * `gait` is { rate, duty, offsets, restless, stand, stretch }: strides a second, share of a stride on the
   * ground, when each foot starts, how far a standing foot may be from its place, where that is,
   * and how far ahead of its hip a foot may land.
   */
  update(dt, position, heading, gait) {
    if (!this.started || position.distanceTo(this.last) > 3) {
      this.settle(position, heading);
      this.started = true;
    }
    if (dt <= 0) return;
    const k = ease(18, dt);
    this.velocity.x += ((position.x - this.last.x) / dt - this.velocity.x) * k;
    this.velocity.z += ((position.z - this.last.z) / dt - this.velocity.z) * k;
    this.turnSpeed += (shortTurn(this.lastHeading, heading) / dt - this.turnSpeed) * k;
    this.last.copy(position);
    this.lastHeading = heading;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.push += ((speed - this.speed) / dt - this.push) * ease(20, dt);
    this.speed = speed;

    const wasMoving = this.moving;
    this.moving = speed > (wasMoving ? MOVING * 0.6 : MOVING);
    if (this.moving && !wasMoving) this.#begin(gait);
    if (this.moving) this.phase = wrap(this.phase + gait.rate * dt);

    this.feet.forEach((foot, i) => {
      foot.offset = gait.offsets[i];
      foot.landed = false;
      if (this.moving) this.#stride(foot, position, heading, gait);
      else this.#rest(foot, i, position, heading, gait, dt);
      foot.lift = foot.swing < 0 ? 0 : foot.strength * Math.sin(Math.PI * foot.swing ** 0.85);
    });
  }

  /** Starts walking with the foot that is furthest behind, or continues a step already begun. */
  #begin(gait) {
    let best = 0;
    let most = -Infinity;
    this.feet.forEach((foot, i) => {
      const behind =
        (this.last.x - foot.position.x) * this.velocity.x + (this.last.z - foot.position.z) * this.velocity.z;
      const score = foot.swing >= 0 ? 100 : behind;
      if (score > most) [most, best] = [score, i];
    });
    const foot = this.feet[best];
    const swing = Math.max(0, foot.swing);
    this.phase = wrap(gait.duty + swing * (1 - gait.duty) - gait.offsets[best] + 1e-3);
  }

  #stride(foot, position, heading, gait) {
    const { rate, duty } = gait;
    const p = wrap(this.phase + foot.offset);
    if (p < duty) {
      if (foot.swing >= 0) this.#land(foot);
      foot.stance = p / duty;
      return;
    }
    const swing = (p - duty) / (1 - duty);
    if (foot.swing < 0) this.#leave(foot, 1);
    foot.swing = Math.max(foot.swing, swing);
    foot.strength = Math.min(1, foot.strength + 0.1);
    // Land half a stance ahead of the hip, so that the foot passes under it at mid-stance.
    const left = (1 - swing) * (1 - duty) / rate;
    // While braking, the hurry of a moment ago must not throw the leg out further than it can go.
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const half = Math.min((duty / rate) * 0.5, gait.stretch / Math.max(speed, 0.1));
    let ahead = left + half;
    // Nor may it land beyond the place where the body will have stopped.
    if (this.push < -1) ahead = Math.min(ahead, speed / (-2 * this.push) + half * 0.3);
    const turned = heading + clamp(this.turnSpeed * left, -0.9, 0.9);
    this.#home(foot, position.x + this.velocity.x * ahead, position.z + this.velocity.z * ahead, turned, foot.to);
    this.#carry(foot, turned);
  }

  /** Standing still: finish the step in the air, then tidy up one foot at a time. */
  #rest(foot, i, position, heading, gait, dt) {
    const stand = gait.stand?.[i];
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const x = stand?.x ?? 0;
    const z = stand?.z ?? 0;
    this.#home(foot, position.x + cos * x + sin * z, position.z - sin * x + cos * z, heading, _place);
    heading += stand?.turn ?? 0;
    if (foot.swing >= 0) {
      foot.to.lerp(_place, ease(14, dt)); // the step was meant for somewhere else until now
      foot.swing += dt / 0.3;
      if (foot.swing >= 1) this.#land(foot);
      else this.#carry(foot, heading);
      return;
    }
    foot.stance += (0.5 - foot.stance) * ease(8, dt);
    const others = this.feet.some((other) => other !== foot && other.swing >= 0 && !this.#opposite(other, foot, gait));
    if (others) return;
    const away = Math.hypot(foot.position.x - _place.x, foot.position.z - _place.z);
    const twisted = Math.abs(shortTurn(foot.heading, heading));
    if (away > gait.restless || twisted > 0.45) {
      this.#leave(foot, clamp(away * 3 + twisted * 0.5, 0.25, 0.7));
      foot.to.copy(_place);
    }
  }

  /** Feet that may be in the air together: diagonal pairs of a four-legged walker. */
  #opposite(a, b, gait) {
    return this.feet.length > 2 && a.home.x * b.home.x < 0 && a.home.z * b.home.z < 0;
  }

  #leave(foot, strength) {
    foot.from.copy(foot.position);
    foot.fromHeading = foot.heading;
    foot.swing = 0;
    foot.strength = strength;
  }

  #land(foot) {
    foot.position.copy(foot.to);
    foot.position.y = this.heightAt(foot.to.x, foot.to.z);
    foot.swing = -1;
    foot.stance = 0;
    foot.landed = true;
  }

  #carry(foot, heading) {
    const s = clamp(foot.swing, 0, 1);
    const k = s * s * (3 - 2 * s);
    foot.position.lerpVectors(foot.from, foot.to, k);
    // Follow the ground between the two places, so that a foot clears a rise.
    foot.position.y = Math.max(mix(foot.from.y, foot.to.y, k), this.heightAt(foot.position.x, foot.position.z));
    foot.heading = foot.fromHeading + shortTurn(foot.fromHeading, heading) * k;
  }
}
