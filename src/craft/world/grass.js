// Wind-blown grass: curved blades near the camera, wider and fewer with distance.
import * as THREE from 'three';
import { patch, MAX_PUSH } from './shared.js';
import { TileScatter, KEEP_GLSL, PLACE } from './scatter.js';

/** `rows` are the heights, 0 to 1, at which the blade can bend and change width. */
function blade(rows) {
  const p = [], idx = [], segments = rows.length;
  for (const t of rows) { p.push(-1, t, 0, 1, t, 0); }
  p.push(0, 1, 0);
  for (let i = 0; i < segments - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const a = (segments - 1) * 2; idx.push(a, a + 1, a + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
  return g;
}

function grassMaterial(shared, uniforms) {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  return patch(mat, shared, {
    key: 'grass', uniforms,
    vertexPars: `attribute vec4 aInst; uniform float uShare; uniform vec4 uPush[${MAX_PUSH}]; varying vec4 vG; varying vec3 vTint; varying vec2 vEar;\n${KEEP_GLSL}`,
    vertex: /* glsl */`
      ${PLACE}
      float t = position.y;
      // Tufts: neighbours share height and lean, which reads as clumps and not as noise.
      vec4 tuft = textureLod(uNoise, gp * 0.083, 0.0), broad = textureLod(uNoise, gp * 0.011, 0.0);
      float bare = max(max(mA.r * 1.5, mA.g * 1.6), max(mA.b * 1.25, mB.b * 1.3));
      float cover = smoothstep(0.03, 0.22, mB.r - bare * 0.75 + (tuft.g - 0.5) * 0.22);
      float hgt = mix(0.17, 0.98, mB.r * mB.r) * (0.52 + 0.66 * tuft.g) * (0.50 + 0.78 * sqrt(rnd)) * (0.8 + 0.4 * broad.g);
      hgt *= cover * alive * (1.0 - 0.45 * mA.a) * mix(0.75, 1.0, mB.a);
      float gold = clamp(mB.g, 0.0, 1.0);
      float ang = rnd * 6.2831 + tuft.r * 5.0;
      vec2 face = vec2(cos(ang), sin(ang));
      // Turn flat-on a little so that blades never vanish edge-on.
      vec2 toCam = normalize(cameraPosition.xz - gp + 1e-3);
      vec2 side = normalize(mix(vec2(-face.y, face.x), vec2(-toCam.y, toCam.x), 0.45 + 0.4 * smoothstep(15.0, 60.0, dist)));
      float g = gustAt(gp);
      vec2 wdir = normalize(uWind + 1e-4); float force = clamp(length(uWind) / 6.0, 0.0, 2.0);
      float flick = sin(uTime * (3.2 + rnd * 2.4) + rnd * 40.0 + dot(gp, wdir) * 0.9);
      vec2 lean = face * (0.20 + 0.30 * fract(rnd * 7.3)) + wdir * force * (0.16 + 0.62 * g + 0.07 * flick * (0.4 + g));
      float crush = 0.0;
      for (int i = 0; i < ${MAX_PUSH}; i++) {
        vec2 d = gp - uPush[i].xz; float r = uPush[i].w; if (r <= 0.0) continue;
        float k = smoothstep(r, r * 0.3, length(d)) * smoothstep(r + 1.5, 0.3, abs(uPush[i].y - L.r));
        lean += normalize(d + 1e-3) * k * 1.4; crush = max(crush, k);
      }
      hgt *= 1.0 - 0.45 * crush;
      float bend = length(lean); vec2 bd = lean / max(bend, 1e-3); bend = min(bend, 1.35);
      vec3 stalk = vec3(bd.x * sin(bend * t) , cos(bend * t * 0.9), bd.y * sin(bend * t)) * t * hgt;
      float grown = min(1.0 / pow(max(keep * uShare, 0.008), 0.62), mix(1.5, 30.0, smoothstep(6.0, 26.0, dist)));
      float wid = (0.0092 + 0.0070 * fract(rnd * 31.0)) * (1.0 + 0.62 * gold * mB.r) * grown * (0.65 + 0.35 * mB.r);
      // Tall dry grass carries a feathery seed head.
      float seedy = step(0.30, fract(rnd * 5.7)) * smoothstep(0.35, 0.7, gold) * smoothstep(0.45, 0.8, mB.r);
      float prof = mix(1.0 - t * t * 0.75, 0.30 + 0.72 * smoothstep(0.68, 0.72, t) * (1.0 - 0.5 * smoothstep(0.80, 1.0, t)), seedy);
      wPos = vec3(gp.x, L.r - 0.02, gp.y) + stalk; wPos.xz += side * position.x * wid * prof * step(0.004, hgt);
      vec3 bN = normalize(vec3(-bd.x * 0.6, 1.0, -bd.y * 0.6) + vec3(side.x, 0.0, side.y) * position.x * 0.45);
      wNrm = normalize(mix(gN, bN, 0.28 - 0.18 * smoothstep(20.0, 90.0, dist)));
      vTint = meadowTint(gp, gold) * (fract(rnd * 11.0) > 0.62 ? 1.16 : 0.94) * mix(vec3(1.0), vec3(1.22, 1.13, 0.98), seedy * smoothstep(0.55, 0.8, t));
      vG = vec4(t, g, mB.a, mB.r); vEar = vec2(position.x, seedy);`,
    pars: 'varying vec4 vG; varying vec3 vTint; varying vec2 vEar;',
    color: /* glsl */`
      float t = vG.x;
      float tall = smoothstep(0.35, 0.75, vG.w);
      float root = mix(mix(0.80, 0.36, tall), 1.0, smoothstep(0.0, mix(0.6, 0.85, tall), t));
      root = mix(root, 0.86, smoothstep(45.0, 140.0, distance(cameraPosition, vWPos)));
      diffuseColor.rgb = vTint * root * (0.92 + 0.30 * t) * (1.0 + vG.y * t * 0.42 * vG.w);
      // Grains in two rows on the ears, only where they are large enough to see.
      float grain = abs(fract(t * 26.0 + abs(vEar.x) * 0.7) - 0.5) * 2.0; grain = smoothstep(0.35, 0.55, grain);
      diffuseColor.rgb *= mix(1.0, mix(0.62, 1.16, grain) * (1.0 - 0.3 * smoothstep(0.35, 0.0, abs(vEar.x))), vEar.y * smoothstep(0.66, 0.72, t) * smoothstep(12.0, 4.0, distance(cameraPosition, vWPos)));
      diffuseColor.rgb *= mix(vec3(0.42, 0.62, 0.70), vec3(1.0), vG.z);
      // Far blades take the light of the slope they stand on, so a shaded hill stays one calm shape.
      float close = smoothstep(70.0, 25.0, distance(cameraPosition, vWPos));
      gThrough = 0.95 * t * t * mix(0.35 * tall, 1.0, close); gThroughTint = vec3(1.12, 0.96, 0.56); gWrap = 0.5 * close;`,
  });
}

const FULL = 7, POWER = 1.2;
const PRESET = { low: { density: 28, outer: 80 }, medium: { density: 46, outer: 120 }, high: { density: 80, outer: 160 } };
// Three rings of the same meadow, each with a simpler blade: where it starts, tile size, blade rows.
const RINGS = [{ from: 0, tile: 8, rows: [0, 0.42, 0.70, 0.86] }, { from: 24, tile: 16, rows: [0, 0.68] }, { from: 58, tile: 30, rows: [0] }];

export function createGrass(land, baked, shared, quality) {
  const { density, outer } = PRESET[quality], object = new THREE.Group();
  object.name = 'grass';
  const rings = RINGS.map(({ from, tile, rows }, i) => {
    // Beyond its start a ring never draws more than this share of blades, so only that many are stored.
    const full = i ? from - 5 : FULL, share = Math.pow(FULL / full, POWER);
    const uniforms = { uKeep: { value: null }, uShare: { value: share } };
    const scatter = new TileScatter({
      name: `grass-${i}`, seed: 3 + i, tile, full, power: POWER, inner: from, outer: RINGS[i + 1]?.from ?? outer,
      perTile: Math.round(density * share * tile * tile), geometry: blade(rows), material: grassMaterial(shared, uniforms),
      heightAt: land.heightAt, grows: (x, z) => baked.maskB(x, z, 0) > 6,
    });
    uniforms.uKeep.value = scatter.keep;
    object.add(scatter.object);
    return scatter;
  });
  return { object, rings };
}
