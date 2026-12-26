import { Matrix4, Quaternion, Vector3 } from 'three';

const _m = new Matrix4();
const _q = new Quaternion();
const _r = new Quaternion();
const _s = new Vector3();
const _x = new Vector3();
const _y = new Vector3();
const _z = new Vector3();
const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _pole = new Vector3();
const _dir = new Vector3();
const _knee = new Vector3();
const _tip = new Vector3();
const _direction = new Vector3();

export const X = new Vector3(1, 0, 0);
export const Y = new Vector3(0, 1, 0);
export const Z = new Vector3(0, 0, 1);

/** The rotation of a frame whose Y runs along `along` and whose X is as close as possible to `hinge`. */
export function frame(along, hinge, out) {
  _y.copy(along).normalize();
  _x.copy(hinge).addScaledVector(_y, -hinge.dot(_y));
  if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0).addScaledVector(_y, -_y.x);
  _x.normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/**
 * Notes how a model's bones stand before anything moves them. A piece that poses its own bones
 * calls this right after loading, so that a Rig made later still finds the pose it was made in.
 * Kept as plain arrays, because three copies userData through JSON when it clones a model.
 */
export function rememberRest(object) {
  object.traverse((node) => {
    if (node.isBone) node.userData.rest = { position: node.position.toArray(), quaternion: node.quaternion.toArray() };
  });
  return object;
}

function restore(object) {
  object.traverse(({ position, quaternion, userData }) => {
    if (!userData.rest) return;
    position.fromArray(userData.rest.position);
    quaternion.fromArray(userData.rest.quaternion);
  });
}

/**
 * Poses a skeleton in the space of its model: metres, Y up, facing +Z.
 *
 * Every rotation is a turn away from the rest pose, measured along the model's own axes and
 * carried by the parent bone. Which way each bone points in its file therefore doesn't matter.
 *
 * Each frame: reset(), then turn() and shift(), solve(), then aim() and reach(), then apply().
 */
export class Rig {
  constructor(object) {
    // The model may already be moving; everything here is measured from how it was made.
    restore(object);
    object.updateWorldMatrix(true, true);
    const toModel = new Matrix4().copy(object.matrixWorld).invert();
    this.object = object;
    this.bones = [];
    object.traverse((node) => node.isBone && this.bones.push(node));
    this.names = new Map(this.bones.map((bone, i) => [bone.name, i]));
    this.parent = this.bones.map((bone) => {
      let node = bone.parent;
      while (node && !node.isBone) node = node.parent;
      return node ? this.bones.indexOf(node) : -1;
    });

    const each = (make) => this.bones.map(make);
    this.restLocal = each((bone) => bone.quaternion.clone());
    this.restTurn = each(() => new Quaternion());
    this.restUnturn = each(() => new Quaternion());
    this.rest = each(() => new Vector3());
    this.toParent = each(() => new Matrix4());
    this.below = each((_, i) => this.bones.map((_, j) => j).filter((j) => this.#isUnder(j, i)));
    this.bones.forEach((bone, i) => {
      _m.multiplyMatrices(toModel, bone.matrixWorld).decompose(this.rest[i], this.restTurn[i], _s);
      this.restUnturn[i].copy(this.restTurn[i]).invert();
      this.toParent[i].multiplyMatrices(toModel, bone.parent.matrixWorld).invert();
    });

    this.turned = each(() => new Quaternion()); // relative to the parent bone
    this.moved = each(() => new Vector3());
    this.world = each(() => new Quaternion()); // relative to the model
    this.at = each((_, i) => this.rest[i].clone());
  }

  #isUnder(i, ancestor) {
    for (let j = this.parent[i]; j >= 0; j = this.parent[j]) if (j === ancestor) return true;
    return false;
  }

  /** The bone's number, or -1 when this model has no such bone. */
  find(name) {
    return this.names.get(name) ?? -1;
  }

  reset() {
    for (let i = 0; i < this.bones.length; i++) {
      this.turned[i].identity();
      this.moved[i].set(0, 0, 0);
    }
  }

  /** Turns a bone by `angle` about an axis of the model. Later calls turn what earlier ones made. */
  turn(i, axis, angle) {
    if (i >= 0 && angle) this.turned[i].premultiply(_q.setFromAxisAngle(axis, angle));
  }

  shift(i, x, y, z) {
    if (i >= 0) this.moved[i].set(x, y, z);
  }

  #place(i) {
    const p = this.parent[i];
    const at = this.at[i];
    if (p < 0) {
      this.world[i].copy(this.turned[i]);
      at.copy(this.rest[i]).add(this.moved[i]);
    } else {
      this.world[i].multiplyQuaternions(this.world[p], this.turned[i]);
      at.copy(this.rest[i]).sub(this.rest[p]).add(this.moved[i]);
      at.applyQuaternion(this.world[p]).add(this.at[p]);
    }
  }

