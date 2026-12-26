// Harrowhorn motion. Every clip is a small function of time that writes joint angles
// into a pose; the same functions drive the live dragon and the baked GLB clips.
// Joint rests are unrotated, so x pitches, y turns and z rolls in model space.
const TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos;
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const pulse = (x, a, b, c, d) => ease((x - a) / (b - a)) * (1 - ease((x - c) / (d - c)));

export const CLIPS = {
  idle:  { duration: 6.0, loop: true, speed: 0 },
  walk:  { duration: 1.5, loop: true, speed: 0.95 },
  run:   { duration: 0.72, loop: true, speed: 5.5 },
  fly:   { duration: 1.25, loop: true, speed: 9 },
  glide: { duration: 4.0, loop: true, speed: 12 },
  happy: { duration: 3.6, loop: false, speed: 0 },
};

// One leg: phase 0..1, foot on the ground until `duty`, then lifted forward.
function stride(p, duty, amp) {
  p -= Math.floor(p);
  if (p < duty) return [amp * (2 * p / duty - 1), 0];
  const q = (p - duty) / (1 - duty);
  return [amp * (1 - 2 * ease(q)), sin(q * Math.PI)];
}

const tail = (P, f) => { for (let i = 1; i <= 9; i++) P.rot('Tail' + i, ...f(i)); };
const neck = (P, x, y = 0, z = 0) => { for (const n of ['Neck', 'Neck2', 'Neck3', 'Neck4', 'Neck5']) P.rot(n, x / 5, y / 5, z / 5); };

