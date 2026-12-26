// Trees, bushes and flowers. Crowns are built from clumps of painted leaf sprays whose normals follow the clump,
// so light rolls over each mass the way a painter would block it in.
import * as THREE from 'three';
import { rng, noise, lerp, clamp, smooth } from './noise.js';
import { C, mixc } from './kit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = 6.28319;

// position, normal, uv, tone (r: shade variation, g: occlusion, b: 0 leaf / 1 wood, a: sway)
class Leafy {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.i = []; }
  v(p, n, u, w, t) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, w); this.t.push(...t); return this.p.length / 3 - 1; }
  card(c, nrm, face, w, h, roll, tone, cell, bend = 0.18, nf = null, flat = false) {
    const s = V(0, 1, 0); if (Math.abs(face.y) > 0.9) s.set(1, 0, 0); s.cross(face).normalize(); const t = V().crossVectors(face, s);
    const a = s.clone().multiplyScalar(Math.cos(roll)).addScaledVector(t, Math.sin(roll)), b = t.clone().multiplyScalar(Math.cos(roll)).addScaledVector(s, -Math.sin(roll));
    const id = [], u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(a, x * w).addScaledVector(b, y * h).addScaledVector(face, -bend * w); id.push(this.v(p, nf ? nf(p) : nrm, u0 + (x + 1) * 0.25, v0 + (y + 1) * 0.25, tone)); }
    if (flat) { this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); return; }
    const m = this.v(c.clone().addScaledVector(face, bend * w * 0.6), nrm, u0 + 0.25, v0 + 0.25, tone);
    for (let q = 0; q < 4; q++) this.i.push(id[q], id[(q + 1) % 4], m);
  }
  tube(pts, r, seg, tone) {
    const base = this.p.length / 3, n = pts.length; let ref = V(0.3, 0, 1);
    pts.forEach((p, i) => { const T = V().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(), S = V().crossVectors(T, ref).normalize(), U = V().crossVectors(S, T); ref = U.clone(); const t = i / (n - 1);
      for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, R = r(t, a), d = S.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a)); this.v(p.clone().addScaledVector(d, R), d, j / seg, p.y * 0.35, tone(t, p)); } });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.i.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  geometry() { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('tone', this.t, 4); g.setIndex(this.i); return g; }
}
const curve = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return a.clone().multiplyScalar(s * s).addScaledVector(b, 2 * s * t).addScaledVector(c, t * t); });

