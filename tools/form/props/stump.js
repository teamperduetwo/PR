import { rng, noise, smooth, lerp, clamp, place, limb, spline, carve, box, at, timber, swell, wobble, plane, meet } from '../sdf.js';
// Chopping stump, with the axe left in it and two fresh splits.
const { hypot, atan2, max, min, abs, cos, sin, exp } = Math;
const H = 0.46, R = (y, a) => 0.235 + 0.02 * noise(cos(a) * 1.7 + 4, y * 2, sin(a) * 1.7) + 0.17 * exp(-y / 0.075) * max(0, 0.35 + 0.65 * cos(a * 4 + 0.8 + 0.7 * sin(a * 2))) + 0.03 * exp(-y / 0.2);
const body = (inset, top, r) => (x, y, z) => { const q = hypot(x, z), a = atan2(z, x), U = q - R(max(y, 0), a) + inset, V = max(y - top - 0.05 * x + 0.02 * z, -0.05 - y), A = max(U + r, 0), B = max(V + r, 0); return (hypot(A, B) + min(max(U, V) + r, 0) - r) * 0.72; };
const bk = [[-0.45, 0.45], [-0.06, H + 0.06], [-0.45, 0.45]];
const cuts = [[0.03, 0.02, 24, 0.13], [-0.09, 0.1, -38, 0.09], [0.1, -0.12, 70, 0.08]].map(([x, z, r, l]) => at(box(l, 0.026, 0.026, 0.004), [x, H + 0.05 * x + 0.017, z], [45, r, 0]));
// axe: haft runs along +X, the blade looks down
const blade = (x, y, z) => { const t = clamp(-y / 0.17), c = lerp(0, 0.022, t), h = lerp(0.036, 0.112, t ** 1.5), th = lerp(0.026, 0.003, clamp(t * 1.02) ** 0.8), r = lerp(0.008, 0.002, t); const X = abs(x - c) - h, Z = abs(z) - th, Y = max(-y - 0.17 + 3.2 * (x - c) ** 2, y - 0.032 + 6 * x * x); const a = max(X + r, 0), b = max(Y + r, 0), d = max(Z + r, 0); return (hypot(a, b, d) + min(max(X, Y, Z) + r, 0) - r) * 0.75; };
const T = place([-0.02, H + 0.105, 0.0], [0, 24, 20]);
const haft = limb(spline([[-0.052, 0.0, 0], [0.05, 0.001, 0], [0.2, 0.018, 0], [0.36, 0.012, 0], [0.5, -0.014, 0], [0.585, -0.03, 0]], 22), (t) => lerp(0.0185, 0.017, t) + 0.012 * smooth(0.82, 1, t) + 0.004 * Math.sin(t * Math.PI), { flat: 0.72, side: [0, 0, 1] });
const billet = (x, y, z) => { const Y = abs(y) - 0.17, q = hypot(x, z) - 0.105, a = max(q + 0.01, 0), b = max(Y + 0.01, 0); return hypot(a, b) + min(max(q, Y) + 0.01, 0) - 0.01; };
const split = (s) => wobble(meet(0.012, meet(0.012, billet, plane(1, 0.04 * s, 0.1, 0.012)), plane(-0.35, 0, 1, 0.03)), 0.003, 0.08, s);
const sb = [[-0.12, 0.05], [-0.19, 0.19], [-0.12, 0.08]];
const chip = (p, r, s) => ({ mat: 'pine', at: place(p, r), sdf: timber((y) => s * swell(0.35, 1, y / (s * 2.2)), () => 0.006, s * 2.2, 0.004), box: [[-s, s], [-s * 2.3, s * 2.3], [-0.01, 0.01]], voxel: 0.005, tint: 1.08, texel: 0.7 });
export default { texture: 1024, voxel: 0.011, collide: { circle: 0.3 }, parts: [
  { mat: 'bark', sdf: body(0, H - 0.02, 0.012), box: bk, error: 0.004, endGrain: false },
  { mat: 'pine', sdf: carve(0.006, body(0.03, H + 0.004, 0.012), ...cuts), box: [[-0.28, 0.28], [H - 0.09, H + 0.04], [-0.28, 0.28]], voxel: 0.007 },
  { mat: 'iron', at: T, sdf: blade, box: [[-0.15, 0.13], [-0.19, 0.045], [-0.03, 0.03]], voxel: 0.0042, error: 0.0008, edge: 0.007 },
  { mat: 'oak', at: T, sdf: haft, sides: 10, texel: 1 },
  { mat: 'pine', at: place([-0.42, 0.06, 0.16], [90, -40, 180]), sdf: split(1), box: sb, voxel: 0.0085 }, { mat: 'pine', at: place([0.3, 0.165, 0.33], [-24, 50, 8]), sdf: split(2), box: sb, voxel: 0.0085, tint: 0.95 },
  chip([0.02, 0.012, 0.52], [84, 0, 20], 0.032), chip([0.15, 0.01, 0.42], [92, 0, -50], 0.026), chip([-0.13, 0.012, 0.46], [88, 6, 80], 0.022)] };
