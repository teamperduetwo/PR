import { PerspectiveCamera, Vector3 } from 'three';

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** The camera over the battlefield. It frames what matters; dragging turns it and the wheel zooms. */
export class FieldCamera {
  constructor(ground) {
    this.ground = ground;
    this.camera = new PerspectiveCamera(36, 1, 0.5, 400);
    this.look = { x: 0, y: 0, zoom: 0 };
    this.target = new Vector3();
    this.wanted = { x: 0, z: 0, distance: 40, heading: 0, pitch: 0.82, lift: 0.6 };
    this.lift = 0.6;
    this.turn = 0;
    this.tilt = 0;
    this.zoom = 1;
    this.heading = 0;
    this.pitch = 0.82;
    this.distance = 40;
  }

  /** Aims `lift` metres above a place, from the side of `heading`. */
  frame(x, z, distance, heading, pitch = 0.82, lift = 0.6) {
    Object.assign(this.wanted, { x, z, distance, heading, pitch, lift });
  }

  resetView() {
    this.turn = this.tilt = 0;
    this.zoom = 1;
  }

  update(dt, input, snap = false) {
    const look = input.takeLook(this.look);
    this.turn -= look.x * 0.004;
    this.tilt = Math.min(0.55, Math.max(-0.5, this.tilt + look.y * 0.003));
    if (look.zoom) this.zoom = Math.min(1.5, Math.max(0.42, this.zoom * 1.1 ** look.zoom));
    const { wanted, target } = this;
    const slow = snap ? 1 : ease(2.6, dt);
    const quick = snap ? 1 : ease(9, dt);
    target.x += (wanted.x - target.x) * slow;
    target.z += (wanted.z - target.z) * slow;
    this.lift += (wanted.lift - this.lift) * slow;
    target.y = this.ground.heightAt(target.x, target.z) * 0.5 + this.lift;
    const heading = wanted.heading + this.turn;
    this.heading += Math.atan2(Math.sin(heading - this.heading), Math.cos(heading - this.heading)) * (look.x ? quick : slow);
    this.pitch += (Math.min(1.45, Math.max(0.3, wanted.pitch + this.tilt)) - this.pitch) * quick;
    this.distance += (wanted.distance * this.zoom - this.distance) * (look.zoom ? quick : slow);
    const flat = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(
      target.x + Math.sin(this.heading) * flat, target.y + Math.sin(this.pitch) * this.distance, target.z + Math.cos(this.heading) * flat,
    );
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
  }
}
