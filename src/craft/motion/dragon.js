import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, drift, ease, mix, shortTurn, smooth, Spring, TAU, wrap } from './ease.js';
import { Feet } from './feet.js';
import { Rig, X, Y, Z } from './rig.js';
import { Strands } from './strands.js';
import { Wings } from './wings.js';

const FORWARD = new Vector3(0, 0, 1);
const BACK = new Vector3(0, 0, -1);

/**
 * Feet in this order: fore left, fore right, hind left, hind right. `travel` is how far a foot
 * stays down while the body passes over it, in leg lengths; the number of steps follows from it.
 */
const GAITS = {
  walk: { duty: 0.68, travel: 1.0, lift: 0.15, offsets: [0.75, 0.25, 0, 0.5], bob: 0.014, rock: 0.015, sway: 0.035, crouch: 0.04, roll: 0.05, flex: 0 },
  run: { duty: 0.36, travel: 1.25, lift: 0.34, offsets: [0.5, 0.4, 0, 0.9], bob: 0.06, rock: 0.11, sway: 0, crouch: 0.03, roll: 0.01, flex: 0.17 },
};
const WALK = 1.6;
const RUN = 4.6;

/** Eyelids close about this axis; from the eye in the Harrowhorn's sculpt. */
const LID = new Vector3(0, 1, 0).cross(new Vector3(0.8, 0.1, 0.6)).normalize().applyAxisAngle(X, 0.2);
const LID_OPEN = 0.1;
const LID_SHUT = 2.5;

/** Seconds that the greeting lasts. */
const SHOW_TIME = 3;

const stillAir = (x, z, out) => out.set(0, 0, 0);
const envelope = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

const _q = new Quaternion();
const _r = new Quaternion();
const _v = new Vector3();
const _target = new Vector3();
const _pole = new Vector3();

/**
 * Moves a dragon's skeleton, on the ground and in the air. The game moves `object` and calls
 * setMotion({ speed, flying }); climbing, turning and height above the ground are read from
 * how the object moves, so any path through the air gets banking, flaring and landing.
 *
 * For a natural start, keep the object on the ground for DragonMotion.takeoffDelay seconds
 * after setting `flying`, while she crouches.
 */
export class DragonMotion {
  static takeoffDelay = 0.42;

