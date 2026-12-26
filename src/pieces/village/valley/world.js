// The layout of Rowanstead, the starting village of Goldvale: heights, paths, river, planting masks and where everything stands.
// Units are metres. +x is east, +z is south. The hero is 1.6 m tall.
import { noise, fbm, smooth, clamp, lerp, rng } from './noise.js';

export const HALF = 200;          // the detailed square runs from -HALF to +HALF
export const WATER = -1.15;       // river level

// ---------- curves ----------
function spline(pts, per = 8) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
function distTo(line, x, z) {
  let best = 1e9;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i][0], az = line[i][1], bx = line[i + 1][0] - ax, bz = line[i + 1][1] - az;
    const t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz));
    const dx = x - ax - bx * t, dz = z - az - bz * t, d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
const ringPts = Array.from({ length: 33 }, (_, i) => [Math.cos(i / 32 * 6.28319) * 13.5, Math.sin(i / 32 * 6.28319) * 13.5]);
export const RIVER = spline([[250, -420], [150, -250], [98, -130], [72, -66], [63, -8], [72, 38], [106, 84], [176, 128], [330, 200], [600, 260]], 7);
export const PATHS = [
  { w: 1.5, p: spline([[20, 190], [18, 140], [11, 104], [-3, 78], [3, 50], [1, 28], [0, 13.5]]) },
  { w: 1.2, p: ringPts },
  { w: 1.3, p: spline([[-5, -12.5], [-12, -18], [-14, -27]], 5) },
  { w: 1.2, p: spline([[-13, 4], [-24, 9], [-37, 13]], 5) },
  { w: 1.3, p: spline([[13.4, -2], [30, -3], [46, -8], [63, -9], [80, -10], [112, -26], [160, -30], [210, -52]]) },
  { w: 1.0, p: spline([[10, -9], [19, -22], [21, -46], [14, -70], [18, -88]]) },
  { w: 0.95, p: spline([[-38, 6], [-44, -9], [-57, -20], [-60, -38], [-72, -47], [-80, -56]]) },
  { w: 1.0, p: spline([[2, 45], [14, 41], [23, 42]], 5) },
  { w: 0.9, p: spline([[32, -3.5], [42, 5], [54, 15]], 5) },
];
export const pathDist = (x, z) => { let d = 1e9; for (const q of PATHS) d = Math.min(d, distTo(q.p, x, z) - q.w); return d; };
export const riverDist = (x, z) => distTo(RIVER, x, z);
const riverHalf = (x, z) => 5 + 1.2 * noise(x * 0.05 + 9, z * 0.05) + 5 * Math.exp(-((x - 62) ** 2 + (z - 16) ** 2) / 130);

// ---------- landmarks ----------
export const PLACES = {
  rowan: [0, 0], hall: [-14, -36], yard: [-46, 14], fields: [38, 52], shallows: [58, 16], hill: [-84, -60], clearing: [16, -96], arrive: [12, 106],
};
// solid things: circle colliders are used when walking, rectangles keep grass out from under floors
export const HOUSES = [
  { kind: 'hall', x: -14, z: -36, r: 0, L: 27, W: 9 },
  { kind: 'house', x: 34, z: -25, r: -0.5, L: 14, W: 6.6 },
  { kind: 'house', x: -41, z: -23, r: 0.5, L: 12.5, W: 6.2 },
  { kind: 'store', x: 25, z: 17, r: 0.35, L: 5.6, W: 4.8 },
];
export const BYRES = [{ x: -60, z: -1, r: 1.82, c: 0 }, { x: -62.5, z: 13.5, r: 1.57, c: 1 }, { x: -60, z: 28, r: 1.3, c: 2 }];
export const PENS = [{ x: -45, z: -0.5, a: 6.2 }, { x: -46.5, z: 28, a: 6.6 }];
export const FIELD = { x: 39, z: 51, r: -0.12, hx: 15.5, hz: 15.5 };
export function toField(x, z) {
  const c = Math.cos(FIELD.r), s = Math.sin(FIELD.r), dx = x - FIELD.x, dz = z - FIELD.z;
  return [dx * c + dz * s, -dx * s + dz * c];
}
export const NESTS = Array.from({ length: 5 }, (_, i) => { const a = 0.35 + i * 0.62; return { x: Math.cos(a) * 8.1, z: Math.sin(a) * 8.1, i }; });

