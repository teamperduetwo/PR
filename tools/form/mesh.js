// Turns sculpted shapes into light triangle meshes with sculpt-accurate normals.
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import { clamp } from './sdf.js';
await MS.ready;

/** Smooth meshing (surface nets) that only visits blocks near the surface. */
export function polygonize(f, box, h) {
  const lo = box.map((b) => b[0] - 2.5 * h), n = box.map((b) => Math.ceil((b[1] - b[0]) / h) + 6);
  const [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), B = 6, reach = B * h * 0.87 * 1.35 + h;
  const id = (i, j, k) => i + nx * (j + ny * k);
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const c = f(lo[0] + (I + B / 2) * h, lo[1] + (J + B / 2) * h, lo[2] + (K + B / 2) * h), far = Math.abs(c) > reach;
    for (let k = K; k < Math.min(K + B, nz); k++) for (let j = J; j < Math.min(J + B, ny); j++) for (let i = I; i < Math.min(I + B, nx); i++)
      D[id(i, j, k)] = far ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0; const o = id(i, j, k);
    const c = [D[o], D[o + 1], D[o + nx], D[o + nx + 1], D[o + nx * ny], D[o + nx * ny + 1], D[o + nx * ny + nx], D[o + nx * ny + nx + 1]];
    for (let q = 0; q < 8; q++) inside += c[q] < 0 ? 1 : 0;
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) {
      const p = q | (1 << a); if (p === q || c[q] < 0 === c[p] < 0) continue;
      const t = c[q] / (c[q] - c[p]); sx += (q & 1) + (a === 0 ? t : 0); sy += ((q >> 1) & 1) + (a === 1 ? t : 0); sz += (q >> 2) + (a === 2 ? t : 0); m++;
    }
    V[o] = pos.length / 3; pos.push(lo[0] + (i + sx / m) * h, lo[1] + (j + sy / m) * h, lo[2] + (k + sz / m) * h);
  }
  const st = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = id(i, j, k), s = D[o] < 0;
    for (let a = 0; a < 3; a++) {
      if (s === D[o + st[a]] < 0) continue;
      const u = st[(a + 1) % 3], v = st[(a + 2) % 3], A = V[o], b = V[o - u], c = V[o - u - v], d = V[o - v];
      if (s) idx.push(A, b, c, A, c, d); else idx.push(A, c, b, A, d, c);
    }
  }
  const P = new Float32Array(pos), g = [0, 0, 0];
  for (let r = 0; r < 3; r++) for (let q = 0; q < P.length; q += 3) { // settle onto the true surface
    const d = clamp(gradient(f, P[q], P[q + 1], P[q + 2], h * 0.4, g), -h, h); P[q] -= g[0] * d; P[q + 1] -= g[1] * d; P[q + 2] -= g[2] * d;
  }
  return { pos: P, idx: new Uint32Array(idx) };
}
/** Unit gradient into g, returns the distance. */
export function gradient(f, x, y, z, e, g) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  g[0] = a - b - c + d; g[1] = -a - b + c + d; g[2] = -a + b - c + d; const l = Math.hypot(g[0], g[1], g[2]) || 1;
  g[0] /= l; g[1] /= l; g[2] /= l; return (a + b + c + d) / 4;
}
/** Removes triangles while the outline stays within `error` metres. */
export function lighten(mesh, normals, error, weight = 0.004) {
  let [idx] = MS.simplifyWithAttributes(mesh.idx, mesh.pos, 3, normals, 3, [weight, weight, weight], null, 12, error, ['ErrorAbsolute']);
  return idx;
}
export function compact(idx, ...arrays) { // arrays: [data, stride]
  const map = new Map(), order = [], out = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) { let v = map.get(idx[i]); if (v === undefined) { v = order.length; map.set(idx[i], v); order.push(idx[i]); } out[i] = v; }
  return [out, ...arrays.map(([a, s]) => { const r = new Float32Array(order.length * s); order.forEach((o, i) => { for (let q = 0; q < s; q++) r[i * s + q] = a[o * s + q]; }); return r; })];
}

/** Limbs get a clean tube instead of a cut-up blob: even rings, and strips that unwrap flat. */
export function tube(f, sides, strip = 0.45) {
  const { P, R } = f.path, n = P.length, g = [0, 0, 0], pos = [], uv = [], idx = [], T = P.map((_, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, n - 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map((c) => c / l); });
  let u = Math.abs(T[0][1]) < 0.9 ? [T[0][2], 0, -T[0][0]] : [1, 0, 0]; const rings = []; let s = 0;
  const ring = (c, t, r, s) => {
    const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = u.map((x, k) => x - t[k] * d); const l = Math.hypot(...u); u = u.map((x) => x / l);
    const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], pts = [];
    for (let i = 0; i <= sides; i++) { const a = ((i % sides) / sides) * 2 * Math.PI, p = [0, 1, 2].map((k) => c[k] + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * r); for (let q = 0; q < 4; q++) { const e = clamp(gradient(f, ...p, 0.0008, g), -r, r); for (let k = 0; k < 3; k++) p[k] -= g[k] * e * 0.9; } pts.push(p); }
    rings.push({ pts, s, r });
  };
  const cap = (i, dir) => { const list = [0.98, 0.72, 0.1]; for (const a of dir < 0 ? list : list.slice().reverse()) { const k = R[i] * a * dir, w = R[i] * Math.sqrt(1 - a * a * 0.98); ring(P[i].map((c, q) => c + T[i][q] * k), T[i], Math.max(w, 0.0006), dir < 0 ? -R[i] * a : s + R[i] * a); } };
  if (!f.path.closed) cap(0, -1);
  for (let i = 0; i < n; i++) { if (i) s += Math.hypot(...P[i].map((c, k) => c - P[i - 1][k])); ring(P[i], T[i], R[i], s); }
  if (!f.path.closed) { const l = [0.1, 0.72, 0.98]; for (const a of l) ring(P[n - 1].map((c, q) => c + T[n - 1][q] * R[n - 1] * a), T[n - 1], Math.max(R[n - 1] * Math.sqrt(1 - a * a * 0.98), 0.0006), s + R[n - 1] * a); }
  let from = rings[0].s, x = 0;
  const put = (r) => { const b = pos.length / 3; r.pts.forEach((p, i) => { pos.push(...p); uv.push((i / sides) * r.r0 * 2 * Math.PI + x, r.s - from); }); return b; };
  const wide = Math.max(...R); rings.forEach((r) => (r.r0 = wide)); let prev = put(rings[0]);
  for (let i = 1; i < rings.length; i++) { const b = put(rings[i]); for (let q = 0; q < sides; q++) idx.push(prev + q, prev + q + 1, b + q + 1, prev + q, b + q + 1, b + q); prev = b; if (rings[i].s - from > strip && i < rings.length - 2) { from = rings[i].s; x += wide * 7 + 0.05; prev = put(rings[i]); } }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), uv };
}
