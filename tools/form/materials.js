// How each material is cut and worn. `depth` is baked relief in metres (negative is in),
// `paint` is a flat starter colour that the Surface team replaces.
// G = grain space [across, along, across, axis x, y, z]; e = how much this point is an end cut.
import { noise, cells, smooth, clamp, lerp } from './sdf.js';
const ridge = (v) => 1 - Math.abs(v);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function wood({ base, dark, light, end, rough = 0.78, relief = 1, scale = 1 }) {
  const C = [base, dark, light, end].map(hex);
  const lines = (G, s) => { const k = 1 / scale; return noise(G[0] * 42 * k + s, G[1] * 2.6 * k, G[2] * 42 * k - s) * 0.62 + noise(G[0] * 95 * k, G[1] * 5 * k + s, G[2] * 95 * k) * 0.38; };
  const crack = (G, s) => { const k = 1 / scale; return smooth(0.94, 1, ridge(noise(G[0] * 17 * k + s * 2, G[1] * 0.9 * k - s, G[2] * 17 * k))) * smooth(0.05, 0.45, noise(G[0] * 7 * k, G[1] * 1.9 * k + s * 3, G[2] * 7 * k)); };
  const rings = (G, s) => { const k = 1 / scale, r = Math.hypot(G[0], G[2]) * (1 + 0.1 * noise(G[0] * 9 * k + s, s, G[2] * 9 * k)); return Math.sin(r * 330 * k + noise(G[0] * 14 * k, 3, G[2] * 14 * k) * 1.6); };
  return {
    rough, metal: 0,
    depth: (G, e, s) => relief * scale * lerp(-0.0022 * smooth(-0.1, 0.75, lines(G, s)) - 0.007 * crack(G, s), 0.0012 * rings(G, s) - 0.004 * crack(G, s), e),
    paint: (G, e, s) => { const l = lines(G, s); let c = mix(C[0], C[1], 0.75 * smooth(0.0, 0.75, l)); c = mix(c, C[2], 0.45 * smooth(0.15, 0.8, -l)); c = mix(c, C[1], 0.8 * crack(G, s)); const r = mix(C[3], C[0], 0.5 * smooth(-0.1, 1, rings(G, s))); return mix(c, r, e); },
  };
}
export const MATERIALS = {
  oak: wood({ base: '#9a6a41', dark: '#5f3a22', light: '#c08e58', end: '#d2a26a' }),
  pine: wood({ base: '#bd8a52', dark: '#80552f', light: '#dcb078', end: '#e6be84' }),
  weathered: wood({ base: '#8b7560', dark: '#54443a', light: '#b3a088', end: '#b89a74' }),
  bark: {
    rough: 0.92, metal: 0,
    depth: (G, e, s) => -0.012 * (1 - smooth(0.02, 0.3, plates(G, s))) + 0.002 * noise(G[0] * 60, G[1] * 22, G[2] * 60),
    paint: (G, e, s) => mix(mix(hex('#4a3427'), hex('#7d5c44'), smooth(0.02, 0.4, plates(G, s))), hex('#96795a'), 0.35 * smooth(0.1, 0.8, noise(G[0] * 14, G[1] * 6, G[2] * 14 + s))),
  },
  withy: { // peeled willow and hazel bindings
    rough: 0.7, metal: 0,
    depth: (G, e, s) => -0.0009 * smooth(0, 0.7, noise(G[0] * 130, G[1] * 7 + s, G[2] * 130)),
    paint: (G, e, s) => mix(hex('#a8743e'), hex('#d8ac68'), smooth(-0.6, 0.7, noise(G[0] * 90 + s * 3, G[1] * 5 + s, G[2] * 90))),
  },
  rope: {
    rough: 0.9, metal: 0,
    depth: (G, e, s, r = 0.012) => { const a = Math.atan2(G[2], G[0]) * 3 + (G[1] / r) * 1.9; return r * 0.3 * (Math.abs(Math.sin(a / 2)) - 1) + 0.0004 * Math.sin(a * 3 + (G[1] / r) * 9); },
    paint: (G, e, s, r = 0.012) => { const a = Math.atan2(G[2], G[0]) * 3 + (G[1] / r) * 1.9; return mix(hex('#8a6a3c'), hex('#dcbf86'), smooth(0.05, 0.8, Math.abs(Math.sin(a / 2)))); },
  },
  iron: {
    rough: 0.48, metal: 0.35,
    depth: (G, e, s) => { const c = cells(G[0] * 38 + s, G[1] * 38, G[2] * 38); return 0.0016 * (Math.min(c[0], 0.75) ** 2 - 0.5); },
    paint: (G, e, s) => mix(hex('#6d747e'), hex('#8c5f45'), 0.4 * smooth(0.2, 0.75, noise(G[0] * 17 + s, G[1] * 17, G[2] * 17))),
  },
  stone: {
    rough: 0.88, metal: 0,
    depth: (G, e, s) => 0.004 * noise(G[0] * 13 + s, G[1] * 13, G[2] * 13) - 0.0022 * smooth(0.3, 0.7, noise(G[0] * 46, G[1] * 46 + s, G[2] * 46)),
    paint: (G, e, s) => mix(mix(hex('#7f8488'), hex('#a9a69c'), smooth(-0.6, 0.6, noise(G[0] * 3 + s, G[1] * 3, G[2] * 3))), hex('#62666e'), 0.5 * smooth(0.1, 0.8, noise(G[0] * 11, G[1] * 11 + s, G[2] * 11))),
  },
  moss: {
    rough: 0.98, metal: 0,
    depth: (G, e, s) => { const c = cells(G[0] * 52, G[1] * 52, G[2] * 52 + s); return 0.007 * (0.6 - c[0]) + 0.006 * noise(G[0] * 17, G[1] * 17, G[2] * 17); },
    paint: (G, e, s) => { const c = cells(G[0] * 52, G[1] * 52, G[2] * 52 + s); return mix(mix(hex('#8f9c3c'), hex('#5f7a30'), smooth(-0.5, 0.5, noise(G[0] * 9 + s, G[1] * 9, G[2] * 9))), hex('#48622a'), 0.6 * smooth(0.3, 0.85, c[0])); },
  },
  linen: {
    rough: 0.95, metal: 0,
    depth: (G, e, s) => 0.0006 * (Math.sin(G[0] * 620) * Math.sin(G[1] * 620) ) + 0.0012 * noise(G[0] * 45, G[1] * 45, G[2] * 45),
    paint: (G, e, s) => mix(hex('#c9ab7a'), hex('#e6d1a4'), smooth(-0.6, 0.6, noise(G[0] * 9 + s, G[1] * 9, G[2] * 9))),
  },
  straw: {
    rough: 0.85, metal: 0,
    depth: (G, e, s) => 0.006 * straws(G, s),
    paint: (G, e, s) => mix(hex('#b9832f'), hex('#f2cf74'), smooth(-0.75, 0.6, straws(G, s))),
  },
};
/** Straw laid round and across, in two crossing layers. */
function straws(G, s) { const r = Math.hypot(G[0], G[2]), a = Math.atan2(G[2], G[0]) * 1.5, f = (q, l) => 1 - 2 * Math.abs(noise(q * 55 + s, G[1] * 55, l * 3.2)), A = f(r + 0.06 * Math.sin(a * 3), a), B = f(r - 0.12 * Math.sin(a * 2 + 1), a + 9) - 0.15; return Math.max(A, B) - 0.4; }
function plates(G, s) { const a = Math.atan2(G[2], G[0]), R = Math.hypot(G[0], G[2]), c = cells(Math.cos(a) * R * 17 + s, G[1] * 5.5, Math.sin(a) * R * 17); return c[1] - c[0]; }
/** A plain painted material, for one-off things. */
export const flat = (a, b, { rough = 0.7, metal = 0, scale = 8, depth = 0 } = {}) => ({ rough, metal, depth: depth ? (G, e, s) => depth * noise(G[0] * scale * 5 + s, G[1] * scale * 5, G[2] * scale * 5) : () => 0, paint: (G, e, s) => mix(hex(a), hex(b), smooth(-0.6, 0.6, noise(G[0] * scale + s, G[1] * scale, G[2] * scale))) });
export { mix, hex };
