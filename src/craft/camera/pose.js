import { Matrix4, Quaternion, Vector3 } from 'three';

const UP = new Vector3(0, 1, 0);
const origin = new Vector3();
const ahead = new Vector3();
const matrix = new Matrix4();
const tilt = new Quaternion();
const forward = new Vector3(0, 0, 1);

/** Where a camera stands, which way it looks and how wide it sees (vertical degrees). */
export class Pose {
  constructor(fov = 48) {
    this.position = new Vector3();
    this.quaternion = new Quaternion();
    this.fov = fov;
  }

  copy(pose) {
    this.position.copy(pose.position);
    this.quaternion.copy(pose.quaternion);
    this.fov = pose.fov;
    return this;
  }

  /** Looks along a heading; `pitch` is positive when looking down, `roll` when leaning right. */
  aim(heading, pitch, roll = 0) {
    const flat = Math.cos(pitch);
    ahead.set(Math.sin(heading) * flat, -Math.sin(pitch), Math.cos(heading) * flat);
    matrix.lookAt(origin, ahead, UP);
    this.quaternion.setFromRotationMatrix(matrix);
    if (roll) this.quaternion.multiply(tilt.setFromAxisAngle(forward, -roll));
    return this;
  }

  blend(from, to, amount) {
    this.position.lerpVectors(from.position, to.position, amount);
    this.quaternion.slerpQuaternions(from.quaternion, to.quaternion, amount);
    this.fov = from.fov + (to.fov - from.fov) * amount;
    return this;
  }
}
