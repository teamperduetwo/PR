import { Quaternion, Vector3 } from 'three';
import { clamp } from './ease.js';
import { frame } from './rig.js';

const GRAVITY = 9.8;
const STEP = 1 / 90;

const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _q = new Quaternion();
const _aim = new Quaternion();
const _unturn = new Quaternion();
const _hinge = new Vector3();
const _rest = new Vector3();
const _air = new Vector3();

/** Where the segment a-b comes closest to p. Returns 0 at a, 1 at b. */
function nearest(p, a, b) {
  _c.copy(b).sub(a);
  const length = _c.lengthSq();
  return length < 1e-9 ? 0 : clamp(_a.copy(p).sub(a).dot(_c) / length, 0, 1);
}

/**
 * Hair, tails and capes: chains of bones that hang, swing and blow about. They aim for the
 * pose the bones already have this frame, so an animated tail keeps its own movement.
 *
 * It runs in the world, not in the model, so running, turning and jumping move the cloth
 * without any extra rules, and it feels the same wind as the grass. `chains` is a list of
 * lists of bone numbers. With `sheet`, neighbouring chains are joined into one cloth.
 *
 * Options, each a number or a function of 0 (root) to 1 (tip):
 *   stiffness  how strongly it keeps the pose it was given, per second squared
 *   air        how strongly the air drags it along, per second
 *   weight     share of real gravity
 *   flutter    how much moving air makes it ripple
 *   wave       how quickly the ripple runs: radians a second, still and per metre a second of air
 *   spread     how much later the ripple comes to each next chain; small makes broad folds
 *   thickness  how far it stays above the ground given by `heightAt`, in metres
 *   bend       the furthest a segment may turn from its posed direction, in radians
 */
export class Strands {
  constructor(rig, chains, { stiffness = 60, air = 1.2, weight = 1, flutter = 0.3, bend = 1.4, wave = [5, 1.5], spread = 0.7, sheet = false, damping = 1.5, bodies = [], heightAt = null, thickness = 0.05, seed = 0 }) {
    this.heightAt = heightAt;
    const at = (value, k) => (typeof value === 'function' ? value(k) : value);
    this.rig = rig;
    this.sheet = sheet;
    this.wave = wave;
    this.spread = spread;
    this.bodies = bodies.filter((body) => body.a >= 0 && body.b >= 0);
    this.damping = damping;
    this.time = seed * 7.31;
    this.fresh = true;
    this.chains = chains
      .filter((chain) => chain.length && chain.every((bone) => bone >= 0))
      .map((bones, column) => {
        const points = bones.map((bone) => rig.rest[bone].clone());
        const last = points.length - 1;
        const from = last > 0 ? points[last - 1] : rig.rest[rig.parent[bones[0]]];
        points.push(points[last].clone().multiplyScalar(2).sub(from));
        return {
          column, bones, parent: rig.parent[bones[0]],
          points: points.map((rest, j) => {
            const k = j / (points.length - 1);
            return {
              rest,
              at: new Vector3(), before: new Vector3(), goal: new Vector3(),
              length: j ? rest.distanceTo(points[j - 1]) : 0,
              stiffness: at(stiffness, k), air: at(air, k), weight: at(weight, k),
              flutter: at(flutter, k), bend: Math.cos(at(bend, k)),
              thickness: at(thickness, k), floor: -Infinity,
              // Cloth modelled close to the body may stay that close.
              gaps: this.bodies.map((body) => {
                const t = nearest(rest, rig.rest[body.a], rig.rest[body.b]);
                _b.lerpVectors(rig.rest[body.a], rig.rest[body.b], t);
                return Math.min(body.radius, rest.distanceTo(_b) * 0.98);
              }),
            };
          }),
        };
      });
    this.across = [];
    if (sheet) {
      for (let c = 1; c < this.chains.length; c++) {
        const [here, there] = [this.chains[c].points, this.chains[c - 1].points];
        const join = (a, b) => a && b && this.across.push({ a, b, length: a.rest.distanceTo(b.rest) });
        for (let j = 1; j < here.length; j++) {
          join(there[j], here[j]);
          join(there[j - 1], here[j]); // the diagonals keep the weave square
          join(there[j], here[j - 1]);
        }
      }
    }
    this.bodyEnds = this.bodies.map(() => [new Vector3(), new Vector3()]);
  }

