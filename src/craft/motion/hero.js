import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, drift, ease, mix, smooth, Spring, TAU, wrap } from './ease.js';
import { Feet } from './feet.js';
import { frame, Rig, X, Y, Z } from './rig.js';
import { Strands } from './strands.js';

const WALK = 1.4;
const RUN = 4.5;
const FORWARD = new Vector3(0, 0, 1);
const BACK = new Vector3(0, 0, -1);

/** How the hero moves at a walk and at a run. Everything between is a blend by speed. */
const GAITS = {
  walk: {
    rate: 0.98, duty: 0.61, lift: 0.075, heel: -0.34, toe: 0.85, curl: 0.35,
    crouch: 0.02, bob: 0.02, sway: 0.028, twist: 0.13, tip: 0.055, lean: 0.045,
    counter: 0.24, arm: 0.42, armBias: 0.02, elbow: 0.32, elbowSwing: 0.2, spread: 0.2, nod: 0.025,
  },
  run: {
    rate: 1.55, duty: 0.3, lift: 0.17, heel: -0.12, toe: 1.05, curl: 0.95,
    crouch: 0.055, bob: -0.05, sway: 0.012, twist: 0.24, tip: 0.05, lean: 0.33,
    counter: 0.46, arm: 0.86, armBias: 0.12, elbow: 1.42, elbowSwing: 0.32, spread: 0.3, nod: 0.05,
  },
};

/** Where the feet rest while standing, away from straight under the hips: nobody stands like a toy. */
const STAND = [{ x: 0.055, z: 0.06, turn: 0.3 }, { x: -0.04, z: -0.055, turn: -0.42 }];

/** The slow cycle of standing about, in seconds: weight on the right, then on the left, and back. */
const IDLE_CYCLE = 20;
/** Swings linger at their ends and hurry through the middle, so that each pose can be read. */
const linger = (v) => Math.tanh(1.5 * v) / Math.tanh(1.5);

const SIDES = ['L', 'R'];
const _q = new Quaternion();
const _r = new Quaternion();
const _e = new Euler();
const _v = new Vector3();
const _w = new Vector3();
const _target = new Vector3();
const _pivot = new Vector3();
const _pole = new Vector3();
const _hinge = new Vector3();
const _hand = new Vector3();
const _elbow = new Vector3();
const _from = new Quaternion();

const stillAir = (x, z, out) => out.set(0, 0, 0);