const fw = (a, b) => { const c = Math.cos(FIELD.r), s = Math.sin(FIELD.r); return [FIELD.x + a * c - b * s, FIELD.z + a * s + b * c]; };
export const FENCES = [
  [fw(-16.5, 3), fw(-16.5, 16.6), fw(0, 16.8), fw(16.6, 16.6), fw(16.6, 0), fw(16.6, -16.6), fw(0, -16.8), fw(-10, -16.6)],
  [[6.2, 40], [5.6, 50], [2, 62]], [[-1.5, 38], [-1.6, 50], [-5, 62]], [[40, -6.5], [30, -7.2], [21, -6.5]],
];

// a long curled rise in the wheat, just big enough to make you wonder: [x, z, radius, height]
export const MOUND = { x: 24, z: 78 };
const COIL = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = 0.5 + t * 4.7, q = 5.4 - t * 0.9; return [MOUND.x + Math.cos(a) * q, MOUND.z + Math.sin(a) * q * 0.86, 3.5 - 1.9 * Math.abs(t - 0.4) ** 1.2 * 1.6, 2.9 - 2.5 * Math.abs(t - 0.38) ** 1.1 * 1.35]; });
// second wheat field, over the river
const east = (x, z) => { const a = (x - 122) * 0.97 + (z - 34) * 0.24, b = -(x - 122) * 0.24 + (z - 34) * 0.97; return Math.max(Math.abs(a) - 27, Math.abs(b) - 24); };

// ---------- ground height ----------
const bump = (d2, r) => { const t = clamp(1 - d2 / (r * r)); return t * t * (3 - 2 * t); };
export function height(x, z) {
  const r = Math.hypot(x, z);
  const out = smooth(38, 130, r);
  let h = out * (fbm(x * 0.011 + 3, z * 0.011 + 8, 3) - 0.36) * 11 + (noise(x * 0.09, z * 0.09) - 0.5) * 0.35;
  const cz = 108 + 10 * Math.sin(x * 0.018 + 0.6);
  h += 9.5 * Math.exp(-(((z - cz) / 31) ** 2)) * (0.75 + 0.35 * noise(x * 0.014 + 40, 2)) * smooth(130, 40, x);
  h += 20 * bump((x + 86) ** 2 + ((z + 62) * 1.05) ** 2, 50);
  h += 4.6 * bump(((x + 69) * 1.25) ** 2 + ((z - 13) * 0.5) ** 2, 15);
  h += 1.5 * bump(x * x + z * z, 13);
  // the north side climbs in two broad steps, so the hall sits above the green and the clearing above the hall
  const wob = 5 * (noise(x * 0.05 + 12, z * 0.02) - 0.5), side = smooth(-62, -47, x) * smooth(62, 42, x);
  h += side * (4.1 * smooth(-19.5, -25, z + wob) + 3.2 * smooth(-58, -74, z + wob));
  if (Math.abs(x - MOUND.x) < 12 && Math.abs(z - MOUND.z) < 12) { let m = 0; for (const [cx, cz, cr, ch] of COIL) m = Math.max(m, ch * bump((x - cx) ** 2 + (z - cz) ** 2, cr)); h += m; }
  if (r > 240) {
    // valley walls to the west and east, cold peaks at its head
    const ax = x - (70 - 0.22 * z), wall = smooth(210, 640, Math.abs(ax)), rg = 1 - Math.abs(2 * fbm(x * 0.0042 + 3, z * 0.0042 + 60, 4) - 1);
    h += wall * (26 + 44 * rg) * smooth(240, 420, r);
    const pk = 1 - Math.abs(2 * fbm(x * 0.0019 + 12, z * 0.0019 + 33, 5) - 1); h += smooth(1000, 1850, r) * (10 + 215 * pk * pk) * smooth(900, -500, z);
    const a = smooth(520, 1500, r);
    h += (fbm(x * 0.004 + 20, z * 0.004, 3) - 0.45) * 16 * smooth(240, 600, r);
    const rid = 1 - Math.abs(2 * fbm(x * 0.0016 + 7, z * 0.0016 + 2, 4) - 1);
    h += a * (14 + 95 * rid * rid * (0.45 + 0.9 * noise(x * 0.0011 + 5, z * 0.0011 + 90)));
  }
  h = Math.max(h, 0.15 + 0.35 * noise(x * 0.06, z * 0.06));
  const rd = riverDist(x, z);
  if (rd < 34) {
    const w = riverHalf(x, z);
    h = lerp(h, 0.1 + h * 0.12, smooth(34, w + 6, rd));
    h = lerp(-2.5, h, smooth(w * 0.35, w + 3.6, rd));
  }
  for (const b of BYRES) { // level floor inside each dragon shelter
    const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > 120) continue;
    const c = Math.cos(b.r), s = Math.sin(b.r), lx = dx * c - dz * s, lz = dx * s + dz * c;
    const k = smooth(4.3, 3.5, Math.abs(lx)) * smooth(-3.6, -2.9, lz) * smooth(9, 6, lz); h = lerp(h, Math.min(h, 0.55), k);
  }
  if (r < 230) h -= 0.09 * smooth(0.5, -0.5, pathDist(x, z));
  return h;
}

