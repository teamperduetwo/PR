// Uniforms and GLSL used by all nature shaders: land lookup, wind, colour, foliage light.
import * as THREE from 'three';
import { rng } from './noise.js';
import { windGLSL } from './wind.js';

/** Tileable noise: R broad, G medium, B fine, A cellular. */
function makeNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const layer = (cells, seed, octaves) => {
    const out = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const n = cells << o, r = rng(seed + o), g = Float32Array.from({ length: n * n }, r);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * n, v = y / size * n, iu = Math.floor(u), iv = Math.floor(v);
        let a = u - iu, b = v - iv; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const i1 = (iu + 1) % n, j1 = (iv + 1) % n;
        out[y * size + x] += amp * ((g[iv * n + iu] * (1 - a) + g[iv * n + i1] * a) * (1 - b) + (g[j1 * n + iu] * (1 - a) + g[j1 * n + i1] * a) * b);
      }
      total += amp; amp *= 0.5;
    }
    let lo = 1e9, hi = -1e9;
    for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return out.map((v) => (v - lo) / (hi - lo));
  };
  const cell = () => {
    const n = 16, r = rng(77), pts = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([i + r(), j + r()]);
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * n, v = y / size * n, iu = Math.floor(u), iv = Math.floor(v);
      let best = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const p = pts[((iv + j + n) % n) * n + ((iu + i + n) % n)];
        const px = p[0] + (iu + i < 0 ? -n : iu + i >= n ? n : 0), py = p[1] + (iv + j < 0 ? -n : iv + j >= n ? n : 0);
        best = Math.min(best, Math.hypot(px - u, py - v));
      }
      out[y * size + x] = Math.min(1, best);
    }
    return out;
  };
  const L = [layer(4, 1, 3), layer(8, 20, 4), layer(32, 40, 3), cell()];
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = L[c][i] * 255;
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// shadowLift: metres towards the sun at which shadows are looked up, so a leaf mass does not blacken itself.
export const MAX_PUSH = 4;

export function createShared(env) {
  return {
    uTime: env.time || { value: 0 },
    uWind: { value: env.wind || new THREE.Vector2(4, 1.5) },
    uSunDir: { value: env.sunDirection },
    uSkyColor: { value: env.skyColor || new THREE.Color(0.45, 0.6, 0.8) },
    uHorizonColor: { value: env.fogColor || new THREE.Color(0.8, 0.8, 0.75) },
    uTravel: { value: env.windTravel },
    uNoise: { value: makeNoiseTexture() },
    uLand: { value: null },      // R height, G normal x, B normal z, A canopy top height
    uMaskA: { value: null },     // R path, G ploughed, B wet, A forest floor
    uMaskB: { value: null },     // R grass length, G gold, B rock, A tree shade
    uLandRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // min x, min z, 1/size, size
    uPush: { value: Array.from({ length: MAX_PUSH }, () => new THREE.Vector4(0, -999, 0, 0)) },
  };
}

export const COMMON = /* glsl */`
uniform float uTime; uniform vec2 uWind; uniform vec2 uTravel; uniform sampler2D uNoise;
uniform highp sampler2D uLand; uniform sampler2D uMaskA; uniform sampler2D uMaskB; uniform vec4 uLandRect;
 uniform vec3 uSunDir; uniform vec3 uSkyColor; uniform vec3 uHorizonColor;
vec2 landUv(vec2 p){ return (p - uLandRect.xy) * uLandRect.z; }
${windGLSL}
float gustAt(vec2 p){ return gustAt(p, uTravel); }
// The one place that decides meadow colour, for blades, ground and far hills alike.
vec3 meadowTint(vec2 p, float gold){
  float n1 = textureLod(uNoise, p * 0.0031, 0.0).r;
  float n2 = textureLod(uNoise, p * 0.017 + 0.4, 0.0).g;
  float g = smoothstep(0.40, 0.56, gold + (n1 - 0.5) * 0.30 + (n2 - 0.5) * 0.25);
  vec3 lush = mix(vec3(0.044, 0.122, 0.052), vec3(0.092, 0.180, 0.054), smoothstep(0.44, 0.54, n2 * 0.6 + n1 * 0.4));
  vec3 dry = mix(vec3(0.40, 0.205, 0.040), vec3(0.54, 0.295, 0.058), smoothstep(0.42, 0.56, n2));
  return mix(lush, dry, g);
}
`;

// Soft wrapped sunlight, plus light passing through leaves. directLight.color already holds shadows and cloud shade.
const FOLIAGE_LIGHT = /* glsl */`
#include <lights_lambert_pars_fragment>
float gThrough = 0.0; float gWrap = 0.35; float gSteps = 0.0; vec3 gThroughTint = vec3(1.0);
void RE_Direct_Foliage(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight){
  float nl = dot(geometryNormal, directLight.direction);
  // Light lands in two clear tones, so every mass reads as a drawn shape.
  float soft = saturate((nl + gWrap) / (1.0 + gWrap));
  float front = mix(soft, 0.52 * smoothstep(0.20, 0.30, soft) + 0.48 * smoothstep(0.60, 0.72, soft), gSteps);
  float vl = saturate(dot(geometryViewDir, -directLight.direction));
  float back = gThrough * (0.25 + 1.6 * vl * vl * vl) * (0.55 + 0.45 * saturate(-nl));
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(material.diffuseColor) * (front + back * gThroughTint);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Foliage
`;

const alphaFn = /* glsl */`
// Keep thin leaves from vanishing in small mips.
float leafAlpha(sampler2D m, vec2 uv, vec2 texSize){
  vec2 dx = dFdx(uv * texSize), dy = dFdy(uv * texSize);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  return texture2D(m, uv).a * (1.0 + lod * 0.28);
}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

/**
 * Turns a three.js material into a nature material while keeping its fog, shadows and tone mapping.
 * `vertex` must write `wPos` and `wNrm` in world space. `color` edits `diffuseColor`.
 */
export function patch(material, shared, { vertexPars = '', vertex, pars = '', color = '', normal = '', uniforms = {}, key, foliage = true, depth = false, shadowLift = 0 }) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON}\nvarying vec3 vWPos;\n${vertexPars}`)
      .replace(depth ? '#include <uv_vertex>' : '#include <beginnormal_vertex>', `${depth ? '#include <uv_vertex>\n' : ''}vec3 wPos = vec3(0.0); vec3 wNrm = vec3(0.0, 1.0, 0.0);\n${vertex}\nvWPos = wPos;\n${depth ? '' : 'vec3 objectNormal = wNrm;'}`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = mat3(viewMatrix) * wNrm;')
      .replace('#include <begin_vertex>', 'vec3 transformed = wPos;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(wPos, 1.0);\ngl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', `vec4 worldPosition = vec4(wPos${shadowLift ? ` + uSunDir * ${shadowLift.toFixed(2)}` : ''}, 1.0);`);
    if (depth) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\n${alphaFn}\n${pars}`)
        .replace('#include <map_fragment>', color);
      return;
    }
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\nvarying vec3 vWPos;\n${alphaFn}\n${pars}`)
      .replace('#include <map_fragment>', color)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', normal);
    if (foliage) s.fragmentShader = s.fragmentShader.replace('#include <lights_lambert_pars_fragment>', FOLIAGE_LIGHT);
  };
  material.customProgramCacheKey = () => `nature-${key}`;
  return material;
}
