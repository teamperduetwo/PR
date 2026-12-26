// Everything people built in Rowanstead. The shared motifs are the wheat sheaf, the egg and the open wing;
// roofs are living turf or layered straw, and big raking posts lean into bowed walls.
import * as THREE from 'three';
import { Kit, C, mixc, MAT, v3 } from './kit.js';
import { rng, noise, lerp, clamp, smooth } from './noise.js';
import { height, WATER, HOUSES, BYRES, PENS, FIELD, NESTS, PATHS, FENCES } from './world.js';

const W1 = 0x9a6238, W2 = 0x7d4c2c, W3 = 0xb98350, WD = 0x5c3a26, STRAW = 0xe0b75c, ROPE = 0xd0ae70;
export const DYES = [0xe2603c, 0x2f9c98, 0xf0b63a]; // coral, teal, marigold: one per dragon shelter
const TAU = 6.28319;

// closed shell from a roof surface: s(u,v) gives the top point, thickness goes along -n (approximately down/in)
function shell(k, s, nu, nv, th, colTop, colUnder, mat) {
  const N = nv + 1, loop = N * 2;
  k.grid(loop, nu, (uu, vv, i, j) => {
    const q = i % loop, under = q >= N, vi = under ? loop - 1 - q : q, u = j / nu, v = vi / nv;
    const p = s(u, v), pu = s(Math.min(1, u + 0.01), v), pd = s(Math.max(0, u - 0.01), v), qv = s(u, Math.min(1, v + 0.02)), qw = s(u, Math.max(0, v - 0.02));
    const n = new THREE.Vector3().subVectors(v3(pu), v3(pd)).cross(new THREE.Vector3().subVectors(v3(qv), v3(qw))).normalize(); if (n.y < 0) n.negate();
    const t = under ? th : 0, e = v3(p).clone().addScaledVector(n, -t);
    return { p: e, c: under ? colUnder(u, v) : colTop(u, v, p), g: [p[0], v * 6] };
  }, mat, { closeU: true });
  for (const end of [0, 1]) k.grid(nv, 1, (u, v) => { // end faces
    const p = v3(s(end, u)).clone(); p.y -= v * th * 1.05; return { p, c: colUnder(end, u).map(c => c * 1.25), g: [v * 3, u * 6] };
  }, mat, { flip: end === 1 });
}

// a bundle of grain, used as the finial on every gable
function sheaf(k, x, y, z, s = 1, lean = [0, 0]) {
  const R = k.R;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 26), dx = Math.cos(a) * r, dz = Math.sin(a) * r, h = (1.25 - 0.3 * r) * s, tw = 0.35;
    const P = [[dx * .2, -0.55], [dx * 0.1, 0], [dx * 0.26, 0.45], [dx * 0.52, 0.85], [dx * 0.78, 1.05]].map(([q, yy], j) => { const f = [0.2, 0.1, 0.26, 0.52, 0.78][j]; return [x + (Math.cos(a + yy * tw) * r * f + lean[0] * yy) * s, y + yy * h, z + (Math.sin(a + yy * tw) * r * f + lean[1] * yy) * s]; });
    k.sweep(P, t => { const w = (t < 0.62 ? 0.028 : 0.028 + 0.055 * Math.sin((t - 0.62) / 0.38 * Math.PI)) * s; return [w, w]; }, R() < 0.5 ? 0xe9bb55 : 0xd09a3c, { seg: 5, mat: MAT.thatch, wob: 0, edge: 0.3 });
  }
  k.ring([x, y + 0.02, z], 0.13 * s, 0.045 * s, 'y', 0xd2553a, 9);
}

function door(k, z, w, h, col, dir = 1) { // an egg-topped door in a heavy frame, facing +z*dir
  const arch = (t, r) => { const a = t * Math.PI; return [Math.cos(a) * (w / 2 + r) * (1 - 0.0 * Math.sin(a)), (h - w * 0.62) + Math.sin(a) * (w * 0.62 + r)]; };
  const pts = [[w / 2 + 0.12, 0]]; for (let i = 0; i <= 12; i++) pts.push(arch(i / 12, 0.12)); pts.push([-w / 2 - 0.12, 0]);
  k.sweep(pts.map(p => [p[0], p[1], z + 0.08 * dir]), () => [0.17, 0.15], W3, { sq: 5, seg: 12, up: [0, 0, 1], edge: 0.5 });
  const n = 5; for (let i = 0; i < n; i++) { // planks follow the arch
    const x = lerp(-w / 2, w / 2, (i + 0.5) / n), top = (h - w * 0.62) + Math.sqrt(Math.max(0, 1 - (2 * x / w) ** 2)) * w * 0.62;
    k.board([x, 0.02, z], [x, top - 0.02, z], w / n * 0.96, 0.09, col, { up: [0, 0, 1], bow: 0 });
  }
  for (const y of [h * 0.24, h * 0.62]) k.board([-w * 0.42, y, z + 0.07 * dir], [w * 0.42, y, z + 0.07 * dir], 0.15, 0.05, 0x3c3436, { up: [0, 0, 1], bow: 0, mat: MAT.plain });
  k.ring([w * 0.27, h * 0.42, z + 0.13 * dir], 0.1, 0.022, 'z', 0x3c3436, 10, { mat: MAT.plain });
}

