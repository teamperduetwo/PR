/**
 * Arithmetic that gives the same bits in every browser and on a server. Math.sin, cos, pow, exp,
 * hypot and atan2 may differ between engines, so battle rules use only these, + - * / and Math.sqrt.
 */
const TAU = 6.283185307179586;

export function sin(angle) {
  let x = angle - Math.floor(angle / TAU + 0.5) * TAU; // -π to π
  if (x > TAU / 4) x = TAU / 2 - x;
  else if (x < -TAU / 4) x = -TAU / 2 - x;
  const s = x * x;
  return x * (1 - s / 6 * (1 - s / 20 * (1 - s / 42 * (1 - s / 72 * (1 - s / 110)))));
}

export const cos = (angle) => sin(angle + TAU / 4);
export const length = (x, z) => Math.sqrt(x * x + z * z);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** 0 below `low`, 1 above `high`, smooth between. */
export function smooth(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

/** A seeded random source. The same seed always gives the same numbers in the same order. */
export class Random {
  constructor(seed) {
    this.state = seed >>> 0;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(low, high) {
    return low + (high - low) * this.next();
  }

  int(count) {
    return Math.floor(this.next() * count);
  }

  pick(list) {
    return list[this.int(list.length)];
  }

  shuffle(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = this.int(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

/** Mixes numbers into one seed. */
export function mix(...values) {
  let h = 0x811c9dc5;
  for (const value of values) {
    h = Math.imul(h ^ (value >>> 0), 0x01000193);
    h ^= h >>> 15;
  }
  return h >>> 0;
}