/** Moves the hero's skeleton. The game says where the hero is and how fast; this does the rest. */
export class HeroMotion {
  constructor(object, { heightAt = () => 0, windAt = stillAir } = {}) {
    this.object = object;
    this.rig = new Rig(object);
    const find = (name) => this.rig.find(name);
    this.hips = find('hips');
    this.spine = find('spine');
    this.chest = find('chest');
    this.neck = find('neck');
    this.head = find('head');
    this.sides = SIDES.map((letter, i) => ({
      sign: i ? -1 : 1, // her left is +X
      shoulder: find(`shoulder${letter}`), uarm: find(`uarm${letter}`), farm: find(`farm${letter}`),
      hand: find(`hand${letter}`), thigh: find(`thigh${letter}`), shin: find(`shin${letter}`),
      foot: find(`foot${letter}`), toe: find(`toe${letter}`),
      eye: find(`eye${letter}`), lid: find(`lid${letter}`), brow: find(`brow${letter}`),
      swing: new Spring(4.5, 0.75), bend: new Spring(4, 0.7, 0.3), wrist: new Spring(3, 0.45),
      ankle: new Vector3(), sole: new Quaternion(), pitch: 0, yaw: 0, elbowRest: new Vector3(), palmRest: new Quaternion(),
    }));
    const { rest } = this.rig;
    const homes = this.sides.map((side) => {
      const home = rest[side.foot].clone();
      side.ball = side.toe >= 0 ? rest[side.toe].clone().sub(home) : new Vector3(0, -home.y, 0.12);
      side.ball.y = -home.y;
      side.heel = new Vector3(0, -home.y, -0.04);
      side.home = home.clone();
      side.elbowRest.crossVectors(BACK, _v.copy(rest[side.hand]).sub(rest[side.uarm])).normalize();
      // Along the hand, and out of its palm.
      frame(_v.copy(rest[side.hand]).sub(rest[side.farm]), side.elbowRest, side.palmRest).invert();
      return home.setY(0);
    });
    this.legLength = rest[this.sides[0].thigh].y - rest[this.sides[0].foot].y;
    const { thigh, shin, foot } = this.sides[0];
    this.legReach = (rest[thigh].distanceTo(rest[shin]) + rest[shin].distanceTo(rest[foot])) * 0.985;
    this.feet = new Feet(homes, heightAt);
    this.toModel = new Matrix4();

    this.gait = { ...GAITS.walk, offsets: [0, 0.5], restless: 0.07, stand: STAND, stretch: this.legLength * 0.55 };
    this.motion = { speed: 0, turning: 0, grounded: true };
    this.speed = 0;
    this.go = 0;
    this.air = 0;
    this.airTime = 0;
    this.height = new Spring(3.2, 0.55);
    this.drop = new Spring(4, 1);
    this.lean = new Spring(2.2, 0.6);
    this.bank = new Spring(2.0, 0.7);
    this.headTurn = new Spring(1.6, 0.85);
    this.headTilt = new Spring(1.6, 0.85);
    this.lastSpeed = 0;
    this.lastY = object.position.y;
    this.rise = 0;
    this.time = 0;
    this.nextBlink = 1.2;
    this.blink = 0;
    this.glance = { x: 0, y: 0, next: 0 };
    this.cheer = 0;
    this.idleTime = 0;
    this.onHip = new Spring(1.1, 0.95);
    this.shading = new Spring(1.0, 0.95);
    this.leadLeg = 0;
    this.windAt = windAt;
    this.strands = this.#dress(find);
    this.lookAt = null; // a Vector3 in the world, or null to look ahead
  }

