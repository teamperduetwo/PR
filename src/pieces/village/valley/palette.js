// Shared light and colour. The baker and the shaders both read these, so they always agree.
export const SUN_DIR = (() => { const v = [-0.8, 0.44, -0.4], l = Math.hypot(...v); return v.map(a => a / l); })();
export const SUN = [3.5, 2.72, 1.72];
export const SKY_TOP = [0.36, 0.56, 0.86];
export const SKY_LOW = [0.95, 0.86, 0.66];
export const srgb = hex => [16, 8, 0].map(s => { const c = ((hex >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
// what a ray that escapes into the sky brings back
export function skyLight(x, y, z) {
  const t = Math.max(0, y) ** 0.6, s = Math.max(0, x * SUN_DIR[0] + y * SUN_DIR[1] + z * SUN_DIR[2]) ** 5 * 0.7;
  return [0, 1, 2].map(i => (SKY_LOW[i] + (SKY_TOP[i] - SKY_LOW[i]) * t) * 0.78 + s * [1, 0.78, 0.45][i]);
}
export const GI_SCALE = 1.5;