  constructor(object, { heightAt = () => 0, windAt = stillAir, seed = 0 } = {}) {
    this.object = object;
    this.heightAt = heightAt;
    this.windAt = windAt;
    this.seed = seed;
    const rig = (this.rig = new Rig(object));
    const find = (name) => rig.find(name);
    this.hips = find('Hips');
    this.spine = find('Spine');
    this.chest = find('Chest');
    this.neck = ['Neck', 'Neck2', 'Neck3', 'Neck4', 'Neck5', 'Head'].map(find).filter((bone) => bone >= 0);
    // A long neck bends most at its root and at the head, and only a little in between.
    this.neckReach = this.neck.map((_, i) => (i === this.neck.length - 1 ? -0.95 : Math.max(0, 1 - i / 2.2)));
    const total = this.neckReach.slice(0, -1).reduce((sum, part) => sum + part, 0);
    this.neckReach = this.neckReach.map((part) => (part > 0 ? (part * 0.95) / total : part));
    this.head = find('Head');
    this.jaw = find('Jaw');
    this.tail = Array.from({ length: 12 }, (_, i) => i + 1).map((i) => find(`Tail${i}`)).filter((bone) => bone >= 0);
    this.face = ['L', 'R'].map((letter, i) => ({
      eye: find(`Eye${letter}`), lid: find(`Lid${letter}`),
      axis: i ? new Vector3(LID.x, -LID.y, -LID.z) : LID,
    }));

    this.legs = ['ForeL', 'ForeR', 'HindL', 'HindR'].map((name) => {
      const fore = name.startsWith('Fore');
      const letter = name.slice(-1);
      const base = fore ? 'Fore' : 'Hind';
      const leg = {
        fore, sign: letter === 'L' ? 1 : -1,
        blade: fore ? find(`Scap${letter}`) : -1, top: find(name), middle: find(`${base}B${letter}`),
        hock: fore ? -1 : find(`HindC${letter}`), paw: find(`${base}Paw${letter}`), toe: find(`${base}Toe${letter}`),
        slide: 0, pose: new Vector3(), ankle: new Vector3(), sole: new Quaternion(), lean: new Quaternion(), pitch: 0,
      };
      leg.home = rig.rest[leg.paw].clone();
      leg.ball = rig.rest[leg.toe].clone().sub(leg.home).setY(-leg.home.y);
      leg.length = rig.rest[leg.top].distanceTo(leg.home);
      const end = fore ? leg.paw : leg.hock;
      leg.reach = (rig.rest[leg.top].distanceTo(rig.rest[leg.middle]) + rig.rest[leg.middle].distanceTo(rig.rest[end])) * 0.96;
      return leg;
    });
    this.eyeHeight = rig.rest[this.head].y;
    this.legLength = (this.legs[0].length + this.legs[2].length) / 2;
    this.bodyLength = this.legs[0].home.z - this.legs[2].home.z;
    this.feet = new Feet(this.legs.map((leg) => leg.home.clone().setY(0)), heightAt);
    this.wings = new Wings(rig, this.chest);
    this.wingPose = {
      beat: 0, sweep: 0, raise: 0, shut: 1, fingers: 0, twist: 0, camber: 0, uneven: 0,
      shiver: (i, sign) => this.#shiver(i, sign),
    };
    this.strands = new Strands(rig, [this.tail], {
      stiffness: (k) => 260 - 150 * k, air: (k) => 0.3 + 0.5 * k, weight: 0.12, flutter: 0.05,
      bend: 0.35, damping: 9, heightAt, thickness: (k) => this.legLength * (0.3 - 0.1 * k), seed,
    });

    this.gait = { ...GAITS.walk, offsets: [...GAITS.walk.offsets], rate: 1, restless: this.legLength * 0.2, stretch: this.legLength * 0.75 };
    this.motion = { speed: 0, flying: false };
    this.toModel = new Matrix4();
    this.last = object.position.clone();
    this.lastHeading = object.rotation.y;
    this.time = seed * 3.7;
    this.speed = 0;
    this.climb = 0;
    this.turning = 0;
    this.go = 0;
    this.air = 0; // 0 on the ground, 1 flying
    this.flightTime = 0;
    this.stroke = 0;
    this.power = 0;
    this.pace = 1.2;
    this.flare = 0;
    this.lift = 0;
    this.showing = 0;
    this.rustle = 5 + (seed % 3);
    this.sinceLanding = 10;
    this.height = new Spring(2.3, 0.5);
    this.pitch = new Spring(1.5, 0.8);
    this.roll = new Spring(1.1, 0.8);
    this.slope = new Spring(2.5, 1);
    this.level = new Spring(3, 1);
    this.shut = new Spring(1.9, 0.72, 1);
    this.flutter = new Spring(2.6, 0.4);
    this.gazeTurn = new Spring(0.75, 0.9);
    this.gazeTilt = new Spring(0.75, 0.9);
    this.nextBlink = 1;
    this.blink = 0;
    this.lookAt = null; // a Vector3 in the world, or null
  }

  setMotion(motion) {
    Object.assign(this.motion, motion);
  }

  play(clip) {
    if (clip === 'happy') this.showing = SHOW_TIME; // a proud greeting: chest up, wings open, a call
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    const { object, rig, motion } = this;
    this.time += dt;
    this.#sense(dt);
    this.#blendGait();
    this.#fly(dt);

    object.updateWorldMatrix(true, false);
    this.toModel.copy(object.matrixWorld).invert();
    if (!motion.flying || this.flightTime < DragonMotion.takeoffDelay) {
      this.feet.update(dt, object.position, object.rotation.y, this.gait);
    }
    this.go += ((motion.speed > 0.25 && !motion.flying ? 1 : 0) - this.go) * ease(6, dt);

    rig.reset();
    this.#body(dt);
    this.#neck(dt);
    this.#tail();
    this.#face(dt);
    rig.solve();
    this.#legs(dt);
    this.#wing(dt);
    this.strands.update(dt, object.matrixWorld, this.toModel, this.windAt);
    rig.apply();
  }

