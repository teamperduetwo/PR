// Marigale motion. Every clip is a small function of time that writes joint angles
// into a pose; the same functions drive the live dragon and the baked GLB clips.
// Joint rests are unrotated, so x pitches, y turns and z rolls in model space.
const TAU = Math.PI * 2;
const sin = Math.sin, cos = Math.cos;
const clamp01 = x => Math.min(1, Math.max(0, x));
const ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const pulse = (x, a, b, c, d) => ease((x - a) / (b - a)) * (1 - ease((x - c) / (d - c)));

export const CLIPS = {
  idle:  { duration: 6.0, loop: true, speed: 0 },
  walk:  { duration: 1.05, loop: true, speed: 0.95 },
  run:   { duration: 0.56, loop: true, speed: 4.2 },
  fly:   { duration: 0.90, loop: true, speed: 9 },
  glide: { duration: 4.0, loop: true, speed: 12 },
  happy: { duration: 2.4, loop: false, speed: 0 },
};

// One leg: phase 0..1, foot on the ground until `duty`, then lifted forward.
function stride(p, duty, amp) {
  p -= Math.floor(p);
  if (p < duty) return [amp * (2 * p / duty - 1), 0];
  const q = (p - duty) / (1 - duty);
  return [amp * (1 - 2 * ease(q)), sin(q * Math.PI)];
}

