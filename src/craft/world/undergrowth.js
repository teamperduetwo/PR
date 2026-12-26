// Flowers in the meadow, ferns under the trees, reeds along the water.
import * as THREE from 'three';
import { patch } from './shared.js';
import { TileScatter, KEEP_GLSL, PLACE } from './scatter.js';
import { LEAF_CELLS } from './atlas.js';

const geometry = (verts, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flatMap((v) => v.slice(0, 3)), 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(verts.map((v) => v[3]), 1));
  g.setIndex(idx); return g;
};
// Part 0 is the stem or blade, part 1 the flower head.
const flowerShape = () => geometry([[-1, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [-1, -1, 0, 1], [1, -1, 0, 1], [1, 1, 0, 1], [-1, 1, 0, 1]], [0, 1, 2, 3, 4, 5, 3, 5, 6]);
const fernShape = () => {
  const v = [], i = [];
  for (let k = 0; k < 6; k++) { const b = v.length; for (let s = 0; s <= 3; s++) for (const e of [-1, 1]) v.push([e, s / 3, k, 0]); for (let s = 0; s < 3; s++) { const a = b + s * 2; i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  return geometry(v, i);
};

const SPOT = `attribute vec4 aInst; attribute float aPart; varying vec2 vU; varying float vPart; varying vec4 vC; ${KEEP_GLSL}`;
const FRAG = 'uniform sampler2D uPic; varying vec2 vU; varying float vPart; varying vec4 vC;';

function flowers(shared, pic, uKeep) {
  return patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), shared, {
    key: 'flowers', uniforms: { uPic: { value: pic }, uKeep }, vertexPars: SPOT,
    vertex: /* glsl */`
      ${PLACE}
      // Flowers keep to drifts of one or two kinds, as in a real meadow.
      vec4 drift = textureLod(uNoise, gp * 0.0135 + 0.13, 0.0), kindN = textureLod(uNoise, gp * 0.0062 + 0.7, 0.0);
      float bare = max(max(mA.r, mA.g), max(mA.b, mB.b)) * 1.6;
      float here = step(0.66, drift.g + (rnd - 0.5) * 0.16) * step(bare, 0.25) * smoothstep(0.06, 0.2, mB.r) * (1.0 - smoothstep(0.86, 0.95, mB.r)) * (1.0 - mA.a);
      // Only cream and rust, the accents of the valley.
      float k = kindN.r > 0.58 ? 3.0 : 0.0; if (fract(rnd * 9.7) > 0.86) k = 4.0;
      if (mB.g > 0.55 && fract(rnd * 3.3) > 0.8) k = 7.0;
      float hgt = (0.13 + 0.78 * mB.r * mB.r) * (0.75 + 0.55 * fract(rnd * 23.0)) * (k == 7.0 ? 1.25 : 1.0) * here * alive;
      vec3 air = windAt(gp, uWind, uTravel);
      vec2 bend = air.xy * (0.030 + 0.012 * sin(uTime * 3.0 + rnd * 40.0)) + (vec2(fract(rnd * 5.0), fract(rnd * 71.0)) - 0.5) * 0.3;
      vec3 tip = vec3(gp.x + bend.x * hgt, L.r + hgt, gp.y + bend.y * hgt);
      vec2 toCam = normalize(cameraPosition.xz - gp + 1e-3); vec3 side = vec3(-toCam.y, 0.0, toCam.x);
      float wide = pow(max(keep, 0.05), -0.22);
      if (aPart < 0.5) { wPos = mix(vec3(gp.x, L.r - 0.02, gp.y), tip, position.y) + side * position.x * 0.006 * wide * step(0.01, hgt); vU = vec2(0.0); }
      else {
        float size = (k == 7.0 ? 0.075 : k == 3.0 ? 0.062 : 0.042) * (0.8 + 0.5 * fract(rnd * 47.0)) * wide * step(0.01, hgt);
        vec3 face = normalize(vec3(toCam.x, 0.75, toCam.y) + vec3(bend.x, 0.0, bend.y)); vec3 upv = k == 7.0 ? vec3(0.0, 1.0, 0.0) : cross(side, face);
        if (upv.y < 0.0) upv = -upv;
        wPos = tip + (side * position.x * (k == 7.0 ? 0.6 : 1.0) + upv * position.y) * size;
        vU = (vec2(mod(k, 4.0), floor(k / 4.0)) + vec2(position.x, -position.y) * 0.485 + 0.5) / vec2(4.0, 2.0);
      }
      vPart = aPart; vC = vec4(meadowTint(gp, mB.g * 0.5) * 0.8, mB.a); wNrm = normalize(gN + vec3(toCam.x, 0.0, toCam.y) * 0.25);`,
    pars: FRAG,
    color: /* glsl */`
      if (vPart > 0.5) { if (leafAlpha(uPic, vU, vec2(512.0, 256.0)) < 0.4) discard; diffuseColor.rgb = texture2D(uPic, vU).rgb * 0.80; } else diffuseColor.rgb = vC.rgb;
      diffuseColor.rgb *= mix(vec3(0.42, 0.62, 0.70), vec3(1.0), vC.a); gThrough = 0.45; gWrap = 0.6;`,
  });
}

function ferns(shared, pic, uKeep) {
  const c = LEAF_CELLS.fern;
  return patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), shared, {
    key: 'ferns', uniforms: { uPic: { value: pic }, uKeep }, vertexPars: SPOT,
    vertex: /* glsl */`
      ${PLACE}
      float patchy = textureLod(uNoise, gp * 0.024, 0.0).g;
      float here = smoothstep(0.46, 0.62, patchy + (rnd - 0.5) * 0.2) * smoothstep(0.35, 0.7, mA.a) * step(max(mA.r, mA.b) * 1.8, 0.3) * alive;
      float size = (0.42 + 0.42 * fract(rnd * 19.0)) * here;
      float a = position.z / 6.0 * 6.2831 + rnd * 9.0, t = position.y;
      vec3 air = windAt(gp, uWind, uTravel); vec2 d = vec2(cos(a), sin(a));
      float rise = 0.95 + 0.3 * fract(rnd * 31.0 + position.z * 0.37);
      wPos = vec3(gp.x, L.r, gp.y) + vec3(d.x * t, rise * t - 0.82 * t * t, d.y * t) * size + vec3(-d.y, 0.0, d.x) * position.x * size * 0.30;
      wPos.xz += air.xy * 0.010 * t * t * (1.0 + 0.6 * sin(uTime * 2.6 + a)) * step(0.01, here);
      vU = (vec2(${c % 4}.0, ${Math.floor(c / 4)}.0) + vec2(0.02 + 0.96 * t, 0.5 + position.x * 0.48)) / vec2(4.0, 2.0);
      vPart = t; vC = vec4(mix(vec3(0.105, 0.205, 0.030), vec3(0.185, 0.275, 0.040), fract(rnd * 13.0)), mB.a);
      wNrm = normalize(vec3(d.x * 0.35, 1.0, d.y * 0.35));`,
    pars: FRAG,
    color: /* glsl */`
      if (leafAlpha(uPic, vU, vec2(2048.0, 1024.0)) < 0.42) discard;
      diffuseColor.rgb = vC.rgb * texture2D(uPic, vU).rgb * 1.6 * mix(0.35, 1.0, smoothstep(0.0, 0.5, vPart)) * mix(vec3(0.62, 0.70, 0.72), vec3(1.0), vC.a);
      gThrough = 0.7; gThroughTint = vec3(1.2, 1.15, 0.5); gWrap = 0.5;`,
  });
}