  /** Reads climbing and turning from how the game moved the dragon. */
  #sense(dt) {
    const { object, motion } = this;
    if (dt <= 0) return;
    if (object.position.distanceToSquared(this.last) > 25) this.last.copy(object.position);
    const k = ease(7, dt);
    const climb = (object.position.y - this.last.y) / dt;
    this.climb += (climb - this.climb) * k;
    this.turning += (shortTurn(this.lastHeading, object.rotation.y) / dt - this.turning) * k;
    const before = this.speed;
    this.speed += (motion.speed - this.speed) * ease(8, dt);
    this.push = clamp((this.speed - before) / dt, -12, 12);
    this.last.copy(object.position);
    this.lastHeading = object.rotation.y;
    this.above = object.position.y - this.heightAt(object.position.x, object.position.z);
    this.showing = Math.max(0, this.showing - dt);
  }

  #blendGait() {
    const { walk, run } = GAITS;
    const { gait, speed } = this;
    const k = smooth(WALK * 1.15, RUN * 0.85, speed);
    for (const key in walk) if (key !== 'offsets') gait[key] = mix(walk[key], run[key], k);
    for (let i = 0; i < 4; i++) gait.offsets[i] = mix(walk.offsets[i], run.offsets[i], k);
    gait.rate = Math.max(0.75, (speed * gait.duty) / (gait.travel * this.legLength));
    this.running = k;
    this.effort = smooth(0.1, WALK * 0.8, speed);
  }

  /** Decides what the wings have to do: work, rest on the air, or brake. */
  #fly(dt) {
    const { motion } = this;
    if (motion.flying) {
      this.flightTime += dt;
      this.sinceLanding = 0;
    } else {
      if (this.flightTime > DragonMotion.takeoffDelay) {
        this.height.kick(clamp(this.climb * 0.35 - 0.5, -2.2, -0.5));
        this.feet.settle(this.object.position, this.object.rotation.y);
      }
      this.flightTime = 0;
      this.sinceLanding += dt;
    }
    const t = this.flightTime;
    const off = t > DragonMotion.takeoffDelay;
    this.air += ((off ? 1 : 0) - this.air) * ease(off ? 6 : 14, dt);
    this.crouch = motion.flying ? envelope(t, 0, 0.26, 0.3, 0.44) : 0;

    const sinking = smooth(-0.05, -0.6, this.climb);
    const near = smooth(this.legLength * 6.5, this.legLength * 2, this.above);
    this.flare += ((off && t > 1.2 ? near * sinking : 0) - this.flare) * ease(5, dt);

    // Slow flight and climbing take work. At speed she beats a few times, then rests on the air.
    const hard = Math.max(smooth(6, 2.5, this.speed), smooth(0.4, 2.4, this.climb), envelope(t, 0.2, 0.35, 1.4, 2.4), this.flare);
    const spell = smooth(0.1, 0.5, Math.sin(this.time * 0.95 + this.seed));
    const cruise = 0.72 * spell * smooth(-1.2, 0, this.climb);
    const want = off || t > 0.28 ? Math.max(hard, cruise) : 0;
    this.power += (want - this.power) * ease(want > this.power ? 5 : 1.8, dt);
    const pace = mix(0.95, 1.75, Math.max(hard * 0.9, this.flare)) * Math.sqrt(0.62 / this.legLength);
    this.pace += (pace - this.pace) * ease(3, dt);
    // Resting wings stop near the middle of the stroke instead of anywhere.
    this.stroke = t > 0.26 || this.air > 0.05 ? this.stroke + this.pace * dt * mix(0.35, 1, smooth(0, 0.25, this.power)) : 0;
  }

  #body(dt) {
    const { rig, gait, air, effort, time, seed, showing } = this;
    const ground = 1 - air;
    const still = (1 - this.go) * ground;
    const beat = this.feet.phase * TAU;
    const active = effort * ground;
    const size = this.legLength / 0.6;
    const breath = Math.sin(time * 1.3);
    this.breath = breath;

    // The body follows the ground under its feet.
    const y = this.object.position.y;
    const [fl, fr, hl, hr] = this.feet.feet;
    const front = (fl.position.y + fr.position.y) / 2 - y;
    const rear = (hl.position.y + hr.position.y) / 2 - y;
    this.slope.update(clamp(Math.atan2(front - rear, this.bodyLength), -0.45, 0.45) * ground, dt);
    this.level.update(clamp(Math.min(front, rear) * 0.5 + (front + rear) * 0.25, -0.3, 0.3) * ground, dt);

    // The greeting: she gathers herself, then rises onto spread forelegs and calls.
    const t = SHOW_TIME - showing;
    const show = showing > 0 ? envelope(t, 0.35, 0.85, 2.1, 2.9) * ground : 0;
    const gather = showing > 0 ? envelope(t, 0, 0.3, 0.35, 0.7) * ground : 0;
    this.show = show;
    this.gather = gather;

    const weight = drift(time * 0.45, seed + 1) * still;
    const heave = -Math.sin(this.stroke * TAU - 0.5) * this.power * air; // up while the wings press down
    const squash = -this.height.update(0, dt);
    this.squash = squash;
    const bob = gait.bob * (this.running > 0.5 ? Math.cos(beat + 0.5) : Math.cos(2 * beat)) * active;
    // Every forefoot that comes down is felt through the whole body.
    if (this.go > 0.5) {
      if (fl.landed || fr.landed) this.height.kick(-0.2 * effort * this.legLength);
    }
    const crouch = this.crouch * 0.27 + clamp(squash, -0.1, 0.4) + gait.crouch * effort * ground;
    const drop = bob * size - crouch * this.legLength + this.level.value + heave * 0.11 * size + (show * 0.07 - gather * 0.09) * this.legLength + breath * 0.006 * size * still;
    rig.shift(this.hips, weight * 0.022 * size + gait.sway * Math.sin(beat + 0.5) * active * size, drop, this.crouch * -0.05);

    // Pitch: nose up is negative.
    const path = Math.atan2(this.climb, Math.max(this.speed, 3));
    const hover = smooth(5.5, 1, this.speed) * air;
    const leap = envelope(this.flightTime, 0.32, 0.46, 0.7, 1.4);
    const flying = air * (Math.max(-0.75, -path * 0.7 - hover * 0.2 - this.flare * 0.5) + 0.06 * Math.cos(this.stroke * TAU - 0.4) * this.power);
    this.pitch.update(flying - leap * 0.2 - this.push * 0.012 * ground, dt);
    const rock = gait.rock * Math.cos(beat - 2.85) * active;
    const pitch = this.pitch.value - this.slope.value * 0.9 + rock * 0.8 + this.crouch * 0.07 - show * 0.16 + gather * 0.07;
    this.bodyPitch = pitch;

    const turnForce = Math.atan((this.turning * Math.max(this.speed, 1)) / 9.8);
    this.roll.update(clamp(-turnForce * mix(0.35, 0.95, air), -1.05, 1.05), dt);
    const roll = this.roll.value + gait.roll * Math.sin(beat + 0.4) * active + weight * 0.02 + drift(time * 1.1, seed + 4) * 0.035 * air;

    rig.turn(this.hips, X, pitch);
    rig.turn(this.hips, Y, 0.045 * Math.sin(beat) * active * (1 - this.running));
    rig.turn(this.hips, Z, roll);

    // At a run the back folds and stretches; at a walk it curves from side to side.
    const flex = gait.flex * Math.cos(beat - 0.9) * active;
    const curve = clamp(this.turning * 0.09, -0.22, 0.22);
    this.curve = curve;
    rig.turn(this.spine, X, -flex - rock * 0.3 + heave * 0.05);
    rig.turn(this.spine, Y, curve * 0.5 - 0.06 * Math.sin(beat) * active * (1 - this.running));
    rig.turn(this.chest, X, -flex * 0.6 - 0.018 * breath * still + heave * 0.06 + clamp(squash, 0, 0.3) * 0.25);
    rig.turn(this.chest, Y, curve * 0.5 - 0.035 * Math.sin(beat + 0.6) * active * (1 - this.running));
    rig.turn(this.chest, Z, -roll * 0.12 - 0.03 * Math.sin(beat + 0.9) * active);
    this.carried = pitch - flex * 1.6 - rock * 0.3;
  }

  /** The neck takes back what the body does, so that her gaze stays steady. */
  #neck(dt) {
    const { rig, air, time, seed, running, effort } = this;
    const ground = 1 - air;
    const still = (1 - this.go) * ground;
    let turn = drift(time * 0.55, seed + 2) * 0.55 * still + clamp(this.turning * mix(0.22, 0.4, air), -0.6, 0.6);
    let tilt = drift(time * 0.4, seed + 3) * 0.1 * still;
    let interest = 0;
    if (this.lookAt) {
      _v.copy(this.lookAt).applyMatrix4(this.toModel).sub(rig.rest[this.head]);
      const angle = Math.atan2(_v.x, _v.z);
      const distance = _v.length();
      interest = smooth(2.6, 1.6, Math.abs(angle)) * smooth(14, 9, distance) * mix(1, 0.3, Math.max(this.go, air));
      turn = mix(turn, clamp(angle, -1.35, 1.35), interest);
      tilt = mix(tilt, clamp(-Math.asin(clamp(_v.y / distance, -1, 1)), -0.6, 0.6), interest);
    }
    this.gazeTurn.update(turn, dt);
    this.gazeTilt.update(tilt, dt);
    const yaw = this.gazeTurn.value - this.curve;
    const steady = -this.carried * 0.85;
    // Reaching forward at a run and in the air, tall when standing and when braking.
    const reach = (0.32 * running * effort * ground + air * 0.4) * (1 - this.flare * 0.8) + (this.crouch + this.gather) * 0.4 - this.show * 0.35 + clamp(this.squash, 0, 0.35) * 0.8;
    const stepping = Math.cos(2 * this.feet.phase * TAU - 0.7) * effort * ground * (1 - running) * 0.04;
    const lean = Math.sin(time * 2.6) * this.show * 0.12 + drift(time * 0.7, seed + 6) * 0.07 * still;
    const rollBack = -this.roll.value * 0.7;
    const count = this.neck.length;
    const share = 1 / count;
    this.neck.forEach((bone, i) => {
      const isHead = i === count - 1;
      const late = 1.55 * time - i * 0.45;
      rig.turn(bone, Z, (rollBack + (isHead ? lean * 2.4 : lean * 0.5)) * share);
      rig.turn(bone, X, (steady + this.gazeTilt.value) * share + reach * this.neckReach[i] + stepping * (isHead ? -1.4 : 2.4 * share) +
        0.014 * Math.sin(late) * still);
      rig.turn(bone, Y, yaw * share);
    });
    this.interest = interest;
    const pant = running * effort * ground * (0.14 + 0.05 * Math.sin(this.feet.phase * TAU));
    rig.turn(this.jaw, X, -0.11 + pant + this.show * (0.42 + 0.03 * Math.sin(time * 38)) + this.flare * 0.12 - 0.015 * this.breath);
  }

  #tail() {
    const { rig, air, time, seed, running, effort, show } = this;
    const ground = 1 - air;
    const beat = this.feet.phase * TAU;
    const count = this.tail.length;
    const each = 7 / count; // a tail of more bones bends less at each of them
    this.tail.forEach((bone, i) => {
      const k = (i + 1) / count;
      const lazy = Math.sin(time * 0.7 - i * 0.55 + seed) * 0.1 * (0.6 + k * 0.8) * (1 - effort * 0.6) * ground;
      const step = -Math.sin(beat - i * 0.5) * 0.085 * effort * (1 - running) * ground;
      const lash = Math.sin(time * 5.2 - i * 0.6) * show * 0.15;
      const steer = -this.turning * 0.045;
      rig.turn(bone, Y, each * (lazy + step + lash + clamp(steer, -0.13, 0.13) + drift(time * 0.8, i * 0.25 + seed) * 0.05 * air));
      const gallop = Math.cos(beat - 0.6 - i * 0.5) * 0.085 * running * effort * ground;
      const wave = Math.sin(this.stroke * TAU - 0.7 - i * 0.55) * 0.06 * this.power * air;
      rig.turn(bone, X, each * (wave + gallop - (i > 2 ? 0.08 : -0.03) * running * effort * ground +
        0.02 * Math.sin(time * 1.55 - i * 0.5) * ground - (i < 3 ? this.bodyPitch * 0.25 * ground : 0) + this.flare * (i < 3 ? 0.13 : -0.02) + this.crouch * 0.05));
    });
  }

  #face(dt) {
    const { rig, time } = this;
    this.nextBlink -= dt;
    if (this.nextBlink < 0) {
      this.blink = 1;
      this.nextBlink = 3 + 4.5 * wrap(Math.sin(time * 12.9 + this.seed) * 437.5);
    }
    this.blink = Math.max(0, this.blink - dt / 0.22);
    const shut = Math.max(Math.sin(Math.PI * Math.sqrt(this.blink)), this.show * 0.3, this.air * 0.12);
    const lead = clamp(this.gazeTurn.velocity * 0.09, -0.12, 0.12) + drift(time * 1.7, 8) * 0.04;
    for (const { eye, lid, axis } of this.face) {
      rig.turn(eye, Y, lead);
      rig.turn(lid, axis, mix(LID_OPEN, LID_SHUT, shut));
    }
  }

  #legs(dt) {
    const { rig, gait, air } = this;
    const tuck = smooth(0.05, 0.75, air) * (1 - this.flare);
    const planted = 1 - air;
    let sink = 0;
    // The shoulder blades ride back while a forefoot carries weight and forward with its swing.
    this.legs.forEach((leg, i) => {
      if (leg.blade < 0) return;
      const foot = this.feet.feet[i];
      const along = foot.swing >= 0 ? mix(1, -1, smooth(0, 1, foot.swing)) : mix(-1, 1, foot.stance);
      leg.slide += (along * this.effort * planted - leg.slide) * ease(18, dt);
      rig.turn(leg.blade, X, leg.slide * mix(0.17, 0.26, this.running));
    });
    rig.solve();
    this.legs.forEach((leg, i) => {
      const foot = this.feet.feet[i];
      const active = this.effort;
      let pitch = 0;
      if (foot.swing >= 0) pitch = mix(leg.fore ? 0.95 : 0.75, -0.18, smooth(0.1, 0.9, foot.swing)) * Math.max(active, foot.strength * 0.6);
      else pitch = smooth(0.62, 1, foot.stance) * 0.7 * active;

      _target.copy(foot.position).applyMatrix4(this.toModel);
      const yaw = shortTurn(this.object.rotation.y, foot.heading);
      _q.setFromAxisAngle(Y, yaw);
      _r.setFromAxisAngle(X, pitch);
      if (pitch > 0) _v.copy(leg.ball).negate().applyQuaternion(_r).add(leg.ball);
      else _v.set(0, 0, 0);
      _v.y += leg.home.y + foot.lift * gait.lift * leg.length;
      _target.add(_v.applyQuaternion(_q));
      _q.multiply(_r);

      if (air > 0.001) {
        const body = rig.world[leg.fore ? this.chest : this.hips];
        const l = leg.length;
        const sway = 0.03 * Math.sin(this.stroke * TAU - 1.2 - i * 0.4) * this.power;
        // Tucked against the body, or reaching for the ground.
        if (leg.fore) leg.pose.set(leg.sign * 0.03, mix(-0.84, -0.5, tuck) + sway, mix(0.3, -0.24, tuck));
        else leg.pose.set(leg.sign * 0.05, mix(-0.92, -0.34, tuck) + sway, mix(0.34, -0.86, tuck));
        leg.pose.multiplyScalar(l).applyQuaternion(body).add(rig.at[leg.top]);
        _target.lerp(leg.pose, air);
        _r.setFromAxisAngle(X, mix(leg.fore ? 0.25 : -0.05, leg.fore ? 1.15 : 1.35, tuck)).premultiply(body);
        _q.slerp(_r, air);
      }

      leg.sole.copy(_q);
      leg.pitch = pitch;
      if (leg.fore) {
        leg.ankle.copy(_target);
      } else {
        // The hock stands over the paw and leans with it; knee and hip do the rest.
        leg.lean.setFromAxisAngle(X, pitch * 0.35 * planted).slerp(_q, air * 0.5);
        leg.ankle.copy(rig.rest[leg.hock]).sub(leg.home).applyQuaternion(leg.lean).add(_target);
      }
      // A paw that carries weight must not be dragged, so the body sinks until the leg is long enough.
      if (foot.swing < 0) sink = Math.max(sink, rig.shortfall(leg.top, leg.ankle, leg.reach));
    });
    if (sink > 0) {
      rig.moved[this.hips].y -= Math.min(sink, this.legLength * 0.22) * planted;
      rig.solve();
    }

    this.legs.forEach((leg, i) => {
      const foot = this.feet.feet[i];
      _pole.set(leg.sign * 0.12, 0, leg.fore ? -1 : 1);
      if (leg.fore) {
        rig.reach(leg.top, leg.middle, leg.paw, leg.ankle, BACK, _pole);
      } else {
        rig.reach(leg.top, leg.middle, leg.hock, leg.ankle, FORWARD, _pole);
        rig.setWorld(leg.hock, leg.lean);
      }
      rig.setWorld(leg.paw, leg.sole);
      if (leg.toe >= 0 && leg.pitch > 0) {
        const flat = foot.swing >= 0 ? smooth(0.4, 0, foot.swing) : 1;
        _r.setFromAxisAngle(X, -leg.pitch * 0.8 * flat * planted);
        rig.setWorld(leg.toe, _q.copy(leg.sole).multiply(_r));
      }
    });
  }

  #wing(dt) {
    const { air, power, time, show, seed, wingPose: pose } = this;
    const t = this.flightTime;
    const ground = 1 - air;
    this.rustle -= dt;
    if (this.rustle < 0) {
      if (this.go < 0.2 && ground > 0.9) this.shut.kick(-3.2); // settles her wings now and then
      this.rustle = 7 + 6 * wrap(Math.sin(time * 9.1) * 77.7);
    }
    const opening = this.motion.flying ? smooth(0.02, 0.3, t) : 0;
    const settling = this.motion.flying ? 0 : 1 - smooth(0.15, 0.7, this.sinceLanding);
    const wanted = 1 - Math.max(opening, settling, show * 0.8,  0.1 * this.running * this.effort);
    const fold = clamp(this.shut.update(wanted, dt), 0, 1.03);
    const bounce = this.flutter.update(Math.cos(this.feet.phase * TAU + 0.8) * this.running * this.effort * ground * 0.16, dt);

    const beat = this.stroke * TAU;
    const rising = Math.max(0, -Math.sin(beat)); // on the way up
    const windup = this.motion.flying ? envelope(t, 0.02, 0.26, 0.3, 0.5) : 0;
    pose.beat = beat;
    pose.sweep = mix(0.05, mix(0.72, 0.8, this.flare), power) * Math.max(air, opening);
    // Close to the ground she keeps the stroke high, so that the wings don't strike it.
    const low = smooth(this.legLength * 3, 0, this.above) * power;
    pose.sweep *= 1 - 0.18 * low;
    pose.raise = 0.12 + low * 0.3 + 0.1 * (1 - power) * air + windup * 0.75 + this.flare * 0.2 + show * (0.5 + 0.03 * Math.sin(time * 11)) + bounce + 0.025 * Math.sin(time * 1.55 - 0.5) * ground;
    pose.shut = fold;
    // Half closed on the way up, so that the air lets go of the wing. Swept back in a dive.
    const dive = smooth(-3, -9, this.climb) * (1 - this.flare) * air;
    pose.fingers = rising * 0.3 * power * air + dive * 0.42 + 0.03;
    pose.twist = 0.2 * power;
    pose.camber = 0.3 * power * Math.max(air, opening);
    pose.uneven = clamp(this.turning * 0.07, -0.14, 0.14) * air + drift(time * 1.3, seed + 9) * 0.035 * air;
    this.wings.pose(pose);
  }

  /** The skin between the fingers never lies quite still in moving air. */
  #shiver(i, sign) {
    const speed = Math.min(this.speed, 14) * this.air;
    return Math.sin(this.time * (9 + i * 1.7) + sign * 2 + i * 1.9) * (0.0016 * speed) + drift(this.time * 2.2, i + sign) * 0.012;
  }
}
