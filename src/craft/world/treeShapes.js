// Grows tree and shrub models from a few design numbers per species.
import * as THREE from 'three';
import { rng, clamp, lerp } from './noise.js';
import { LEAF_CELLS } from './atlas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

class Wood {
  constructor() { this.p = []; this.n = []; this.uv = []; this.f = []; this.i = []; }
  /** A tapering, bending tube. `flare` widens the first stretch into roots. */
  tube(points, radii, sides, flare = 0, seed = 0) {
    const base = this.p.length / 3; let run = 0, ref = V(1, 0, 0.3).normalize();
    points.forEach((c, k) => {
      const dir = V().subVectors(points[Math.min(points.length - 1, k + 1)], points[Math.max(0, k - 1)]).normalize();
      const a = V().crossVectors(dir, ref).normalize(), b = V().crossVectors(a, dir).normalize(); ref = b.clone();
      if (k) run += c.distanceTo(points[k - 1]);
      for (let s = 0; s <= sides; s++) {
        const t = s / sides * Math.PI * 2, root = flare * Math.exp(-c.y * 2.6) * (0.55 + 0.45 * Math.sin(t * 5 + seed) + 0.25 * Math.sin(t * 3 + seed * 2));
        const r = radii[k] * (1 + root), q = V().addScaledVector(a, Math.cos(t)).addScaledVector(b, Math.sin(t));
        this.p.push(c.x + q.x * r, c.y + q.y * r, c.z + q.z * r); this.n.push(q.x, q.y, q.z);
        this.uv.push(s / sides * Math.max(1, Math.round(radii[0] * 6)), run); this.f.push(clamp(c.y / 10));
      }
    });
    for (let k = 0; k < points.length - 1; k++) for (let s = 0; s < sides; s++) {
      const a = base + k * (sides + 1) + s, b = a + sides + 1;
      this.i.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i);
    return g;
  }
}

class Leaves {
  constructor(cell) { this.cell = cell; this.p = []; this.c = []; this.n = []; this.uv = []; this.a = []; this.i = []; }
  cellUv(u, v) { const m = 0.008; this.uv.push(((this.cell % 4) + lerp(m, 1 - m, u)) / 4, (Math.floor(this.cell / 4) + lerp(m, 1 - m, v)) / 2); }
  /** A leaf cluster that turns towards the viewer. */
  card(pos, normal, size, roll, ao, hue) {
    const b = this.p.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = Math.cos(roll), s = Math.sin(roll);
      this.p.push(pos.x, pos.y, pos.z); this.c.push((x * c - y * s) * size / 2, (x * s + y * c) * size / 2, 1);
      this.n.push(normal.x, normal.y, normal.z); this.cellUv((x + 1) / 2, (y + 1) / 2); this.a.push(ao, hue, 1);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** A conifer branch as a bent strip, from trunk to tip. */
  strip(path, across, width, normal, ao, hue) {
    const b = this.p.length / 3, n = path.length - 1;
    path.forEach((q, k) => {
      const t = k / n, w = width;
      for (const s of [-1, 1]) {
        this.p.push(q.x + across.x * s * w / 2, q.y + across.y * s * w / 2 - Math.abs(s) * w * 0.10, q.z + across.z * s * w / 2); this.c.push(0, 0, 0);
        const m = normal.clone().addScaledVector(across, s * 0.35).normalize();
        this.n.push(m.x, m.y, m.z); this.cellUv(t, s < 0 ? 0 : 1); this.a.push(ao * lerp(0.42, 1, t), hue, t);
      }
    });
    for (let k = 0; k < n; k++) { const a = b + k * 2; this.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aCorner', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.a, 3)); g.setIndex(this.i);
    return g;
  }
}

const bezier = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return V(a.x * u * u + 2 * b.x * u * t + c.x * t * t, a.y * u * u + 2 * b.y * u * t + c.y * t * t, a.z * u * u + 2 * b.z * u * t + c.z * t * t); });

/**
 * Species design. crown = [bottom, radius] of the leafy part as shares of height; puff = size of one leaf mass;
 * flat < 1 presses masses into plates; tints are linear colours, multiplied with the painted leaves.
 */