function longhouse(b, big) {
  const k = new Kit(Math.round(b.x * 7 + 900)), { L, W } = b, R = k.R;
  const eave = big ? 1.75 : 1.85, ridge = big ? 6.9 : 5.1, lift = big ? 1.5 : 0.7, over = big ? 1.0 : 0.75;
  k.at(b.x, height(b.x, b.z) + 0.18, b.z, b.r);
  const hw = x => W / 2 * (1 - 0.2 * (2 * x / L) ** 2);                     // bowed plan
  const ry = x => ridge + lift * Math.abs(2 * x / L) ** 2.6;                 // ridge sweeps up at the ends
  const prof = (x, v) => { // v: -1..1 across the roof, 0 at the ridge
    const s = Math.abs(v), e = hw(x) + over, y0 = eave - 0.45, y1 = ry(x);
    return [Math.sign(v) * e * s ** 0.93, y1 - (y1 - y0) * (s ** 1.12 + 0.10 * Math.sin(s * Math.PI)) + 0.0];
  };
  const X = u => (u - 0.5) * (L + 1.7);
  // stone footing
  for (let i = 0, n = Math.round(L * 2.1); i < n; i++) for (const s of [-1, 1]) { const x = lerp(-L / 2, L / 2, (i + 0.5) / n); if (R() < 0.94) k.stone(x, -0.02, s * (hw(x) + 0.12), 0.36 + R() * 0.12, { det: 6, moss: 0.35, planes: 9 }); }
  for (const e of [-1, 1]) for (let i = 0; i < W * 1.7; i++) { const z = lerp(-hw(L / 2), hw(L / 2), (i + 0.5) / (W * 1.7)); if (e === 1 && !big || Math.abs(z) > 0.95 || e === -1) k.stone(e * (L / 2 + 0.1), -0.02, z, 0.36 + R() * 0.12, { det: 6, moss: 0.35, planes: 9 }); }
  // walls: upright staves
  const nS = Math.round(L / 0.36), doorSide = big ? 1 : 1, dw = big ? 2.1 : 1.35, dh = big ? 2.65 : 2.05;
  for (const s of [-1, 1]) for (let i = 0; i < nS; i++) {
    const x = lerp(-L / 2, L / 2, (i + 0.5) / nS); if (s === doorSide && Math.abs(x) < dw / 2 + 0.05) continue;
    k.board([x, 0, s * (hw(x) - 0.1)], [x, eave + 0.55, s * (hw(x) - 0.1)], 0.37, 0.14, i % 3 ? W1 : W2, { up: [0, 0, 1], seg: 8, n: 2, bow: 0.02, tint: 0.2 });
  }
  // raking posts lean on the walls
  const nP = big ? 9 : 5;
  for (const s of [-1, 1]) for (let i = 0; i <= nP; i++) {
    const x = lerp(-L / 2 + 0.3, L / 2 - 0.3, i / nP); if (s === 1 && Math.abs(x) < dw) continue;
    k.sweep([[x, -0.2, s * (hw(x) + 1.35)], [x, 0.9, s * (hw(x) + 0.72)], [x, eave + 0.35, s * (hw(x) + 0.1)]], t => [lerp(0.19, 0.14, t), lerp(0.22, 0.15, t)], W3, { sq: 4, seg: 10, up: [1, 0, 0], edge: 0.5 });
  }
  // gable walls
  for (const e of [-1, 1]) {
    const n = Math.round(W / 0.38), x = e * (L / 2 - 0.05);
    for (let i = 0; i < n; i++) {
      const z = lerp(-hw(x), hw(x), (i + 0.5) / n), v = (Math.abs(z) / (hw(x) + over)) ** (1 / 0.93), top = prof(x, v)[1] - 0.32;
      k.board([x, 0, z], [x, top, z], hw(x) * 2 / n * 1.0, 0.14, i % 3 ? W1 : W3, { up: [1, 0, 0], seg: 8, n: 3, bow: 0.02, tint: 0.2 });
    }
    k.board([x + e * 0.13, eave + 0.45, -hw(x) - 0.25], [x + e * 0.13, eave + 0.45, hw(x) + 0.25], 0.3, 0.2, W3, { up: [1, 0, 0], edge: 0.5 });
    // egg window with a warm light behind it
    const wy = lerp(eave, ridge, 0.44), rr = big ? 0.62 : 0.4;
    k.grid(16, 1, (u, v) => ({ p: [x + e * 0.12, wy + Math.sin(u * TAU) * rr * 1.2 * v, Math.cos(u * TAU) * rr * v], c: C(0xffb95a), e: 1.7 }), 0, { flip: e < 0 });
    k.sweep(Array.from({ length: 19 }, (_, i) => [x + e * 0.16, wy + Math.sin(i / 18 * TAU) * rr * 1.22, Math.cos(i / 18 * TAU) * rr * 1.02]), () => [0.1, 0.1], W3, { sq: 4, seg: 8, up: [1, 0, 0] });
    k.board([x + e * 0.15, wy - rr * 1.15, 0], [x + e * 0.15, wy + rr * 1.15, 0], 0.07, 0.07, WD, { up: [1, 0, 0] }); k.board([x + e * 0.15, wy, -rr], [x + e * 0.15, wy, rr], 0.07, 0.07, WD, { up: [1, 0, 0] });
    // wing boards: broad layered planks that open like feathers at the eaves and meet under a wheat sheaf
    const gx = e * (L / 2 + 0.92);
    for (const s of [-1, 1]) {
      const path = Array.from({ length: 13 }, (_, i) => { const v = lerp(0.0, 1.06, i / 12), q = prof(gx * 0.98, s * Math.min(v, 1)); return [gx, q[1] - 0.12 + (v > 0.9 ? (v - 0.9) * 2.2 : 0), q[0] + (v > 1 ? s * (v - 1) * 5 : 0)]; });
      k.sweep(path, t => [0.1, lerp(big ? 0.34 : 0.26, big ? 0.24 : 0.19, t)], W3, { sq: 5, seg: 12, up: [0, 1, 0], edge: 0.6 });
      for (let f = 0; f < (big ? 7 : 5); f++) { // feather slats under each board
        const v = 0.2 + f * (big ? 0.115 : 0.155), q = prof(gx * 0.98, s * v), ln = (big ? 0.95 : 0.66) * (1 - 0.07 * f);
        k.sweep([[gx - e * 0.06, q[1] - 0.28, q[0]], [gx - e * 0.07, q[1] - 0.28 - ln * 0.55, q[0] - s * 0.03], [gx - e * 0.05, q[1] - 0.28 - ln, q[0] + s * 0.13]], t => [0.04, (big ? 0.24 : 0.2) * Math.sqrt(Math.max(0.05, 1 - t ** 3))], f % 2 ? 0xc9824a : 0xe0a95e, { sq: 3, seg: 10, up: [0, 0, 1], edge: 0.45 });
      }
    }
    sheaf(k, gx, ry(gx) + 0.42, 0, big ? 1.75 : 1.15, [e * 0.25, 0]);
  }
  // roof
  if (big) {
    const top = (u, v) => { const x = X(u), n = noise(x * 0.5, v * 3 + 7); return mixc(C(0x6f9a35), C(0xb5bf4c), n * 0.8); };
    shell(k, (u, v) => { const x = X(u), q = prof(x, v * 2 - 1), n = noise(x * 0.7 + 4, v * 9) - 0.5; return [x, q[1] + n * 0.18 + 0.12, q[0] * 1.02]; }, 46, 26, 0.5, top, () => C(0x6b4a30), MAT.turf);
    for (let i = 0; i < 15000; i++) { // the hall roof is a living meadow
      const u = R(), v = R(), x = X(u) * 0.985, q = prof(x, v * 2 - 1); k.blade([x, q[1] + 0.1, q[0] * 1.02], [0, 1, (v - 0.5) * 1.6], 0.22 + R() * 0.3, R() < 0.045 ? 2 + Math.floor(R() * 3) : noise(x * .3, v * 4) > 0.55 ? 1 : 0);
    }
    for (const s of [-1, 1]) { const P = Array.from({ length: 12 }, (_, i) => { const x = X(0.01 + i / 11 * 0.98), q = prof(x, s); return [x, q[1] + 0.12, q[0] * 1.03]; }); k.sweep(P, () => [0.17, 0.17], W2, { sq: 2.2, seg: 9 });
      for (let i = 0; i < 11; i++) { const x = X(0.05 + i * 0.09), q = prof(x, s * 0.985); k.sweep([[x, q[1] + 0.35, q[0]], [x, q[1] - 0.05, q[0] + s * 0.32], [x, q[1] - 0.3, q[0] + s * 0.1]], () => [0.05, 0.07], W3, { sq: 3, seg: 6 }); } }
  } else {
    const rows = 7; // thick straw laid in courses, each a little proud of the one below
    for (const s of [-1, 1]) for (let r = rows - 1; r >= 0; r--) {
      const v0 = Math.max(0, r / rows - 0.05), v1 = (r + 1) / rows + 0.035;
      shell(k, (u, v) => { const x = X(u), vv = lerp(v0, v1, v), q = prof(x, s * Math.max(0.001, vv)), l = 0.05 + 0.2 * v + 0.05 * (noise(x * 2.3, r * 9 + v) - 0.5); return [x, q[1] + l + (v > 0.95 ? (noise(x * 6, r * 3) - 0.5) * 0.12 : 0), q[0] + s * (v > 0.95 ? (noise(x * 7 + 5, r) - 0.3) * 0.16 : 0)]; },
        38, 5, 0.17, (u, v) => { const n = noise(u * 60, r * 5 + v * 2), m = noise(u * 9 + 3, r * 1.3); let c = mixc(C(0xc9983f), C(0xf0cd74), n * 0.65 + 0.3 * v); return mixc(c, C(0x92984a), smooth(0.55, 0.85, m) * 0.5); }, () => C(0x8c6430), MAT.thatch);
    }
    for (let i = 0; i < 2600; i++) { const u = R(), row = 1 + Math.floor(R() * rows), s = R() < 0.5 ? -1 : 1, x = X(u) * 0.99, q = prof(x, s * (row / rows + 0.02)); k.blade([x, q[1] + 0.2, q[0]], [(R() - 0.5) * 0.4, -0.75, s * 0.8], 0.22 + R() * 0.2, 5); }
    for (let i = 0; i <= 16; i++) { const x = X(0.02 + i / 16 * 0.96), y = ry(x) + 0.24; for (const s of [-1, 1]) k.sweep([[x + s * 0.16, y + 0.24, -s * 0.18], [x, y + 0.04, s * 0.32], [x - s * 0.1, y - 0.62, s * 0.86]], () => [0.05, 0.06], W3, { sq: 3, seg: 7 }); }
    k.sweep(Array.from({ length: 9 }, (_, i) => { const x = X(i / 8); return [x, ry(x) + 0.26, 0]; }), () => [0.2, 0.17], STRAW, { seg: 9, mat: MAT.thatch });
  }
  // smoke louvre
  const lx = big ? -4.2 : L * 0.22, ly = ry(lx) - 0.1; k.at(lx, ly, 0);
  for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.log([a * 0.55, -0.4, c * 0.4], [a * 0.5, 0.9, c * 0.36], 0.08, 0.07, W2);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.board([-0.95, 1.32 - i * 0.17, s * (0.12 + i * 0.24)], [0.95, 1.32 - i * 0.17, s * (0.12 + i * 0.24)], 0.32, 0.07, i % 2 ? W1 : W3, { up: [0, 0.8, s * 0.55] });
  k.pop();
  // door in the long side, under a porch
  k.at(0, 0, hw(0) - 0.12); door(k, 0, dw, dh, big ? 0x2f8f8b : 0xc9573a);
  if (big) {
    for (const s of [-1, 1]) { k.log([s * 1.75, -0.2, 2.5], [s * 1.6, 3.2, 2.3], 0.24, 0.19, W3, { edge: 0.5 }); for (const y of [0.55, 2.55]) k.ring([s * 1.7, y, 2.42], 0.24, 0.05, 'y', DYES[0], 12); }
    const pr = (u, v) => { const x = (v * 2 - 1) * 2.7, z = lerp(-0.3, 3.2, u); return [x, 4.35 + u * 0.35 - Math.abs(x) ** 1.35 * 0.46, z]; };
    shell(k, pr, 9, 14, 0.2, (u, v) => mixc(C(0xd9a94e), C(0xf0cd74), noise(u * 9, v * 30)), () => C(0x8c6430), MAT.thatch);
    for (const s of [-1, 1]) k.sweep(Array.from({ length: 8 }, (_, i) => { const p = pr(1, 0.5 + s * i / 7 * 0.51); return [p[0], p[1] - 0.05, p[2] + 0.1]; }), t => [0.09, lerp(0.26, 0.17, t)], W3, { sq: 5, seg: 12, up: [0, 1, 0], edge: 0.6 });
    k.board([-2.0, 3.12, 2.3], [2.0, 3.12, 2.3], 0.3, 0.3, W1); sheaf(k, 0, 5.05, 3.25, 1.3, [0, 0.25]);
    for (const s of [-1, 1]) lantern(k, s * 1.25, 2.7, 2.35);
    for (let i = 0; i < 3; i++) k.board([-1.5 - i * 0.15, 0.02 - i * 0.12, 0.7 + i * 0.75], [1.5 + i * 0.15, 0.02 - i * 0.12, 0.7 + i * 0.75], 0.72, 0.2, W1);
  } else { k.stone(0, -0.1, 0.75, 0.8, { flat: 0.25, det: 9, moss: 0 }); lantern(k, 1.05, 1.95, 0.42); k.board([1.05, 2.3, -0.1], [1.05, 2.3, 0.5], 0.09, 0.09, W2); }
  k.pop();
  // things left against the walls
  barrel(k, L * 0.3, 0, hw(L * 0.3) + 1.7, 0.95); barrel(k, L * 0.3 + 0.95, 0, hw(L * 0.3) + 1.9, 0.8);
  woodpile(k, -L * 0.31, 0, hw(L * .31) + 1.75, big ? 3.6 : 2.4);
  k.pop(); return k;
}

