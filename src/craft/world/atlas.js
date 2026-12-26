// Paints the leaf and flower pictures at load time, so foliage costs nothing to download.
import * as THREE from 'three';
import { rng } from './noise.js';

const TAU = Math.PI * 2;
export const LEAF_CELLS = { oak: 0, birch: 1, spruce: 2, pine: 3, hazel: 4, rowan: 5, fern: 6, juniper: 7 };
export const BLOOM_CELLS = { daisy: 0, cornflower: 1, buttercup: 2, yarrow: 3, campion: 4, clover: 5, reed: 6, dock: 7 };

const shade = (v, warm = 0) => `rgb(${Math.round(Math.min(255, 255 * v * (1 + warm)))},${Math.round(Math.min(255, 255 * v))},${Math.round(Math.min(255, 255 * v * (0.86 - warm)))})`;

/** One leaf from (0,0) along +x, lit half and shaded half with a pale midrib. */
function leaf(c, len, wid, kind, v, warm) {
  const outline = (side) => {
    c.beginPath(); c.moveTo(0, 0);
    if (kind === 'lobed') {
      const lobes = 4;
      for (let i = 0; i < lobes; i++) {
        const a = (i + 0.15) / lobes, b = (i + 1) / lobes, w = wid * Math.sin(Math.PI * Math.min(0.95, (i + 0.9) / (lobes + 0.5))) * side;
        c.quadraticCurveTo(len * (a + 0.02), w * 1.25, len * (a + b) / 2, w); c.quadraticCurveTo(len * b, w * 0.95, len * b, w * 0.55);
      }
      c.lineTo(len, 0);
    } else if (kind === 'round') c.bezierCurveTo(len * 0.1, wid * 1.25 * side, len * 0.85, wid * 1.25 * side, len, 0);
    else c.bezierCurveTo(len * 0.15, wid * 1.3 * side, len * 0.55, wid * 0.8 * side, len, 0);
    c.closePath();
  };
  outline(-1); c.fillStyle = shade(v * 1.03, warm + 0.01); c.fill();
  outline(1); c.fillStyle = shade(v * 0.90, warm - 0.01); c.fill();
  c.strokeStyle = shade(v * 1.03, warm); c.lineWidth = Math.max(1, len * 0.025);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.9, 0); c.stroke();
}

function clump(c, S, r, { count, len, wid, kind, spread = 0.40, berries = 0 }) {
  const leaves = [];
  for (let i = 0; i < count; i++) {
    const f = Math.sqrt((i + 0.5) / count), a = i * 2.39996 + r() * 0.7;
    leaves.push({ f, a, x: Math.cos(a) * f * S * spread * (0.62 + r() * 0.24), y: Math.sin(a) * f * S * spread * (0.62 + r() * 0.24), turn: a + (r() - 0.5) * 3.2, l: S * len * (0.75 + r() * 0.45), v: 0.90 - f * 0.10 + (r() > 0.6 ? 0.08 : -0.03), w: 0 });
  }
  leaves.sort((p, q) => q.f - p.f);
  for (const n of leaves) {
    c.save(); c.translate(n.x, n.y); c.rotate(n.turn); c.translate(-n.l * 0.35, 0);
    leaf(c, n.l, n.l * wid * 0.5, kind, n.v, n.w); c.restore();
  }
  for (let b = 0; b < berries; b++) {
    const a = r() * TAU, d = r() * S * 0.24, x = Math.cos(a) * d, y = Math.sin(a) * d;
    for (let i = 0; i < 9; i++) {
      const bx = x + (r() - 0.5) * S * 0.09, by = y + (r() - 0.5) * S * 0.08;
      c.fillStyle = i < 3 ? '#8f2412' : '#e2431f'; c.beginPath(); c.arc(bx, by, S * 0.0145, 0, TAU); c.fill();
      c.fillStyle = '#ffb48a'; c.beginPath(); c.arc(bx - 2, by - 2, S * 0.004, 0, TAU); c.fill();
    }
  }
}

function needles(c, x, y, a, len, r, v, width) {
  const n = Math.round(len / (width * 1.15));
  for (let i = 0; i < n; i++) {
    const t = i / n, px = x + Math.cos(a) * len * t, py = y + Math.sin(a) * len * t;
    for (const s of [-1, 1]) {
      const na = a + s * (0.75 - t * 0.35) + (r() - 0.5) * 0.3, nl = width * 7 * (1 - t * 0.45) * (0.8 + r() * 0.4);
      c.strokeStyle = shade(v * (0.74 + 0.3 * t + (r() - 0.5) * 0.24), (r() - 0.5) * 0.08); c.lineWidth = width;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); c.stroke();
    }
  }
}