// o: height, crown centre/size, clump count and size, cards per clump
export function broadleaf(seed, o) {
  const R = rng(seed), g = new Leafy(), H = o.h, cy = o.cy, rx = o.rx, ryy = o.ry;
  const lean = V((R() - 0.5) * o.lean, 0, (R() - 0.5) * o.lean), fork = V(lean.x * 0.5, o.fork, lean.z * 0.5), cl = [];
  // clumps sit on the crown shell, pushed apart so the silhouette stays lobed
  for (let i = 0, tries = 0; i < o.n && tries < 4000; tries++) {
    const y = lerp(-0.62, 1, R()), a = R() * TAU, q = Math.sqrt(1 - y * y), k = i < o.n * 0.2 ? 0.35 : 0.74 + R() * 0.2, r = o.cr * lerp(1.12, 0.72, clamp((y + 0.6) / 1.6)) * (0.85 + R() * 0.35);
    const c = V(Math.cos(a) * q * rx * k * (y < 0 ? 1.08 : 1) + lean.x, cy + y * ryy * k, Math.sin(a) * q * rx * k + lean.z);
    if (cl.some(e => e.c.distanceTo(c) < (e.r + r) * o.gap)) continue; cl.push({ c, r }); i++;
  }
  // roots flare, trunk forks, limbs reach for the clumps
  g.tube(curve(V(0, -0.3, 0), V(-lean.x * 0.5, o.fork * 0.55, lean.z * 0.2), fork, 7), (t, a) => o.tr * lerp(1, 0.72, t) + o.tr * 0.95 * Math.exp(-t * 9) * (1 + 0.45 * Math.sin(a * 5 + seed)), o.seg, () => [0.5, 0.75, 1, 0]);
  // a few heavy limbs first (join: they start thin inside the trunk and swell as they leave it, so no edge shows), then lighter ones that grow out of the nearest limb
  const main = [], path = [];
  for (let i = 0; i < Math.min(o.mains ?? 5, cl.length); i++) {
    let best = null, bs = -1; for (const e of cl) { if (main.includes(e) || e.c.y < fork.y + 0.5) continue; const s = Math.min(6, ...main.map(q => q.c.distanceTo(e.c))) + 0.35 * R(); if (s > bs) { bs = s; best = e; } }
    if (!best) break; main.push(best);
    const a = fork.clone().add(V(0, -0.25 * o.tr - R() * o.tr - (o.join ? 1.1 * o.tr : 0), 0)), m = a.clone().lerp(best.c, 0.45); m.y += (best.c.y - a.y) * (R() * 0.3 - 0.22);
    const P = curve(a, m, best.c, 7); path.push(P); g.tube(P, t => o.tr * (o.join ? lerp(0.62, 0.13, t ** 0.8) * lerp(0.55, 1, smooth(0, 0.3, t)) : lerp(0.62, 0.13, t ** 0.8) + 0.2 * Math.exp(-t * 14)), Math.max(5, o.seg - 3), t => [0.5, lerp(0.75, 0.4, t), 1, t * 0.25]);
  }
  cl.forEach((e, i) => {
    if (main.includes(e) || i % o.limb) return;
    let s0 = null, d0 = 1e9; for (const P of path) for (let q = 2; q < 7; q++) { const d = P[q].distanceTo(e.c) + (P[q].y > e.c.y ? 1.5 : 0); if (d < d0) { d0 = d; s0 = P[q]; } }
    if (!s0) return; const m = s0.clone().lerp(e.c, 0.5); m.y -= 0.1 * d0;
    g.tube(curve(s0, m, e.c, 4), t => o.tr * lerp(0.24, 0.06, t), Math.max(4, o.seg - 6), t => [0.5, lerp(0.6, 0.35, t), 1, t * 0.3]);
  });
  const cen = V(lean.x, cy - ryy * 0.25, lean.z);
  for (const e of cl) {
    const occ = p => { const d = V().subVectors(p, cen); d.x /= rx * 1.1; d.z /= rx * 1.1; d.y /= ryy * 1.25; return clamp(0.12 + 1.0 * smooth(0.25, 1.02, d.length()) * lerp(0.6, 1, smooth(-0.7, 0.5, d.y))); };
    if (o.core) { const ico = new THREE.IcosahedronGeometry(e.r * 0.62, o.coreDet ?? 1), P = ico.attributes.position, b = g.p.length / 3; for (let i = 0; i < P.count; i++) { const p = V().fromBufferAttribute(P, i), n = p.clone().normalize(); p.add(e.c); g.v(p, n, -1, -1, [0.25, occ(p) * 0.5, 0, 0.6]); } for (let i = 0; i < P.count; i += 3) g.i.push(b + i, b + i + 1, b + i + 2); }
    for (let i = 0; i < o.cards; i++) {
      const y = 1 - 2 * (i + 0.5) / o.cards, a = i * 2.39996 + R(), q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y * 0.86, Math.sin(a) * q), rr = e.r * (0.62 + 0.62 * R() ** 1.4), p = e.c.clone().addScaledVector(d, rr);
      const out = V().subVectors(p, cen).normalize(), face = d.clone().add(V(R() - 0.5, R() - 0.35, R() - 0.5).multiplyScalar(1.1)).normalize(), oc = occ(p) * lerp(0.62, 1, smooth(-0.8, 0.5, d.y)), sh = R();
      const nf = q => V().subVectors(q, e.c).normalize().multiplyScalar(0.72).addScaledVector(out, 0.42).normalize(), s = o.leaf * (0.8 + R() * 0.45);
      g.card(p, nf(p), face, s, s, R() * TAU, [sh, oc, 0, 1], Math.floor(R() * (o.cells || 2)) + (o.cell0 || 0), 0.22, nf, o.flat);
    }
  }
  g.clumps = cl; g.H = H; return g;
}
export function spruce(seed, o) {
  const R = rng(seed), g = new Leafy(), H = o.h, B = o.r;
  g.tube(curve(V(0, -0.3, 0), V(0.1, H * 0.5, 0.05), V(0, H * 0.94, 0), 6), (t, a) => lerp(0.3, 0.03, t) + 0.25 * Math.exp(-t * 26) * (1 + 0.4 * Math.sin(a * 4)), 7, t => [0.3, 0.5, 1, 0]);
  const L = o.layers; g.clumps = [];
  for (let l = 0; l < L; l++) {
    const t = l / (L - 1), y = lerp(o.base, H * 0.95, t ** 0.94), rad = (B * (1 - t) ** 0.82 + 0.28) * (0.86 + R() * 0.26), n = Math.max(4, Math.round(lerp(o.boughs, 4, t))), a0 = R() * TAU;
    for (let b = 0; b < n; b++) {
      const a = a0 + (b + (R() - 0.5) * 0.5) / n * TAU, len = rad * (0.74 + R() * 0.42), dr = lerp(0.82, -0.1, t) + (R() - 0.5) * 0.14, dx = Math.cos(a), dz = Math.sin(a), w = (len * lerp(0.36, 0.5, t) + 0.26) * (o.wide || 1), sh = R();
      const yb = y + (R() - 0.5) * H / L * 1.25 * (1 - t * 0.7), P = s => V(dx * len * s, yb - dr * len * (s ** 0.85) + 0.34 * len * dr * s ** 3 * 1.2, dz * len * s), S = V(-dz, 0, dx), nn = V(dx * 0.62, 0.62, dz * 0.62).normalize(), base = g.p.length / 3, seg = o.seg, cell = 2;
      for (let q = 0; q <= seg; q++) { const s = q / seg, c = P(s); for (const e of [-1, 0, 1]) { const p = c.clone().addScaledVector(S, e * w * (0.55 + 0.45 * s)); p.y -= Math.abs(e) * w * 0.62; const no = nn.clone().addScaledVector(S, e * 0.55).normalize(); g.v(p, no, (e + 1) * 0.25 + 0.002, 0.5 + s * 0.498, [sh, clamp(0.16 + 0.95 * s * s) * lerp(0.65, 1, t), 0, s * lerp(0.4, 1, t)]); } }
      for (let q = 0; q < seg; q++) for (const e of [0, 1]) { const i = base + q * 3 + e; g.i.push(i, i + 1, i + 3, i + 1, i + 4, i + 3); }
    }
    if (l % 3 === 0) g.clumps.push({ c: V(0, y - 0.4, 0), r: rad * 0.62 });
  }
  g.H = H; return g;
}
const OAK = { h: 10.5, cy: 6.9, rx: 4.5, ry: 3.6, n: 19, cr: 1.75, gap: 0.62, cards: 34, leaf: 0.98, tr: 0.46, fork: 3.0, lean: 1.2, seg: 11, limb: 1, core: true };
export function makeSpecies() {
  return {
    near: [
      [1, 2, 3].map(s => broadleaf(s * 17, { ...OAK, rx: 4.1 + s * 0.35, ry: 3.9 - s * 0.25 })),
      [1, 2, 3].map(s => spruce(s * 31, { h: 12.5 + s * 1.3, r: 2.9 + s * 0.2, base: 1.5, layers: 19 + s, boughs: 9, seg: 3, wide: 1.12 })),
      [1, 2, 3].map(s => broadleaf(s * 43, { h: 10, cy: 6.6, rx: 2.1, ry: 3.7, n: 14, cr: 0.98, gap: 0.6, cards: 22, leaf: 0.66, tr: 0.17, fork: 3.9, lean: 1.4, seg: 8, limb: 1, core: false })),
      [1, 2, 3].map(s => broadleaf(s * 59, { h: 2, cy: 0.75, rx: 1.35, ry: 0.95, n: 7, cr: 0.72, gap: 0.5, cards: 24, leaf: 0.5, tr: 0.09, fork: 0.25, lean: 0.4, seg: 5, limb: 1, core: true })),
    ],
    mid: [
      [1, 2, 3].map(s => broadleaf(s * 17, { ...OAK, rx: 4.1 + s * 0.35, ry: 3.9 - s * 0.25, n: 12, cr: 2.0, gap: 0.46, cards: 14, leaf: 1.5, seg: 6, limb: 99, mains: 3, coreDet: 0 })),
      [1, 2, 3].map(s => spruce(s * 31, { h: 12.5 + s * 1.3, r: 2.9 + s * 0.2, base: 1.5, layers: 12, boughs: 6, seg: 2, wide: 1.55 })),
    ],
    far: [
      [broadleaf(5, { ...OAK, n: 7, cr: 2.7, gap: 0.5, cards: 7, leaf: 2.7, flat: true, seg: 3, limb: 99, mains: 1, core: false }), broadleaf(6, { ...OAK, n: 4, cr: 3.1, gap: 0.42, cards: 5, leaf: 3.5, flat: true, seg: 3, limb: 99, mains: 0, core: false })],
      [spruce(5, { h: 13, r: 3.4, base: 1.2, layers: 7, boughs: 5, seg: 1, wide: 1.8 }), spruce(6, { h: 13.5, r: 3.6, base: 1.3, layers: 5, boughs: 4, seg: 1, wide: 2.3 })],
    ],
    rowan: broadleaf(909, { h: 19, cy: 12.2, rx: 9.0, ry: 6.2, n: 52, cr: 2.2, gap: 0.54, cards: 56, leaf: 1.12, tr: 1.25, fork: 5.4, lean: 1.8, seg: 20, limb: 1, mains: 8, join: true, core: true, cells: 2 }),
  };
}

