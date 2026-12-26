import { MathUtils, Vector3 } from 'three';
import { ease, turnTo } from '../../play/angles.js';
import { Pose } from './pose.js';

const HEIGHT = 1.6;
const DRAG_SPEED = 0.0042;
const LOWEST = -0.7;
const HIGHEST = 1.2;
const NEAREST = 6;
const FARTHEST = 18;
const REST_PITCH = 0.2;
const RECENTRE_AFTER = 1.4;
const CLEARANCE = 1.6;
const FOV = 52;
const FAST_FOV = 10;
const FAST = 22; // metres a second
const LEAN = 0.09; // radians of roll for each radian a second of turning
const MOST_LEAN = 0.14;

/**
 * Behind a flying dragon. The nose leads and the camera follows a little late, so turns and dives
 * read clearly. Dragging looks around freely; letting go brings the view back behind.
 */
export class FlyView {
  constructor(space, settings) {
    this.space = space;
    this.settings = settings;
    this.pose = new Pose(FOV);
    this.centre = new Vector3();
    this.heading = 0; // where the camera follows
    this.climb = 0; // radians, upwards
    this.lookHeading = 0; // added by dragging
    this.lookPitch = 0;
    this.distance = this.wantedDistance = 9;
    this.sinceDrag = Infinity;
    this.rush = 0;
    this.roll = 0;
    this.lift = 0;
  }

  enter(subject, heading) {
    this.heading = heading;
    this.lookHeading = this.lookPitch = this.roll = this.rush = this.lift = 0;
    this.climb = climbOf(subject);
    this.sinceDrag = Infinity;
    this.centre.copy(subject.position);
    this.centre.y += HEIGHT;
    this.#place(0);
  }

  update(dt, look, subject) {
    const calm = this.settings.reducedMotion;
    if (look.x || look.y) {
      this.sinceDrag = 0;
      this.lookHeading = MathUtils.euclideanModulo(this.lookHeading - look.x * DRAG_SPEED + Math.PI, Math.PI * 2) - Math.PI;
      this.lookPitch = MathUtils.clamp(this.lookPitch + look.y * DRAG_SPEED, LOWEST - REST_PITCH, HIGHEST - REST_PITCH);
    } else {
      this.sinceDrag += dt;
    }
    if (this.sinceDrag > RECENTRE_AFTER) {
      const back = 1 - ease(1.8, dt);
      this.lookHeading *= back;
      this.lookPitch *= back;
    }
    this.wantedDistance = MathUtils.clamp(this.wantedDistance * 1.12 ** look.zoom, NEAREST, FARTHEST);
    this.distance += (this.wantedDistance - this.distance) * ease(6, dt);

    this.heading += turnTo(this.heading, subject.heading) * ease(calm ? 5 : 2.6, dt);
    this.climb += (climbOf(subject) - this.climb) * ease(2, dt);
    const { velocity } = subject;
    const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
    this.rush += ((calm ? 0 : Math.min(1, speed / FAST)) - this.rush) * ease(1.5, dt);
    const lean = calm ? 0 : MathUtils.clamp(-subject.turning * LEAN, -MOST_LEAN, MOST_LEAN);
    this.roll += (lean - this.roll) * ease(2.5, dt);

    const { position } = subject;
    const follow = ease(12, dt);
    this.centre.x += (position.x - this.centre.x) * follow;
    this.centre.y += (position.y + HEIGHT - this.centre.y) * follow;
    this.centre.z += (position.z - this.centre.z) * follow;
    this.#place(dt);
  }

  #place(dt) {
    const heading = this.heading + this.lookHeading;
    // Half of the climb: the camera drops below a rising dragon without losing the horizon.
    const wanted = MathUtils.clamp(REST_PITCH - this.climb * 0.5 + this.lookPitch, LOWEST, HIGHEST);
    const distance = this.distance * (1 + 0.15 * this.rush);
    const lift = Math.max(0, this.space.lowestPitch(this.centre, heading, distance, CLEARANCE) - wanted);
    this.lift = lift > this.lift ? lift : this.lift + (lift - this.lift) * ease(2, dt);
    const pitch = wanted + this.lift;
    const flat = Math.cos(pitch) * distance;
    this.pose.position.set(
      this.centre.x - Math.sin(heading) * flat,
      this.centre.y + Math.sin(pitch) * distance,
      this.centre.z - Math.cos(heading) * flat,
    );
    this.pose.aim(heading, pitch, this.roll);
    this.pose.fov = FOV + FAST_FOV * this.rush ** 2;
  }
}

const climbOf = ({ velocity }) => Math.atan2(velocity.y, Math.max(3, Math.hypot(velocity.x, velocity.z)));
