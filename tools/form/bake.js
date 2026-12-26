// sculpt -> light mesh -> unwrap -> bake sculpt detail -> GLB. Usage: node bake.js <prop> [size] [outdir]
import fs from 'node:fs';
import * as watlas from 'watlas';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier as MS } from 'meshoptimizer';
import { tube, polygonize, gradient, lighten, compact } from './mesh.js';
import { MATERIALS } from './materials.js';
import { toLocal, toWorld, place, smooth, clamp, noise } from './sdf.js';

const [, , name, sizeArg, out = 'out'] = process.argv;
const t0 = Date.now(), log = (...a) => console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const prop = (await import(`./props/${name}.js`)).default;
const SIZE = +(sizeArg || prop.texture || 1024);
const parts = prop.parts.map((p, i) => {
  const T = p.at || place(), mat = typeof p.mat === 'string' ? MATERIALS[p.mat] : p.mat, box = p.box || p.sdf.box;
  const c = box.map((b) => (b[0] + b[1]) / 2), rad = Math.hypot(...box.map((b) => (b[1] - b[0]) / 2));
  return { tint: 1, seed: i * 1.37 + 1, error: prop.error || 0.0025, voxel: prop.voxel || 0.01, ...p, T, mat, box, center: toWorld(T, c), rad, grain: p.grain || p.sdf.grain || ((x, y, z, G) => { G[0] = x; G[1] = y; G[2] = z; G[3] = 0; G[4] = 1; G[5] = 0; }) };
});
const q = [0, 0, 0];
const outside = (b, x, y, z) => Math.hypot(Math.max(b[0][0] - x, x - b[0][1], 0), Math.max(b[1][0] - y, y - b[1][1], 0), Math.max(b[2][0] - z, z - b[2][1], 0));
// distance to a part; far away it settles for the distance to the part's box
const world = (p) => (x, y, z, cap = 0.05) => { toLocal(p.T, x, y, z, q); const b = outside(p.box, q[0], q[1], q[2]); return b > cap ? b : p.sdf(q[0], q[1], q[2]); };
parts.forEach((p) => (p.world = world(p)));

/* ---- the whole prop as one coarse distance field, for visibility and ambient shade ---- */
const B = [0, 1, 2].map((k) => { let a = 9, b = -9; for (const p of parts) for (let c = 0; c < 8; c++) { const w = toWorld(p.T, p.box.map((e, i) => e[(c >> i) & 1])); a = Math.min(a, w[k]); b = Math.max(b, w[k]); } return [a - 0.06, b + 0.06]; });
const cell = Math.max(0.006, Math.cbrt(B.reduce((a, b) => a * (b[1] - b[0]), 1) / 2.2e6)), gn = B.map((b) => Math.ceil((b[1] - b[0]) / cell) + 1), field = new Float32Array(gn[0] * gn[1] * gn[2]).fill(1);
for (const p of parts) for (let k = 0, o = 0; k < gn[2]; k++) for (let j = 0; j < gn[1]; j++) for (let i = 0; i < gn[0]; i++, o++) { const d = p.world(B[0][0] + i * cell, B[1][0] + j * cell, B[2][0] + k * cell, Math.min(0.05, field[o])); if (d < field[o]) field[o] = d; }
const coarse = (x, y, z) => {
  const X = (x - B[0][0]) / cell, Y = (y - B[1][0]) / cell, Z = (z - B[2][0]) / cell, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), gd = prop.ground === false ? 1 : y + 0.002;
  if (i < 0 || j < 0 || k < 0 || i >= gn[0] - 1 || j >= gn[1] - 1 || k >= gn[2] - 1) return Math.min(gd, 0.06);
  const u = X - i, v = Y - j, w = Z - k, sx = 1, sy = gn[0], sz = gn[0] * gn[1], o = i + sy * j + sz * k, F = field, L = (a, b, t) => a + (b - a) * t;
  return Math.min(gd, L(L(L(F[o], F[o + sx], u), L(F[o + sy], F[o + sy + sx], u), v), L(L(F[o + sz], F[o + sz + sx], u), L(F[o + sz + sy], F[o + sz + sy + sx], u), v), w));
};
const ball = [...Array(40)].map((_, i) => { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; });
/** Can this point be seen from outside the prop at all? */
const seen = (w, n) => ball.some((d) => { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c < 0.05) return false; let t = cell * 1.6; for (let s = 0; s < 40; s++) { const x = w[0] + n[0] * cell * 0.7 + d[0] * t, y = w[1] + n[1] * cell * 0.7 + d[1] * t, z = w[2] + n[2] * cell * 0.7 + d[2] * t; const e = coarse(x, y, z); if (e < cell * 0.12) return false; t += Math.max(e, cell * 0.5); if (t > 1.2) return true; if (x < B[0][0] || x > B[0][1] || z < B[2][0] || z > B[2][1] || y > B[1][1]) return true; } return true; });

