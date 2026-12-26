// Sculpting vocabulary. A shape is a function (x, y, z) => signed distance in metres,
// negative inside. Everything here keeps edges soft: there is no plain box or cylinder
// without a radius, on purpose.

const { sqrt, abs, min, max, sin, cos, atan2, hypot, floor, PI } = Math;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- repeatable randomness ---------- */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.around = (v, spread) => v * (1 + (r() * 2 - 1) * spread);
  return r;
}
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise, -1..1. */
export function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
  const a = lerp(lerp(hash(i, j, k), hash(i + 1, j, k), u), lerp(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
  const b = lerp(lerp(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), lerp(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v);
  return lerp(a, b, w) * 2 - 1;
}
/** Distance to the nearest scattered point and to the cell border: [f1, f2]. */
const W = [0, 0];
export function cells(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let a = 9, b = 9;
  for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) {
    const I = i + p, J = j + q, K = k + r;
    const d = hypot(I + hash(I, J, K) - x, J + hash(I + 57, J, K) - y, K + hash(I, J + 91, K) - z);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  W[0] = a; W[1] = b; return W;
}

/* ---------- primitives ---------- */
export const sphere = (r) => (x, y, z) => hypot(x, y, z) - r;
export const ellipsoid = (a, b, c) => (x, y, z) => {
  const k0 = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), k1 = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2);
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
export const box = (a, b, c, r) => (x, y, z) => {
  const X = abs(x) - a + r, Y = abs(y) - b + r, Z = abs(z) - c + r;
  return sqrt(max(X, 0) ** 2 + max(Y, 0) ** 2 + max(Z, 0) ** 2) + min(max(X, Y, Z), 0) - r;
};
const box2 = (X, Y, r) => sqrt(max(X + r, 0) ** 2 + max(Y + r, 0) ** 2) + min(max(X, Y) + r, 0) - r;
/** Turned form about Y. radius(y) is the profile, half its height, r the edge softness. */
export const turned = (radius, half, r) => (x, y, z) => box2(sqrt(x * x + z * z) - radius(clamp(y, -half, half)), abs(y) - half, r) * 0.92;
/** Timber: a rounded bar along Y whose half width and half depth change along its length. */
export const timber = (width, depth, half, r) => (x, y, z) => {
  const Y = clamp(y, -half, half), X = abs(x) - width(Y), Z = abs(z) - depth(Y), H = abs(y) - half;
  const a = max(X + r, 0), b = max(Z + r, 0), c = max(H + r, 0);
  return (sqrt(a * a + b * b + c * c) + min(max(X, Z, H) + r, 0) - r) * 0.9;
};
export const ring = (R, r, squash = 1) => (x, y, z) => { const q = sqrt(x * x + z * z) - R; return sqrt(q * q + (y / squash) ** 2) * min(1, squash) - r * min(1, squash); };
/** Swell: the house profile. Fullest a third of the way up, narrower at the ends. t in -1..1. */
export const swell = (end, belly, t, at = -0.25) => { const u = t < at ? (t - at) / (1 + at) : (t - at) / (1 - at); return lerp(belly, end, u * u); };

/* ---------- curves ---------- */
export function spline(points, n = 24) {
  const P = points, m = P.length - 1, out = [];
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * m, k = min(floor(f), m - 1), t = f - k;
    const a = P[max(k - 1, 0)], b = P[k], c = P[k + 1], d = P[min(k + 2, m)];
    out.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
  }
  return out;
}
/** The fern curl: our signature ending. Starts at the origin heading +Y, curls towards +X. */
export function fernCurl(size, turns = 1.35, n = 26) {
  const pts = [[0, 0, 0]]; let x = 0, y = 0, a = PI / 2;
  const total = turns * 2 * PI, len = size * 3.1;
  for (let i = 1; i <= n; i++) {
    const t = i / n, step = (len / n) * (1 - 0.72 * t);
    a -= (total / n) * (0.45 + 1.1 * t); x += cos(a) * step; y += sin(a) * step; pts.push([x, y, 0]);
  }
  return pts;
}
const norm = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A limb along a curve. radius is a number or t => radius (0..1). flat squashes it across the frame's side.
 *  The result also knows its own grain, so bark, twist and wood lines follow the curve. */
