export const TAU = Math.PI * 2;
export const clamp = (v, low, high) => (v < low ? low : v > high ? high : v);
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (low, high, v) => {
  const k = clamp((v - low) / (high - low), 0, 1);
  return k * k * (3 - 2 * k);
};
/** Turns an endless count into 0 to 1. */
export const wrap = (v) => v - Math.floor(v);
/** The part of the way to go this frame, the same at any frame rate. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const shortTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Slow wandering between -1 and 1 that doesn't visibly repeat. */
export const drift = (t, seed) =>
  0.5 * Math.sin(t * 1.0 + seed * 12.9) + 0.3 * Math.sin(t * 1.73 + seed * 4.1) + 0.2 * Math.sin(t * 2.91 + seed * 7.7);

/**
 * A value on a spring. `frequency` is in swings a second. `damping` of 1 settles without
 * passing its goal; lower values overshoot, which reads as weight.
 */
export class Spring {
  constructor(frequency, damping = 1, value = 0) {
    this.omega = TAU * frequency;
    this.damping = damping;
    this.value = value;
    this.velocity = 0;
  }

  update(goal, dt) {
    // Implicit, so long frames can't make it explode.
    const f = 1 + 2 * dt * this.damping * this.omega;
    const oo = this.omega * this.omega;
    const inverse = 1 / (f + dt * dt * oo);
    const value = (f * this.value + dt * this.velocity + dt * dt * oo * goal) * inverse;
    this.velocity = (this.velocity + dt * oo * (goal - this.value)) * inverse;
    this.value = value;
    return value;
  }

  kick(velocity) {
    this.velocity += velocity;
  }
}