/* ---- mesh every part, then drop what is buried in another part or the ground ---- */
const pos = [], nor = [], idx = [], owner = [], strip = []; // strip: ready-made flat coordinates of tubes
for (const [pi, p] of parts.entries()) {
  const asTube = p.sdf.path && !p.solid, m = asTube ? tube(p.sdf, p.sides || 7) : polygonize(p.sdf, p.box, p.voxel), N = new Float32Array(m.pos.length), g = [0, 0, 0];
  for (let i = 0; i < N.length; i += 3) { gradient(p.sdf, m.pos[i], m.pos[i + 1], m.pos[i + 2], asTube ? 0.001 : p.voxel * 0.5, g); N.set(g, i); }
  let I = m.idx, P = m.pos, NN = N; if (!asTube) { I = lighten(m, N, p.error); [I, P, NN] = compact(I, [m.pos, 3], [N, 3]); }
  const near = parts.filter((o) => o !== p && Math.hypot(...o.center.map((c, k) => c - p.center[k])) < o.rad + p.rad), hid = [], base = pos.length / 3;
  for (let i = 0; i < P.length; i += 3) {
    const w = toWorld(p.T, [P[i], P[i + 1], P[i + 2]]), n = toWorld(p.T, [NN[i], NN[i + 1], NN[i + 2]], 1);
    pos.push(...w); nor.push(...n); strip.push(...(asTube ? [m.uv[(i / 3) * 2], m.uv[(i / 3) * 2 + 1]] : [NaN, NaN])); hid.push(w[1] < -0.012 || (w[1] < 0.004 && n[1] < -0.8) || near.some((o) => o.world(...w) < -0.003) || (!p.keep && !seen(w, n)));
  }
  let kept = 0; for (let i = 0; i < I.length; i += 3) if (!(hid[I[i]] && hid[I[i + 1]] && hid[I[i + 2]])) { idx.push(base + I[i], base + I[i + 1], base + I[i + 2]); owner.push(pi); kept++; }
  if (process.env.V) log(pi, p.sdf.path ? 'tube' : p.mat.id || '', kept);
}
log('mesh', idx.length / 3, 'triangles,', parts.length, 'parts');

