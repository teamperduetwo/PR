import { rng, ellipsoid, plane, meet, wobble, place, noise, smin, smooth } from './sdf.js';
/** Stone: a rounded lump split by a few broad planes. Big faces, soft corners, no pebbly noise. */
export function rockShape([a, b, c], seed, cuts = 10, round = 0.07) {
  const R = rng(seed), s = Math.min(a, b, c); let f = ellipsoid(a, b, c);
  for (let i = 0; i < cuts; i++) { const y = R.range(-0.25, 1), t = R() * 6.28 + i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), n = [q * Math.cos(t), y, q * Math.sin(t)], h = Math.hypot(n[0] * a, n[1] * b, n[2] * c) * R.range(0.6, 0.86); f = meet(s * round, f, plane(n[0], n[1], n[2], h)); }
  return wobble(f, s * 0.022, s * 0.6, seed);
}
export const rock = (pos, size, seed, turn = 0, o = {}) => ({ mat: 'stone', at: place(pos, [0, turn, 0]), sdf: rockShape(size, seed), box: size.map((v) => [-v * 1.03, v * 1.03]), voxel: Math.max(0.009, Math.min(...size) * 0.085), error: Math.max(0.002, Math.min(...size) * 0.016), edge: Math.min(...size) * 0.11, endGrain: false, ...o });
/** Moss grows only where rain would sit: the same stone, a little thicker, faded out by slope and height. */
export function moss(pos, size, seed, turn, line, o = {}) {
  const f = rockShape(size, seed), t = size[1] * 0.045;
  return { mat: 'moss', at: place(pos, [0, turn, 0]), box: [[-size[0] * 1.08, size[0] * 1.08], [size[1] * (line - 0.35), size[1] * 1.1], [-size[2] * 1.08, size[2] * 1.08]], voxel: Math.max(0.012, Math.min(...size) * 0.07), error: 0.004, endGrain: false, wet: false, edge: 0.03,
    sdf: (x, y, z) => { const d = f(x, y, z), k = line * size[1] + size[1] * 0.3 * noise(x * 5 / size[0] * 0.45, seed, z * 5 / size[0] * 0.45) + size[1] * 0.045 * noise(x * 14, seed + 3, z * 14); return -smin(-(d - t * smooth(0, size[1] * 0.35, y - k + size[1] * 0.12)) , -(k - y) * 0.7, 0.05) * 0.8; }, ...o };
}