function lantern(k, x, y, z, s = 1) {
  k.at(x, y, z, 0, s); k.rope([0, 0.5, 0], [0, 0.24, 0], 0, 0.02, ROPE, 2);
  k.lathe([[0, -0.24], [0.1, -0.22], [0.165, -0.08], [0.15, 0.08], [0.07, 0.2], [0, 0.22]], 10, 0xffc067, 0, { e: 2.6 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.sweep([[0, 0.25, 0], [Math.cos(a) * 0.17, 0.08, Math.sin(a) * 0.17], [Math.cos(a) * 0.17, -0.1, Math.sin(a) * 0.17], [0, -0.27, 0]], () => [0.016, 0.02], WD, { seg: 5 }); }
  k.pop();
}
function barrel(k, x, y, z, s = 1, col = W1) {
  k.at(x, y, z, k.R() * 6, s); const n = 12;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), d = Math.sin(a); k.sweep([0, 0.25, 0.5, 0.75, 1].map(t => { const r = 0.36 + 0.09 * Math.sin(t * Math.PI); return [c * r, t * 0.98, d * r]; }), () => [0.11, 0.045], i % 4 ? col : W3, { sq: 4, seg: 6, up: [c, 0, d], tint: 0.2 }); }
  for (const t of [0.12, 0.36, 0.64, 0.88]) k.ring([0, t * 0.98, 0], 0.4 + 0.09 * Math.sin(t * Math.PI), 0.03, 'y', 0x4a4446, 16, { mat: 0 });
  k.lathe([[0.38, 0.9], [0, 0.9]], 12, 0x8a5a36, MAT.wood); k.pop();
}
function woodpile(k, x, y, z, w) {
  const R = k.R; k.at(x, y, z); const n = Math.floor(w / 0.3);
  for (let r = 0; r < 4; r++) for (let i = 0; i < n - r; i++) k.log([-w / 2 + (i + r * 0.5) * 0.3, 0.14 + r * 0.26, -0.45 + R() * 0.1], [-w / 2 + (i + r * 0.5) * 0.3, 0.14 + r * 0.26, 0.45 + R() * 0.12], 0.15, 0.14, R() < 0.3 ? W3 : W2, { n: 1, capCol: 0xeac48a, seg: 7 });
  k.pop();
}
function egg(k, x, y, z, s, col, spot, lean = 0) {
  k.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, k.R() * 6, lean * 0.7)), new THREE.Vector3(s, s, s)));
  const A = C(col), B = C(spot), pr = Array.from({ length: 17 }, (_, i) => { const t = i / 16 * Math.PI, yy = -Math.cos(t); return [Math.sin(t) * 0.5 * (1 - 0.17 * yy), (yy + 1) * 0.66]; });
  k.lathe(pr, 26, (u, v, a, y) => { const n = noise(Math.cos(a) * 3.2 + 7, Math.sin(a) * 3.2 + y * 4.2); return mixc(mixc(A.map(c => c * 0.8), mixc(A, [1, 1, 1], 0.12), y / 1.32), B, smooth(0.52, 0.57, n) * 0.9); }, 0, { e: 0.10 }); k.pop();
}
function nest(k, x, y, z, r, dye) {
  const R = k.R; k.at(x, y, z);
  const slope = (a, q) => height(x + Math.cos(a) * q, z + Math.sin(a) * q) - y; // so that nothing floats on the downhill side
  for (let i = 0; i < 46; i++) { const a = R() * TAU, q = r * (0.8 + R() * 0.26), h = 0.08 + R() * 0.42, l = 0.55 + R() * 0.5; k.sweep([0, 1, 2, 3].map(t => { const b = a + (t / 3 - 0.5) * l; return [Math.cos(b) * q * (1 + 0.05 * (t === 0 || t === 3)), h + (t === 0 ? 0.06 : 0) - 0.02 * t + 0.6 * slope(b, q), Math.sin(b) * q]; }), () => [0.05, 0.045], [0xe8c066, 0xc7953f, 0xa8743a][i % 3], { seg: 5, mat: MAT.thatch, wob: 0 }); }
  k.lathe([[r * 0.95, 0.12], [r * 0.6, 0.1], [0, 0.07]], 16, 0xd8ab50, MAT.thatch);
  for (let i = 0; i < 140; i++) { const a = R() * TAU, q = r * (0.75 + R() * 0.4); k.blade([Math.cos(a) * q, 0.12 + R() * 0.3 + 0.6 * slope(a, q), Math.sin(a) * q], [Math.cos(a) + R() - 0.5, 0.5, Math.sin(a) + R() - 0.5], 0.3, 5); }
  if (dye != null) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; k.stone(Math.cos(a) * r * 1.4, slope(a, r * 1.4) - 0.02, Math.sin(a) * r * 1.4, 0.3 + R() * 0.1, { det: 6, moss: 0.3, col: 0xa39f98 }); }
  k.pop();
}
function banner(k, x, z, h, col, s = 1) { // a tall pole with a leaf-shaped cloth, painted with an egg
  const y = height(x, z); k.at(x, y, z, -0.25); k.log([0, -0.3, 0], [0, h, 0], 0.1, 0.065, W3); k.stone(0.05, 0, 0, 0.36, { det: 6 });
  k.log([-0.1, h - 0.35, 0], [1.35 * s, h - 0.2, 0], 0.05, 0.04, W2); sheaf(k, 0, h + 0.3, 0, 0.62);
  const a = C(col); for (const f of [false, true]) k.grid(8, 14, (u, v) => { const w = 1.2 * s * (v < 0.72 ? 1 : 1 - ((v - 0.72) / 0.28) ** 1.6 * 0.96), x0 = 0.72 * s, xx = x0 + (u - 0.5) * w, yy = h - 0.28 - v * 2.7 * s; return { p: [xx, yy, 0.13 * Math.sin(v * 5 + u * 2.4) * v + (f ? -0.02 : 0.02)], c: a, g: [u, v] }; }, 7, { flip: f });
  k.pop();
}