  /** Hair and cape, with the parts of the body that they slide over. */
  #dress(find) {
    const [left, right] = this.sides;
    const chain = (name, count) => Array.from({ length: count }, (_, i) => find(`${name}${i + 1}`));
    const body = (a, b, radius) => ({ a, b, radius });
    const torso = [body(this.hips, this.chest, 0.15), body(this.chest, this.neck, 0.15), body(left.shoulder, right.shoulder, 0.09)];
    const limbs = this.sides.flatMap((side) => [
      body(side.uarm, side.farm, 0.065), body(side.thigh, side.shin, 0.1), body(side.shin, side.foot, 0.08),
    ]);
    return [
      new Strands(this.rig, ['A', 'B', 'C', 'D', 'E'].map((column) => chain(`cape${column}`, 4)), {
        sheet: true, stiffness: (k) => 46 - 34 * k, air: (k) => 0.7 + 1.0 * k, flutter: (k) => 0.7 * k, wave: [3, 0.6], spread: 0.2,
        bend: (k) => 0.55 + 0.75 * k, damping: 2.4, bodies: [...torso, ...limbs],
      }),
      new Strands(this.rig, [chain('braid', 3)], {
        stiffness: 150, air: 0.22, flutter: 0.06, bend: 0.45, damping: 4, bodies: torso, seed: 1,
      }),
      new Strands(this.rig, [chain('knot', 3), chain('hairB', 2), chain('hairL', 2), chain('hairR', 2)], {
        stiffness: (k) => 420 - 220 * k, air: 0.9, weight: 0.25, flutter: 0.8, bend: 0.55, damping: 5, bodies: torso, seed: 2,
      }),
    ];
  }

  setMotion(motion) {
    Object.assign(this.motion, motion);
  }

  play(clip) {
    if (clip === 'happy') this.cheer = 1.6;
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    const { motion, object, rig } = this;
    this.time += dt;
    this.cheer = Math.max(0, this.cheer - dt);
    this.speed += (motion.speed - this.speed) * ease(12, dt);
    this.go += ((motion.speed > 0.25 ? 1 : 0) - this.go) * ease(9, dt);
    this.#blendGait();

    this.#fall(dt);
    object.updateWorldMatrix(true, false);
    this.toModel.copy(object.matrixWorld).invert();
    this.feet.update(dt, object.position, object.rotation.y, this.gait);

    if (dt > 0) {
      const push = clamp((this.speed - this.lastSpeed) / dt, -14, 14);
      this.lastSpeed = this.speed;
      this.lean.update(push * (push < 0 ? 0.034 : 0.02), dt); // leaning back to brake
      this.bank.update(clamp(motion.turning * Math.min(this.speed, RUN) * 0.026, -0.42, 0.42), dt);
    }

    rig.reset();
    this.#body(dt);
    rig.solve();
    this.#legs(dt);
    this.#arms(dt);
    this.#face(dt);
    for (const strand of this.strands) strand.update(dt, object.matrixWorld, this.toModel, this.windAt);
    rig.apply();
  }

  #blendGait() {
    const k = smooth(WALK * 1.1, RUN * 0.92, this.speed);
    const { walk, run } = GAITS;
    for (const key in walk) this.gait[key] = mix(walk[key], run[key], k);
    this.running = k;
    // Slower than a walk means shorter and slower steps; faster than a run, quicker ones.
    if (this.speed < WALK) this.gait.rate *= mix(0.72, 1, this.speed / WALK);
    if (this.speed > RUN) this.gait.rate *= Math.sqrt(this.speed / RUN);
    this.effort = smooth(0.1, WALK, this.speed);
  }

  /** Being in the air, and the weight that arrives on landing. */
  #fall(dt) {
    const { grounded } = this.motion;
    const y = this.object.position.y;
    if (dt > 0) this.rise = (y - this.lastY) / dt;
    this.lastY = y;
    if (!grounded) {
      // The leg that was swinging forward leads the jump.
      if (this.airTime === 0) this.leadLeg = this.feet.feet[1].swing >= 0 ? 1 : 0;
      this.airTime += dt;
      this.fallSpeed = this.rise;
    } else if (this.airTime > 0) {
      if (this.airTime > 0.12) {
        this.height.kick(clamp(this.fallSpeed * 0.32, -2.4, 0));
        this.feet.settle(this.object.position, this.object.rotation.y);
      }
      this.airTime = 0;
    }
    this.air += ((grounded ? 0 : 1) - this.air) * ease(grounded ? 22 : 13, dt);
    // Three poses make a jump: stretched on the way up, gathered at the top, reaching for the ground.
    const climb = clamp(this.rise / 5, -1, 1);
    this.rising = smooth(0.1, 0.8, climb);
    this.falling = smooth(0.1, 0.9, -climb);
    this.gathered = 1 - this.rising - this.falling;
  }

  #body(dt) {
    const { rig, gait, effort, time, air } = this;
    const beat = this.feet.phase * TAU;
    const middle = gait.duty * 0.5 * TAU; // when the left foot is right under the body
    const still = 1 - this.go;
    const ground = 1 - air;
    const active = effort * ground;
    const breath = Math.sin(time * 1.9);

    // Weight settles over one leg while standing, then slowly moves to the other.
    if (still < 0.02) this.idleTime = 0;
    else this.idleTime += dt;
    const idle = wrap(this.idleTime / IDLE_CYCLE);
    const shiftWeight = -Math.tanh(2.2 * Math.sin(idle * TAU)) * still * ground;
    const free = still * ground * (this.cheer > 0 ? 0 : 1);
    this.onHip.update(smooth(0.05, 0.1, idle) * smooth(0.47, 0.42, idle) * free, dt);
    this.shading.update(smooth(0.6, 0.63, idle) * smooth(0.84, 0.8, idle) * free, dt);
    this.shiftWeight = shiftWeight;

    let lowest = 0;
    for (const foot of this.feet.feet) lowest = Math.min(lowest, foot.position.y - this.object.position.y);
    this.drop.update(clamp(lowest, -0.25, 0) * 0.85 * ground, dt);
    const cheer = Math.sin(Math.min(1, this.cheer / 1.6) * Math.PI);

    const bob = gait.bob * Math.cos(2 * (beat - middle)) * active;
    const height =
      bob - gait.crouch * mix(0.55, 1, effort) * ground - 0.006 * Math.abs(shiftWeight) - 0.002 * breath * still +
      this.height.update(0, dt) + this.drop.value - Math.max(0, -this.lean.value) * 0.2 * ground;
    const sway = gait.sway * Math.cos(beat - middle) * active + shiftWeight * 0.045;
    rig.shift(this.hips, sway, Math.max(height, -this.legLength * 0.42), 0);

    // Standing in a gust, she leans against it.
    this.windAt(this.object.position.x, this.object.position.z, _v);
    const angle = this.object.rotation.y;
    const against = 0.013 * still * ground;
    const leanX = (_v.x * Math.cos(angle) - _v.y * Math.sin(angle)) * against;
    const leanZ = -(_v.x * Math.sin(angle) + _v.y * Math.cos(angle)) * against;

    const twist = -gait.twist * Math.cos(beat) * active + shiftWeight * 0.09;
    const tip = gait.tip * Math.cos(beat - middle) * active + shiftWeight * 0.1;
    const lean = gait.lean * active + this.lean.value + leanZ;
    const squash = clamp(-this.height.value * 2.2, -0.15, 0.6);

    rig.turn(this.hips, Z, tip + leanX - this.bank.value * 0.5);
    rig.turn(this.hips, X, lean * 0.45 + squash * 0.3 + air * (0.22 * this.gathered - 0.06 * this.rising));
    rig.turn(this.hips, Y, twist);

    // The ribs answer the hips: they turn and tip the other way.
    const counter = gait.counter * Math.cos(beat - 0.25) * active;
    rig.turn(this.spine, Z, -tip * 0.8 - this.bank.value * 0.3);
    rig.turn(this.spine, X, lean * 0.3 + squash * 0.35 + 0.01 * breath * still);
    rig.turn(this.spine, Y, -twist * 0.7 + counter * 0.4);
    rig.turn(this.chest, Z, -tip * 0.6 - this.bank.value * 0.15);
    rig.turn(this.chest, X, lean * 0.25 + squash * 0.2 - 0.022 * breath * mix(0.4, 1, still) - cheer * 0.12);
    rig.turn(this.chest, Y, counter * 0.6 - twist * 0.3);
    this.counter = counter;
    this.breath = breath;
    this.squash = squash;
    this.cheering = cheer;

    // The head stays calm: it takes back most of what the body does, then looks around.
    const pitch = lean + squash * 0.85 - cheer * 0.12;
    this.#attention(dt);
    const nod = gait.nod * Math.cos(2 * (beat - middle) - 0.9) * active;
    const shade = clamp(this.shading.value, 0, 1);
    const yaw = this.headTurn.value * (1 - shade * 0.5) - counter * 0.92 - shade * 0.22;
    const tilt = this.headTilt.value * (1 - shade) - shade * 0.06 - pitch * 0.82 + nod;
    const roll = tip * 0.35 + this.bank.value * 0.45 + drift(time * 0.5, 3) * 0.03 * still - shiftWeight * 0.03;
    for (const [bone, share] of [[this.neck, 0.4], [this.head, 0.6]]) {
      rig.turn(bone, Z, roll * share);
      rig.turn(bone, X, tilt * share);
      rig.turn(bone, Y, yaw * share);
    }
  }

  /** Where the head wants to point: at something nearby, into a turn, or just around. */
  #attention(dt) {
    const still = 1 - this.go;
    let yaw = drift(this.time * 0.42, 1) * 0.42 * still + clamp(this.motion.turning * 0.09, -0.5, 0.5) * this.go;
    let tilt = drift(this.time * 0.37, 2) * 0.07 * still;
    if (this.lookAt) {
      _v.copy(this.lookAt).applyMatrix4(this.toModel).sub(this.rig.rest[this.head]);
      const angle = Math.atan2(_v.x, _v.z);
      const distance = _v.length();
      const interest = smooth(2.3, 1.3, Math.abs(angle)) * smooth(9, 5, distance) * mix(1, 0.35, this.go);
      yaw = mix(yaw, clamp(angle, -1.1, 1.1), interest);
      tilt = mix(tilt, clamp(-Math.asin(clamp(_v.y / distance, -1, 1)), -0.5, 0.5), interest);
    }
    this.headTurn.update(yaw, dt);
    this.headTilt.update(tilt, dt);
  }

  #legs(dt) {
    const { rig, gait, air } = this;
    let sink = 0;
    this.sides.forEach((side, i) => {
      const foot = this.feet.feet[i];
      // How far the foot rolls: heel first on landing, up on the toes on leaving.
      let pitch;
      let curl = 0;
      const active = this.effort;
      if (foot.swing >= 0) {
        const s = foot.swing;
        pitch = mix(gait.toe, gait.heel, smooth(0.05, 0.92, s)) * active;
        curl = Math.sin(Math.PI * Math.min(1, s * 1.25)) * foot.strength;
      } else {
        const s = foot.stance;
        pitch = (gait.heel * (1 - smooth(0, 0.22, s)) + gait.toe * smooth(0.5, 1, s) ** 1.3) * active * this.go;
      }
      side.pitch = mix(pitch, 0.9 * this.rising + 0.55 * this.gathered + 0.12 * this.falling, air);

      _target.copy(foot.position);
      _target.applyMatrix4(this.toModel);
      const yaw = foot.heading - this.object.rotation.y;
      _q.setFromAxisAngle(Y, yaw);
      _r.setFromAxisAngle(X, side.pitch);
      const pivot = side.pitch > 0 ? side.ball : side.heel;
      _pivot.copy(pivot).negate().applyQuaternion(_r).add(pivot);
      _pivot.y += side.home.y;
      _target.add(_pivot.applyQuaternion(_q));
      _target.y += foot.lift * (gait.lift + curl * gait.curl * 0.09);
      if (foot.swing >= 0) _target.z -= curl * gait.curl * 0.05;

      if (air > 0.001) {
        const { rising, gathered, falling } = this;
        const running = smooth(0.5, 3, this.speed);
        const leads = i === this.leadLeg;
        const up = leads ? 0.34 * rising + 0.4 * gathered + 0.06 * falling : 0.04 * rising + 0.32 * gathered + 0.12 * falling;
        const along = leads ? 0.42 * rising + 0.4 * gathered + 0.34 * falling : -0.62 * rising - 0.42 * gathered - 0.12 * falling;
        _v.copy(side.home);
        _v.y += this.legLength * up;
        _v.z += this.legLength * mix(leads ? 0.12 : -0.08, along, running);
        _target.lerp(_v, air);
      }

      side.ankle.copy(_target);
      side.sole.copy(_q).multiply(_r);
      side.yaw = yaw;
      // A foot that carries weight must not be dragged, so the hips sink until the leg is long enough.
      if (foot.swing < 0) sink = Math.max(sink, rig.shortfall(side.thigh, _target, this.legReach));
    });
    if (sink > 0) {
      rig.moved[this.hips].y -= Math.min(sink, this.legLength * 0.16) * (1 - air);
      rig.solve();
    }
    this.sides.forEach((side, i) => {
      const foot = this.feet.feet[i];
      _pole.set(side.sign * 0.1 + Math.sin(side.yaw) * 0.6, 0, 1);
      rig.reach(side.thigh, side.shin, side.foot, side.ankle, FORWARD, _pole);
      rig.setWorld(side.foot, side.sole);
      if (side.toe >= 0 && side.pitch > 0) {
        const flat = foot.swing >= 0 ? smooth(0.45, 0, foot.swing) : 1;
        _r.setFromAxisAngle(X, -side.pitch * 0.85 * flat * (1 - air));
        rig.setWorld(side.toe, _q.copy(rig.world[side.foot]).multiply(_r));
      }
    });
  }

  #arms(dt) {
    const { rig, gait, effort, air, time } = this;
    const beat = this.feet.phase * TAU;
    const active = effort * (1 - air);
    const cheer = this.cheering;
    for (const side of this.sides) {
      const { sign } = side;
      // Each arm goes forward with the other side's leg, a little later than the leg.
      const forward = linger(-sign * Math.cos(beat - 0.18));
      const reaching = (sign > 0) === (this.leadLeg === 1) ? 1 : -1; // in a jump, against the leading leg
      const jump = air * smooth(0.5, 3, this.speed) * reaching * (0.95 * this.rising + 0.5 * this.gathered) - air * 0.15 * this.falling;
      const wander = drift(time * 0.8, side.sign + 5) * 0.035 * (1 - this.go);
      const swing = side.swing.update(
        forward * gait.arm * active + gait.armBias * active - 0.05 + wander + this.squash * 0.7 -
          this.lean.value * 0.9 + jump + cheer * 1.9, dt);
      const bend = side.bend.update(
        mix(0.3, gait.elbow, effort) * (1 - 0.65 * air * this.falling) + (forward * 0.5 + 0.5) * gait.elbowSwing * active * 1.4 + air * (0.35 + 0.4 * this.gathered) +
          this.squash * 0.5 + cheer * 0.7, dt);
      const spread =
        gait.spread * mix(0.85, 1, effort) + 0.012 * this.breath + air * (0.35 + 0.35 * this.gathered + 1.0 * this.falling) + this.squash * 0.3 + cheer * 0.35;

      rig.turn(side.shoulder, Z, sign * (0.03 * this.breath * (1 - effort) + air * 0.12 + cheer * 0.2 + (sign < 0 ? this.shading.value * 0.3 : 0)));
      rig.turn(side.shoulder, Y, -sign * swing * 0.12);
      rig.setWorld(side.shoulder, _q.copy(rig.world[this.chest]).multiply(rig.turned[side.shoulder]));

      // Directions first in the chest's own frame, then carried along with it.
      const inward = this.running * 0.2 + 0.12;
      _r.setFromEuler(_e.set(-swing, 0, sign * spread, 'ZXY'));
      _v.set(0, -1, 0).applyQuaternion(_r);
      _hinge.set(1, 0, sign * inward * 0.4).normalize().applyQuaternion(_r);
      _q.setFromAxisAngle(_hinge, -bend);
      _w.copy(_v).applyQuaternion(_q);
      const inside = sign * -inward * Math.sin(bend) * 0.55;
      _w.x += inside;
      _w.normalize();
      const chest = rig.world[this.chest];
      // The joint folds about the same axis at rest, whichever way the arm is modelled.
      _hinge.multiplyScalar(-1).applyQuaternion(chest);
      rig.aim(side.uarm, side.farm, _v.applyQuaternion(chest), side.elbowRest, _hinge);
      rig.aim(side.farm, side.hand, _w.applyQuaternion(chest), side.elbowRest, _hinge);
      // Turn the forearm so that the palm faces the body, thumb up, instead of the sky.
      const roll = sign * mix(0.2, 0.85, clamp(bend / 1.5, 0, 1));
      _r.setFromAxisAngle(_w, roll * 0.45);
      rig.setWorld(side.farm, _r.multiply(rig.world[side.farm]));

      const lag = side.wrist.update(-side.swing.velocity * 0.05, dt);
      if (side.hand >= 0) {
        _r.setFromAxisAngle(X, clamp(lag, -0.5, 0.5));
        _q.setFromAxisAngle(_w, roll * 0.55).multiply(rig.world[side.farm]);
        rig.setWorld(side.hand, _q.multiply(_r));
      }
    }
    // Her right hand is the free one: the cape and the shoulder guard are on the left.
    const right = this.sides[1];
    if (right.hand < 0) return;
    const { sign } = right;
    this.#hold(right, this.hips, _hand.set(sign * 0.15, 0.1, 0.035), this.onHip.value,
      _v.set(-sign * 0.35, -0.45, 0.8), _w.set(-sign, 0, -0.35), _pole.set(sign, 0.1, -0.55));
    this.#hold(right, this.head, _hand.set(sign * 0.135, 0.165, 0.15), this.shading.value,
      _v.set(-sign * 0.95, 0.22, 0.12), _w.set(0, 1, -0.25), _pole.set(sign, -0.85, -0.05));
  }

  /**
   * Brings a hand to a place on the body, by `amount`. `place` is measured from the bone `on`,
   * `along` is where the fingers point and `palm` where the palm faces, all turning with that bone.
   */
  #hold(side, on, place, amount, along, palm, pole) {
    const { rig } = this;
    if (amount < 0.002) return;
    amount = Math.min(amount, 1);
    const turn = rig.world[on];
    _target.copy(place).applyQuaternion(turn).add(rig.at[on]);
    const lifted = Math.sin(Math.PI * amount) * 0.05;
    _target.lerpVectors(rig.at[side.hand], _target, amount);
    _target.z += lifted; // around the body, not through it
    const before = _from.copy(rig.world[side.hand]);
    const elbow = _elbow.copy(rig.at[side.farm]).sub(rig.at[side.uarm]).normalize();
    elbow.lerp(pole.applyQuaternion(turn).normalize(), amount);
    rig.reach(side.uarm, side.farm, side.hand, _target, BACK, elbow);
    frame(along.applyQuaternion(turn), palm.applyQuaternion(turn), _r).multiply(side.palmRest);
    rig.setWorld(side.hand, before.slerp(_r, amount));
  }

  #face(dt) {
    const { rig, glance, time } = this;
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 1;
      // Now and then two in a row, as people do.
      this.nextBlink = wrap(Math.sin(time * 91.7) * 43.1) < 0.18 ? 0.28 : 1.8 + 3.4 * wrap(Math.sin(time * 57.3) * 917.3);
    }
    this.blink = Math.max(0, this.blink - dt / 0.17);
    const shut = Math.max(Math.sin(Math.PI * Math.sqrt(this.blink)), smooth(0.3, 1, this.cheering) * 0.55, this.shading.value * 0.3);

    glance.next -= dt;
    if (glance.next < 0) {
      glance.next = 0.7 + 2.2 * wrap(Math.sin(time * 31.1) * 311.7);
      glance.goalX = (wrap(Math.sin(time * 17.9) * 731.3) - 0.5) * 0.3 * (1 - this.go * 0.7);
      glance.goalY = (wrap(Math.sin(time * 23.3) * 519.1) - 0.5) * 0.14;
    }
    glance.x += ((glance.goalX ?? 0) - glance.x) * ease(28, dt);
    glance.y += ((glance.goalY ?? 0) - glance.y) * ease(28, dt);
    // Eyes arrive before the head does.
    const lead = clamp(this.headTurn.velocity * 0.12, -0.25, 0.25);
    for (const side of this.sides) {
      rig.turn(side.eye, X, glance.y);
      rig.turn(side.eye, Y, glance.x + lead);
      rig.turn(side.lid, X, shut * 1.152 + clamp(glance.y, 0, 0.1));
      rig.turn(side.brow, X, -this.cheering * 0.12);
    }
  }
}