const WRITE = {
  // slow breath in the ribs, weight easing from side to side, a tail that never quite stops
  idle(P, t) {
    const b = sin(TAU * t / 3), s = TAU * t / 6;
    P.pos(0.012 * sin(s), 0.004 * b, 0);
    P.rot('Hips', 0, 0, 0.012 * sin(s)); P.rot('Spine', -0.010 * b, 0, -0.012 * sin(s)); P.rot('Chest', -0.014 * b, 0, 0);
    for (const k of ['.L', '.R']) { P.rot('Scap' + k, 0.010 * b, 0, 0); P.rot('Fore' + k, 0.014 * b, 0, -0.012 * sin(s)); P.rot('Hind' + k, 0, 0, -0.012 * sin(s)); }
    neck(P, 0.05 * sin(TAU * t / 3 - 0.6) + 0.02, 0.16 * sin(s - 0.3)); P.rot('Head', -0.03 * sin(TAU * t / 3 - 1.0) + 0.02, 0.06 * sin(s - 0.7), 0.04 * sin(s + 0.9)); P.rot('Jaw', 0.015 + 0.015 * b, 0, 0);
    tail(P, i => [0.012 * sin(TAU * t / 3 - i * 0.4), 0.075 * sin(s - i * 0.5) * (0.5 + i * 0.12), 0]);
    P.wing(-0.06 + 0.03 * sin(TAU * t / 3 - 0.4), 0.42, 0.04 * sin(TAU * t / 3 - 0.9), 0.30, 0.02 * sin(TAU * t / 3 - 1.4));
  },
  walk(P, t) {
    const u = t / CLIPS.walk.duration, w = TAU * u;
    P.pos(0, -0.03 + 0.016 * cos(2 * w), 0);
    P.rot('Hips', 0.012 * cos(2 * w), 0.06 * sin(w), 0.04 * sin(w)); P.rot('Spine', 0, -0.06 * sin(w), -0.02 * sin(w)); P.rot('Chest', 0.015 * sin(2 * w), -0.04 * sin(w + 0.6), -0.035 * sin(w + 0.6));
    neck(P, 0.10 + 0.05 * sin(2 * w + 0.6), 0.06 * sin(w)); P.rot('Head', -0.08 - 0.05 * sin(2 * w + 0.3), 0, 0.02 * sin(w)); P.rot('Jaw', 0.02, 0, 0);
    P.leg('Hind', u, 0.66, 0.33, 0.7, 'L'); P.leg('Fore', 0.25 + u, 0.66, 0.35, 0.9, 'L'); P.leg('Hind', 0.5 + u, 0.66, 0.33, 0.7, 'R'); P.leg('Fore', 0.75 + u, 0.66, 0.35, 0.9, 'R');
    tail(P, i => [0.015 * sin(2 * w - i * 0.5), -0.07 * sin(w - i * 0.45) * (0.7 + i * 0.08), 0]);
    P.wing(-0.02 + 0.03 * sin(2 * w), 0.62, 0.04 * sin(2 * w - 0.5), 0.48, 0.02 * sin(2 * w - 1));
  },
  run(P, t) {
    const u = t / CLIPS.run.duration, w = TAU * u, g = sin(w);
    P.pos(0, 0.04 + 0.09 * sin(w + 0.4), 0);
    P.rot('Hips', 0.13 * g, 0, 0); P.rot('Spine', -0.17 * g, 0, 0); P.rot('Chest', -0.10 * g, 0, 0); neck(P, 0.24 * g + 0.12); P.rot('Head', -0.10 * g - 0.06, 0, 0); P.rot('Jaw', 0.06, 0, 0);
    P.leg('Hind', u + 0.02, 0.40, 0.58, 1.0, 'L'); P.leg('Hind', u + 0.12, 0.40, 0.58, 1.0, 'R'); P.leg('Fore', u + 0.50, 0.40, 0.60, 1.15, 'L'); P.leg('Fore', u + 0.60, 0.40, 0.60, 1.15, 'R');
    tail(P, i => [0.07 * sin(w - i * 0.5), 0.02 * sin(w - i), 0]);
    P.wing(0.05 + 0.08 * sin(w - 0.4), 0.80, 0.08 * sin(w - 1), 0.62, 0.05 * sin(w - 1.6));
  },
  fly(P, t) {
    const w = TAU * t / CLIPS.fly.duration, f = sin(w);
    P.pos(0, -0.20 * sin(w - 0.35), 0); P.rot('Hips', -0.08 + 0.04 * cos(w), 0, 0); P.rot('Spine', 0.03 * f, 0, 0); P.rot('Chest', 0.04 * sin(w - 0.4), 0, 0);
    neck(P, 0.02 - 0.10 * f); P.rot('Head', 0.05 * f, 0, 0); P.rot('Jaw', 0.02, 0, 0); P.tuck(1, 0.06 * f);
    tail(P, i => [0.05 * sin(w - 0.8 - i * 0.45), 0, 0]);
    P.wing(-0.02 + 0.62 * f, -0.04 + 0.12 * cos(w), 0.34 * sin(w - 0.75) - 0.06, 0.02 + 0.10 * (1 - cos(w - 0.3)) * 0.5, 0.26 * sin(w - 1.25));
  },
  glide(P, t) {
    const w = TAU * t / 4;
    P.pos(0, 0.04 * sin(w), 0); P.rot('Hips', -0.02 + 0.02 * sin(w), 0, 0.05 * sin(w)); neck(P, 0.02, 0.10 * sin(w)); P.rot('Head', 0, 0.05 * sin(w - 0.7), -0.03 * sin(w)); P.rot('Jaw', 0.01, 0, 0); P.tuck(1, 0.03 * sin(w));
    tail(P, i => [0.018 * sin(2 * w - i * 0.4), 0.04 * sin(w - i * 0.4), 0]);
    P.wing(-0.10 + 0.04 * sin(w - 0.3), -0.10, -0.05 + 0.025 * sin(2 * w), -0.05, 0.03 * sin(4 * w));
  },
  // threat display: sink, spread the wings, roar through the whole neck
  happy(P, t) {
    const d = CLIPS.happy.duration, T = t / d, sink = pulse(T, 0.0, 0.16, 0.20, 0.34), on = pulse(T, 0.18, 0.36, 0.78, 1.0), sh = on * sin(TAU * t * 9);
    P.pos(0, -0.10 * sink - 0.03 * on, -0.05 * on); P.rot('Chest', 0.10 * sink - 0.10 * on, 0, 0); P.rot('Spine', -0.04 * on, 0, 0);
    neck(P, 0.45 * sink - 0.50 * on + 0.02 * sh); P.rot('Head', -0.15 * sink + 0.32 * on, 0.02 * sh, 0.06 * on * sin(TAU * t * 0.7)); P.rot('Jaw', 0.02 + 0.52 * on + 0.02 * sh, 0, 0);
    for (const s of ['L', 'R']) { P.limb('Fore', s, -0.20 * sink + 0.04 * on, 0.36 * sink, 0); P.limb('Hind', s, -0.22 * sink - 0.05 * on, 0.36 * sink + 0.08 * on, 0); }
    tail(P, i => [0.03 * on, 0.10 * on * sin(TAU * t * 0.9 - i * 0.5), 0]);
    P.wing(-0.06 - 0.10 * sink + 0.42 * on + 0.015 * sh, 0.42 - 0.50 * on, 0.16 * on, 0.30 - 0.36 * on, 0.10 * on + 0.03 * sh);
  },
};

