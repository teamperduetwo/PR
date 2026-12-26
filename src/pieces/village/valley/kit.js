// A small modelling kit: rounded timbers, chiselled stones, cloth and thatch.
// Every piece carries painted vertex colours plus "aux": material id, grain coordinates and glow.
import * as THREE from 'three';
import { rng, noise, lerp, clamp, smooth } from './noise.js';
import { srgb } from './palette.js';

export const MAT = { plain: 0, wood: 1, thatch: 2, stone: 3, turf: 4, cloth: 5, soil: 6 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const v3 = a => (a.isVector3 ? a : V(...a));
export const C = (hex, k = 1) => srgb(hex).map(c => c * k);
export const mixc = (a, b, t) => a.map((c, i) => lerp(c, b[i], t));

export class Kit {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; this.R = rng(seed); this.m = new THREE.Matrix4(); this.stack = []; this.blades = []; }
  push(m) { this.stack.push(this.m.clone()); this.m.multiply(m); return this; }
  at(x, y, z, ry = 0, s = 1) { return this.push(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(s, s, s))); }
  pop() { this.m = this.stack.pop(); return this; }
  // grid surface: f(u,v) -> {p:[x,y,z], c:[r,g,b], g:[u,v] grain, e:glow}
  grid(nu, nv, f, mat = 0, { closeU = false, flip = false } = {}) {
    const base = this.p.length / 3, pts = [], nor = [], W = nu + 1, info = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = f(i / nu, j / nv, i, j); info.push(q); pts.push(v3(q.p).clone().applyMatrix4(this.m)); nor.push(V(0, 0, 0));
    }
    const tris = [], e1 = V(), e2 = V();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      for (const t of flip ? [[a, b, c], [b, d, c]] : [[a, c, b], [b, c, d]]) {
        e1.subVectors(pts[t[1]], pts[t[0]]); e2.subVectors(pts[t[2]], pts[t[0]]); e1.cross(e2);
        if (e1.lengthSq() < 1e-14) continue;
        tris.push(t); t.forEach(k => nor[k].add(e1));
      }
    }
    if (closeU) { // closed forms always face outwards: check the enclosed volume and turn them if needed
      const mid = V(); pts.forEach(p => mid.add(p)); mid.divideScalar(pts.length);
      let vol = 0; const A = V(), B = V(), D = V();
      for (const t of tris) vol += A.subVectors(pts[t[0]], mid).dot(B.subVectors(pts[t[1]], mid).cross(D.subVectors(pts[t[2]], mid)));
      if (vol < 0) { tris.forEach((t, k) => { tris[k] = [t[0], t[2], t[1]]; }); nor.forEach(n => n.negate()); }
    }
    if (closeU) for (let j = 0; j <= nv; j++) { const a = nor[j * W], b = nor[j * W + nu]; a.add(b); b.copy(a); }
    // collapsed rows (poles) share one normal
    for (const j of [0, nv]) if (pts[j * W].distanceToSquared(pts[j * W + (nu >> 1)]) < 1e-9) { const s = V(); for (let i = 0; i <= nu; i++) s.add(nor[j * W + i]); for (let i = 0; i <= nu; i++) nor[j * W + i].copy(s); }
    pts.forEach((p, k) => {
      const q = info[k], n = q.n ? nor[k].set(...q.n).transformDirection(this.m) : nor[k].lengthSq() > 1e-20 ? nor[k].normalize() : nor[k].set(0, 1, 0), c = q.c;
      this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]);
      this.a.push(mat, q.g ? q.g[0] : 0, q.g ? q.g[1] : 0, q.e || 0);
    });
    for (const t of tris) this.i.push(base + t[0], base + t[1], base + t[2]);
    return this;
  }
  // sweep a rounded section along points. size(t)->[halfW, halfH]; sq: 2 = round log, 5 = soft-edged beam
  sweep(path, size, col, { sq = 2, seg = 10, up = [0, 1, 0], mat = MAT.wood, wob = 0.04, capCol = null, edge = 0.35, step = 1, tint = 0.12, e = 0 } = {}) {
    const P = path.map(v3), n = P.length, R = this.R, sd = R() * 100, U0 = v3(up).clone().normalize();
    const fr = [], T = V(), S = V(), U = V(); let len = 0; const L = [0];
    for (let i = 1; i < n; i++) L.push(len += P[i].distanceTo(P[i - 1]));
    let ref = U0.clone();
    for (let i = 0; i < n; i++) {
      T.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
      if (Math.abs(ref.dot(T)) > 0.97) ref = Math.abs(T.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
      S.crossVectors(T, ref).normalize(); U.crossVectors(S, T).normalize(); fr.push([S.clone(), U.clone(), T.clone()]); ref = U.clone();
    }
    const c0 = Array.isArray(col) ? col : C(col), k0 = 1 + (R() - 0.5) * 2 * tint, base = c0.map(c => c * k0), hi = mixc(base, C(0xf2d3a0), 0.42), lo = base.map((c, i) => c * [0.52, 0.47, 0.52][i]);
    const pw = 2 / sq, sup = a => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** pw, Math.sign(s) * Math.abs(s) ** pw]; };
    const rows = []; // extra rows make the bevelled ends
    const [w0, h0] = size(0), [w1, h1] = size(1), b0 = Math.min(w0, h0) * 0.35, b1 = Math.min(w1, h1) * 0.35;
    rows.push([0, 0, 0], [0, 0, 0.76], [0, b0, 1]); for (let i = 1; i < n - 1; i++) rows.push([i, 0, 1]); rows.push([n - 1, -b1, 1], [n - 1, 0, 0.76], [n - 1, 0, 0]);
    const cap = capCol ? C(capCol) : mixc(base, C(0xe6bd86), 0.55);
    this.grid(seg, rows.length - 1, (u, v, i, j) => {
      const [k, along, sc] = rows[j], t = L[k] / len, [w, h] = size(t), a = u * 6.28319, [cx, cy] = sup(a), f = fr[k];
      const wb = 1 + wob * 2 * (noise(Math.cos(a) * 1.4 + sd, t * len * 0.9 + Math.sin(a) * 1.4) - 0.5) * 2;
      const p = P[k].clone().addScaledVector(f[0], cx * w * sc * wb).addScaledVector(f[1], cy * h * sc * wb).addScaledVector(f[2], along);
      const corner = sq > 2.5 ? clamp((Math.hypot(cx, cy) - 1) / 0.38) ** 2 : 0, isCap = sc < 1;
      let c = mixc(base, lo, 0.35 * smooth(0.3, -0.9, cy)); c = mixc(c, hi, edge * corner + 0.25 * smooth(0.5, 1, cy) * edge * 2);
      const endk = Math.min(L[k], len - L[k]) < 0.02 && !isCap ? 0.5 : 0; c = mixc(c, hi, endk);
      if (isCap) c = mixc(cap, base, sc < 0.5 ? 0.25 : 0);
      return { p, c, g: isCap ? [sc * 0.35 + 50, a * 0.2] : [t * len + sd, (sq > 2.5 ? cx * w + cy * h * 1.7 : a * Math.max(w, h)) + sd * 3], e };
    }, mat, { closeU: true });
    return this;
  }
  log(a, b, r0, r1 = r0, col = 0x8a5a36, o = {}) {
    const A = v3(a), B = v3(b), n = o.n || 5, bend = o.bend || 0, d = V(this.R() - 0.5, this.R() - 0.5, this.R() - 0.5).multiplyScalar(bend * 2);
    const pts = Array.from({ length: n + 1 }, (_, i) => A.clone().lerp(B, i / n).addScaledVector(d, Math.sin(i / n * Math.PI)));
    return this.sweep(pts, t => [lerp(r0, r1, t), lerp(r0, r1, t)], col, { sq: 2.2, seg: 9, ...o });
  }
  board(a, b, w, h, col = 0x8a5a36, o = {}) {
    const A = v3(a), B = v3(b), n = o.n || 3, bow = (this.R() - 0.5) * (o.bow ?? 0.05), up = v3(o.up || [0, 1, 0]);
    return this.sweep(Array.from({ length: n + 1 }, (_, i) => A.clone().lerp(B, i / n).addScaledVector(up, bow * Math.sin(i / n * Math.PI))), () => [w / 2, h / 2], col, { sq: 6, seg: 12, wob: 0.03, ...o });
  }
  // chiselled stone: soft intersection of random planes, bright on the worn edges
  stone(x, y, z, r, { flat = 0.75, det = 14, col = 0x8f9296, moss = 0.5, sx = 1, sz = 1, planes = 11, ry = null } = {}) {
    const R = this.R, pl = [], rot = ry ?? R() * 6.28;
    for (let i = 0; i < planes; i++) { const yy = 1 - 2 * (i + 0.5) / planes, a = i * 2.39996 + R() * 1.1, q = Math.sqrt(1 - yy * yy); pl.push([Math.cos(a) * q, yy, Math.sin(a) * q, 0.70 + R() * 0.34]); }
    pl.push([0.12, 0.99, 0.05, 0.72]);
    const base = C(col, 0.88 + R() * 0.24), hi = mixc(base, C(0xf1e6d2), 0.5), lo = base.map((c, i) => c * [0.5, 0.52, 0.64][i]), green = C(0x7d9a3e);
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return this.grid(det * 2, det, (u, v) => {
      const a = u * 6.28319, b = (v - 0.5) * 3.14159, d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      let s = 0, m1 = 0, m2 = 0, top = 0, nx = 0, ny = 0, nz = 0;
      for (const q of pl) { const f = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / q[3]; if (f > 0) { const e = f ** 27; s += e * f; nx += e * q[0] / q[3]; ny += e * q[1] / q[3]; nz += e * q[2] / q[3]; } if (f > m1) { m2 = m1; m1 = f; top = q[1]; } else if (f > m2) m2 = f; }
      const rr = r / s ** (1 / 28), edge = smooth(0.95, 0.998, m2 / m1); nx /= sx; ny /= flat; nz /= sz;
      const lx = d[0] * rr * sx, lz = d[2] * rr * sz, p = [x + lx * cr + lz * sr, y + d[1] * rr * flat, z - lx * sr + lz * cr];
      let c = mixc(base, lo, smooth(0.35, -0.7, top) * 0.75); c = mixc(c, mixc(base, C(0xc9cdd0), 0.35), smooth(0.4, 0.95, top)); c = mixc(c, hi, edge * 0.55);
      if (moss) c = mixc(c, green, moss * smooth(0.45, 0.9, d[1] + (noise(p[0] * 1.3 + 9, p[2] * 1.3) - 0.5) * 1.2));
      return { p, c, g: [p[0] + p[1], p[2] - p[1]], n: [nx * cr + nz * sr, ny, -nx * sr + nz * cr] };
    }, MAT.stone, { closeU: true, flip: false });
  }
  lathe(prof, seg, col, mat = 0, o = {}) { // prof: [[r,y],...]
    const f = typeof col === 'function' ? col : () => (Array.isArray(col) ? col : C(col));
    return this.grid(seg, prof.length - 1, (u, v, i, j) => { const a = -u * 6.28319, [r, y] = prof[j]; return { p: [Math.cos(a) * r, y, Math.sin(a) * r], c: f(u, v, a, y), g: [y, a * r], e: o.e || 0 }; }, mat, { closeU: true, flip: o.flip });
  }
  rope(a, b, sag, r = 0.035, col = 0xc7a669, n = 10) {
    const A = v3(a), B = v3(b);
    return this.sweep(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; }), () => [r, r], col, { seg: 5, mat: MAT.thatch, edge: 0.1 });
  }
  ring(c, rad, r, axis = 'y', col = 0xc7a669, n = 14, o = {}) {
    const pts = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * 6.28319, x = Math.cos(a) * rad, y = Math.sin(a) * rad; return axis === 'y' ? [c[0] + x, c[1], c[2] + y] : axis === 'z' ? [c[0] + x, c[1] + y, c[2]] : [c[0], c[1] + x, c[2] + y]; });
    return this.sweep(pts, () => [r, r], col, { seg: 6, mat: MAT.thatch, edge: 0.2, ...o });
  }
  // a loose straw or grass blade standing on a surface: position, direction, length, colour kind
  blade(p, d, len, kind) {
    const P = v3(p).clone().applyMatrix4(this.m), D = v3(d).clone().transformDirection(this.m); this.blades.push([P.x, P.y, P.z, D.x, D.y, D.z, len, kind]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.a, 4));
    g.setIndex(this.i.length > 0 && this.p.length / 3 < 65536 ? new THREE.Uint16BufferAttribute(this.i, 1) : new THREE.Uint32BufferAttribute(this.i, 1));
    return g;
  }
}