export function limb(points, radius, { closed = false, side = [0, 0, 1], flat = 1 } = {}) {
  const P = closed ? [...points, points[0]] : points, n = P.length - 1;
  const R = P.map((_, i) => (typeof radius === 'function' ? radius(i / n) : radius));
  const seg = []; let s = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i], d = [P[i + 1][0] - a[0], P[i + 1][1] - a[1], P[i + 1][2] - a[2]], l = hypot(...d), t = norm(d);
    let u = cross(side, t); if (hypot(...u) < 0.05) u = cross([1, 0.01, 0], t); u = norm(u);
    seg.push({ a, d, l2: l * l || 1e-12, l, s, t, u, v: cross(t, u), r0: R[i], r1: R[i + 1] }); s += l;
  }
  const rmax = max(...R);
  const near = (x, y, z) => {
    let best = 1e9, bi = 0, bt = 0;
    for (let i = 0; i < n; i++) {
      const g = seg[i], X = x - g.a[0], Y = y - g.a[1], Z = z - g.a[2];
      const t = clamp((X * g.d[0] + Y * g.d[1] + Z * g.d[2]) / g.l2);
      const px = X - g.d[0] * t, py = Y - g.d[1] * t, pz = Z - g.d[2] * t;
      let q = px * px + py * py + pz * pz;
      if (flat !== 1) { const w = px * g.v[0] + py * g.v[1] + pz * g.v[2]; q += w * w * (1 / flat / flat - 1); }
      const e = sqrt(q) - lerp(g.r0, g.r1, t);
      if (e < best) { best = e; bi = i; bt = t; }
    }
    near.i = bi; near.t = bt; return best;
  };
  const f = (x, y, z) => near(x, y, z) * min(1, flat);
  f.path = { P, R, closed }; f.len = s; f.box = [0, 1, 2].map((q) => [min(...P.map((p) => p[q])) - rmax, max(...P.map((p) => p[q])) + rmax]);
  f.grain = (x, y, z, G) => {
    near(x, y, z); const g = seg[near.i], t = near.t, X = x - g.a[0] - g.d[0] * t, Y = y - g.a[1] - g.d[1] * t, Z = z - g.a[2] - g.d[2] * t;
    G[0] = X * g.u[0] + Y * g.u[1] + Z * g.u[2]; G[1] = g.s + g.l * t; G[2] = X * g.v[0] + Y * g.v[1] + Z * g.v[2];
    G[3] = g.t[0]; G[4] = g.t[1]; G[5] = g.t[2];
  };
  return f;
}

/* ---------- joining and carving ---------- */
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const join = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
export const carve = (k, a, ...cut) => (x, y, z) => { let d = a(x, y, z); for (const c of cut) d = -smin(-d, c(x, y, z), k); return d; };
export const meet = (k, a, b) => (x, y, z) => -smin(-a(x, y, z), -b(x, y, z), k);
export const plane = (nx, ny, nz, h) => { const l = hypot(nx, ny, nz); return (x, y, z) => (x * nx + y * ny + z * nz) / l - h; };
/** Hand-made unevenness: low, wide, never fuzzy. */
export const wobble = (f, amount, scale, seed = 0) => { const s = 1 / scale; return (x, y, z) => { const d = f(x, y, z); return d > amount * 6 ? d - amount : d + noise(x * s + seed * 7.1, y * s + 3.3, z * s - seed * 5.7) * amount; }; };
/** Warp space before measuring. fn writes into q = [x, y, z]. */
export const warp = (f, fn, safety = 0.85) => { const q = [0, 0, 0]; return (x, y, z) => { q[0] = x; q[1] = y; q[2] = z; fn(q); return f(q[0], q[1], q[2]) * safety; }; };
export const lean = (f, ax, az) => { const X = Math.tan(ax), Z = Math.tan(az); return (x, y, z) => f(x - y * X, y, z - y * Z); };

/* ---------- placing ---------- */
/** Rigid placement: position, then rotation in degrees (applied X, then Y, then Z... as Rz*Ry*Rx). */
export function place(pos = [0, 0, 0], rot = [0, 0, 0]) {
  const [a, b, c] = rot.map((d) => (d * PI) / 180), sa = sin(a), ca = cos(a), sb = sin(b), cb = cos(b), sc = sin(c), cc = cos(c);
  const m = [cb * cc, sa * sb * cc - ca * sc, ca * sb * cc + sa * sc, cb * sc, sa * sb * sc + ca * cc, ca * sb * sc - sa * cc, -sb, sa * cb, ca * cb];
  return { pos, m };
}
export const toWorld = (T, v, dir = 0) => [0, 1, 2].map((r) => T.m[r * 3] * v[0] + T.m[r * 3 + 1] * v[1] + T.m[r * 3 + 2] * v[2] + (dir ? 0 : T.pos[r]));
export const toLocal = (T, x, y, z, o, dir = 0) => {
  if (!dir) { x -= T.pos[0]; y -= T.pos[1]; z -= T.pos[2]; }
  const m = T.m; o[0] = m[0] * x + m[3] * y + m[6] * z; o[1] = m[1] * x + m[4] * y + m[7] * z; o[2] = m[2] * x + m[5] * y + m[8] * z; return o;
};
export const at = (f, pos, rot) => { const T = place(pos, rot), q = [0, 0, 0]; return (x, y, z) => { toLocal(T, x, y, z, q); return f(q[0], q[1], q[2]); }; };
