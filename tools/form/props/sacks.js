import { rng, noise, smooth, lerp, clamp, place, wobble, limb, spline, ellipsoid, carve } from '../sdf.js';
import { rope, coil } from '../parts.js';
import { hex, mix } from '../materials.js';
import { cells } from '../sdf.js';
// Grain sacks: weight pools at the bottom, cloth gathers at the tie. One is open, showing barley.
const { sin, cos, hypot, atan2, abs, max, min, exp, PI } = Math;
const prof = (keys) => (y) => { let i = 0; while (i < keys.length - 2 && y > keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], t = clamp((y - a[0]) / (b[0] - a[0])), m = (k) => { const p = keys[max(k - 1, 0)], n = keys[min(k + 1, keys.length - 1)]; return (n[1] - p[1]) / (n[0] - p[0]); }, h = b[0] - a[0]; return (2 * t ** 3 - 3 * t * t + 1) * a[1] + (t ** 3 - 2 * t * t + t) * h * m(i) + (-2 * t ** 3 + 3 * t * t) * b[1] + (t ** 3 - t * t) * h * m(i + 1); };
const cloth = (P, H, fold, s, squash = 0.86, r = 0.02) => (x, y, z) => { z /= squash; const a = atan2(z, x), q = hypot(x, z), Y = clamp(y, 0, H), f = fold(Y); const w = (cos(a * 9 + s + 1.5 * sin(a * 2 + s)) * 0.6 + cos(a * 5 - s) * 0.4) * f; const sag = 0.012 * sin(Y * 34 + 3 * sin(a * 2 + s)) * smooth(0, 0.12, Y) * smooth(H * 0.7, H * 0.35, Y) * smooth(-0.3, 0.6, sin(a * 2 + s + Y * 5)); const U = q - P(Y) * (1 + w) - sag - 0.012 * noise(x * 6 + s, y * 6, z * 6), V = abs(y - H / 2) - H / 2, A = max(U + r, 0), B = max(V + r, 0); return (hypot(A, B) + min(max(U, V) + r, 0) - r) * 0.62; };
const P1 = prof([[0, 0.25], [0.1, 0.315], [0.25, 0.3], [0.42, 0.2], [0.51, 0.078], [0.55, 0.072], [0.63, 0.135], [0.7, 0.16]]), f1 = (y) => 0.015 + 0.17 * smooth(0.36, 0.5, y) * (1 + 0.5 * smooth(0.55, 0.68, y));
const tied = carve(0.012, cloth(P1, 0.7, f1, 0.7), (x, y, z) => { const Y = y - 0.735; return hypot(x, Y * 1.1, z / 0.86) - 0.115; });
const P2 = prof([[0, 0.2], [0.09, 0.262], [0.22, 0.258], [0.36, 0.215], [0.42, 0.222]]), body2 = cloth(P2, 0.42, (y) => 0.02 + 0.03 * smooth(0.2, 0.4, y), 2.3, 0.92);
const rim = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 2 * PI, r = 0.222 + 0.012 * sin(a * 3 + 1); rim.push([cos(a) * r, 0.405 + 0.016 * sin(a * 2) + 0.007 * sin(a * 5), sin(a) * r * 0.92]); }
const barley = { rough: 0.7, metal: 0, depth: (G, e, s) => { const c = cells(G[0] * 62, G[1] * 62, G[2] * 95); return 0.006 * (0.7 - c[0]); }, paint: (G) => { const c = cells(G[0] * 62, G[1] * 62, G[2] * 95); return mix(hex('#f4cf74'), hex('#a06a24'), smooth(0.25, 0.8, c[0])); } };
const T2 = place([0.44, 0, 0.2], [-4, 40, -6]);
export default { texture: 1024, voxel: 0.012, error: 0.0028, collide: { circle: 0.45 }, parts: [
  { mat: 'linen', sdf: tied, box: [[-0.37, 0.37], [0, 0.72], [-0.33, 0.33]], endGrain: false, edge: 0.02, at: place([-0.06, 0, -0.04], [2, 0, 4]) },
  rope(coil(0.071, 0.512, 2.6, 0.012, 1).map(([x, y, z]) => [x - 0.09, y, z * 0.95 - 0.025]), 0.0125), rope(spline([[-0.02, 0.555, 0.03], [0.0, 0.54, 0.075], [0.03, 0.46, 0.13], [0.02, 0.38, 0.215], [0.04, 0.31, 0.265]], 14), 0.0115, { part: { keep: true } }),
  { mat: 'linen', tint: 0.9, sdf: body2, box: [[-0.3, 0.3], [0, 0.43], [-0.28, 0.28]], endGrain: false, edge: 0.02, at: T2 },
  { mat: 'linen', tint: 0.98, sdf: limb(rim, (t) => 0.034 + 0.005 * sin(t * 31)), sides: 8, endGrain: false, at: T2, texel: 0.9 },
  { mat: barley, at: place([0.475, 0.385, 0.2]), sdf: wobble(ellipsoid(0.215, 0.085, 0.2), 0.008, 0.08), box: [[-0.22, 0.22], [-0.09, 0.09], [-0.21, 0.21]], endGrain: false, wet: false, voxel: 0.013 }] };
