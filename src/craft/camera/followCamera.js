import { PerspectiveCamera, Vector3 } from 'three';
import { ease, turnTo } from '../../play/angles.js';

const LOOK_HEIGHT = 1.35;
const DRAG_SPEED = 0.0042;
const MIN_DISTANCE = 2.6;
const MAX_DISTANCE = 11;
const CLEARANCE = 0.45;

/** The camera behind the hero. Drag to look, scroll to zoom; it drifts back behind while running. */
export class FollowCamera {
  constructor(world) {
    this.world = world;
    this.camera = new PerspectiveCamera(48, 1, 0.1, 2500);
    this.heading = 0;
    this.pitch = 0.2;
    this.distance = 5.4;
    this.wantedDistance = this.distance;
    this.target = new Vector3();
    this.sinceDrag = Infinity;
    this.look = { x: 0, y: 0, zoom: 0 };
  }

  snap(position, heading) {
    this.heading = heading;
    this.target.copy(position);
    this.target.y += LOOK_HEIGHT;
    this.#place();
  }

  update(dt, input, walker) {
    const look = input.takeLook(this.look);
    if (look.x || look.y) {
      this.sinceDrag = 0;
      this.heading -= look.x * DRAG_SPEED;
      this.pitch = Math.min(1.25, Math.max(-0.12, this.pitch + look.y * DRAG_SPEED));
    }
    this.sinceDrag += dt;
    if (look.zoom) {
      const zoomed = this.wantedDistance * 1.12 ** look.zoom;
      this.wantedDistance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, zoomed));
    }
    if (this.sinceDrag > 1.2 && walker.speed > 1) {
      const turn = turnTo(this.heading, walker.heading);
      // Someone running towards the camera wants to see that way, so the camera stays put.
      if (Math.abs(turn) < 2.2) this.heading += turn * ease(0.7, dt);
    }
    this.distance += (this.wantedDistance - this.distance) * ease(8, dt);

    const { position } = walker;
    const follow = ease(14, dt);
    this.target.x += (position.x - this.target.x) * follow;
    this.target.z += (position.z - this.target.z) * follow;
    this.target.y += (position.y + LOOK_HEIGHT - this.target.y) * ease(8, dt);
    this.#place();
  }

  #place() {
    const flat = Math.cos(this.pitch) * this.distance;
    const { position } = this.camera;
    position.set(
      this.target.x - Math.sin(this.heading) * flat,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z - Math.cos(this.heading) * flat,
    );
    position.y = Math.max(position.y, this.world.heightAt(position.x, position.z) + CLEARANCE);
    this.camera.lookAt(this.target);
  }
}