/* ---- unwrap ---- */
await watlas.Initialize();
// 1: cut the sculpted parts into charts. 2: pack those with the ready strips, each at its own detail weight.
const solidT = [], tubeT = []; for (let i = 0; i < owner.length; i++) (Number.isNaN(strip[idx[i * 3] * 2]) ? solidT : tubeT).push(i);
const V = { P: [], N: [], UV: [] }, I = new Uint32Array(idx.length), own2 = []; let fo = 0;
if (solidT.length) {
  const [ci, cp, cn] = compact(solidT.flatMap((t) => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]]), [pos, 3], [nor, 3]), a = new watlas.Atlas();
  a.addMesh({ vertexPositionData: cp, vertexCount: cp.length / 3, vertexPositionStride: 12, vertexNormalData: cn, vertexNormalStride: 12, indexData: ci, indexCount: ci.length });
  a.generate({ maxIterations: 3, normalDeviationWeight: 1.2, maxCost: 5, roundnessWeight: 0.01, straightnessWeight: 4 }, { texelsPerUnit: 1000, padding: 2, rotateCharts: false });
  const m = a.getMesh(0), J = new Uint32Array(m.indexCount); m.getIndexArray(J); const wt = new Float32Array(m.vertexCount); J.forEach((v, i) => (wt[v] = parts[owner[solidT[Math.floor(i / 3)]]].texel || 1));
  for (let i = 0; i < m.vertexCount; i++) { const v = m.getVertex(i); for (let k = 0; k < 3; k++) { V.P.push(cp[v.xref * 3 + k]); V.N.push(cn[v.xref * 3 + k]); } V.UV.push((v.uv[0] / 1000) * wt[i] , (v.uv[1] / 1000) * wt[i] + v.atlasIndex * 50); }
  I.set(J); fo = J.length; solidT.forEach((t) => own2.push(owner[t]));
}
{ const map = new Map(); for (const t of tubeT) { for (let k = 0; k < 3; k++) { const o = idx[t * 3 + k]; let v = map.get(o); if (v === undefined) { v = V.UV.length / 2; map.set(o, v); const w = (parts[owner[t]].texel || 0.7); for (let q = 0; q < 3; q++) { V.P.push(pos[o * 3 + q]); V.N.push(nor[o * 3 + q]); } V.UV.push(strip[o * 2] * w + owner[t] * 20 + 500, strip[o * 2 + 1] * w); } I[fo++] = v; } own2.push(owner[t]); } }
owner.splice(0, owner.length, ...own2);
const uv0 = new Float32Array(V.UV); let area = 0; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 2, I[i + 1] * 2, I[i + 2] * 2]; area += Math.abs((uv0[b] - uv0[a]) * (uv0[c + 1] - uv0[a + 1]) - (uv0[c] - uv0[a]) * (uv0[b + 1] - uv0[a + 1])) / 2; }
let tpu = SIZE * Math.sqrt(0.92 / area), atlas, am;
for (let k = 0; k < 40; k++) {
  const s = uv0.map((v) => v * tpu); atlas = new watlas.Atlas(); atlas.addUvMesh({ vertexUvData: s, vertexCount: s.length / 2, vertexStride: 8, indexData: I, indexCount: I.length });
  atlas.computeCharts({}); atlas.packCharts({ padding: 3, texelsPerUnit: 1, resolution: SIZE, bilinear: true, rotateCharts: true, rotateChartsToAxis: false }); if (atlas.atlasCount <= 1 && atlas.width <= SIZE && atlas.height <= SIZE) break; tpu *= 0.965;
}
am = atlas.getMesh(0); const nv = am.vertexCount; am.getIndexArray(I);
const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2);
for (let i = 0; i < nv; i++) { const v = am.getVertex(i); for (let k = 0; k < 3; k++) { P[i * 3 + k] = V.P[v.xref * 3 + k]; N[i * 3 + k] = V.N[v.xref * 3 + k]; } UV[i * 2] = v.uv[0] / SIZE; UV[i * 2 + 1] = v.uv[1] / SIZE; }
log('unwrap', atlas.chartCount, 'charts', atlas.atlasCount, atlas.width, atlas.height, (tpu / 100).toFixed(1), 'px/cm');

/* ---- tangents, same formula the shader uses ---- */
const Ta = new Float32Array(nv * 3), Bi = new Float32Array(nv * 3), Tan = new Float32Array(nv * 4);
for (let i = 0; i < I.length; i += 3) {
  const [a, b, c] = [I[i], I[i + 1], I[i + 2]], u1 = UV[b * 2] - UV[a * 2], v1 = UV[b * 2 + 1] - UV[a * 2 + 1], u2 = UV[c * 2] - UV[a * 2], v2 = UV[c * 2 + 1] - UV[a * 2 + 1], r = u1 * v2 - u2 * v1; if (Math.abs(r) < 1e-14) continue;
  for (let k = 0; k < 3; k++) { const e1 = P[b * 3 + k] - P[a * 3 + k], e2 = P[c * 3 + k] - P[a * 3 + k], t = (e1 * v2 - e2 * v1) / r, s = (e2 * u1 - e1 * u2) / r; for (const v of [a, b, c]) { Ta[v * 3 + k] += t * Math.abs(r) * 1e4; Bi[v * 3 + k] += s * Math.abs(r) * 1e4; } }
}
for (let i = 0; i < nv; i++) {
  const n = N.subarray(i * 3, i * 3 + 3), t = Ta.subarray(i * 3, i * 3 + 3), b = Bi.subarray(i * 3, i * 3 + 3); let d = n[0] * t[0] + n[1] * t[1] + n[2] * t[2];
  let x = t[0] - n[0] * d, y = t[1] - n[1] * d, z = t[2] - n[2] * d, l = Math.hypot(x, y, z); if (l < 1e-9) { x = n[1]; y = -n[0]; z = 0.01; l = Math.hypot(x, y, z); }
  x /= l; y /= l; z /= l; const cx = n[1] * z - n[2] * y, cy = n[2] * x - n[0] * z, cz = n[0] * y - n[1] * x;
  Tan.set([x, y, z, cx * b[0] + cy * b[1] + cz * b[2] < 0 ? -1 : 1], i * 4);
}