// ---- painted sprays: 4 cells. 0,1 leaf sprays, 2 spruce bough, 3 berries over leaves ----
export function leafTexture(berries = false) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = rng(berries ? 8 : 4), h = S / 2;
  const leaf = (px, py, a, l, w, tone) => { x.save(); x.translate(px, py); x.rotate(a); const g = x.createLinearGradient(0, 0, l, 0); const t = v => { v = clamp(v, 0, 255) | 0; return `rgb(${v},${v},${v})`; }; g.addColorStop(0, t(tone * 0.72)); g.addColorStop(1, t(tone * 1.12)); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.35, -w, l, 0); x.quadraticCurveTo(l * 0.35, w, 0, 0); x.fill(); x.strokeStyle = t(tone * 1.25); x.lineWidth = 1.6; x.beginPath(); x.moveTo(l * .1, 0); x.lineTo(l * 0.85, 0); x.stroke(); x.restore(); };
  for (const cell of [0, 1]) { // canvas y is flipped against uv: cells 0,1 are the bottom row
    x.save(); x.beginPath(); x.rect(cell * h, h, h, h); x.clip(); const cx = cell * h + h / 2, cy = h + h / 2;
    const n = berries ? 26 : 88; for (let i = 0; i < n; i++) { const q = 1 - i / n, r = Math.sqrt(q) * h * 0.36, a = i * 2.4 + R() * 0.8, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.95;
      if (berries) { const b = a + (R() - 0.5), l = h * 0.2; for (let k = 0; k < 6; k++) for (const s of [-1, 1]) leaf(px + Math.cos(b) * l * (k / 6 - 0.4), py + Math.sin(b) * l * (k / 6 - 0.4), b + s * 0.95, h * 0.082, h * 0.024, 128 + R() * 70 + (1 - q) * 45); leaf(px + Math.cos(b) * l * 0.55, py + Math.sin(b) * l * 0.55, b, h * 0.085, h * 0.026, 190); }
      else leaf(px, py, a + (R() - 0.5) * 1.5, h * (0.1 + R() * 0.055), h * 0.044, 112 + R() * 60 + (1 - q) * 62); }
    if (berries) for (let i = 0; i < 4; i++) { const px = cx + (R() - 0.5) * h * 0.5, py = cy + (R() - 0.5) * h * 0.5; for (let k = 0; k < 15; k++) { const bx = px + (R() - 0.5) * h * 0.12, by = py + (R() - 0.5) * h * 0.09; x.fillStyle = '#ff0000'; x.beginPath(); x.arc(bx, by, h * 0.0165, 0, 7); x.fill(); x.fillStyle = '#ff5050'; x.beginPath(); x.arc(bx - 2, by - 2, h * 0.006, 0, 7); x.fill(); } }
    x.restore();
  }
  { // bough: stem runs up the cell, needles sweep outward
    const x0 = 0, cx = h / 2; x.save(); x.beginPath(); x.rect(0, 0, h, h); x.clip();
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 17; i++) { const t = i / 17, py = h * (0.985 - t * 0.9), wl = h * 0.47 * Math.sin(Math.min(1, (1 - t) * 1.5 + 0.12) * 1.5708) * (0.86 + R() * 0.2); for (const s of [-1, 1]) { const ex = cx + s * wl, ey = py - h * 0.13 - R() * 8, n = 20; for (let k = 0; k < n; k++) { const f = k / n, px = lerp(cx, ex, f), pyy = lerp(py, ey, f) + 14 * f * f; for (const d of [-1, 1]) leaf(px, pyy, (s > 0 ? -0.25 : Math.PI + 0.25) + d * s * 0.72, h * 0.074 * (1 - f * 0.4), h * 0.0125, 96 + R() * 60 + f * 70 + pass * 14); } } }
    for (let k = 0; k < 24; k++) leaf(cx, h * 0.12 + k * 3, -1.57 + (R() - 0.5) * 1.6, h * 0.09, h * 0.013, 190); x.restore();
  }
  // spread colour under transparent pixels so mip levels do not darken the edges
  const im = x.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = d[i + 1] = d[i + 2] = 150; d[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S); t.flipY = false; // rows are flipped by hand below
  const row = S * 4, a = t.image.data, tmp = new Uint8Array(row); for (let y = 0; y < S / 2; y++) { const p = y * row, q = (S - 1 - y) * row; tmp.set(a.subarray(p, p + row)); a.copyWithin(p, q, q + row); a.set(tmp, q); }
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
