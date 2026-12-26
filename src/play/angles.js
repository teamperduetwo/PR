/** The shortest signed turn from one heading to another, in radians. */
export function turnTo(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Smoothing that behaves the same at any frame rate. `rate` is how quickly it closes the gap. */
export function ease(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}