/* ---- bake ---- */
const S = SIZE, col = new Uint8Array(S * S * 3).fill(128), nrm = new Uint8Array(S * S * 3), orm = new Uint8Array(S * S * 3), emi = new Uint8Array(S * S * 3), mask = new Uint8Array(S * S * 3), used = new Uint8Array(S * S);
for (let i = 0; i < S * S; i++) { nrm.set([128, 128, 255], i * 3); orm.set([255, 200, 0], i * 3); }
const dirs = [...Array(14)].map((_, i) => { const y = (i + 0.5) / 14, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; });
const hasEmit = parts.some((p) => p.emit), G = new Array(6).fill(0), l = [0, 0, 0], ln = [0, 0, 0], g = [0, 0, 0];
let near = null, nearFor = -1;
const scene = (x, y, z) => { let d = prop.ground === false ? 1 : y + 0.002; for (const o of near) { const b = Math.hypot(x - o.center[0], y - o.center[1], z - o.center[2]) - o.rad; if (b < d) d = Math.min(d, o.world(x, y, z, 0.02)); } return d; };
for (let f = 0; f < I.length; f += 3) {
  const v = [I[f], I[f + 1], I[f + 2]], X = v.map((k) => UV[k * 2] * S - 0.5), Y = v.map((k) => UV[k * 2 + 1] * S - 0.5), den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(den) < 1e-9) continue;
  const p = parts[owner[f / 3]];
  if (nearFor !== owner[f / 3]) { nearFor = owner[f / 3]; near = parts.filter((o) => Math.hypot(...o.center.map((c, k) => c - p.center[k])) < o.rad + p.rad + 0.25); }
  for (let py = Math.max(0, Math.floor(Math.min(...Y)) - 1); py <= Math.min(S - 1, Math.max(...Y) + 1); py++) for (let px = Math.max(0, Math.floor(Math.min(...X)) - 1); px <= Math.min(S - 1, Math.max(...X) + 1); px++) {
    let a = ((Y[1] - Y[2]) * (px - X[2]) + (X[2] - X[1]) * (py - Y[2])) / den, b = ((Y[2] - Y[0]) * (px - X[2]) + (X[0] - X[2]) * (py - Y[2])) / den, c = 1 - a - b;
    const ok = a >= -1e-4 && b >= -1e-4 && c >= -1e-4, o = py * S + px; if (!ok && (used[o] || Math.min(a, b, c) * Math.sqrt(Math.abs(den)) < -1.5)) continue; if (used[o] === 2) continue; used[o] = ok ? 2 : 1;
    const it = (A, s, k) => A[v[0] * s + k] * a + A[v[1] * s + k] * b + A[v[2] * s + k] * c;
    let nx = it(N, 3, 0), ny = it(N, 3, 1), nz = it(N, 3, 2), L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    let x = it(P, 3, 0), y = it(P, 3, 1), z = it(P, 3, 2);
    toLocal(p.T, x, y, z, l); toLocal(p.T, nx, ny, nz, ln, 1);
    for (let r = 0; r < 3; r++) { const d = clamp(p.sdf(l[0], l[1], l[2]), -0.006, 0.006); l[0] -= ln[0] * d; l[1] -= ln[1] * d; l[2] -= ln[2] * d; }
    const E = 0.0011; gradient(p.sdf, l[0], l[1], l[2], E, g); if (g[0] * ln[0] + g[1] * ln[1] + g[2] * ln[2] < 0.15) { g[0] = ln[0]; g[1] = ln[1]; g[2] = ln[2]; }
    // fine relief, measured across the surface
    const gx = g[0], gy = g[1], gz = g[2]; let ux = gy, uy = -gx, uz = 0; if (Math.hypot(ux, uy) < 0.2) { ux = 0; uy = gz; uz = -gy; } { const m = Math.hypot(ux, uy, uz); ux /= m; uy /= m; uz /= m; } const wx = gy * uz - gz * uy, wy = gz * ux - gx * uz, wz = gx * uy - gy * ux;
    p.grain(l[0], l[1], l[2], G); const end = p.endGrain === false ? 0 : smooth(0.75, 0.9, Math.abs(G[3] * gx + G[4] * gy + G[5] * gz));
    const base = p.mat.paint(G, end, p.seed, p.gauge);
    const D = (s, t) => { p.grain(l[0] + ux * s + wx * t, l[1] + uy * s + wy * t, l[2] + uz * s + wz * t, G); return p.mat.depth(G, end, p.seed, p.gauge); };
    const e = 0.0012, h0 = D(0, 0), du = (D(e, 0) - D(-e, 0)) / (2 * e), dw = (D(0, e) - D(0, -e)) / (2 * e);
    // edges: how quickly the surface falls away around the point
    const k = p.edge || 0.012, sd = p.sdf; let bend = 0; for (const [s, t] of [[k, 0], [-k, 0], [0, k], [0, -k]]) bend += sd(l[0] + ux * s + wx * t, l[1] + uy * s + wy * t, l[2] + uz * s + wz * t); bend /= 4 * k;
    let mx = gx - ux * du - wx * dw, my = gy - uy * du - wy * dw, mz = gz - uz * du - wz * dw; L = Math.hypot(mx, my, mz);
    const wn = toWorld(p.T, [mx / L, my / L, mz / L], 1), wp = toWorld(p.T, l), fn = toWorld(p.T, [gx, gy, gz], 1);
    // ambient shade from the whole prop and the ground
    const tU = toWorld(p.T, [ux, uy, uz], 1), tW = toWorld(p.T, [wx, wy, wz], 1), spin = ((px * 7 + py * 13) % 16) * 0.39; let occ = 0; const cs = Math.cos(spin), sn = Math.sin(spin);
    for (const d of dirs) { const s = d[0] * cs - d[2] * sn, t = d[0] * sn + d[2] * cs; const rx = tU[0] * s + tW[0] * t + fn[0] * d[1], ry = tU[1] * s + tW[1] * t + fn[1] * d[1], rz = tU[2] * s + tW[2] * t + fn[2] * d[1]; let m = 1; for (const r of [0.045, 0.12, 0.22]) m = Math.min(m, clamp((coarse(wp[0] + rx * r, wp[1] + ry * r, wp[2] + rz * r) + 0.002) / (r * Math.max(0.35, d[1])) * 1.1)); occ += m * d[1]; }
    let tight = 0; for (const [s, t] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const r = 0.011; tight += clamp((scene(wp[0] + (tU[0] * s + tW[0] * t) * r * 0.8 + fn[0] * r * 0.6, wp[1] + (tU[1] * s + tW[1] * t) * r * 0.8 + fn[1] * r * 0.6, wp[2] + (tU[2] * s + tW[2] * t) * r * 0.8 + fn[2] * r * 0.6)) / (r * 0.55)) / 4; }
    let ao = clamp(occ / 7) * (0.45 + 0.55 * tight); ao *= 1 - clamp(-h0 * 60, 0, 0.35);
    // tangent space
    let tx = it(Tan, 4, 0), ty = it(Tan, 4, 1), tz = it(Tan, 4, 2); const w = Tan[v[0] * 4 + 3]; let Nx = it(N, 3, 0), Ny = it(N, 3, 1), Nz = it(N, 3, 2); // interpolated then normalised, as three.js does
    { const m = Math.hypot(Nx, Ny, Nz) || 1; Nx /= m; Ny /= m; Nz /= m; const n = Math.hypot(tx, ty, tz) || 1; tx /= n; ty /= n; tz /= n; }
    let bx = (Ny * tz - Nz * ty) * w, by = (Nz * tx - Nx * tz) * w, bz = (Nx * ty - Ny * tx) * w; { const m = Math.hypot(bx, by, bz) || 1; bx /= m; by /= m; bz /= m; }
    const Tn = [wn[0] * tx + wn[1] * ty + wn[2] * tz, wn[0] * bx + wn[1] * by + wn[2] * bz, wn[0] * Nx + wn[1] * Ny + wn[2] * Nz]; { const m = Math.hypot(...Tn); for (let r = 0; r < 3; r++) nrm[o * 3 + r] = Math.round((Tn[r] / m * 0.5 + 0.5) * 255); }
    const edge = smooth(0.06, 0.32, bend), crease = smooth(0.04, 0.3, -bend), damp = p.wet === false ? 0 : (1 - smooth(0, 0.16, wp[1] + 0.04 * noise(wp[0] * 9, 0, wp[2] * 9))) * 0.4;
    const sky = 0.94 + 0.1 * wn[1], shade = (0.62 + 0.38 * ao) * sky * p.tint * (1 - 0.25 * crease) * (1 - damp * 0.75);
    for (let r = 0; r < 3; r++) { let cc = base[r] * shade; cc += (Math.min(1, base[r] * 1.45 + 0.05) - cc) * edge * 0.42; cc *= 1 + (r === 0 ? 0.05 : r === 2 ? -0.09 : 0) * (1 - ao); col[o * 3 + r] = clamp(Math.round(cc * 255), 0, 255); }
    orm[o * 3] = Math.round(ao * 255); orm[o * 3 + 1] = Math.round(clamp(p.mat.rough + (1 - ao) * 0.1 - edge * 0.08) * 255); orm[o * 3 + 2] = Math.round(p.mat.metal * 255);
    mask[o * 3] = edge * 255; mask[o * 3 + 1] = crease * 255; mask[o * 3 + 2] = (p.id ?? owner[f / 3]) * 37 % 256;
    if (p.emit) { const m = p.emit(l, ao); for (let r = 0; r < 3; r++) emi[o * 3 + r] = clamp(m[r]) * 255; }
  }
}
for (let r = 0; r < 6; r++) { const was = used.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x; if (was[o]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * S + X; if (X < 0 || Y < 0 || X >= S || Y >= S || !was[k]) continue; for (const A of [col, nrm, orm, emi]) for (let c = 0; c < 3; c++) A[o * 3 + c] = A[k * 3 + c]; used[o] = 1; break; } } }
log('bake');

