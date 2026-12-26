// The shared wind field. One formula in GLSL and in JS, so a gust that crosses the
// grass reaches the cape, the hair and the wings at the same moment.
//
// wind    metres a second, x and z (ctx.env.wind)
// travel  how far the air has moved so far, in metres: the sum of wind * dt.
//         It is not wind * time, because that would make the whole field jump
//         sideways whenever the wind changes strength or direction.
//
// The noise uses whole-number hashing, so the GPU and the CPU agree.

export const WIND = {
  scaleA: 1 / 22, // broad gusts, one every 22 m or so
  scaleB: 1 / 7, // smaller cat's paws inside them
  speedB: 1.3,
  scaleC: 1 / 3.1, // sideways flutter
  speedC: 0.8,
  low: 0.25,
  high: 0.8,
  calm: 0.45, // share of the wind that blows between gusts
  gust: 1.1, // share added at the peak of a gust
  flutter: 0.35,
};

const f = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export const windGLSL = /* glsl */ `
#ifndef WIND_FIELD
#define WIND_FIELD
float windHash(ivec2 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  return float(h & 65535u) / 65535.0;
}
float windNoise(vec2 p) {
  vec2 c = floor(p);
  vec2 u = p - c;
  u = u * u * (3.0 - 2.0 * u);
  ivec2 i = ivec2(c);
  return mix(mix(windHash(i), windHash(i + ivec2(1, 0)), u.x),
             mix(windHash(i + ivec2(0, 1)), windHash(i + ivec2(1, 1)), u.x), u.y);
}
// The gust alone, 0 to 1. Two noise lookups, cheap enough for every pixel.
float gustAt(vec2 xz, vec2 travel) {
  float a = windNoise((xz - travel) * ${f(WIND.scaleA)});
  float b = windNoise((xz - travel * ${f(WIND.speedB)}) * ${f(WIND.scaleB)} + 37.0);
  return smoothstep(${f(WIND.low)}, ${f(WIND.high)}, 0.7 * a + 0.3 * b);
}
// xy: the wind here, x and z in metres a second. z: the gust. Three lookups.
vec3 windAt(vec2 xz, vec2 wind, vec2 travel) {
  float gust = gustAt(xz, travel);
  float side = windNoise((xz - travel * ${f(WIND.speedC)}) * ${f(WIND.scaleC)} + 91.0) - 0.5;
  vec2 here = wind * (${f(WIND.calm)} + ${f(WIND.gust)} * gust);
  return vec3(here + vec2(-here.y, here.x) * side * ${f(WIND.flutter)}, gust);
}
#endif
`;

function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 65535) / 65535;
}

export function windNoise(x, y) {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let u = x - cx;
  let v = y - cy;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash(cx, cy);
  const b = hash(cx + 1, cy);
  const c = hash(cx, cy + 1);
  const d = hash(cx + 1, cy + 1);
  const low = a + (b - a) * u;
  return low + (c + (d - c) * u - low) * v;
}

// Writes the wind at (x, z) into out: x, y (which is z in the world) and z (gust 0 to 1).
export function windAt(x, z, wind, travel, out) {
  const W = WIND;
  const a = windNoise((x - travel.x) * W.scaleA, (z - travel.y) * W.scaleA);
  const b = windNoise(
    (x - travel.x * W.speedB) * W.scaleB + 37,
    (z - travel.y * W.speedB) * W.scaleB + 37,
  );
  let g = (0.7 * a + 0.3 * b - W.low) / (W.high - W.low);
  g = g < 0 ? 0 : g > 1 ? 1 : g;
  g = g * g * (3 - 2 * g);
  const side =
    windNoise(
      (x - travel.x * W.speedC) * W.scaleC + 91,
      (z - travel.y * W.speedC) * W.scaleC + 91,
    ) - 0.5;
  const k = W.calm + W.gust * g;
  const hx = wind.x * k;
  const hz = wind.y * k;
  out.x = hx - hz * side * W.flutter;
  out.y = hz + hx * side * W.flutter;
  out.z = g;
  return out;
}

// Call once a frame, in one place only. Everyone else reads travel.
export function advanceWind(travel, wind, dt) {
  travel.x += wind.x * dt;
  travel.y += wind.y * dt;
}