export const SPECIES = {
  oak: { height: 12.5, trunk: 0.52, crown: [0.36, 0.50], limbs: 10, puff: 0.138, flat: 0.68, card: 1.02, density: 1.25, wander: 0.10, bark: 0, tints: [[0.026, 0.092, 0.050], [0.052, 0.126, 0.050]], variants: 2, radius: 0.5 },
  birch: { height: 13.5, trunk: 0.155, crown: [0.34, 0.225], limbs: 11, puff: 0.074, flat: 0.92, card: 0.85, density: 1.0, wander: 0.05, bark: 1, tints: [[0.290, 0.145, 0.026], [0.410, 0.195, 0.030]], variants: 2, radius: 0.22, droop: 0.05 },
  rowan: { height: 7, trunk: 0.13, crown: [0.30, 0.38], limbs: 9, puff: 0.135, flat: 0.8, card: 0.8, density: 1.2, wander: 0.09, bark: 2, stems: 2, tints: [[0.052, 0.128, 0.046], [0.085, 0.150, 0.042]], variants: 1, radius: 0.25 },
  pine: { height: 15.5, trunk: 0.27, crown: [0.56, 0.255], limbs: 11, puff: 0.080, flat: 0.52, card: 0.95, density: 1.25, wander: 0.055, bark: 3, tints: [[0.024, 0.082, 0.062], [0.040, 0.105, 0.066]], variants: 1, radius: 0.32 },
  spruce: { height: 17, trunk: 0.25, conifer: true, spread: 0.215, whorls: 34, bark: 4, tints: [[0.014, 0.064, 0.056], [0.028, 0.086, 0.064]], variants: 2, radius: 0.3 },
  hazel: { height: 3.0, trunk: 0.05, crown: [0.0, 0.62], limbs: 8, puff: 0.23, flat: 0.86, card: 0.62, density: 1.2, wander: 0.1, bark: 2, stems: 4, shrub: true, tints: [[0.030, 0.096, 0.052], [0.054, 0.126, 0.050]], variants: 1, radius: 0.9 },
  juniper: { height: 2.2, trunk: 0.05, crown: [0.0, 0.42], limbs: 8, puff: 0.24, flat: 1.25, card: 0.62, density: 1.2, wander: 0.05, bark: 2, stems: 2, shrub: true, tints: [[0.044, 0.092, 0.044], [0.062, 0.112, 0.046]], variants: 1, radius: 0.6 },
};