const WRITE = {
  idle(P, t) {
    const b = sin(TAU * t / 3), s = TAU * t / 6;
    P.pos(0, 0.004 * b, 0);
    P.rot('Spine', -0.012 * b, 0, 0); P.rot('Chest', -0.018 * b, 0, 0);
    for (const k of ['.L', '.R']) P.rot('Fore' + k, 0.030 * b, 0, 0);
    P.rot('Neck', 0.02 * b, 0.05 * sin(s), 0); P.rot('Neck2', 0.03 * sin(TAU * t / 3 - 0.6), 0.07 * sin(s - 0.3), 0);
    P.rot('Neck3', 0, 0.03 * sin(s - 0.45), 0); P.rot('Head', -0.03 * sin(TAU * t / 3 - 1.0) + 0.03, 0.08 * sin(s - 0.6), 0.07 * sin(s + 0.9));
    P.rot('Jaw', -0.125 - 0.02 * b, 0, 0);
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.02 * sin(TAU * t / 3 - i * 0.5), 0.10 * sin(s - i * 0.55) * (0.6 + i * 0.13), 0);
    P.wing(0.10 + 0.035 * sin(TAU * t / 3 - 0.4), 0.16, 0.05 * sin(TAU * t / 3 - 0.9), 0.08, 0.02 * sin(TAU * t / 3 - 1.4));
    const tw = pulse(t, 3.9, 3.98, 4.05, 4.2) + pulse(t, 4.25, 4.33, 4.4, 4.6) * 0.6;
    P.ear(0.05 * b - 0.05, 0.28 * tw, 0.04 * b);
    P.ruff(0.05 * b + 0.02);
  },
  walk(P, t) {
    const u = t / 1.05, w = TAU * u;
    P.pos(0, -0.014 + 0.012 * cos(2 * w), 0);
    P.rot('Hips', 0.015 * cos(2 * w), 0.05 * sin(w), 0.035 * sin(w)); P.rot('Spine', 0, -0.05 * sin(w), -0.02 * sin(w));
    P.rot('Chest', 0.015 * sin(2 * w), -0.03 * sin(w + 0.6), -0.03 * sin(w + 0.6));
    P.rot('Neck', 0.05 * sin(2 * w + 0.6), 0.02 * sin(w), 0); P.rot('Neck2', 0.03 * sin(2 * w), 0.03 * sin(w), 0);
    P.rot('Head', -0.07 * sin(2 * w + 0.3), -0.01 * sin(w), 0.03 * sin(w)); P.rot('Jaw', -0.09, 0, 0);
    P.leg('Hind', 0.00 + u, 0.64, 0.37, 0.75, 'L'); P.leg('Fore', 0.25 + u, 0.64, 0.37, 0.95, 'L');
    P.leg('Hind', 0.50 + u, 0.64, 0.37, 0.75, 'R'); P.leg('Fore', 0.75 + u, 0.64, 0.37, 0.95, 'R');
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.025 * sin(2 * w - i * 0.6), -0.09 * sin(w - i * 0.5) * (0.7 + i * 0.1), 0);
    P.wing(0.16 + 0.03 * sin(2 * w), 0.42, 0.05 * sin(2 * w - 0.5), 0.30, 0.02 * sin(2 * w - 1));
    P.ear(-0.05 + 0.08 * sin(2 * w - 0.5), 0.1, 0); P.ruff(0.07 * sin(2 * w - 0.8));
  },
  run(P, t) {
    const u = t / 0.56, w = TAU * u, g = sin(w), G = cos(w);
    P.pos(0, 0.05 + 0.065 * sin(w + 0.4), 0);
    P.rot('Hips', 0.13 * g, 0, 0); P.rot('Spine', -0.16 * g, 0, 0); P.rot('Chest', -0.10 * g, 0, 0);
    P.rot('Neck', 0.10 * g + 0.13, 0, 0); P.rot('Neck2', 0.08 * g + 0.10, 0, 0); P.rot('Head', -0.05 * g - 0.18, 0, 0); P.rot('Jaw', 0.02 + 0.03 * G, 0, 0);
    P.leg('Hind', u + 0.02, 0.38, 0.62, 1.05, 'L'); P.leg('Hind', u + 0.12, 0.38, 0.62, 1.05, 'R');
    P.leg('Fore', u + 0.50, 0.38, 0.66, 1.25, 'L'); P.leg('Fore', u + 0.60, 0.38, 0.66, 1.25, 'R');
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.10 * sin(w - i * 0.55) - (i > 3 ? 0.10 : -0.02), 0.03 * sin(w - i), 0);
    P.wing(0.24 + 0.10 * sin(w - 0.4), 0.62, 0.10 * sin(w - 1), 0.42, 0.05 * sin(w - 1.6));
    P.ear(-0.12 + 0.16 * sin(w - 0.7), 0.35, 0); P.ruff(-0.10 + 0.14 * sin(w - 0.9));
  },
  fly(P, t) {
    const w = TAU * t / 0.90, f = sin(w);
    P.pos(0, -0.11 * sin(w - 0.35), 0);
    P.rot('Hips', -0.10 + 0.04 * cos(w), 0, 0); P.rot('Spine', 0.03 * f, 0, 0); P.rot('Chest', 0.05 * sin(w - 0.4), 0, 0);
    P.rot('Neck', 0.12 - 0.05 * f, 0, 0); P.rot('Neck2', 0.10 - 0.04 * f, 0, 0); P.rot('Head', -0.10 + 0.06 * f, 0, 0); P.rot('Jaw', -0.10, 0, 0);
    P.tuck(1, 0.07 * f);
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.075 * sin(w - 0.8 - i * 0.55) - [0, 0.05, 0.02, 0.02, 0.10, 0.20, 0.26, 0.22][i], 0, 0);
    // the arm leads, the hand and fingers trail, so the lobes roll like cloth
    P.wing(0.08 + 0.62 * f, -0.04 + 0.12 * cos(w), 0.34 * sin(w - 0.75) - 0.06, 0.02 + 0.10 * (1 - cos(w - 0.3)) * 0.5, 0.26 * sin(w - 1.25));
    P.ear(-0.10 + 0.10 * sin(w - 0.8), 0.45, 0); P.ruff(-0.12 + 0.10 * sin(w - 1));
  },
  glide(P, t) {
    const w = TAU * t / 4;
    P.pos(0, 0.03 * sin(w), 0);
    P.rot('Hips', -0.02 + 0.02 * sin(w), 0, 0.05 * sin(w)); P.rot('Neck', 0.14, 0.03 * sin(w), 0); P.rot('Neck2', 0.12, 0.04 * sin(w - 0.4), 0); P.rot('Head', -0.18, 0.05 * sin(w - 0.7), -0.03 * sin(w)); P.rot('Jaw', -0.13, 0, 0);
    P.tuck(1, 0.03 * sin(w));
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.025 * sin(2 * w - i * 0.5) - [0, 0.05, 0.02, 0.03, 0.12, 0.22, 0.28, 0.24][i], 0.05 * sin(w - i * 0.5), 0);
    P.wing(0.03 + 0.04 * sin(w - 0.3), -0.10, -0.05 + 0.025 * sin(2 * w), -0.05, 0.03 * sin(4 * w));
    P.ear(-0.12 + 0.03 * sin(4 * w), 0.5, 0); P.ruff(-0.14 + 0.03 * sin(6 * w));
  },
  happy(P, t) {
    const T = t / 2.4, on = pulse(T, 0.02, 0.14, 0.84, 1.0), h = w => Math.max(0, sin(w));
    const k = clamp01((T - 0.13) / 0.62), hopW = k * TAU * 1.5, hop = k > 0 && k < 1 ? Math.abs(sin(hopW)) : 0, crouch = pulse(T, 0.02, 0.10, 0.12, 0.17) + pulse(T, 0.74, 0.78, 0.80, 0.92) * 0.8;
    const wag = sin(TAU * t * 2.6);
    P.pos(0, 0.20 * hop - 0.055 * crouch, 0);
    P.rot('Hips', -0.05 * hop, 0.05 * wag * on, 0.03 * wag * on); P.rot('Chest', -0.10 * hop + 0.06 * crouch, -0.04 * wag * on, 0);
    P.rot('Neck', -0.08 * on, 0, 0); P.rot('Head', -0.12 * on + 0.03 * (1 - on), 0, 0.15 * on * sin(TAU * t * 0.85)); P.rot('Jaw', -0.125 + 0.36 * on, 0, 0);
    for (const s of ['L', 'R']) for (const L of ['Fore', 'Hind']) P.limb(L, s, (L === 'Fore' ? -0.35 : 0.25) * hop - (L === 'Fore' ? 0.28 : 0.36) * crouch, 0.5 * hop + 0.55 * crouch, (L === 'Fore' ? -0.1 : -0.35) * hop - 0.2 * crouch);
    for (let i = 1; i <= 7; i++) P.rot('Tail' + i, 0.03 * on, 0.20 * sin(TAU * t * 2.6 - i * 0.55) * on, 0);
    const f = sin(TAU * t * 3.2);
    P.wing(0.10 + on * (0.22 + 0.40 * f), 0.16 * (1 - on), on * 0.28 * sin(TAU * t * 3.2 - 0.8), 0.08 * (1 - on), on * 0.2 * sin(TAU * t * 3.2 - 1.3));
    P.ear(-0.05 + on * (0.12 + 0.10 * f), 0.05, 0); P.ruff(0.02 + on * (0.22 + 0.08 * f));
  },
};

