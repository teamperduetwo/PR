import { rng, limb, spline, fernCurl, place, lerp, clamp, ellipsoid, wobble, turned, smooth, noise, carve, plane, meet, join, sphere } from '../sdf.js';
import { rope, coil } from '../parts.js';
import { flat } from '../materials.js';
import { rock } from '../rocks.js';
// Path lamp: a post that leans into the path and ends in a fern curl; a horn-paned ember lamp hangs from it.
const { sin, cos, PI, sqrt, max } = Math;
const stem = spline([[0, -0.03, 0], [-0.05, 0.5, 0.01], [-0.07, 1.1, 0], [-0.02, 1.65, -0.01], [0.09, 2.0, 0]], 16), curl = fernCurl(0.24, 1.32, 26).map(([x, y]) => [0.09 + x * 0.98 + y * 0.2, 2.0 + y * 0.98 - x * 0.12, 0]);
const pts = [...stem, ...curl.slice(1)], post = limb(pts, (t) => t < 0.38 ? lerp(0.105, 0.07, sqrt(t / 0.38)) : lerp(0.07, 0.022, ((t - 0.38) / 0.62) ** 1.1) , {});
const hang = curl.reduce((a, b) => (b[0] > a[0] ? b : a)), hx = hang[0] - 0.02, hy = hang[1] - 0.02, ly = hy - 0.44; // lamp centre
const ribs = [0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * 2 * PI + 0.3, p = (r, y) => [hx + cos(a) * r, ly + y, sin(a) * r]; return { mat: 'iron', sdf: limb(spline([p(0.05, 0.15), p(0.118, 0.085), p(0.137, 0.0), p(0.105, -0.095), p(0.05, -0.135), p(0.075, -0.165), p(0.1, -0.15)], 14), (t) => 0.0095 - 0.003 * t, { side: [0, 1, 0] }), sides: 6, wet: false, endGrain: false, edge: 0.006 }; });
const horn = { mat: flat('#ffc66a', '#f09a3a', { rough: 0.4, scale: 14 }), at: place([hx, ly, 0]), sdf: ellipsoid(0.12, 0.145, 0.12), box: [[-0.13, 0.13], [-0.15, 0.15], [-0.13, 0.13]], voxel: 0.012, wet: false, endGrain: false, texel: 1, emit: (l) => { const k = 1.05 - 0.75 * smooth(0.01, 0.14, Math.abs(l[1] + 0.03)) + 0.12 * noise(l[0] * 30, l[1] * 14, l[2] * 30); return [k, k * 0.62, k * 0.2]; } };
const cap = { mat: 'iron', at: place([hx, ly + 0.15, 0]), box: [[-0.17, 0.17], [-0.05, 0.11], [-0.17, 0.17]], voxel: 0.009, wet: false, endGrain: false, edge: 0.007, error: 0.0015, sdf: (x, y, z) => { const q = Math.hypot(x, z), a = Math.atan2(z, x), R = 0.13 + 0.022 * Math.abs(cos(a * 2.5 - 0.75)), u = clamp(q / 0.15), h = 0.075 * (1 - u) ** 1.5 - 0.02 * u; const X = q - R, Y = Math.abs(y - h) - 0.0085, A = max(X + 0.007, 0), B = max(Y + 0.007, 0); return (Math.hypot(A, B) + Math.min(max(X, Y) + 0.007, 0) - 0.007) * 0.7; } };
const loop = { mat: 'iron', sdf: limb([...Array(13)].map((_, i) => { const a = (i / 12) * 2 * PI; return [hx + 0.028 * sin(a), ly + 0.245 + 0.028 * cos(a), 0]; }), 0.0075), sides: 5, wet: false, endGrain: false, keep: true };
export default { texture: 1024, voxel: 0.011, collide: { circle: 0.2 }, light: { at: [hx, ly, 0], color: '#ffb45c' }, parts: [
  { mat: 'weathered', sdf: wobble(post, 0.006, 0.12), box: post.box, grain: post.grain, voxel: 0.013, error: 0.0028 },
  horn, cap, ...ribs, loop, rope(spline([[hx - 0.004, hy + 0.03, 0.03], [hx + 0.024, hy, 0.022], [hx + 0.004, ly + 0.36, 0], [hx, ly + 0.268, 0.002]], 10), 0.0105, { part: { keep: true, wet: false } }), rope(coil(0.03, -0.012, 2.2, 0.0105, 1).map(([x, y, z]) => [hx + 0.004 + x, hy + z * 0.95, y]), 0.0105, { part: { wet: false } }),
  rope(coil(0.078, 1.2, 3.4, 0.014, 2).map(([x, y, z]) => [x - 0.066, y, z]), 0.0145, { part: { wet: false } }),
  rock([0.13, 0.05, 0.1], [0.15, 0.11, 0.12], 3, 20), rock([-0.15, 0.04, 0.09], [0.13, 0.1, 0.12], 4, 130), rock([0.0, 0.045, -0.15], [0.17, 0.105, 0.12], 5, 250), rock([-0.02, 0.02, 0.2], [0.09, 0.06, 0.075], 6, 60)] };
