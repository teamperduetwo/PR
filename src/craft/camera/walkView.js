import { MathUtils, Vector3 } from 'three';
import { ease, turnTo } from '../../play/angles.js';
import { Pose } from './pose.js';

const HEAD_HEIGHT = 1.45;
const SHOULDER = 0.13; // steps to the right, as a share of the distance, so the path ahead stays open
const DRAG_SPEED = 0.0042;
const LOWEST = -0.45;
const HIGHEST = 1.25;
const NEAREST = 2.6;
const FARTHEST = 11;
const CLEARANCE = 0.45;
const SLOPE_REACH = 7;
const MOST_OVER = 0.7;
const FOV = 48;
const RUN_FOV = 3;
const RUN_SPEED = 4.5;

/** Over the hero's shoulder, on foot. Drag to look, scroll to zoom; it drifts back behind while running. */
export class WalkView {
  constructor(space, settings) {
    this.space = space;
    this.settings = settings;
    this.pose = new Pose(FOV);
    this.head = new Vector3();
    this.wanted = new Vector3();
    this.heading = 0;
    this.pitch = 0.2;
    this.distance = this.wantedDistance = 5.4;
    this.sinceDrag = Infinity;
    this.lift = 0;
    this.over = 0;
    this.slope = 0;
    this.share = 1;
    this.rush = 0;
  }

  /** Jumps straight behind the subject. */
  enter({ position }, heading) {
    this.heading = heading;
    this.head.set(position.x, position.y + HEAD_HEIGHT, position.z);
    this.sinceDrag = Infinity;
    this.lift = Math.max(0, this.#neededPitch() - this.pitch);
    this.over = this.#neededOver();
    this.slope = this.#neededSlope();
    this.share = 1;
    this.#place(0);
  }

  update(dt, look, { position, heading, speed }) {
    if (look.x || look.y) {
      this.sinceDrag = 0;
      this.heading -= look.x * DRAG_SPEED;
      this.pitch = MathUtils.clamp(this.pitch + look.y * DRAG_SPEED, LOWEST, HIGHEST);
    } else {
      this.sinceDrag += dt;
    }
    this.wantedDistance = MathUtils.clamp(this.wantedDistance * 1.12 ** look.zoom, NEAREST, FARTHEST);
    this.distance += (this.wantedDistance - this.distance) * ease(8, dt);

    const calm = this.settings.reducedMotion;
    if (!calm && this.sinceDrag > 1.2 && speed > 1) {
      const turn = turnTo(this.heading, heading);
      // Someone running towards the camera wants to see that way, so the camera stays put.
      if (Math.abs(turn) < 2.2) this.heading += turn * ease(0.6, dt);
    }
    this.rush += ((calm ? 0 : Math.min(1, speed / RUN_SPEED)) - this.rush) * ease(2.5, dt);

    const follow = ease(14, dt);
    this.head.x += (position.x - this.head.x) * follow;
    this.head.z += (position.z - this.head.z) * follow;
    this.head.y += (position.y + HEAD_HEIGHT - this.head.y) * ease(8, dt);
    this.#place(dt);
  }

  #neededPitch() {
    return this.space.lowestPitch(this.head, this.heading, this.distance, CLEARANCE);
  }

  /** Looks up a little at rising ground, so the way ahead is in view. */
  #neededSlope() {
    if (this.settings.reducedMotion) return 0;
    return MathUtils.clamp(this.space.slopeAhead(this.head, this.heading, SLOPE_REACH) * 0.6, 0, 0.17);
  }

  #neededOver() {
    const over = this.space.pitchOverMovers(this.head, this.heading, this.distance) - this.pitch;
    return MathUtils.clamp(over, 0, MOST_OVER);
  }

  #place(dt) {
    // Rising ground lifts the camera at once and lets it down slowly.
    const lift = Math.max(0, this.#neededPitch() - this.pitch);
    this.lift = lift > this.lift ? lift : this.lift + (lift - this.lift) * ease(3, dt);
    this.over += (this.#neededOver() - this.over) * ease(4, dt);
    this.slope += (this.#neededSlope() - this.slope) * ease(1.5, dt);
    const raised = Math.max(this.lift, this.over);
    const placed = this.pitch + raised;
    const flat = Math.cos(placed) * this.distance;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const side = SHOULDER * this.distance;
    this.wanted.set(
      this.head.x - sin * flat - cos * side,
      this.head.y + Math.sin(placed) * this.distance,
      this.head.z - cos * flat + sin * side,
    );
    // A wall behind the hero brings the camera in at once, so the picture never shows its inside.
    const share = this.space.freeShare(this.head, this.wanted);
    this.share = share < this.share ? share : this.share + (share - this.share) * ease(3, dt);

    this.pose.position.lerpVectors(this.head, this.wanted, this.share);
    // On a slope the hero stays in place in the picture. Looking up at the sky lets the hero slide down.
    const keepHero = MathUtils.smoothstep(this.pitch, -0.1, 0.15);
    this.pose.aim(this.heading, this.pitch + raised * keepHero - this.slope);
    this.pose.fov = FOV + RUN_FOV * this.rush;
  }
}