function byre(b) { // a turf-backed shelter whose mouth is two great curved timbers, like folded wings
  const k = new Kit(500 + b.c), R = k.R, dye = DYES[b.c]; k.at(b.x, 0.5, b.z, b.r);
  const w = 3.7, h = 4.7, D = 8.5;
  const arch = (t, q) => { const a = t * Math.PI, sh = 1 - 0.42 * q ** 1.6; return [-Math.cos(a) * w * (1 + 0.1 * Math.sin(a) ** 2) * sh, Math.max(-0.3, Math.sin(a) ** 0.8 * h * sh * (1 + 0.1 * Math.exp(-(((t - 0.5) * 7) ** 2))))]; };
  const sf = (u, v) => { const p = arch(v, u), n = noise(u * 7 + b.c * 9, v * 8) - 0.5; return [p[0] * (1.13 + n * 0.05), p[1] * 1.1 + 0.18 + n * 0.25, 3.3 - u * D]; };
  shell(k, sf, 20, 34, 0.4, (u, v) => mixc(C(0x6c9836), C(0xb0bd4a), noise(u * 6, v * 9 + b.c)), () => C(0x59402c), MAT.turf);
  for (let i = 0; i < 5200; i++) { const u = R(), v = 0.03 + R() * 0.94, p = sf(u, v); k.blade([p[0], p[1] - 0.03, p[2]], [(v - 0.5) * -1.2 * -1, 1, 0.15], 0.2 + R() * 0.28, R() < 0.03 ? 2 + b.c : noise(u * 4, v * 5) > 0.55 ? 1 : 0); }
  k.grid(20, 1, (u, v) => { const p = arch(u, 0.75); return { p: [p[0] * 1.3, p[1] * 1.4 * v, -2.9], c: C(0x3a281d), g: [u * 6, v * 4] }; }, MAT.wood, { flip: false });
  for (const s of [-1, 1]) { // wishbone timbers cross at the top
    k.sweep(Array.from({ length: 15 }, (_, i) => { const t = 0.0 + i / 14 * 0.56, p = arch(t, 0), ex = i > 12 ? (i - 12) * 0.28 : 0; return [s * p[0] * 1.0, p[1] - (i === 0 ? 0.3 : 0) + ex, 3.55 + s * 0.12]; }), t => [lerp(0.36, 0.2, t), lerp(0.42, 0.24, t)], W3, { sq: 4.2, seg: 14, up: [0, 0, 1], edge: 0.6 });
    for (let i = 1; i < 5; i++) { const p = arch(0.04 + i * 0.085, 0); k.ring([s * p[0], p[1], 3.55], 0.44 - i * 0.03, 0.055, 'y', i % 2 ? ROPE : dye, 12); }
    k.stone(s * w * 1.12, 0.0, 3.6, 0.78, { det: 10, moss: 0.4 }); k.stone(s * (w + 1.0), -0.1, 2.9, 0.6, { det: 9 }); k.stone(s * (w + 0.7), 0, 4.2, 0.42, { det: 8 });
  }
  // painted egg board over the mouth
  const by = h * 1.1 - 0.75; k.grid(20, 6, (u, v) => { const a = u * TAU, r = v; return { p: [Math.cos(a) * 0.62 * r * (1 - 0.14 * Math.sin(a) * r), by + Math.sin(a) * 0.8 * r, 3.98 + 0.06 * (1 - r * r)], c: C(dye), g: [0.5 + Math.cos(a) * r * 0.5, 0.4 - Math.sin(a) * r * 0.5] }; }, 8);
  k.sweep(Array.from({ length: 21 }, (_, i) => { const a = i / 20 * TAU; return [Math.cos(a) * 0.64 * (1 - 0.14 * Math.sin(a)), by + Math.sin(a) * 0.82, 3.95]; }), () => [0.075, 0.075], W2, { seg: 7 });
  nest(k, 0, 0.05, 0.4, 2.0); for (const s of [-1, 1]) lantern(k, s * 1.9, 2.75, 3.3, 1.15);
  // half doors woven from withies
  for (const s of [-1, 1]) { k.at(s * 3.35, 0, 3.7, s > 0 ? -0.95 : 0.95 + Math.PI); for (let i = 0; i < 6; i++) k.log([0.1 + i * 0.36, 0.1, 0], [0.1 + i * 0.36, 1.15 + 0.1 * Math.sin(i), 0], 0.045, 0.04, W2, { n: 1 }); for (let r = 0; r < 7; r++) k.sweep(Array.from({ length: 11 }, (_, i) => [i / 10 * 2.05, 0.25 + r * 0.13, 0.06 * Math.sin(i / 10 * 2.05 / 0.36 * Math.PI + r * Math.PI)]), () => [0.05, 0.05], r % 2 ? 0xb58a55 : 0x99703f, { seg: 5, wob: 0 }); k.pop(); }
  k.pop(); return k;
}
function pen(k, p, i) { // wattle fence with a gate gap facing the yard
  const R = k.R, gap = i ? -2.2 : 2.4, n = Math.round(p.a * TAU / 0.95);
  const pt = (t, y, o) => { const a = gap + 0.28 + t * (TAU - 0.56), x = p.x + Math.cos(a) * (p.a + o), z = p.z + Math.sin(a) * (p.a + o); return [x, height(x, z) + y, z]; };
  for (let j = 0; j <= n; j++) { const e = j === 0 || j === n; k.log(pt(j / n, -0.3, 0), pt(j / n, e ? 1.9 : 1.2 + R() * 0.2, 0), e ? 0.15 : 0.065, e ? 0.12 : 0.05, e ? W3 : W2, { n: 2 }); }
  for (let r = 0; r < 7; r++) k.sweep(Array.from({ length: n * 3 + 1 }, (_, j) => pt(j / (n * 3), 0.16 + r * 0.145 + 0.03 * Math.sin(j * 0.7 + r), 0.075 * Math.sin(j / 3 * Math.PI + r * Math.PI))), () => [0.055, 0.055], [0xb58a55, 0x8f6739, 0xc79d63][r % 3], { seg: 5, wob: 0, tint: 0.2 });
}
function stump(k, x, z, r = 0.42, h = 0.8) { // axe-felled: a chipped cone rather than a flat cut
  const y = height(x, z), R = k.R, s0 = R() * 50, tilt = R() * TAU; k.at(x, y, z);
  k.lathe([[r * 1.9, -0.2], [r * 1.35, 0.1], [r * 1.05, h * 0.45], [r * 1.0, h * 0.8], [r * 0.95, h], [r * 0.68, h * 1.09], [r * 0.32, h * 1.17], [0, h * 1.2]].map((p, i) => p), 16, (u, v, a, yy) => { const cut = smooth(h * 0.94, h * 1.0, yy); return mixc(mixc(C(0x5d4231), C(0x8a6a4c), noise(a * 4 + s0, yy * 2)), mixc(C(0xffdca4), C(0xe8ad68), noise(a * 3 + s0, yy * 9)), cut); }, MAT.wood);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + tilt; k.sweep([[Math.cos(a) * r * 0.8, h * 0.35, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 1.35, 0.06, Math.sin(a) * r * 1.35], [Math.cos(a) * r * 1.9, -0.2, Math.sin(a) * r * 1.9]], t => [lerp(r * 0.42, r * 0.14, t), lerp(r * 0.42, r * 0.12, t)], 0x664a36, { seg: 7 }); }
  k.pop();
}
function fallen(k, x, z, a, L, r) {
  const e = t => { const px = x + Math.cos(a) * L * t, pz = z + Math.sin(a) * L * t; return [px, Math.max(height(px, pz), WATER) + r * 0.75, pz]; }, R = k.R;
  k.sweep([0, 0.25, 0.5, 0.75, 1].map(e), t => [lerp(r, r * 0.68, t), lerp(r, r * 0.68, t)], 0x6d4e39, { seg: 12, capCol: 0xecc48a, wob: 0.09, edge: 0.25 });
  for (let i = 0; i < 4; i++) { const t = 0.5 + i * 0.13 + R() * 0.05, p = e(t), b = a + (i % 3 ? 0.5 : -0.7) - R() * 0.5; k.log(p, [p[0] + Math.cos(b) * r * 1.9, p[1] + r * (0.5 + R()), p[2] + Math.sin(b) * r * 1.9], r * 0.3, r * 0.24, 0x6d4e39, { n: 1, seg: 7, capCol: 0xecc48a }); }
}
function railFence(k, line) {
  const R = k.R, pts = []; let L = 0; for (let i = 0; i < line.length - 1; i++) { const n = Math.max(1, Math.round(Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) / 2.5)); for (let j = 0; j < n; j++) pts.push([lerp(line[i][0], line[i + 1][0], j / n), lerp(line[i][1], line[i + 1][1], j / n)]); } pts.push(line[line.length - 1]);
  const P = pts.map(([x, z]) => [x, height(x, z), z]);
  P.forEach((p, i) => { const l = (R() - 0.5) * 0.16; k.log([p[0], p[1] - 0.3, p[2]], [p[0] + l, p[1] + 1.15 + R() * 0.15, p[2] + l], 0.11, 0.085, W2, { n: 2 }); if (i) for (const y of [0.45, 0.88]) { const q = P[i - 1], j = () => (R() - 0.5) * 0.1; k.log([q[0], q[1] + y + j(), q[2]], [p[0], p[1] + y + j(), p[2]], 0.065, 0.055, W3, { n: 3, bend: 0.06, seg: 7 }); } });
}
function haystack(k, x, z, s) {
  const y = height(x, z); k.at(x, y, z, 0, s); const R = k.R;
  k.lathe([[1.55, -0.2], [1.75, 0.5], [1.7, 1.2], [1.35, 2.0], [0.75, 2.75], [0.2, 3.15], [0, 3.2]], 22, (u, v, a, yy) => mixc(C(0xb98a3a), C(0xf2cf78), noise(a * 7, yy * 2.2) * 0.7 + yy * 0.09), MAT.thatch);
  k.log([0, 2.8, 0], [0.05, 3.9, 0], 0.07, 0.05, W2); k.ring([0, 2.72, 0], 0.8, 0.05, 'y', ROPE);
  for (let i = 0; i < 900; i++) { const a = R() * TAU, t = R(), yy = t * 3, r = yy < 1.2 ? 1.72 : 1.72 * (1 - (yy - 1.2) / 2.1) ** 0.75 + 0.1; k.blade([Math.cos(a) * r, yy, Math.sin(a) * r], [Math.cos(a) * 0.7, -0.6, Math.sin(a) * 0.7], 0.32, 5); } k.pop();
}
function cart(k, x, z, r) {
  k.at(x, height(x, z), z, r); const wheel = (cx, cz) => { k.at(cx, 0.72, cz); k.sweep(Array.from({ length: 21 }, (_, i) => [Math.cos(i / 20 * TAU) * 0.66, Math.sin(i / 20 * TAU) * 0.66, 0]), () => [0.07, 0.09], W2, { sq: 4, seg: 8, up: [0, 0, 1] }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.log([Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0], 0.045, 0.038, W3, { n: 1, seg: 6 }); } k.log([0, 0, -0.16], [0, 0, 0.16], 0.13, 0.13, W1, { n: 1 }); k.pop(); };
  wheel(0, 0.85); wheel(0, -0.85); k.log([0, 0.72, -0.9], [0, 0.72, 0.9], 0.07, 0.07, WD);
  for (let i = 0; i < 5; i++) k.board([-1.35, 0.92, -0.52 + i * 0.26], [1.35, 0.92, -0.52 + i * 0.26], 0.25, 0.08, i % 2 ? W1 : W3);
  for (const s of [-1, 1]) { for (const y of [1.12, 1.36]) k.board([-1.35, y, s * 0.68], [1.35, y, s * 0.72], 0.2, 0.07, W1, { up: [0, 0, 1] }); for (const xx of [-1.2, 0, 1.2]) k.log([xx, 0.85, s * 0.74], [xx, 1.55, s * 0.8], 0.05, 0.04, W2, { n: 1 }); k.log([1.3, 0.9, s * 0.45], [3.3, 0.35, s * 0.4], 0.065, 0.05, W3); }
  const R = k.R; for (let i = 0; i < 700; i++) k.blade([(R() - 0.5) * 2.5, 1.35 + R() * 0.3, (R() - 0.5) * 1.3], [R() - 0.5, 0.5, R() - 0.5], 0.4, 5);
  k.push(new THREE.Matrix4().makeScale(1.25, 1, 0.62)); k.lathe([[1.0, 0.98], [0.97, 1.35], [0.6, 1.68], [0, 1.8]], 14, 0xe0b75c, MAT.thatch); k.pop(); k.pop();
}
function basket(k, x, y, z, s, kind) {
  k.at(x, y, z, 0, s); for (let r = 0; r < 6; r++) k.ring([0, 0.06 + r * 0.075, 0], 0.27 + r * 0.022, 0.045, 'y', r % 2 ? 0xc39a5b : 0xa57a42, 14);
  const R = k.R; for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 0.27; k.lathe([[0, -0.11], [0.1, -0.06], [0.12, 0.02], [0.07, 0.1], [0, 0.11]].map(p => [p[0], p[1] + 0.48 + 0.08 * (1 - i / 9)]).map(p => p), 8, kind ? 0xd9432f : 0xe59a35); if (i < 8) { const q2 = k.p.length; for (let v = q2 - 45 * 3; v < q2; v += 3) { const t = new THREE.Vector3(Math.cos(a) * q, 0, Math.sin(a) * q).transformDirection(k.m).multiplyScalar(q * s * (q ? 1 / 1 : 0)); k.p[v] += t.x; k.p[v + 2] += t.z; } } } k.pop();
}

