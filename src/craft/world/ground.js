// Terrain: distance-based chunks and a shader that blends painted ground surfaces.
import * as THREE from 'three';
import { patch } from './shared.js';

const CHUNK = 66, LODS = [66, 33, 16, 8];

function chunkGeometry(n) {
  const pos = [], idx = [], w = n + 3; // one skirt row on every side
  for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) {
    const skirt = i < 0 || j < 0 || i > n || j > n;
    pos.push(Math.min(n, Math.max(0, i)) / n, skirt ? -1 : 0, Math.min(n, Math.max(0, j)) / n);
  }
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = j * w + i;
    idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function groundMaterial(shared, furrow = 0) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  return patch(mat, shared, {
    key: 'ground', foliage: false, uniforms: { uFurrow: { value: new THREE.Vector2(Math.cos(furrow), Math.sin(furrow)) } },
    vertex: /* glsl */`
      vec4 wp = modelMatrix * vec4(position.x, 0.0, position.z, 1.0);
      vec4 L = textureLod(uLand, landUv(wp.xz), 0.0);
      wPos = vec3(wp.x, L.r + position.y * 1.5, wp.z);
      wNrm = vec3(L.g, sqrt(max(0.0, 1.0 - L.g * L.g - L.b * L.b)), L.b);`,
    pars: /* glsl */`
      uniform vec2 uFurrow; float gFar = 0.0; float far(){ return gFar; }
      // A drawn edge: crisp nearby, softening with distance so that it never shimmers.
      float cut(float v, float at){ float w = max(fwidth(v) * 1.2, 0.012); return smoothstep(at - w, at + w, v); }
      // One flat angular stone in some cells of a jittered grid; negative inside.
      float slabField(vec2 p, float size, float skip){
        vec2 c = floor(p / size); vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5);
        vec2 d = p - (c + 0.35 + 0.30 * h.xy) * size; float m = -1.0, a = h.z * 6.2831;
        for (int i = 0; i < 5; i++) { a += 0.95 + 0.6 * fract(h.x * float(i + 3) * 7.3); m = max(m, dot(d, vec2(cos(a), sin(a)) * (1.0 + 0.5 * fract(h.y * float(i + 2) * 5.1)))); }
        return h.z < skip ? 1.0 : m - size * (0.13 + 0.08 * h.x);
      }
      float slab(vec2 p, float size, float skip){ return 1.0 - cut(slabField(p, size, skip), 0.0); }
      // The stone's thickness, seen only on the side away from the sun.
      float slabSide(vec2 p, float size, float skip){ return slab(p + normalize(uSunDir.xz + 1e-4) * 0.045, size, skip) * (1.0 - slab(p, size, skip)); }
      // Lays one plane of colour over the ground, with a darker rim along its edge.
      void lay(inout vec3 base, vec3 top, float v){
        base = mix(base, base * vec3(0.62, 0.70, 0.74), cut(v, 0.36) * (1.0 - far()));
        base = mix(base, top, cut(v, 0.46));
      }`,
    color: /* glsl */`
      vec2 p = vWPos.xz, luv = landUv(p);
      vec4 mA = texture2D(uMaskA, luv), mB = texture2D(uMaskB, luv), L = texture2D(uLand, luv);
      float dist = distance(cameraPosition, vWPos);
      gFar = smoothstep(18.0, 95.0, dist);
      vec4 n1 = texture2D(uNoise, p * 0.09), n2 = texture2D(uNoise, p * 0.021 + 0.3);
      float edge = (n1.g - 0.5) * 0.42;
      vec3 up = normalize(vec3(L.g, sqrt(max(0.0, 1.0 - L.g * L.g - L.b * L.b)), L.b));
      vec3 tint = meadowTint(p, mB.g);
      vec2 wd = normalize(uWind + 1e-4), q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
      float tall = smoothstep(0.35, 0.75, mB.r);
      // Turf: the blades' own colour, with broad darker islands. Gusts cross the distance as bands of light.
      vec3 g = tint * mix(0.80, 0.40, tall) * mix(1.0, 0.86, cut(n1.g, 0.56));
      float band = smoothstep(0.45, 0.60, gustAt(p) * 0.8 + 0.3 * texture2D(uNoise, q * vec2(0.02, 0.09)).g);
      g = mix(g, tint * (0.80 + 0.24 * band * mB.r), gFar);
      vec3 floorC = mix(vec3(0.125, 0.072, 0.040), vec3(0.090, 0.056, 0.040), cut(n1.g, 0.52));
      lay(g, mix(floorC, vec3(0.046, 0.118, 0.048), cut(n2.g, 0.54)), mA.a * 0.92 + edge * step(0.01, mA.a));
      // Ploughed earth: clean rows, lit on one side.
      float row = sin(dot(p, uFurrow) * 8.4 + (n2.g - 0.5) * 1.6);
      lay(g, mix(vec3(0.070, 0.036, 0.030), vec3(0.165, 0.082, 0.050), mix(cut(row, -0.1), 0.5, gFar)), mA.g + edge * 0.3 * step(0.01, mA.g));
      // Path: one warm cream plane, a worn lighter middle and a few flat stones.
      vec3 track = mix(vec3(0.300, 0.200, 0.118), vec3(0.385, 0.272, 0.165), cut(mA.r + edge * 0.8, 0.82));
      track = mix(track, vec3(0.45, 0.375, 0.275), slab(p, 1.35, 0.74) * (1.0 - gFar));
      track = mix(track, track * vec3(0.66, 0.66, 0.70), slabSide(p, 1.35, 0.74) * (1.0 - gFar));
      lay(g, track, mA.r * 1.35 + edge * step(0.01, mA.r));
      // Bare rock on the steepest banks, in slanting facets.
      vec2 rp = abs(up.x) > abs(up.z) ? vWPos.zy : vWPos.xy;
      lay(g, mix(vec3(0.20, 0.185, 0.18), vec3(0.40, 0.36, 0.30), cut(texture2D(uNoise, rp * vec2(0.05, 0.13)).g, 0.5)), max(mB.b, smoothstep(0.52, 0.40, up.y)) + edge * step(0.01, mB.b));
      // Shore: cream sand, then darker wet sand, with rounded pebbles.
      vec4 peb = texture2D(uNoise, p * 0.052 + 0.17);
      vec3 shore = mix(vec3(0.42, 0.325, 0.215), vec3(0.200, 0.165, 0.130), cut(mA.b + edge * 0.3, 0.66));
      shore = mix(shore, mix(vec3(0.25, 0.225, 0.20), vec3(0.47, 0.42, 0.345), step(0.5, texture2D(uNoise, p * 0.004).b)), cut(0.42 - peb.a, 0.20) * (1.0 - gFar));
      lay(g, shore, mA.b * 1.3 + edge * step(0.01, mA.b));
      // Cool shade gathered under trees.
      g *= mix(vec3(0.42, 0.62, 0.70), vec3(1.0), mB.a);
      diffuseColor.rgb = g;`,
    normal: /* glsl */`
      normal = normalize(mat3(viewMatrix) * up);
      roughnessFactor = 1.0;`,
  });
}