export class Pose {
  constructor(names) { this.i = new Map(names.map((n, k) => [n, k])); this.n = names.length; this.e = new Float32Array(this.n * 3); this.p = new Float32Array(3); }
  zero() { this.e.fill(0); this.p.fill(0); return this; }
  pos(x, y, z) { this.p[0] = x; this.p[1] = y; this.p[2] = z; }
  rot(n, x, y, z) { const k = this.i.get(n); if (k === undefined) throw new Error('no joint ' + n); this.e[k * 3] = x; this.e[k * 3 + 1] = y; this.e[k * 3 + 2] = z; }
  pair(n, x, y, z) { this.rot(n + '.L', x, y, z); this.rot(n + '.R', x, -y, -z); }
  // lift, sweep back, elbow lift, finger fold, finger lift
  wing(lift, sweep, elbow, fold, tip) {
    this.pair('WingA', 0, sweep * 0.75, lift); this.pair('WingB', 0, -sweep * 0.35, elbow * 0.8); this.pair('Hand', 0, sweep * 0.55, elbow * 0.5 + tip * 0.5);
    for (let j = 0; j < 4; j++) { this.pair(`Fin${j}a`, 0, fold * (0.95 - j * 0.30), tip * (0.65 - j * 0.08)); this.pair(`Fin${j}b`, 0, fold * 0.12, tip * (0.75 - j * 0.1)); }
  }
  ear(lift, back, roll) { this.pair('Ear', roll, back, lift); }
  ruff(k) { for (let i = 0; i < 8; i++) { const a = TAU * i / 8, f = 1 - 0.35 * (0.5 - 0.5 * cos(a)); this.rot('Ruff' + i, k * f * cos(a), 0, k * f * sin(a)); } }
  limb(L, s, a, b, c) {
    if (L === 'Fore') { this.rot('Fore.' + s, a, 0, 0); this.rot('ForeB.' + s, b, 0, 0); this.rot('ForePaw.' + s, -(a + b) + c, 0, 0); }
    else { this.rot('Hind.' + s, a, 0, 0); this.rot('HindB.' + s, b * 0.9, 0, 0); this.rot('HindC.' + s, -b * 0.8, 0, 0); this.rot('HindPaw.' + s, -(a + b * 0.1) + c, 0, 0); }
  }
  leg(L, phase, duty, amp, lift, s) { const [a, k] = stride(phase, duty, amp); this.limb(L, s, a - k * 0.18, k * lift, k * 0.55); }
  tuck(k, d) { for (const s of ['L', 'R']) { this.limb('Fore', s, (0.42 + d) * k, 0.80 * k, 1.25 * k); this.limb('Hind', s, (0.95 + d) * k, 0.35 * k, 1.35 * k); } }
  write(clip, t) { this.zero(); WRITE[clip](this, t); return this; }
}
export function clipTime(clip, t) { const c = CLIPS[clip]; return c.loop ? ((t % c.duration) + c.duration) % c.duration : Math.min(t, c.duration); }
