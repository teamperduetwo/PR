import { DataTexture, NearestFilter, RedFormat } from 'three';

/**
 * The battlefield's look: a dark engraving of the valley. Land, stone and hide stay in a few quiet
 * earth tones cut by contour lines, so that the only strong colors are the ones that matter:
 * fire, frost, lightning and the clans.
 */
export const INK = {
  soil: '#453728', turf: '#5d5636', bare: '#6f6250', line: '#2a221a',
  wheat: '#c1923f', wheatDark: '#80592a', ash: '#1e1a18', furrow: '#30241b',
  water: '#1c3b42', ripple: '#86a9a5', ice: '#a9bfc4', iceDark: '#6f8c95', frost: '#b9c6c9', frostDark: '#8b9da3',
  fire: ['#8f2a12', '#e0621c', '#ffc861'], bolt: '#eae6ff', gold: '#d8b25c', bone: '#ece5d3',
};

/** The player is always gold. The others are muted, and each also has its own mark. */
export const CLAN_STYLE = [
  { color: '#e0b04e', mark: 'M12 3l3 7 7 2-7 2-3 7-3-7-7-2 7-2z' },
  { color: '#b5452f', mark: 'M12 3l9 17H3z' },
  { color: '#6f9fb8', mark: 'M12 3l8 9-8 9-8-9z' },
  { color: '#7f9252', mark: 'M5 5h14v14H5z' },
  { color: '#95638c', mark: 'M4 6h16l-5 6 5 6H4l5-6z' },
  { color: '#c9c3b4', mark: 'M12 4a8 8 0 1 0 .01 0z' },
  { color: '#3f8a80', mark: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z' },
  { color: '#a87a4a', mark: 'M4 4h4l4 9 4-9h4l-6 16h-4z' },
];

let ramp;
/** Three flat steps of light, shared by everything on the field. */
export function lightRamp() {
  if (!ramp) {
    ramp = new DataTexture(new Uint8Array([70, 70, 165, 165, 255, 255, 255, 255]), 8, 1, RedFormat);
    ramp.minFilter = ramp.magFilter = NearestFilter;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export const NOISE = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise21(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y);
  }`;