/** A spruce branch seen from above: x runs from trunk to tip. */
function bough(c, S, r) {
  c.lineCap = 'round';
  const L = S * 0.94, x0 = -S * 0.47;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 17; i++) {
    const t = 0.03 + i / 17 * 0.93, s = (i + pass) % 2 ? 1 : -1;
    const len = S * 0.44 * Math.pow(1 - t, 0.62) * (0.8 + r() * 0.35) * Math.min(1, 0.6 + t * 3);
    needles(c, x0 + L * t, 0, s * (1.02 - t * 0.35 + (r() - 0.5) * 0.2), len, r, 0.62 + pass * 0.26, S * 0.0085);
  }
  needles(c, x0, 0, 0, L, r, 0.95, S * 0.0085);
}
function tuft(c, S, r, n, len, w) {
  c.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const f = Math.sqrt(1 - k / n), a = k * 2.39996, cx = Math.cos(a) * f * S * 0.25, cy = Math.sin(a) * f * S * 0.25;
    for (let i = 0; i < 34; i++) {
      const b = i / 34 * TAU + r() * 0.2, l = S * len * (0.7 + r() * 0.5);
      c.strokeStyle = shade((0.95 - f * 0.36) * (0.78 + r() * 0.3), (r() - 0.5) * 0.1); c.lineWidth = S * w;
      c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(cx + Math.cos(b) * l * 0.5, cy + Math.sin(b) * l * 0.5, cx + Math.cos(b + 0.12) * l, cy + Math.sin(b + 0.12) * l); c.stroke();
    }
  }
}
function frond(c, S, r) {
  const L = S * 0.94, x0 = -S * 0.47, n = 24;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const t = 0.1 + i / n * 0.88, len = S * 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)), 0.8);
    c.save(); c.translate(x0 + L * t, 0); c.rotate(s * (1.2 - t * 0.35));
    const m = 9;
    for (let j = 0; j < m; j++) for (const q of [-1, 1]) {
      c.save(); c.translate(len * j / m, 0); c.rotate(q * 1.0); leaf(c, S * 0.040 * (1.1 - j / m * 0.8) * (len / (S * 0.34)) + 3, S * 0.014, 'round', 0.72 + t * 0.2 + (r() - 0.5) * 0.1, 0); c.restore();
    }
    c.strokeStyle = shade(0.85); c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(len, 0); c.stroke(); c.restore();
  }
  c.strokeStyle = shade(0.6, 0.1); c.lineWidth = S * 0.012; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + L, 0); c.stroke();
}

function petals(c, n, len, wid, colour, edge, r, start = 0) {
  for (let i = 0; i < n; i++) {
    c.save(); c.rotate(start + i / n * TAU + (r() - 0.5) * 0.1);
    const g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, edge); g.addColorStop(0.45, colour); g.addColorStop(1, colour);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(len * 0.4, -wid, len, -wid, len, 0); c.bezierCurveTo(len, wid, len * 0.4, wid, 0, 0); c.fill(); c.restore();
  }
}
const disc = (c, x, y, rad, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); };

