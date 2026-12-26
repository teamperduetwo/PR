import { Quaternion, Vector3 } from 'three';
import { mix } from './ease.js';
import { frame, X, Z } from './rig.js';

const v = (x, y, z) => new Vector3(x, y, z).normalize();

/**
 * Directions of each part of the left wing, seen from the chest. A wing folds the way an arm
 * does: elbow back, wrist forward beside the shoulder, fingers gathered along the flank.
 * `lies` is where the upper side of the skin faces when folded: outwards on the flank, and up
 * for the inner fingers, whose skin lies across the back.
 */
const PARTS = [
  { name: 'WingA', open: v(0.9, 0.16, -0.3), shut: v(0.4, 0.1, -0.9), lag: 0, lift: 1 },
  { name: 'WingB', open: v(0.93, 0.06, 0.3), shut: v(0.16, 0.16, 0.97), lag: 0.35, lift: 1.08 },
  { name: 'Fin0', open: v(0.95, 0, -0.3), shut: v(0.2, -0.3, -0.93), lag: 0.8, lift: 1.2 },
  { name: 'Fin1', open: v(0.74, -0.02, -0.68), shut: v(0.17, -0.19, -0.96), lag: 0.95, lift: 1.15 },
  { name: 'Fin2', open: v(0.38, -0.04, -0.93), shut: v(0.13, -0.05, -0.98), lies: v(0.6, 0.8, 0), lag: 1.05, lift: 0.95 },
  { name: 'Fin3', open: v(-0.06, -0.05, -1), shut: v(0.03, 0.0, -0.99), lies: v(0.12, 1, 0), lag: 1.15, lift: 0.6 },
];
const NORMAL_OPEN = v(0, 1, 0.05);
const NORMAL_SHUT = v(0.93, 0.35, 0.05);

const _q = new Quaternion();
const _r = new Quaternion();
const _t = new Quaternion();

/** Both wings of a dragon, posed from a few numbers instead of joint by joint. */
export class Wings {
  constructor(rig, chest) {
    this.rig = rig;
    this.chest = chest;
    this.sides = [1, -1].map((sign) => {
      const letter = sign > 0 ? 'L' : 'R';
      const find = (name) => rig.find(name + letter);
      const at = (name) => rig.rest[find(name)];
      const spread = at('Fin0b').clone().sub(at('Hand'));
      const normal = spread.cross(at('Fin3b').clone().sub(at('Hand'))).normalize().multiplyScalar(sign);
      const flip = (vector) => new Vector3(vector.x * sign, vector.y, vector.z);
      const parts = PARTS.map(({ name, open, shut, lag, lift, lies = NORMAL_SHUT }) => {
        const finger = name.startsWith('Fin');
        const bone = find(finger ? `${name}a` : name);
        const end = finger ? find(`${name}b`) : find(name === 'WingA' ? 'WingB' : 'Hand');
        const rest = frame(rig.rest[end].clone().sub(rig.rest[bone]), normal, new Quaternion()).invert();
        const pose = (direction, up) => frame(flip(direction), flip(up), new Quaternion()).multiply(rest);
        return {
          bone, tip: finger ? end : -1, lag, lift,
          open: pose(open, NORMAL_OPEN), shut: pose(shut, lies),
        };
      });
      return { sign, parts, hand: find('Hand') };
    });
  }

  /**
   * beat    where the wing is in its stroke, in radians: 0 at the top, PI at the bottom
   * sweep   half the angle of the stroke
   * raise   how high the wing is held on average, in radians
   * shut    0 spread to 1 folded
   * fingers extra closing of the hand, 0 to 1
   * twist   turning of the leading edge, down for positive numbers
   * camber  how much the finger tips bend
   * uneven  adds height to the left wing and takes it from the right
   * shiver(i, sign) small extra lift for each finger
   */
  pose({ beat, sweep, raise, shut, fingers, twist, camber, uneven, shiver }) {
    const { rig } = this;
    const chest = rig.world[this.chest];
    for (const { sign, parts, hand } of this.sides) {
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const phase = beat - part.lag;
        const open = 1 - shut;
        // The way down is quicker than the way up, as in every bird.
        const stroke = Math.cos(phase + 0.28 * Math.sin(phase));
        const away = Math.sin(phase); // positive on the way down
        const closing = Math.min(1, shut + (i > 1 ? fingers : fingers * 0.7) * open);
        _q.slerpQuaternions(part.open, part.shut, closing);
        const lift = (raise + sweep * stroke) * part.lift * open + raise * shut * 0.4 + uneven * sign * open;
        const flutter = i > 1 ? shiver(i, sign) : 0;
        _r.setFromAxisAngle(Z, sign * (lift + flutter));
        _t.setFromAxisAngle(X, twist * away * open * (0.4 + 0.2 * i));
        _q.premultiply(_t).premultiply(_r).premultiply(chest);
        rig.setWorld(part.bone, _q);
        if (i === 1 && hand >= 0) rig.setWorld(hand, _q);
        if (part.tip >= 0) {
          // Air presses the tips up on the way down and drags them on the way up.
          const bend = mix(camber * Math.sin(beat - part.lag - 0.45) + flutter * 1.5, 0.04, shut);
          _r.setFromAxisAngle(Z, sign * bend);
          rig.setWorld(part.tip, _t.copy(chest).invert().multiply(_q).premultiply(_r).premultiply(chest));
        }
      }
    }
  }
}