function reeds(shared, pic, uKeep) {
  return patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), shared, {
    key: 'reeds', uniforms: { uPic: { value: pic }, uKeep }, vertexPars: SPOT,
    vertex: /* glsl */`
      ${PLACE}
      float patchy = textureLod(uNoise, gp * 0.019 + 0.5, 0.0).g;
      float here = smoothstep(0.50, 0.60, patchy + (rnd - 0.5) * 0.1) * smoothstep(0.42, 0.62, mA.b) * smoothstep(1.0, 0.82, mA.b) * step(mA.r, 0.2) * alive;
      float hgt = (1.0 + 0.75 * fract(rnd * 19.0)) * here; vec3 air = windAt(gp, uWind, uTravel);
      vec2 bend = air.xy * (0.035 + 0.012 * sin(uTime * 2.4 + rnd * 40.0)) + (vec2(fract(rnd * 5.0), fract(rnd * 71.0)) - 0.5) * 0.35;
      vec2 toCam = normalize(cameraPosition.xz - gp + 1e-3); vec3 side = vec3(-toCam.y, 0.0, toCam.x);
      vec3 tip = vec3(gp.x + bend.x * hgt, L.r + hgt, gp.y + bend.y * hgt); float tail = step(0.72, fract(rnd * 3.1));
      if (aPart < 0.5) wPos = mix(vec3(gp.x, L.r - 0.05, gp.y), tip, position.y) + side * position.x * 0.013 * pow(max(keep, 0.05), -0.4) * step(0.01, here);
      else wPos = tip + (side * position.x * 0.16 + vec3(0.0, 1.0, 0.0) * (position.y * 0.16 - 0.03)) * tail * step(0.01, here);
      vU = (vec2(2.0, 1.0) + vec2(position.x, -position.y) * 0.485 + 0.5) / vec2(4.0, 2.0); vPart = aPart + position.y * 0.4 * (1.0 - aPart);
      vC = vec4(mix(vec3(0.17, 0.25, 0.05), vec3(0.40, 0.34, 0.11), fract(rnd * 13.0)), 1.0); wNrm = normalize(vec3(toCam.x * 0.4, 1.0, toCam.y * 0.4));`,
    pars: FRAG,
    color: `if (vPart > 0.5) { if (leafAlpha(uPic, vU, vec2(512.0, 256.0)) < 0.4) discard; diffuseColor.rgb = texture2D(uPic, vU).rgb; } else diffuseColor.rgb = vC.rgb * mix(0.35, 1.0, vPart * 2.5);
      gThrough = 0.5; gWrap = 0.5;`,
  });
}

export function createUndergrowth(land, baked, shared, atlases, quality) {
  const k = { low: 0.5, medium: 0.8, high: 1 }[quality], group = new THREE.Group(), rings = []; group.name = 'undergrowth';
  const add = (make, shape, pic, o) => {
    const uKeep = { value: null }, material = make(shared, pic, uKeep), perTile = Math.round(o.density * k * o.tile * o.tile);
    const s = new TileScatter({ geometry: shape(), material, heightAt: land.heightAt, perTile, ...o }); uKeep.value = s.keep; rings.push(s); group.add(s.object);
  };
  add(flowers, flowerShape, atlases.flowers, { density: 5, tile: 24, outer: 48, full: 12, power: 1.1, seed: 21, name: 'flowers', grows: (x, z) => baked.maskB(x, z, 0) > 18 });
  add(ferns, fernShape, atlases.leaves, { density: 1.5, tile: 22, outer: 55, full: 18, power: 1.0, seed: 22, name: 'ferns', grows: (x, z) => baked.maskA(x, z, 3) > 80 });
  add(reeds, flowerShape, atlases.flowers, { density: 13, tile: 22, outer: 75, full: 22, power: 1.0, seed: 23, name: 'reeds', grows: (x, z) => baked.maskA(x, z, 2) > 60 });
  return { object: group, rings };
}