function growBroadleaf(sp, cell, r) {
  const H = sp.height, bottom = sp.crown[0] * H, R = sp.crown[1] * H, mid = (bottom + H) / 2, half = (H - bottom) / 2;
  const wood = new Wood(), woodFar = new Wood(), leaves = new Leaves(cell), far = new Leaves(cell), puffs = [];
  const stems = sp.stems || 1;
  for (let s = 0; s < stems; s++) {
    const az = s / stems * 6.28 + r() * 1.5, out = stems > 1 ? R * (sp.shrub ? 0.5 : 0.3) : 0, top = H * (stems > 1 ? 0.72 + r() * 0.14 : 0.86);
    const path = [], rad = [], n = 9, p1 = r() * 6, p2 = r() * 6;
    for (let k = 0; k <= n; k++) {
      const t = k / n, w = sp.wander * H * t * (1.1 - t * 0.4);
      path.push(V(Math.cos(az) * (out * t + (stems > 1 ? 0.06 : 0)) + Math.sin(t * 3.4 + p1) * w - Math.sin(p1) * w, t * top - 0.15 * (k === 0), Math.sin(az) * (out * t + (stems > 1 ? 0.06 : 0)) + Math.sin(t * 2.9 + p2) * w - Math.sin(p2) * w));
      rad.push(sp.trunk * lerp(1, 0.22, Math.pow(t, 0.85)));
    }
    wood.tube(path, rad, sp.trunk > 0.2 ? 11 : 7, stems > 1 ? 0.2 : 0.62, p1); woodFar.tube(path.filter((_, k) => k % 3 === 0), rad.filter((_, k) => k % 3 === 0), 5, 0.4, p1);
    const at = (t) => { const f = clamp(t) * n, k = Math.min(n - 1, Math.floor(f)); return path[k].clone().lerp(path[k + 1], f - k); };
    const count = Math.ceil(sp.limbs / stems);
    for (let i = 0; i < count; i++) {
      // Masses sit on the crown's outline at uneven heights, which gives each tree a designed silhouette.
      const h = (i + 0.35 + r() * 0.3) / count, a = i * 2.39996 + az + (r() - 0.5) * 0.7;
      const y = lerp(bottom + half * 0.18, H - half * 0.30, h), e = clamp((y - mid) / half, -1, 1);
      const ring = R * Math.sqrt(Math.max(0.06, 1 - e * e)) * lerp(0.60, 0.80, r()) * (stems > 1 ? 0.8 : 1);
      const end = V(Math.cos(a) * ring, y + (r() - 0.5) * half * 0.12, Math.sin(a) * ring);
      const t0 = clamp((y - ring * 0.62) / top, sp.shrub ? 0.05 : Math.max(0.2, sp.crown[0] * 0.8), 0.93), start = at(t0);
      if (stems > 1) end.addScaledVector(V(start.x, 0, start.z), 0.7);
      const bend = start.clone().lerp(end, 0.5).add(V((r() - 0.5) * ring * 0.25, -ring * 0.10 + (sp.droop || 0) * H * 0.4, (r() - 0.5) * ring * 0.25));
      const limb = bezier(start, bend, end, 5), r0 = sp.trunk * lerp(0.62, 0.26, t0);
      wood.tube(limb, limb.map((_, k) => r0 * lerp(1, 0.25, k / 5)), sp.trunk > 0.2 ? 6 : 4);
      if (sp.trunk > 0.2) woodFar.tube([limb[0], limb[3], limb[5]], [r0, r0 * 0.6, r0 * 0.25], 3);
      const size = sp.puff * H * (0.82 + r() * 0.42) * lerp(1.08, 0.82, h);
      puffs.push({ c: end, r: size });
      for (const side of [-1, 1]) {
        const c = limb[3].clone().add(V(Math.cos(a + side * 1.35) * size * 0.95, (r() - 0.25) * size * 0.7 - (sp.droop || 0) * H, Math.sin(a + side * 1.35) * size * 0.95));
        wood.tube([limb[2], limb[2].clone().lerp(c, 0.55).add(V(0, size * 0.12, 0)), c], [r0 * 0.5, r0 * 0.3, r0 * 0.1], 4);
        puffs.push({ c, r: size * (0.62 + r() * 0.2) });
      }
    }
    puffs.push({ c: at(1).add(V(0, sp.puff * H * 0.35, 0)), r: sp.puff * H * 0.92 });
  }
  const heart = V(0, lerp(bottom, H, 0.42), 0);
  let total = 0;
  for (const puff of puffs) {
    const area = 12.57 * puff.r * puff.r * lerp(sp.flat, 1, 0.4), n = Math.max(7, Math.round(area * sp.density * 1.55 / (sp.card * sp.card)));
    for (let k = 0; k < n; k++) {
      const y = 1 - (k + 0.5) / n * 2, q = Math.sqrt(1 - y * y), a = k * 2.39996 + puff.r * 9;
      const dir = V(Math.cos(a) * q, y, Math.sin(a) * q), depth = r() < 0.16 ? 1.02 + r() * 0.24 : 0.70 + r() * 0.30;
      const pos = puff.c.clone().add(V(dir.x * puff.r * depth, dir.y * puff.r * sp.flat * depth, dir.z * puff.r * depth));
      if (y < -0.72 && r() < 0.7) continue;
      let buried = 0;
      for (const o of puffs) if (o !== puff) { const d = Math.hypot(pos.x - o.c.x, (pos.y - o.c.y) / sp.flat, pos.z - o.c.z) / o.r; buried = Math.max(buried, 1 - d); }
      if (buried > 0.42) continue;
      const hull = V((pos.x - heart.x) / R, (pos.y - heart.y) / half, (pos.z - heart.z) / R), reach = clamp(hull.length());
      const normal = dir.clone().multiplyScalar(0.92).add(hull.normalize().multiplyScalar(0.30)).add(V(0, 0.16, 0)).normalize();
      const ao = clamp((0.62 + 0.38 * reach) * lerp(0.40, 1.0, clamp(y * 0.55 + 0.58)) * (1 - buried * 0.8), 0.30, 1);
      const size = sp.card * (0.78 + r() * 0.42), hue = r();
      leaves.card(pos, normal, size, r() * 6.28, ao, hue);
      if (total++ % 3 === 0) far.card(pos, normal, size * 1.62, r() * 6.28, ao, hue);
    }
  }
  return [[wood, leaves], [woodFar, far]].map(([w, l]) => ({ wood: w.build(), leaves: l.build() }));
}

