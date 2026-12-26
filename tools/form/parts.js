// Repeated building blocks, so every prop shares the same hand.
import { rng, swell, spline, limb, fernCurl, carve, join, clamp, noise, place, toWorld, lerp } from './sdf.js';
const { PI, hypot, atan2, sqrt, max, min, abs, cos, sin } = Math;

/** Coopered wall: staves that belly, vary in width, sit a little proud or shy, and end unevenly. */
export function staves({ n, height, radius, thick, r = 0.006, gap = 0.0035, seed = 1, mat = 'oak', ears = {}, y0 = 0, uneven = 0.006, tintSpread = 0.09 }) {
  const R = rng(seed), w = [...Array(n)].map(() => R.around(1, 0.2)), total = w.reduce((a, b) => a + b); let a = 0;
  return w.map((wi, i) => {
    const span = (wi / total) * 2 * PI, mid = a + span / 2; a += span;
    const ca = cos(mid), sa = sin(mid), proud = R.range(-0.0022, 0.0026), top = height + (ears[i]?.up || 0) + R.range(-uneven, uneven), ear = ears[i], half = span / 2, crown = R.range(0.002, 0.005);
    const rmax = max(...[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => radius(t))) + 0.01;
    const sdf = (x, y, z) => {
      const X = x * ca + z * sa, Z = -x * sa + z * ca, q = sqrt(X * X + Z * Z), ang = atan2(Z, X), rr = radius(clamp(y / height)) + proud;
      const t = ang * min(q, rmax), hw = rr * half - gap / 2;
      let U = abs(t) - hw; const V = abs(q - rr + thick / 2 + (crown * t * t) / (hw * hw) * 0.8) - thick / 2;
      let H = max(y0 - y, y - top);
      if (ear) { const lobe = hypot(max(y - (top - hw * 0.95), 0), t) - hw * 0.95; U = max(U, y > top - hw * 1.2 ? lobe : U); }
      const A = max(U + r, 0), B = max(V + r, 0), C = max(H + r, 0);
      let d = sqrt(A * A + B * B + C * C) + min(max(U, V, H) + r, 0) - r;
      if (ear?.hole) { const h = hypot(y - (top - ear.hole.down), t) - ear.hole.r; d = -(-d < h ? -d : h); const k = 0.006; d = max(d, -h) + (abs(d + h) < k ? 0 : 0); }
      return d * 0.88;
    };
    const o = radius(0.4), e = rmax * half + 0.01, pts = [], ym = top + 0.01;
    for (const rr of [rmax, min(radius(0), radius(1)) - thick - 0.012]) for (const s of [-1, 0, 1]) { const an = mid + s * (half + 0.02); pts.push([cos(an) * rr, sin(an) * rr]); }
    return { mid, mat, sdf, tint: 1 + R.range(-tintSpread, tintSpread), box: [[min(...pts.map((p) => p[0])), max(...pts.map((p) => p[0]))], [y0 - 0.01, ym], [min(...pts.map((p) => p[1])), max(...pts.map((p) => p[1]))]] , grain: (x, y, z, G) => { G[0] = x + i * 3; G[1] = y + i; G[2] = z; G[3] = 0; G[4] = 1; G[5] = 0; } };
  });
}
/** Hoop of split willow: two or three overlapping passes with a tucked end, never a perfect ring. */
export function withyHoop({ y, radius, r = 0.011, passes = 2, seed = 1, mat = 'withy', wave = 0.004 }) {
  const R = rng(seed), out = [];
  for (let p = 0; p < passes; p++) {
    const st = R() * 6.28, h = y + (p - (passes - 1) / 2) * r * 1.75, pts = [], n = 34;
    for (let i = 0; i <= n; i++) { const t = i / n, a = st + t * 2 * PI * 1.06, over = t > 0.94 ? (t - 0.94) / 0.06 : 0; const yy = h + sin(a * 2 + p) * wave + over * r * 0.9; const rr = radius(yy) + r * 0.45 + over * r * 1.1; pts.push([cos(a) * rr, yy, sin(a) * rr]); }
    out.push({ mat, sdf: limb(pts, (t) => r * R.around(1, 0) * (0.72 + 0.28 * min(1, t * 9, (1 - t) * 9)), { side: [0, 1, 0], flat: 0.62 }), tint: 0.94 + 0.1 * R(), endGrain: false });
  }
  return out;
}
export function rope(points, r = 0.012, o = {}) { return { mat: 'rope', gauge: r, sdf: limb(points, r, o), endGrain: false, voxel: r * 0.42, edge: r * 0.8, ...o.part }; }
/** A coil of rope around an upright, with a loose end. */
export const coil = (R, y, turns, r, seed = 1) => { const g = rng(seed), n = Math.ceil(turns * 18), p = []; for (let i = 0; i <= n; i++) { const a = (i / 18) * 2 * PI + seed; const rr = (typeof R === 'function' ? R(y + (i / 18) * r * 1.85) : R) + r * 0.7; p.push([cos(a) * rr, y + (i / 18) * r * 1.85 + g.range(-1, 1) * r * 0.12, sin(a) * rr]); } return p; };
export { fernCurl };
