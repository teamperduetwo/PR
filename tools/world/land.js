// Turns the village's own layout (world.js of the village piece) into the plain land description of the World team.
import { clamp, lerp, smooth, noise2 } from '../../src/craft/world/noise.js';

const KIND = ['oak', 'spruce', 'birch', 'hazel'];
export function landFromVillage(v) {
  const { near, far } = v.trees(), S = v.HALF * 2, cells = 128, wood = new Float32Array(cells * cells);
  for (const t of near) if (t.k !== 3) {
    const cx = (t.x + v.HALF) / S * cells, cz = (t.z + v.HALF) / S * cells;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = Math.floor(cx) + i, b = Math.floor(cz) + j; if (a < 0 || b < 0 || a >= cells || b >= cells) continue; wood[b * cells + a] += Math.max(0, 1 - Math.hypot(a + 0.5 - cx, b + 0.5 - cz) / 2.9) * 0.42; }
  }
  const woodAt = (x, z) => { const u = clamp((x + v.HALF) / S * cells - 0.5, 0, cells - 1.01), w = clamp((z + v.HALF) / S * cells - 0.5, 0, cells - 1.01), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, q = (m, n) => wood[n * cells + m]; return lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); };
  const species = (t) => {
    const n = noise2(t.x * 0.045 + 5, t.z * 0.045);
    if (t.k === 1) return n > 0.62 ? 'pine' : 'spruce';
    if (t.k === 0 && t.deep && n > 0.55) return 'birch';
    if (t.k === 0 && n < 0.24) return 'rowan';
    if (t.k === 3 && n > 0.6) return 'juniper';
    return KIND[t.k];
  };
  return {
    size: S, center: [0, 0], resolution: 512, heightAt: v.height, farHeightAt: v.height,
    plants: [...near, ...far].map((t) => ({ species: species(t), x: t.x, z: t.z, y: t.y, scale: t.s * (t.k === 0 ? 0.86 : t.k === 3 ? 0.8 : 0.95), turn: t.r, hue: t.t })),
    furrow: v.FIELD.r,
    rivers: [{ points: v.RIVER, width: 34, level: v.WATER }],
    maskAt(x, z, out) {
      const h = v.height(x, z), m = v.masks(x, z, h), [fx, fz] = v.toField(x, z);
      const field = smooth(0.4, -0.6, Math.max(Math.abs(fx) - v.FIELD.hx, Math.abs(fz) - v.FIELD.hz));
      out.path = Math.max(smooth(0.35, -0.75, m.pd), m.dirt * 0.95); out.plough = field; out.wet = smooth(-0.35, -1.15, h);
      out.forest = smooth(0.35, 0.85, woodAt(x, z)); out.grass = clamp(m.g / 1.18) * (1 - field); out.gold = Math.max(m.gold * 0.95, 0.12);
    },
  };
}