function growConifer(sp, cell, r) {
  const H = sp.height, lean = V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5);
  return [0, 1].map((level) => {
    const R = rng(level + 5), wood = new Wood(), leaves = new Leaves(cell), n = level ? 3 : 8;
    const at = (t) => V(lean.x * t * t, H * t, lean.z * t * t);
    const path = Array.from({ length: n + 1 }, (_, k) => at(k / n * 0.985)); path[0].y = -0.15;
    wood.tube(path, path.map((_, k) => sp.trunk * lerp(1, 0.06, k / n)), level ? 5 : 9, 0.5, 2);
    const whorls = level ? Math.round(sp.whorls * 0.62) : sp.whorls;
    for (let w = 0; w < whorls; w++) {
      const t = lerp(0.085, 0.965, Math.pow(w / (whorls - 1), 0.88)), arms = level ? 5 : 8 - Math.round(t * 2);
      // Layered skirts: every third whorl reaches further, so the outline steps instead of forming a cone.
      const skirt = w % 3 === 0 ? 1.12 : w % 3 === 1 ? 0.92 : 0.80;
      for (let k = 0; k < arms; k++) {
        const a = (k + (w % 2) * 0.5 + (R() - 0.5) * 0.5) / arms * 6.283, len = (Math.pow(1 - t, 0.80) * sp.spread * H * skirt + 0.32) * (0.82 + R() * 0.32);
        const out = V(Math.cos(a), 0, Math.sin(a)), across = V(-out.z, 0, out.x), o = at(t), fall = lerp(-0.62, 0.22, Math.pow(t, 2.2)) + (R() - 0.5) * 0.12;
        const pts = [0, 0.38, 0.74, 1].filter((_, q) => !level || q !== 2).map((s) => o.clone().addScaledVector(out, len * s).add(V(0, len * (fall * s + 0.30 * s * s - 0.05 * Math.sin(s * 3.1)), 0)));
        const ao = lerp(0.72, 1, t) * (0.86 + R() * 0.14), hue = R(), width = len * (level ? 1.05 : 0.92) * lerp(1, 1.25, t);
        leaves.strip(pts, across.clone().add(V(0, (R() - 0.5) * 0.5, 0)).normalize(), width, out.clone().multiplyScalar(0.72).add(V(0, 0.72, 0)).normalize(), ao, hue);
        // Hanging twigs under the branch give it body from the side.
        if (!level || k % 2) leaves.strip(pts.map((q, i) => q.clone().add(V(0, -width * 0.20 * (i > 0), 0))), V(across.x * 0.45, 1, across.z * 0.45).normalize(), width * 0.78, out.clone().add(V(0, 0.25, 0)).normalize(), ao * 0.8, hue);
        // Shaded needles close to the trunk, so no bare stem shows between the layers.
        if (k % 2 === w % 2) leaves.card(o.clone().addScaledVector(out, len * 0.30).add(V(0, len * fall * 0.30 - 0.12, 0)), out.clone().add(V(0, 0.4, 0)).normalize(), Math.min(1.5, len * 0.85) * (level ? 1.5 : 1), R() * 6.28, ao * 0.42, hue);
      }
    }
    leaves.card(at(0.985), V(0, 1, 0), 0.7, 0.8, 1, 0.5);
    return { wood: wood.build(), leaves: leaves.build() };
  });
}

/** Returns [{ species, sp, levels: [{wood, leaves}, {wood, leaves}], height, extent }]. */
export function growAll(seed = 11) {
  const out = [];
  Object.entries(SPECIES).forEach(([species, sp], k) => {
    for (let v = 0; v < sp.variants; v++) {
      const r = rng(seed + k * 97 + v * 13), levels = (sp.conifer ? growConifer : growBroadleaf)(sp, LEAF_CELLS[species], r);
      const p = levels[0].leaves.attributes.position; let height = 0, extent = 0;
      for (let i = 0; i < p.count; i++) { height = Math.max(height, p.getY(i)); extent = Math.max(extent, Math.hypot(p.getX(i), p.getZ(i))); }
      out.push({ species, sp, levels, height: height + (sp.card || 0.5) * 0.4, extent: extent + (sp.card || 0.5) * 0.5 });
    }
  });
  return out;
}