  /** Call after the skeleton is posed. `windAt(x, z, out)` gives the wind in the world. */
  update(dt, matrix, inverse, windAt) {
    const { rig } = this;
    if (!this.chains.length) return;
    this.scale = _a.setFromMatrixColumn(matrix, 1).length();
    for (const chain of this.chains) {
      const root = chain.points[0];
      root.goal.copy(rig.at[chain.bones[0]]).applyMatrix4(matrix);
      if (root.at.distanceToSquared(root.goal) > 4) this.fresh = true;
    }
    this.bodies.forEach((body, i) => {
      this.bodyEnds[i][0].copy(rig.at[body.a]).applyMatrix4(matrix);
      this.bodyEnds[i][1].copy(rig.at[body.b]).applyMatrix4(matrix);
    });
    if (this.fresh) this.#hang(matrix);
    this.fresh = false;

    windAt(this.chains[0].points[0].goal.x, this.chains[0].points[0].goal.z, _air);
    this.windX = _air.x;
    this.windZ = _air.y;
    if (this.heightAt) {
      for (const { points } of this.chains) {
        for (const point of points) point.floor = this.heightAt(point.at.x, point.at.z) + point.thickness * this.scale;
      }
    }
    const steps = Math.min(8, Math.ceil(dt / STEP));
    for (let s = 0; s < steps; s++) this.#step(dt / steps, 1 / (steps - s), matrix);
    this.#pose(inverse);
  }