// ---------- planting ----------
const inHouse = (x, z) => {
  let m = 9;
  for (const b of HOUSES) {
    const c = Math.cos(b.r), s = Math.sin(b.r), dx = x - b.x, dz = z - b.z;
    m = Math.min(m, Math.max(Math.abs(dx * c - dz * s) - b.L / 2, Math.abs(dx * s + dz * c) - b.W / 2));
  }
  return m;
};
export function masks(x, z, h) {
  const n1 = noise(x * 0.16 + 3, z * 0.16), n2 = fbm(x * 0.03, z * 0.03 + 50, 3), r = Math.hypot(x, z);
  const pd = pathDist(x, z), [fx, fz] = toField(x, z);
  const fd = Math.max(Math.abs(fx) - FIELD.hx, Math.abs(fz) - FIELD.hz);
  // golden barley on the south rise, wild gold on the hill and over the river
  let barley = smooth(66, 74, z + 7 * (n2 - 0.5) + 0.05 * x) * smooth(150, 138, z) * smooth(112, 98, Math.abs(x - 4) + 12 * (n2 - 0.5));
  barley = Math.max(barley, smooth(0.5, -1.2, east(x, z) + (n1 - 0.5) * 1.5));
  let gold = smooth(0.49, 0.70, n2 + 0.12 * smooth(30, 0, Math.hypot(x + 86, z + 62) - 18) + 0.1 * smooth(90, 120, x)) * smooth(46, 70, r) * 0.85;
  gold *= smooth(20, 32, Math.hypot(x - 16, (z + 95) * 1.1));
  gold = Math.max(gold, barley);
  let dirt = 0;
  const disc = (cx, cz, rad, k = 1) => { dirt = Math.max(dirt, k * smooth(rad, rad * 0.55, Math.hypot(x - cx, z - cz) + (n1 - 0.5) * 3)); };
  disc(-14, -29, 5.5); disc(-52, 13, 8, 0.8); for (const p of PENS) disc(p.x, p.z, p.a * 0.86, 0.85);
  for (const b of BYRES) { disc(b.x, b.z, 4.2); disc(b.x + Math.sin(b.r) * 5.5, b.z + Math.cos(b.r) * 5.5, 4.5); }
  disc(55, 15, 5, 0.9); disc(24, 11, 3.4, 0.8); disc(12, -92, 6, 0.75); disc(28, -101, 5, 0.7); disc(0, -104, 5, 0.6); disc(-81, -58, 4.5, 0.7);
  for (const e of NESTS) disc(e.x, e.z, 1.9, 0.9);
  const trod = smooth(3.4, 1.9, Math.hypot(x - 4, z - 92) + (n1 - 0.5) * 1.6); // wheat flattened where the first dragon waits
  dirt = Math.max(dirt, 0.3 * trod);
  const hd = inHouse(x, z);
  dirt = Math.max(dirt, 0.9 * smooth(1.3, 0.2, hd));
  let g = lerp(0.2, 0.44, smooth(26, 62, r)) + 0.2 * (n1 - 0.4);
  g = lerp(g, 0.72 + 0.2 * n1, gold); g = lerp(g, 1.12 + 0.1 * n1, barley);
  const md = Math.hypot(x - MOUND.x, (z - MOUND.z) / 0.86); // green hollow inside the curl, shorter wheat on its back
  gold *= smooth(1.7, 2.6, md); g = lerp(lerp(0.32, 0.7, smooth(1.7, 2.6, md)), g, smooth(7, 9.5, md));
  const rd = riverDist(x, z);
  if (Math.abs(z - 21) < 1.5 && x > 49.4 && x < 57.5) g = 0; // flat washing stones
  const reeds = smooth(-0.95, -0.7, h) * smooth(0.0, -0.35, h) * smooth(0.45, 0.6, noise(x * 0.12 + 70, z * 0.12)) * (rd < 22 ? 1 : 0) * smooth(9, 15, Math.hypot(x - 55, z - 15)) * smooth(4, 8, Math.hypot(x - 63, z + 9));
  g = lerp(g, 1.25, reeds); g = lerp(g, 0.12, trod);
  g *= smooth(-0.95, -0.72, h) * smooth(-0.15, 0.75, pd + (n1 - 0.5) * 0.7) * smooth(0.95, 0.35, dirt) * smooth(-0.1, 0.5, hd);
  if (fd < 2) { // only the green balks between strips carry grass
    const balk = Math.min(Math.abs(fz + 7.8), Math.abs(fz), Math.abs(fz - 7.8)) < 0.75 && Math.abs(fx) < 15.4;
    gold *= smooth(0, 2, fd); if (fd < 0.8) g = balk ? 0.2 : lerp(0, Math.min(g, 0.4), smooth(0, 0.8, fd));
  }
  return { pd, gold, g: Math.max(0, g), dirt, barley, reeds };
}