/* ---- export ---- */
const doc = new Document(), buf = doc.createBuffer(), scn = doc.createScene(name); doc.createExtension(EXTTextureWebP).setRequired(true);
const webp = async (a, quality) => new Uint8Array(await sharp(Buffer.from(a), { raw: { width: S, height: S, channels: 3 } }).webp({ quality, smartSubsample: true, effort: 5 }).toBuffer());
const tex = async (n, a, q) => doc.createTexture(n).setMimeType('image/webp').setImage(await webp(a, q));
const ormT = await tex('orm', orm, 80), mat = doc.createMaterial(prop.name || name).setBaseColorTexture(await tex('color', col, 86)).setNormalTexture(await tex('normal', nrm, 90)).setMetallicRoughnessTexture(ormT).setOcclusionTexture(ormT).setRoughnessFactor(1).setMetallicFactor(1);
if (hasEmit) mat.setEmissiveTexture(await tex('glow', emi, 85)).setEmissiveFactor([1, 1, 1]);
const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
const A = { POSITION: acc('VEC3', P), NORMAL: acc('VEC3', N), TANGENT: acc('VEC4', Tan), TEXCOORD_0: acc('VEC2', UV) };
const add = (n, ix) => { const pr = doc.createPrimitive().setIndices(acc('SCALAR', ix)).setMaterial(mat); let use = [ix, [P, 3], [N, 3], [Tan, 4], [UV, 2]]; if (ix !== I) { const [i2, p, no, ta, uv] = compact(...use); pr.setIndices(acc('SCALAR', i2)); pr.setAttribute('POSITION', acc('VEC3', p)).setAttribute('NORMAL', acc('VEC3', no)).setAttribute('TANGENT', acc('VEC4', ta)).setAttribute('TEXCOORD_0', acc('VEC2', uv)); } else for (const k in A) pr.setAttribute(k, A[k]); scn.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(pr))); };
add(name, I);
const attr = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { attr.set(N.subarray(i * 3, i * 3 + 3), i * 5); attr.set(UV.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
const [far] = MS.simplifyWithAttributes(I, P, 3, attr, 5, [0.02, 0.02, 0.02, 0.3, 0.3], null, Math.floor(I.length * 0.22 / 3) * 3, 0.05, ['ErrorAbsolute', 'Prune', 'Permissive']);
add(name + '_far', far);
await MeshoptEncoder.ready; await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync('masks', { recursive: true });
const io = new NodeIO().registerExtensions([EXTTextureWebP, EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
await io.write(`${out}/${name}.glb`, doc); await sharp(Buffer.from(mask), { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 85 }).toFile(`masks/${name}_masks.webp`);
let lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
const stat = { triangles: I.length / 3, far: far.length / 3, kb: Math.round(fs.statSync(`${out}/${name}.glb`).size / 1024), size: hi.map((v, k) => +(v - lo[k]).toFixed(2)), min: lo.map((v) => +v.toFixed(3)), collide: prop.collide };
fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(stat)); log(JSON.stringify(stat));