  /** The modelled shape, wherever the body is now. */
  #hang(matrix) {
    const { rig } = this;
    for (const { points, bones } of this.chains) {
      points.forEach((point, j) => {
        const bone = bones[Math.max(0, j - 1)];
        point.at.copy(point.rest).sub(rig.rest[bone]).applyQuaternion(rig.world[bone]).add(rig.at[bone]);
        point.at.applyMatrix4(matrix);
        point.before.copy(point.at);
      });
    }
  }

  #step(h, share, matrix) {
    this.time += h;
    const calm = Math.exp(-this.damping * h);
    _q.setFromRotationMatrix(matrix); // the model only ever has one scale, so this is safe
    for (const { points, bones, column } of this.chains) {
      const root = points[0];
      root.before.copy(root.at);
      root.at.lerp(root.goal, share);
      for (let j = 1; j < points.length; j++) {
        const point = points[j];
        const vx = (point.at.x - point.before.x) * calm;
        const vy = (point.at.y - point.before.y) * calm;
        const vz = (point.at.z - point.before.z) * calm;
        point.before.copy(point.at);

        const airX = this.windX - vx / h;
        const airY = -vy / h;
        const airZ = this.windZ - vz / h;
        const flow = Math.hypot(airX, airZ);
        const drag = 1 - Math.exp(-point.air * h);
        const ripple = Math.sin(this.time * (this.wave[0] + Math.min(flow, 9) * this.wave[1]) - j * 1.25 + column * this.spread) * point.flutter * flow * h;
        _rest.copy(point.rest).sub(points[j - 1].rest).applyQuaternion(this.rig.world[bones[j - 1]]).applyQuaternion(_q);
        const pull = 1 - Math.exp(-point.stiffness * h * h);
        const px = points[j - 1].at.x + _rest.x * this.scale;
        const py = points[j - 1].at.y + _rest.y * this.scale;
        const pz = points[j - 1].at.z + _rest.z * this.scale;
        const side = flow > 0.01 ? ripple * h / flow : 0;
        point.at.x += vx + airX * drag * h + (px - point.at.x) * pull - airZ * side;
        point.at.y += vy + airY * drag * h + (py - point.at.y) * pull - GRAVITY * point.weight * h * h + ripple * h * 0.7;
        point.at.z += vz + airZ * drag * h + (pz - point.at.z) * pull + airX * side;
      }
    }
    if (this.sheet) this.#smooth(1 - Math.exp(-30 * h));
    for (let pass = 0; pass < 3; pass++) {
      for (const link of this.across) this.#join(link);
      for (const { points, bones } of this.chains) {
        for (let j = 1; j < points.length; j++) {
          const point = points[j];
          this.#clear(point);
          this.#limit(points[j - 1], point, bones[j - 1]);
          if (point.at.y < point.floor) point.at.y = point.floor;
        }
      }
    }
  }

  /** Wool resists creasing: each thread drifts towards the line between its neighbours. */
  #smooth(amount) {
    for (let c = 0; c < this.chains.length; c++) {
      const { points } = this.chains[c];
      const left = this.chains[c - 1]?.points;
      const right = this.chains[c + 1]?.points;
      if (!left || !right) continue;
      for (let j = 1; j < points.length; j++) {
        // Compared with the modelled shape, so that its own curve is kept.
        _a.copy(left[j].at).add(right[j].at).multiplyScalar(0.5).sub(points[j].at);
        _b.copy(left[j].rest).add(right[j].rest).multiplyScalar(0.5).sub(points[j].rest);
        _b.applyQuaternion(this.rig.world[this.chains[c].parent]).applyQuaternion(_q).multiplyScalar(this.scale);
        _a.sub(_b).multiplyScalar(amount);
        points[j].at.add(_a);
        left[j].at.addScaledVector(_a, -0.5);
        right[j].at.addScaledVector(_a, -0.5);
      }
    }
  }

  /** Neighbouring threads of a cloth can fold together but hardly stretch apart. */
  #join({ a, b, length }) {
    _a.copy(b.at).sub(a.at);
    const now = _a.length() || 1e-6;
    const want = clamp(now, length * this.scale * 0.86, length * this.scale * 1.06);
    _a.multiplyScalar((0.5 * (now - want)) / now);
    a.at.add(_a);
    b.at.sub(_a);
  }

  #clear(point) {
    for (let i = 0; i < this.bodies.length; i++) {
      const [a, b] = this.bodyEnds[i];
      const t = nearest(point.at, a, b);
      _b.lerpVectors(a, b, t);
      _a.copy(point.at).sub(_b);
      const distance = _a.length();
      const gap = point.gaps[i] * this.scale;
      if (distance < gap && distance > 1e-6) {
        point.at.addScaledVector(_a, (gap - distance) / distance);
        point.before.lerp(point.at, 0.25); // rubbing against the body slows it
      }
    }
  }

  /** Keeps a segment its length, and within reach of the direction it was posed in. */
  #limit(previous, point, bone) {
    _a.copy(point.at).sub(previous.at).normalize();
    _rest.copy(point.rest).sub(previous.rest).applyQuaternion(this.rig.world[bone]).applyQuaternion(_q).normalize();
    const dot = _a.dot(_rest);
    if (dot < point.bend) {
      _c.copy(_a).addScaledVector(_rest, -dot).normalize();
      _a.copy(_rest).multiplyScalar(point.bend).addScaledVector(_c, Math.sqrt(1 - point.bend * point.bend));
    }
    point.at.copy(previous.at).addScaledVector(_a, point.length * this.scale);
  }

  #pose(inverse) {
    const { rig, chains } = this;
    for (const chain of chains) for (const point of chain.points) point.goal.copy(point.at).applyMatrix4(inverse);
    chains.forEach(({ bones, points, parent }, c) => {
      const left = chains[Math.max(0, c - 1)];
      const right = chains[Math.min(chains.length - 1, c + 1)];
      bones.forEach((bone, j) => {
        _b.copy(points[j + 1].goal).sub(points[j].goal);
        if (this.sheet && left !== right) {
          const l = left.points[j + 1] ?? points[j + 1];
          const r = right.points[j + 1] ?? points[j + 1];
          _hinge.copy(r.goal).sub(l.goal);
          _rest.copy(r.rest).sub(l.rest);
          _c.copy(points[j + 1].rest).sub(points[j].rest);
          frame(_c, _rest, _unturn).invert();
          rig.setWorld(bone, frame(_b, _hinge, _aim).multiply(_unturn));
        } else {
          _rest.copy(points[j + 1].rest).sub(points[j].rest).normalize();
          const above = j ? rig.world[bones[j - 1]] : rig.world[parent];
          _rest.applyQuaternion(above);
          _aim.setFromUnitVectors(_rest, _b.normalize()).multiply(above);
          rig.setWorld(bone, _aim);
        }
      });
    });
  }
}