  solve() {
    for (let i = 0; i < this.bones.length; i++) this.#place(i);
  }

  /** Gives a bone an exact rotation in the model and moves everything below it along. */
  setWorld(i, rotation) {
    const p = this.parent[i];
    if (p < 0) this.turned[i].copy(rotation);
    else this.turned[i].copy(this.world[p]).invert().multiply(rotation);
    this.world[i].copy(rotation);
    for (const j of this.below[i]) this.#place(j);
  }

  /**
   * Points the bone at `i` so that its child `end` lies along `direction`, without twisting.
   * `restHinge` and `hinge` are the axis its joint folds about, at rest and now.
   */
  aim(i, end, direction, restHinge, hinge) {
    frame(_a.copy(this.rest[end]).sub(this.rest[i]), restHinge, _r).invert();
    frame(direction, hinge, _q).multiply(_r);
    this.setWorld(i, _r.copy(_q));
  }

  /**
   * Bends the two bones a and b so that c arrives at `target`. The middle joint moves
   * towards `pole`, a direction in the model; `restPole` is that direction in the rest pose.
   * Returns how far c is from the target when the limb is too short.
   */
  reach(a, b, c, target, restPole, pole) {
    const upper = _a.copy(this.rest[b]).sub(this.rest[a]).length();
    const lower = _a.copy(this.rest[c]).sub(this.rest[b]).length();
    _dir.copy(target).sub(this.at[a]);
    const wanted = Math.max(_dir.length(), 1e-5);
    _dir.multiplyScalar(1 / wanted);
    // Ease into full stretch, so that knees don't snap straight.
    const full = upper + lower;
    const soft = full * 0.02;
    const start = full - soft;
    let distance = wanted;
    if (wanted > start) distance = start + soft * (1 - Math.exp(-(wanted - start) / soft));
    distance = Math.max(distance, Math.abs(upper - lower) + 1e-4);

    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
    _knee.copy(this.at[a]).addScaledVector(_dir, along).addScaledVector(_pole, out);

    _b.crossVectors(_pole, _dir);
    const hinge = _s.copy(_b);
    const restHinge = _c.crossVectors(restPole, _a.copy(this.rest[c]).sub(this.rest[a]));
    const end = _tip.copy(this.at[a]).addScaledVector(_dir, distance);
    _direction.copy(_knee).sub(this.at[a]);
    this.aim(a, b, _direction, restHinge, hinge);
    _direction.copy(end).sub(_knee);
    this.aim(b, c, _direction, restHinge, hinge);
    return wanted - distance;
  }

  /** How far the body has to sink for a leg of this length, hanging from bone `i`, to reach `target`. */
  shortfall(i, target, length) {
    const x = target.x - this.at[i].x;
    const z = target.z - this.at[i].z;
    const flat = Math.min(x * x + z * z, length * length * 0.9);
    return this.at[i].y - target.y - Math.sqrt(length * length - flat);
  }

  /** Writes the pose into the bones. */
  apply() {
    for (let i = 0; i < this.bones.length; i++) {
      const bone = this.bones[i];
      bone.quaternion
        .copy(this.restLocal[i])
        .multiply(this.restUnturn[i])
        .multiply(this.turned[i])
        .multiply(this.restTurn[i]);
      const p = this.parent[i];
      if (this.moved[i].lengthSq() > 0 || p < 0) {
        _a.copy(this.rest[i]).add(this.moved[i]);
        bone.position.copy(_a.applyMatrix4(this.toParent[i]));
      }
    }
  }
}
