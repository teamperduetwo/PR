import { MeshLambertMaterial } from 'three';

/**
 * The battlefield's colors, from docs/STYLE.md: straw gold, meadow green, warm timber and pale stone.
 * Only fire, frost, lightning and the clans are stronger than the land.
 */
export const INK = {
  soil: '#a88752', turf: '#7fa23c', turfDark: '#62892f', bare: '#c2ab7d',
  wheat: '#f0cd74', wheatDark: '#c9983f', ash: '#54483d', furrow: '#7a5333',
  water: '#3f93a0', ripple: '#d3ecdf', ice: '#cfe6e8', iceDark: '#93bfcb', frost: '#eef3ef', frostDark: '#c3d6da',
  stone: '#a39f98', timber: '#9a6238',
  fire: ['#d2431c', '#f58a2a', '#ffe08a'], bolt: '#f1ecff', gold: '#f0b63a', bone: '#fff0cf',
};

/** The player is always gold. The others are dyed-cloth colors, and each also has its own mark. */
export const CLAN_STYLE = [
  { color: '#e0b04e', mark: 'M12 3l3 7 7 2-7 2-3 7-3-7-7-2 7-2z' },
  { color: '#d0492e', mark: 'M12 3l9 17H3z' },
  { color: '#4f8fb5', mark: 'M12 3l8 9-8 9-8-9z' },
  { color: '#4f8a3c', mark: 'M5 5h14v14H5z' },
  { color: '#8c4f80', mark: 'M4 6h16l-5 6 5 6H4l5-6z' },
  { color: '#f3ead6', mark: 'M12 4a8 8 0 1 0 .01 0z' },
  { color: '#2f9c98', mark: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z' },
  { color: '#7d4c2c', mark: 'M4 4h4l4 9 4-9h4l-6 16h-4z' },
];

/** Soft, matte light without shine, shared by everything on the field. */
export const matte = (options) => new MeshLambertMaterial(options);

export const NOISE = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise21(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y);
  }`;