export function createGround(land, baked, shared) {
  const group = new THREE.Group(); group.name = 'ground';
  const geos = LODS.map(chunkGeometry), mat = groundMaterial(shared, land.furrow), chunks = [];
  const n = Math.ceil(land.size / CHUNK), c = land.size / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = baked.minX + i * c, z = baked.minZ + j * c;
    let lo = 1e9, hi = -1e9;
    for (let b = 0; b <= 8; b++) for (let a = 0; a <= 8; a++) { const h = land.heightAt(x + a / 8 * c, z + b / 8 * c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const m = new THREE.Mesh(geos[0], mat);
    m.position.set(x, 0, z); m.scale.set(c, 1, c); m.receiveShadow = true;
    m.updateMatrixWorld(); m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.userData.box = new THREE.Box3(new THREE.Vector3(x, lo - 2, z), new THREE.Vector3(x + c, hi + 2, z + c));
    group.add(m); chunks.push(m);
  }
  return {
    object: group, material: mat,
    cull(camera, frustum) {
      for (const m of chunks) {
        if (!(m.visible = frustum.intersectsBox(m.userData.box))) continue;
        const d = m.userData.box.distanceToPoint(camera.position);
        m.geometry = geos[d < 45 ? 0 : d < 110 ? 1 : d < 220 ? 2 : 3];
      }
    },
    dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); },
  };
}