// ---------- trees ----------
// kinds: 0 broadleaf, 1 spruce, 2 birch, 3 bush
export function trees() {
  const R = rng(77), near = [], far = [];
  const put = (k, x, z, s) => near.push({ k, x, z, y: height(x, z) - 0.12, s: s * (0.92 + R() * 0.16), r: R() * 6.283, v: Math.floor(R() * 3), t: R() });
  [[0, -7.5, 100, 1.4], [0, -25, 33, 1.05], [0, 50, -46, 1.15], [0, -30, -47, 1.2], [0, 38, 24, 0.8], [0, -21, -58, 1.05], [0, 88, 15, 1.1], [0, -76, 45, 1.1], [0, -34, 56, 0.9], [0, 84, -36, 1],
    [2, 49, -20, 1], [2, 52.5, -24, 0.86], [2, 50, 30, 1.05], [2, 53, 34, 0.85], [2, 79, 22, 1.1], [2, 82, 25, 0.9], [2, 18, -56, 0.95], [2, -20, 46, 0.95], [2, -23, 49, 0.8], [2, 90, 66, 1.1],
    [1, -47, -44, 1.05], [1, -52, -49, 1.25], [1, -45, -52, 0.85], [1, 41, -57, 1.1], [1, 46, -62, 1.3], [1, 5, -62, 1.05], [1, 0, -66, 1.25], [1, -4, -61, 0.8], [1, -92, -20, 1.2], [1, -97, -26, 0.95], [1, -88, -26, 0.8], [1, 153, 30, 1.15], [1, 157, 35, 0.9],
    [1, -58, 84, 1.25], [1, -63, 88, 1.0], [1, -55, 90, 0.8], [0, 72, 96, 1.0], [3, -64, 80, 1.2], [3, 57, 88, 1.1],
    [3, -31, -29, 0.8], [3, 9.5, -41, 0.9], [3, -29, 26, 0.9], [3, 44, -31, 0.9], [3, 54, 27, 1], [3, 23, -31, 0.7], [3, -43, -39, 1.1], [3, -68, 38, 1], [3, 57, 38, 1.1], [3, 86, 8, 1.2], [3, -15, -50, 1], [3, 58, -30, 1]].forEach(a => put(...a));
  const ok = (x, z, gap) => riverDist(x, z) > 12 && pathDist(x, z) > 2.6 && east(x, z) > 5 && !(z > 58 && z < 146 && Math.abs(x - 4) < 104) && Math.hypot(x - 16, z + 94) > 24 + 5 * noise(x * .2, z * .2) && Math.hypot(x + 84, z + 60) > 41
    && !near.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < gap * gap);
  // the woods wrap the north and west sides
  for (let i = 0; i < 5200; i++) {
    const x = -190 + R() * 380, z = -190 + R() * 330, n = fbm(x * 0.02 + 9, z * 0.02, 3), sp = noise(x * 0.03 + 60, z * 0.03);
    const north = smooth(-94, -112, z + 26 * (n - 0.5)) * smooth(74, 58, x + (z + 120) * -0.35 + 20 * (n - 0.5));
    const west = smooth(-104, -122, x + 26 * (n - 0.5)) * smooth(118, 90, z);
    const east = smooth(0.6, 0.66, n) * smooth(96, 112, x);
    if (R() > Math.max(north, west, east)) continue;
    const edge = Math.max(-94 - z, -104 - x) < 22;
    const k = sp > 0.5 ? 1 : edge && R() < 0.2 ? 2 : 0;
    if (!ok(x, z, k === 1 ? 4.4 : 6.2)) continue;
    const e = { k, x, z, y: height(x, z) - 0.15, s: (k === 1 ? 0.95 + R() * 0.5 : 0.9 + R() * 0.4), r: R() * 6.283, v: Math.floor(R() * 3), t: R() };
    if (edge || near.length < 80) near.push(e); else { near.push(e); e.deep = 1; }
    if (edge && R() < 0.35) { const bx = x + (R() - 0.3) * 6, bz = z + 3 + R() * 4; if (ok(bx, bz, 3)) put(3, bx, bz, 0.8 + R() * 0.6); }
  }
  // clumps and tree lines out on the plain
  for (let i = 0; i < 60000 && far.length < 5200; i++) {
    const a = R() * 6.2832, d = 205 + 1050 * R() ** 1.5, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < HALF - 6 && Math.abs(z) < HALF - 6) continue;
    const n = fbm(x * 0.0085 + 31, z * 0.0085 + 4, 3), line = Math.abs(noise(x * 0.0045 + 80, z * 0.009 + 3) - 0.5);
    const woods = smooth(210, 60, z + 0.0 * x) * smooth(-60, -140, x) * smooth(480, 300, d) + smooth(-190, -210, z) * smooth(60, 0, x + (z + 200) * 0.5) * smooth(430, 300, d);
    if (R() > Math.max(woods, smooth(0.6, 0.64, n), smooth(0.016, 0.008, line) * 0.8)) continue;
    if (riverDist(x, z) < 14) continue;
    const k = noise(x * 0.02 + 60, z * 0.02) > 0.5 ? 1 : 0;
    far.push({ k, x, z, y: height(x, z) - 0.3, s: 0.95 + R() * 0.6, r: R() * 6.283, v: 0, t: R() });
  }
  return { near, far };
}