export class Pose {
  constructor(names) { this.i = new Map(names.map((n, k) => [n, k])); this.n = names.length; this.e = new Float32Array(this.n * 3); this.p = new Float32Array(3); }
  zero() { this.e.fill(0); this.p.fill(0); return this; }
  pos(x, y, z) { this.p[0] = x; this.p[1] = y; this.p[2] = z; }
  rot(n, x, y, z) { const k = this.i.get(n); if (k === undefined) return; this.e[k * 3] = x; this.e[k * 3 + 1] = y; this.e[k * 3 + 2] = z; }
  pair(n, x, y, z) { this.rot(n + '.L', x, y, z); this.rot(n + '.R', x, -y, -z); }
  // lift, sweep back, elbow lift, finger fold, finger lift
  wing(lift, sweep, elbow, fold, tip) {
    this.pair('WingA', 0, sweep * 0.75, lift); this.pair('WingB', 0, -sweep * 0.35, elbow * 0.8); this.pair('Hand', 0, sweep * 0.55, elbow * 0.5 + tip * 0.5);
    for (let j = 0; j < 4; j++) { this.pair(`Fin${j}a`, 0, fold * (0.95 - j * 0.30), tip * (0.65 - j * 0.08)); this.pair(`Fin${j}b`, 0, fold * 0.12, tip * (0.75 - j * 0.1)); }
  }
  limb(L, s, a, b, c) {
    if (L === 'Fore') { this.rot('Fore.' + s, a, 0, 0); this.rot('ForeB.' + s, b, 0, 0); this.rot('ForePaw.' + s, -(a + b) + c, 0, 0); }
    else { this.rot('Hind.' + s, a, 0, 0); this.rot('HindB.' + s, b * 0.9, 0, 0); this.rot('HindC.' + s, -b * 0.8, 0, 0); this.rot('HindPaw.' + s, -(a + b * 0.1) + c, 0, 0); }
  }
  leg(L, phase, duty, amp, lift, s) { const [a, k] = stride(phase, duty, amp); this.limb(L, s, a - k * 0.18, k * lift, k * 0.55); }
  tuck(k, d) { for (const s of ['L', 'R']) { this.limb('Fore', s, (0.45 + d) * k, 0.62 * k, 1.25 * k); this.limb('Hind', s, (0.92 + d) * k, 0.30 * k, 1.25 * k); } }
  write(clip, t) { this.zero(); WRITE[clip](this, t); return this; }
}
export function clipTime(clip, t) { const c = CLIPS[clip]; return c.loop ? ((t % c.duration) + c.duration) % c.duration : Math.min(t, c.duration); }