export function buildVillage() {
  const chunks = []; const add = (name, k) => chunks.push({ name, k });
  add('hall', longhouse(HOUSES[0], true)); add('house east', longhouse(HOUSES[1], false)); add('house west', longhouse(HOUSES[2], false));
  { // raised grain store on stone caps
    const b = HOUSES[3], k = new Kit(44); k.at(b.x, height(b.x, b.z), b.z, b.r); const L = 5, W = 4, f = 1.55;
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) { k.log([x * 2.1, -0.3, z * 1.6], [x * 2.05, 1.0, z * 1.55], 0.24, 0.18, W2); k.stone(x * 2.05, 1.08, z * 1.55, 0.44, { flat: 0.32, det: 8, moss: 0 }); }
    for (const z of [-1.55, 1.55]) k.log([-3.1, 1.36, z], [3.1, 1.36, z], 0.2, 0.2, W2, { capCol: 0xe6bd86 });
    for (let i = 0; i < 7; i++) { const y = f + 0.16 + i * 0.3; for (const s of [-1, 1]) { if (!(s === 1 && i > 0 && i < 6)) k.log([-L / 2 - 0.35, y, s * W / 2], [L / 2 + 0.35, y, s * W / 2], 0.175, 0.165, i % 2 ? W1 : W3, { capCol: 0xe6bd86, bend: 0.03 }); else for (const e of [-1, 1]) k.log([e * (L / 2 + 0.35), y, W / 2], [e * 0.72, y, W / 2], 0.175, 0.165, i % 2 ? W1 : W3); k.log([s * L / 2, y + 0.15, -W / 2 - 0.35], [s * L / 2, y + 0.15, W / 2 + 0.35], 0.175, 0.165, i % 2 ? W3 : W1, { capCol: 0xe6bd86, bend: 0.03 }); } }
    k.at(0, f + 0.25, W / 2); door(k, 0, 1.25, 1.8, 0xe0a032); k.pop();
    for (let i = 0; i < 9; i++) k.board([-2.5, f + 0.05, -1.8 + i * 0.52], [2.5, f + 0.05, -1.8 + i * 0.52], 0.5, 0.12, W1);
    const pr = (x, v) => { const s = Math.abs(v); return [Math.sign(v) * 3.0 * s, 6.5 + 0.35 * (x / 3) ** 2 - 3.1 * s ** 1.2 - 0.12 * Math.sin(s * 3.14)]; };
    for (const e of [-1, 1]) for (let i = 0; i < 9; i++) { const z = -1.8 + i * 0.45; k.board([e * 2.5, 3.6, z], [e * 2.5, pr(2.5, z / 3)[1] - 0.15, z], 0.44, 0.12, i % 2 ? W1 : W3, { up: [1, 0, 0], seg: 8 }); }
    for (const s of [-1, 1]) for (let r = 4; r >= 0; r--) shell(k, (u, v) => { const x = (u - 0.5) * 6.7, vv = lerp(Math.max(0, r / 5 - 0.05), (r + 1) / 5 + 0.03, v), q = pr(x, s * Math.max(0.001, vv)); return [x, q[1] + 0.05 + 0.2 * v + 0.05 * (noise(x * 2.3, r * 7) - 0.5), q[0]]; }, 20, 4, 0.16, (u, v) => mixc(C(0xc9983f), C(0xf0cd74), noise(u * 40, r * 5 + v * 2) * 0.7 + 0.25 * v), () => C(0x8c6430), MAT.thatch);
    k.sweep([-3.4, -1.7, 0, 1.7, 3.4].map(x => [x, pr(x, 0)[1] + 0.2, 0]), () => [0.18, 0.16], STRAW, { mat: MAT.thatch });
    for (const e of [-1, 1]) { for (const s of [-1, 1]) k.sweep(Array.from({ length: 8 }, (_, i) => { const q = pr(3.4, s * i / 7 * 1.03); return [e * 3.42, q[1], q[0]]; }), t => [0.08, lerp(0.24, 0.17, t)], W3, { sq: 5, seg: 12, edge: 0.6 }); sheaf(k, e * 3.42, 7.15, 0, 1.0, [e * 0.2, 0]); }
    for (let i = 0; i < 5; i++) k.board([-0.75, 0.2 + i * 0.32, 4.1 - i * 0.36], [0.75, 0.2 + i * 0.32, 4.1 - i * 0.36], 0.36, 0.11, W3); for (const s of [-1, 1]) k.board([s * 0.72, 0.0, 4.35], [s * 0.72, 1.65, 2.4], 0.12, 0.2, W2);
    basket(k, 1.7, 0, 3.2, 1.2, 0); basket(k, 2.5, 0, 3.0, 1.1, 1); barrel(k, -2.0, 0, 3.0, 1); k.pop(); add('grain store', k);
  }
  BYRES.forEach((b, i) => add('dragon shelter ' + (i + 1), byre(b)));
  { const k = new Kit(61); PENS.forEach((p, i) => pen(k, p, i)); 
    // scratching post, trough and leaping rings inside the pens
    const g = (x, z) => height(x, z); k.log([PENS[0].x - 1, g(PENS[0].x - 1, PENS[0].z) - 0.3, PENS[0].z], [PENS[0].x - 1, g(PENS[0].x - 1, 0) + 2.7, PENS[0].z], 0.36, 0.3, 0x8a6a4c, { n: 6 }); for (let i = 0; i < 7; i++) k.ring([PENS[0].x - 1, g(PENS[0].x - 1, 0) + 0.7 + i * 0.13, PENS[0].z], 0.36, 0.07, 'y', ROPE);
    k.stone(PENS[1].x, g(PENS[1].x, PENS[1].z) + 0.2, PENS[1].z, 1.5, { flat: 0.6, det: 14 }); k.stone(PENS[1].x + 1.6, g(PENS[1].x, PENS[1].z), PENS[1].z + 0.9, 0.9, { flat: 0.6, det: 11 });
    { const x = -46, z = 9.5, y = g(x, z); k.sweep([[x - 2, y + 0.45, z], [x, y + 0.42, z], [x + 2, y + 0.45, z]], () => [0.52, 0.42], 0x7a5338, { seg: 14, sq: 2.6, capCol: 0xe6bd86 }); k.board([x - 1.7, y + 0.86, z], [x + 1.7, y + 0.86, z], 0.7, 0.04, 0x4fb0ae, { mat: 0, bow: 0 }); for (const s of [-1, 1]) { k.stone(x + s * 1.4, y, z, 0.42, { det: 7 }); k.board([x - 1.85, y + 0.86, z + s * 0.42], [x + 1.85, y + 0.86, z + s * 0.42], 0.14, 0.12, W3); } }
    basket(k, -41.5, g(-41.5, 9), 9, 1.4, 1); basket(k, -40.4, g(-40.4, 9.6), 9.6, 1.2, 0); cart(k, -38.5, 18.5, 0.6);
    banner(k, -39, 5, 5.2, DYES[0]); banner(k, -39.5, 20.5, 5.2, DYES[1]); add('dragon yard', k); }
  { // the Great Rowan's egg ring
    const k = new Kit(72), eg = [[0xf27b55, 0x9c2f2b], [0x57b9b1, 0x1f5f73], [0xf6cf62, 0xb8692b], [0xb9cf6b, 0x57802f], [0xe7dfcf, 0x6d6fa8]];
    NESTS.forEach((n, i) => { const y = height(n.x, n.z); nest(k, n.x, y, n.z, 1.15, 1); egg(k, n.x, y + 0.13, n.z, 1.12, eg[i][0], eg[i][1], 0.1); egg(k, n.x + 0.55, y + 0.12, n.z + 0.2, 0.62, eg[i][0], eg[i][1], 0.35); });
    for (const [a, h] of [[2.8, 1.3], [3.45, 1.7], [4.15, 1.2], [4.8, 1.55], [5.5, 1.25]]) { const x = Math.cos(a) * 9.6, z = Math.sin(a) * 9.6; k.stone(x, height(x, z) + h * 0.35, z, h * 0.78, { flat: 1.35, det: 13, sx: 0.8, moss: 0.5 }); }
    for (const [x, z] of [[-4.7, 14.8], [4.9, 14.8]]) banner(k, x, z, 5.0, DYES[2]); add('egg ring', k); }
  { // fields: heaped soil rows, cabbages, young grain, a scare-crow made of a sheaf
    const k = new Kit(83), R = k.R, cs = Math.cos(FIELD.r), sn = Math.sin(FIELD.r), w = (a, b) => [FIELD.x + a * cs - b * sn, FIELD.z + a * sn + b * cs];
    const strips = [[-15, -8.6, 0], [-7.0, -0.8, 1], [0.8, 7.0, 2], [8.6, 15, 0]];
    for (const [b0, b1, crop] of strips) {
      const rows = Math.round((b1 - b0) / 1.05), nv = rows * 6;
      k.grid(nv, 48, (u, v) => { const b = lerp(b0, b1, u), a = lerp(-15, 15, v), [x, z] = w(a, b), e = Math.min(1, Math.min(u, 1 - u) * nv / 4) * Math.min(1, Math.min(v, 1 - v) * 24), ph = Math.cos(u * rows * TAU), n = noise(x * 1.7, z * 1.7), m = noise(x * 5, z * 5); return { p: [x, height(x, z) - 0.1 + e * (0.35 + 0.17 * -ph + 0.09 * (n - 0.5) + 0.06 * (m - .5)), z], c: mixc(mixc(C(0x4b2f22), C(0x9a6643), smooth(0.8, -1, ph) * 0.65 + 0.35 * n), C(0x6d8d35), 1 - e), g: [a, b] }; }, MAT.soil, { flip: true });
      for (let r = 0; r < rows; r++) for (let q = 0; q < 26; q++) { const a = -14 + q * 1.12 + (R() - 0.5) * 0.25, b = lerp(b0, b1, (r + 0.5) / rows), [x, z] = w(a, b), y = height(x, z) + 0.32; if (crop === 1 && R() < 0.94) cabbage(k, x, y, z, 0.3 + R() * 0.12); if (crop === 2) for (let i = 0; i < 16; i++) k.blade([x + (R() - 0.5) * 0.9, y - 0.05, z + (R() - 0.5) * 0.35], [(R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5], 0.4 + R() * 0.25, 0); }
    }
    railFence(k, FENCES[0]);
    { const [x, z] = w(-7, 0), y = height(x, z); k.log([x, y, z], [x, y + 2.5, z], 0.09, 0.07, W2); k.log([x - 0.95, y + 1.75, z], [x + 0.95, y + 1.85, z], 0.06, 0.05, W3); sheaf(k, x, y + 2.35, z, 1.0); k.grid(14, 8, (u, v) => { const a = u * TAU; return { p: [x + Math.cos(a) * lerp(0.22, 0.55, v) * 1.25, y + 2.0 - v * 1.15, z + Math.sin(a) * lerp(0.18, 0.5, v)], c: Math.abs(v - 0.8) < 0.09 ? C(0xf6dfb0) : C(0x2f8f8b), g: [u * 3, v * 2] }; }, MAT.cloth, { closeU: true }); }
    const [cx, cz] = w(-19, -7); cart(k, cx, cz, 1.3); add('fields', k); }
  { // hay across the river and on the east meadow
    const k = new Kit(91); [[88, 6, 1.15], [94, 1, 1], [99, 9, 1.25], [106, 2, 0.95], [-14, 52, 1], [-19, 57, 1.15], [92, -52, 1.1]].forEach(a => haystack(k, ...a)); add('haystacks', k); }
  { // the clearing: tomorrow's farm plots
    const k = new Kit(103), R = k.R; for (let i = 0; i < 21; i++) { const a = i * 2.4, r = 7 + Math.sqrt(i) * 3.4, x = 14 + Math.cos(a) * r, z = -95 + Math.sin(a) * r * 0.72; if (Math.abs(x - 17) < 2 && z > -92) continue; stump(k, x, z, 0.34 + R() * 0.3, 0.55 + R() * 0.5); }
    fallen(k, 3, -84, 0.35, 11, 0.55); fallen(k, 24, -92, -0.5, 9, 0.45); fallen(k, 6, -101, 0.15, 10, 0.42); fallen(k, 27, -108, 2.6, 9, 0.4);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) { const z = -88.5 + (j + i * 0.5) * 0.95, y = height(28, -87) + 0.42 + i * 0.8; k.log([24.5 + R() * 0.4, y, z], [31.5 + R() * 0.4, y, z], 0.47, 0.43, j % 2 ? 0x7a5840 : 0x6d4e39, { capCol: 0xecc48a, seg: 12, wob: 0.07 }); }
    // sawhorse, stakes and string mark the next plot
    const st = [[9, -90], [17, -92], [15, -100], [7, -98]].map(([x, z]) => [x, height(x, z), z]); st.forEach((p, i) => { k.log([p[0], p[1] - 0.2, p[2]], [p[0], p[1] + 0.95, p[2]], 0.07, 0.05, W3); const q = st[(i + 1) % 4]; k.rope([p[0], p[1] + 0.8, p[2]], [q[0], q[1] + 0.8, q[2]], 0.12, 0.025, 0xf0dcae); for (let f = 1; f < 5; f++) { const t = f / 5, x = lerp(p[0], q[0], t), z = lerp(p[2], q[2], t), y = lerp(p[1], q[1], t) + 0.8 - 0.48 * t * (1 - t); k.grid(3, 3, (u, v) => ({ p: [x + (u - 0.5) * 0.32 * (1 - v), y - v * 0.42, z + 0.03 * v], c: C(DYES[f % 3]) }), MAT.cloth); } });
    add('clearing', k); }
  { // river crossing: two tarred trunks carry an arched deck
    const k = new Kit(117), x0 = 52.5, x1 = 74.5, z0 = -8.7, n = 34, Y = t => lerp(height(x0, z0), height(x1, z0), t) + 0.18 + 1.75 * Math.sin(t * Math.PI) ** 0.9;
    for (const s of [-1, 1]) { k.sweep(Array.from({ length: 13 }, (_, i) => [lerp(x0, x1, i / 12), Y(i / 12) - 0.38, z0 + s * 1.15]), () => [0.27, 0.27], WD, { seg: 10 }); 
      const rail = Array.from({ length: 13 }, (_, i) => [lerp(x0 + 0.5, x1 - 0.5, i / 12), Y(lerp(0.02, 0.98, i / 12)) + 1.12, z0 + s * 1.62]); k.sweep(rail, () => [0.09, 0.1], W3, { sq: 3, seg: 9, edge: 0.6 });
      for (let i = 0; i <= 8; i++) { const t = 0.03 + i / 8 * 0.94, x = lerp(x0, x1, t), y = Y(t), e = i === 0 || i === 8; k.log([x, y - 0.55, z0 + s * 1.5], [x, y + (e ? 2.0 : 1.22), z0 + s * 1.66], e ? 0.2 : 0.11, e ? 0.16 : 0.09, e ? W3 : W2, { n: 2 }); if (e) { sheaf(k, x, y + 2.35, z0 + s * 1.66, 0.75); k.ring([x, y + 1.5, z0 + s * 1.65], 0.19, 0.05, 'y', DYES[1], 12); } if (i < 8) { const t2 = t + 0.94 / 8; k.rope([x, y + 0.75, z0 + s * 1.6], [lerp(x0, x1, t2), Y(t2) + 0.75, z0 + s * 1.6], 0.09, 0.035); } }
      for (const t of [0.3, 0.7]) { const x = lerp(x0, x1, t); k.log([x + (t - 0.5) * 1.5, -3, z0 + s * 1.7], [x, Y(t) - 0.4, z0 + s * 1.1], 0.24, 0.2, WD); } }
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = lerp(x0, x1, t); k.board([x, Y(t) - 0.02 + (k.R() - 0.5) * 0.03, z0 - 1.55 - k.R() * 0.15], [x, Y(t) - 0.02 + (k.R() - 0.5) * 0.03, z0 + 1.55 + k.R() * 0.15], 0.6, 0.13, i % 3 ? W1 : W3, { seg: 10, tint: 0.2, bow: 0.02 }); }
    for (const [x, z, r] of [[51.5, -5.9, 0.9], [51.8, -11.6, 0.8], [75.5, -5.8, 0.95], [75.8, -11.7, 0.8], [57, -4, 0.7], [70, -13.5, 0.8]]) k.stone(x, height(x, z) + 0.1, z, r); add('bridge', k); }
  { // washing shallows: flat rocks step down into the water beside a small landing
    const k = new Kit(125), R = k.R; for (let i = 0; i < 9; i++) { const x = 50.5 + i * 0.95, z = 21 + Math.sin(i * 1.7) * 0.8; if (i < 7) k.stone(x, Math.max(height(x, z), WATER - 0.15) + 0.0, z, 0.9 + R() * 0.3, { flat: 0.42, det: 11, moss: 0.25 }); }
    for (const [x, z, r] of [[66.5, 23, 1.5], [68.5, 20.5, 0.9], [59, 28, 1.1], [71.5, 12, 1.3], [63, 27, 0.7], [57.5, 5.5, 1.0], [59.3, 3.8, 0.65], [70, 5, 1.0], [74, 24, 0.9], [80, 50, 1.4], [84, 53, 0.9], [68, -34, 1.3], [66, -31, 0.8], [77, -70, 1.4]]) k.stone(x, Math.max(height(x, z), WATER - 0.5) + r * 0.12, z, r, { flat: 0.8 });
    for (let i = 0; i < 12; i++) { const x = 51 + i * 0.62; k.board([x, WATER + 0.62, 10.9 - R() * 0.12], [x, WATER + 0.62, 13.1 + R() * 0.12], 0.57, 0.12, i % 3 ? W1 : W3, { seg: 10, tint: 0.2 }); } for (const [x, z] of [[52, 11], [52, 13], [55, 11], [55, 13], [58, 11], [58, 13]]) k.log([x, -2.8, z], [x, WATER + 1.25, z], 0.17, 0.15, W2, { capCol: 0xe6bd86 });
    barrel(k, 51.6, height(51.6, 9.5), 9.5, 1.05); basket(k, 52.6, height(52.6, 9.2), 9.2, 1.2, 1); banner(k, 49.6, 18.4, 5.2, DYES[1]); add('shallows', k); }
  { // Perch Hill: a launch deck shaped like a blade of grass in the wind, and tall weathered stones
    const k = new Kit(139), x0 = -84, z0 = -60, y0 = height(x0, z0), dir = 0.25, c = Math.cos(dir), s = Math.sin(dir), p = (a, h, o) => [x0 + a * c - o * s, y0 + h, z0 + a * s + o * c];
    const Hh = t => 0.25 + 5.6 * t ** 1.9, Ww = t => 2.3 * (1 - t ** 3 * 0.86), L = 21, A = t => -4 + t * L;
    for (const q of [-1, 1]) k.sweep(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return p(A(t) + (i === 16 ? 0.5 : 0), Hh(t) + 0.18 + t * t * 0.55, q * Ww(t)); }), t => [lerp(0.2, 0.15, t), lerp(0.36, 0.22, t)], W3, { sq: 4, seg: 12, edge: 0.6 });
    k.sweep(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return p(A(t), Hh(t) - 0.35, 0); }), t => [0.3, 0.32], WD, { sq: 3, seg: 10 });
    for (let i = 0; i < 38; i++) { const t = (i + 0.5) / 38.6, a = p(A(t), Hh(t), -Ww(t)), b = p(A(t), Hh(t), Ww(t)); k.board(a, b, 0.52, 0.12, i % 3 ? W1 : i % 2 ? W3 : 0xe0a95e, { seg: 10, tint: 0.18, up: [-Math.sin(Math.atan(0.5 * t)) * c, 1, -Math.sin(Math.atan(0.5 * t)) * s] }); }
    for (const t of [0.42, 0.62, 0.82]) for (const q of [-1, 1]) { const f = p(A(t) - 0.8, 0, q * (Ww(t) + 1.0)); f[1] = height(f[0], f[2]) - 0.4; k.log(f, p(A(t), Hh(t) - 0.15, q * Ww(t) * 0.8), 0.27, 0.2, W2, { edge: 0.4 }); const e = p(A(t), Hh(t) - 0.4, 0), f2 = p(A(t), Hh(t) - 0.6, 0); }
    for (let i = 0; i < 7; i++) { const a = 1.2 + i * 0.72, x = x0 - 3 + Math.cos(a) * 9.5, z = z0 + Math.sin(a) * 9.5, h = 2.0 + (i % 3) * 0.55; k.stone(x, height(x, z) + h * 0.35, z, h * 0.72, { flat: 1.6, det: 15, sx: 0.75, sz: 0.62, moss: 0.35, col: 0x9a9a98 }); }
    for (const [a, o, d] of [[-4.5, 3.1, 0], [-4.5, -3.1, 2]]) { const q = p(a, 0, o); banner(k, q[0], q[2], 7.2, DYES[d], 1.35); } add('perch hill', k); }
  { // well, fences along the road, steps up to the hall, boundary stones
    const k = new Kit(151), R = k.R, x = 11.5, z = 21, y = height(x, z);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const a = (i + r * 0.5) / 11 * TAU; k.stone(x + Math.cos(a) * 1.15, y + 0.12 + r * 0.3, z + Math.sin(a) * 1.15, 0.37, { det: 7, moss: r === 2 ? 0.1 : 0.4, ry: -a }); }
    k.lathe([[1.05, 0.55], [0, 0.55]], 16, 0x2f6f78).p; const q = k.p.length; for (let v = q - 34 * 3; v < q; v += 3) { k.p[v] += x; k.p[v + 1] += y; k.p[v + 2] += z; }
    for (const s of [-1, 1]) k.log([x + s * 1.35, y - 0.2, z], [x + s * 1.2, y + 2.6, z], 0.14, 0.11, W3); k.log([x - 1.5, y + 1.95, z], [x + 1.6, y + 1.95, z], 0.11, 0.11, W2); for (let i = 0; i < 5; i++) k.ring([x - 0.2 + i * 0.1, y + 1.95, z], 0.13, 0.05, 'x', ROPE, 10); k.rope([x, y + 1.9, z], [x, y + 1.15, z], 0, 0.03);
    k.at(x, y + 2.5, z); shell(k, (u, v) => { const a = (v * 2 - 1); return [(u - 0.5) * 3.7, 1.1 - Math.abs(a) ** 1.25 * 1.05, a * 1.35]; }, 10, 12, 0.18, (u, v) => mixc(C(0xc9983f), C(0xf0cd74), noise(u * 20, v * 14)), () => C(0x8c6430), MAT.thatch); k.pop();
    for (const f of FENCES.slice(1)) railFence(k, f);
    // retaining stones on the step below the hall
    for (let i = 0; i < 40; i++) { const xx = -43 + i * 1.95; if (Math.abs(xx + 14) < 2.4 || Math.abs(xx - 18) < 2.2 || xx > 40) continue; const wob = 5 * (noise(xx * 0.05 + 12, -22 * 0.02) - 0.5), zz = -22 - wob; k.stone(xx, height(xx, zz) + 0.05, zz + R() * 0.8, 1.05 + R() * 0.6, { flat: 0.85, det: 12, moss: 0.55 }); if (R() < 0.6) k.stone(xx + 0.8, height(xx + 0.8, zz + 1.7) + 0.1, zz + 1.7, 0.55 + R() * 0.3, { det: 9 }); }
    for (let i = 0; i < 9; i++) { const zz = -18.6 - i * 0.85, wx = -12.4 - i * 0.2; k.board([wx - 1.7, height(wx, zz) + 0.1, zz], [wx + 1.7, height(wx, zz) + 0.1, zz], 0.8, 0.26, i % 2 ? W1 : W3, { seg: 10, edge: 0.5 }); }
    // way posts with lanterns
    for (const [px, pz] of [[-3.2, 30], [20, -9.5], [-24, 5.5], [4, 87.4], [44, -4.5], [-17.8, -24.5]]) { const h = height(px, pz); k.log([px, h - 0.3, pz], [px + 0.12, h + 2.75, pz], 0.12, 0.09, W3); k.sweep([[px + 0.1, h + 2.6, pz], [px + 0.55, h + 2.85, pz], [px + 0.85, h + 2.7, pz]], () => [0.055, 0.06], W2); lantern(k, px + 0.85, h + 2.15, pz, 1.2); k.stone(px, h, pz, 0.35, { det: 7 }); }
    // rocks scattered in the meadow
    for (let i = 0; i < 46; i++) { const a = R() * TAU, r = 45 + R() * 80, xx = Math.cos(a) * r, zz = Math.sin(a) * r, h = height(xx, zz); if (h < 0 || zz > 60) continue; if (PATHS.some(q => q.p.some(e => Math.hypot(e[0] - xx, e[1] - zz) < 3.5)) || Math.abs(xx - 39) < 19 && Math.abs(zz - 51) < 19 || Math.hypot(xx + 55, zz - 14) < 22 || Math.hypot(xx + 84, zz + 60) < 16) continue; const s = 0.5 + R() * R() * 1.7; k.stone(xx, h + s * 0.15, zz, s, { det: s > 1 ? 14 : 9 }); if (s > 0.9) k.stone(xx + s * 1.1, h, zz + s * 0.5, s * 0.5, { det: 8 }); }
    add('village props', k); }
  return chunks;
}
function cabbage(k, x, y, z, s) {
  const R = k.R, r0 = R() * TAU; k.lathe([[s * 0.55, 0], [s * 0.62, s * 0.35], [s * 0.4, s * 0.75], [0, s * 0.88]].map(p => [p[0], p[1]]), 7, 0xb7d487); let q = k.p.length; for (let v = q - 8 * 4 * 3; v < q; v += 3) { k.p[v] += x; k.p[v + 1] += y; k.p[v + 2] += z; }
  for (let i = 0; i < 6; i++) { const a = r0 + i / 6 * TAU, c = Math.cos(a), d = Math.sin(a); k.grid(3, 3, (u, v) => { const w = (u - 0.5) * s * 1.25 * Math.sin(0.5 + v * 2.2), o = s * (0.35 + v * 0.95), yy = y + s * (0.1 + 0.75 * Math.sin(v * 2.2)) - Math.abs(u - 0.5) * s * 0.2; return { p: [x + c * o - d * w, yy, z + d * o + c * w], c: mixc(C(0x4f8f45), C(0xb9d684), v * 0.7 + Math.abs(u - 0.5) * 0.5) }; }, 0); }
}
// the player-height peg: a scale marker, not a character
export function buildMarker() {
  const k = new Kit(5); k.at(0, 0, 0, 0, 1.6 / 1.8); k.lathe([[0, 0], [0.33, 0.0], [0.36, 0.08], [0.3, 0.35], [0.2, 0.8], [0.17, 1.12], [0.2, 1.2], [0.14, 1.25], [0.25, 1.38], [0.28, 1.54], [0.2, 1.72], [0, 1.8]], 24, (u, v, a, y) => y > 1.22 ? C(0xf6e3bd) : y > 1.08 ? C(0xe2603c) : mixc(C(0x9a6238), C(0xe0a95e), y), MAT.wood); return k;
}