const blooms = [
  (c, S, r) => { petals(c, 7, S * 0.45, S * 0.15, '#f6ecd2', '#e6d6ae', r); disc(c, 0, 0, S * 0.13, '#d99a16'); disc(c, -S * 0.02, -S * 0.02, S * 0.09, '#f4c733'); },
  (c, S, r) => { petals(c, 11, S * 0.45, S * 0.10, '#4668d8', '#2a3a9a', r); petals(c, 9, S * 0.24, S * 0.05, '#6d55c8', '#3a2a86', r, 0.3); disc(c, 0, 0, S * 0.06, '#33246e'); },
  (c, S, r) => { petals(c, 5, S * 0.44, S * 0.24, '#ffd21f', '#e09a08', r); disc(c, 0, 0, S * 0.11, '#c98a0a'); disc(c, 0, 0, S * 0.06, '#f6d656'); },
  // Yarrow: seven separate small heads on a flat umbel, so the outline is a cluster and not a ball.
  (c, S, r) => { for (let i = 0; i < 7; i++) { const a = i * TAU / 6 + 0.3, d = i === 6 ? 0 : S * (0.29 + 0.04 * (i % 2)); c.save(); c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.8); petals(c, 5, S * 0.125, S * 0.055, '#f6ecd2', '#dcc896', r, a); disc(c, 0, 0, S * 0.035, '#d99a16'); c.restore(); } },
  (c, S, r) => { petals(c, 5, S * 0.44, S * 0.19, '#c8552a', '#8c3218', r); disc(c, 0, 0, S * 0.07, '#f0c878'); },
  (c, S, r) => { for (let i = 0; i < 46; i++) { const f = Math.sqrt(1 - i / 46), a = i * 2.4; c.save(); c.rotate(a); c.translate(f * S * 0.2, 0); petals(c, 1, S * 0.2, S * 0.035, i % 2 ? '#d687b6' : '#efb6d4', '#a34f86', r); c.restore(); } },
  (c, S) => { c.fillStyle = '#5b3517'; c.beginPath(); c.roundRect(-S * 0.075, -S * 0.36, S * 0.15, S * 0.66, S * 0.07); c.fill(); c.fillStyle = '#87542a'; c.beginPath(); c.roundRect(-S * 0.055, -S * 0.33, S * 0.05, S * 0.58, S * 0.03); c.fill(); c.fillStyle = '#a99a5a'; c.fillRect(-S * 0.012, -S * 0.49, S * 0.024, S * 0.15); c.fillRect(-S * 0.016, S * 0.28, S * 0.032, S * 0.22); },
  (c, S, r) => { for (let i = 0; i < 80; i++) { const t = r(), w = 0.16 * Math.sin(Math.PI * (0.1 + t * 0.85)); disc(c, (r() - 0.5) * 2 * w * S, S * (0.45 - t * 0.9), S * 0.028, r() > 0.5 ? '#8a3a1c' : '#b5562a'); } },
];

function build(cols, rows, S, draw) {
  const canvas = document.createElement('canvas'); canvas.width = cols * S; canvas.height = rows * S;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  draw((i, paint) => {
    const x = (i % cols) * S, y = Math.floor(i / cols) * S;
    c.save(); c.beginPath(); c.rect(x + 3, y + 3, S - 6, S - 6); c.clip(); c.translate(x + S / 2, y + S / 2); paint(c, S, rng(i * 31 + 7)); c.restore();
  });
  const img = c.getImageData(0, 0, canvas.width, canvas.height), d = img.data, W = canvas.width;
  // Give empty texels the average colour of their cell, so that small mips show no dark rims.
  for (let cell = 0; cell < cols * rows; cell++) {
    const x0 = (cell % cols) * S, y0 = Math.floor(cell / cols) * S, s = [0, 0, 0, 0];
    for (let y = y0; y < y0 + S; y += 2) for (let x = x0; x < x0 + S; x += 2) { const k = (y * W + x) * 4, a = d[k + 3]; s[0] += d[k] * a; s[1] += d[k + 1] * a; s[2] += d[k + 2] * a; s[3] += a; }
    if (!s[3]) continue;
    for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const k = (y * W + x) * 4; if (d[k + 3] < 8) for (let q = 0; q < 3; q++) d[k + q] = s[q] / s[3]; }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, canvas.height, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function createAtlases() {
  const leaves = build(4, 2, 512, (put) => {
    put(0, (c, S, r) => clump(c, S, r, { count: 44, len: 0.25, wid: 0.66, kind: 'round', spread: 0.44 }));
    put(1, (c, S, r) => clump(c, S, r, { count: 40, len: 0.17, wid: 0.80, kind: 'round', spread: 0.52 }));
    put(2, bough);
    put(3, (c, S, r) => tuft(c, S, r, 9, 0.21, 0.0075));
    put(4, (c, S, r) => clump(c, S, r, { count: 40, len: 0.24, wid: 0.80, kind: 'round', spread: 0.46 }));
    put(5, (c, S, r) => clump(c, S, r, { count: 60, len: 0.20, wid: 0.44, kind: 'point', spread: 0.48, berries: 3 }));
    put(6, frond);
    put(7, (c, S, r) => tuft(c, S, r, 16, 0.14, 0.009));
  });
  const flowers = build(4, 2, 128, (put) => blooms.forEach((b, i) => put(i, b)));
  return { leaves, flowers };
}
