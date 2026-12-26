// Terrain: distance-based chunks and a shader that blends painted ground surfaces.
import * as THREE from 'three';
import { patch } from './shared.js';

const CHUNK = 40, LODS = [40, 20, 10, 5];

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

/** Ground colours used until painted sets arrive; same layout as the Surface library. */
export const GROUND_SETS = ['turf', 'soil', 'plough', 'path', 'forest', 'rock', 'gravel'];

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
      uniform vec2 uFurrow; float gH = 0.0; float gRough = 0.95; vec3 gN = vec3(0.0, 1.0, 0.0);
      // One painted surface: colour, height. Two scales hide the repeat.
      vec4 paint(vec3 dark, vec3 light, vec2 p, float scale, float grain){
        vec4 a = texture2D(uNoise, p * scale), b = texture2D(uNoise, p * scale * 0.23 + 0.31);
        float h = clamp(a.g * 0.55 + b.g * 0.35 + (a.b - 0.5) * grain, 0.0, 1.0);
        float s = smoothstep(0.2, 0.75, h);
        return vec4(mix(dark, light, s), h);
      }
      void over(inout vec4 base, vec4 top, float w){
        float k = smoothstep(0.0, 0.28, w * 1.28 + (top.a - base.a) * 0.42 * step(0.002, w) - 0.14);
        base = mix(base, top, k * step(0.002, w));
      }`,
    color: /* glsl */`
      vec2 p = vWPos.xz, luv = landUv(p);
      vec4 mA = texture2D(uMaskA, luv), mB = texture2D(uMaskB, luv), L = texture2D(uLand, luv);
      float dist = distance(cameraPosition, vWPos);
      float edge = (texture2D(uNoise, p * 0.09).g - 0.5) * 0.5;
      vec3 up = normalize(vec3(L.g, sqrt(max(0.0, 1.0 - L.g * L.g - L.b * L.b)), L.b));
      vec3 tint = meadowTint(p, mB.g);
      // Under nearby blades the turf is deep and earthy; far away it becomes the grass itself.
      float far = smoothstep(18.0, 95.0, dist);
      float gust = gustAt(p);
      vec2 wd = normalize(uWind + 1e-4);
      vec2 q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x)));
      float strands = texture2D(uNoise, q * vec2(0.035, 0.16)).b;
      vec4 g = paint(tint * mix(0.52, 0.34, mB.r) + vec3(0.010, 0.008, 0.004), tint * mix(0.86, 0.66, mB.r), p, 0.31, 0.5);
      vec3 farGrass = tint * (0.66 + 0.24 * strands + 0.36 * gust * mB.r);
      g.rgb = mix(g.rgb, farGrass, far * smoothstep(0.02, 0.35, mB.r) + (1.0 - far) * 0.0);
      // Forest floor: needles, leaf litter and moss.
      vec4 f = paint(vec3(0.045, 0.030, 0.014), vec3(0.15, 0.092, 0.036), p, 0.42, 1.0);
      f.rgb = mix(f.rgb, vec3(0.075, 0.115, 0.022), smoothstep(0.52, 0.72, texture2D(uNoise, p * 0.052).g) * 0.8);
      over(g, f, clamp(mA.a + edge * step(0.01, mA.a), 0.0, 1.0));
      // Ploughed earth with real furrows.
      vec4 s = paint(vec3(0.062, 0.034, 0.017), vec3(0.17, 0.095, 0.048), p, 0.5, 1.0);
      float row = sin(dot(p, uFurrow) * 8.4 + (texture2D(uNoise, p * 0.05).g - 0.5) * 1.6) * 0.5 + 0.5;
      s.rgb *= mix(0.55, 1.18, row); s.a = mix(s.a * 0.4, 0.75 + s.a * 0.25, row);
      over(g, s, clamp(mA.g + edge * 0.5 * step(0.01, mA.g), 0.0, 1.0));
      // Packed path, paler in the middle where feet fall.
      vec4 t = paint(vec3(0.225, 0.155, 0.088), vec3(0.345, 0.250, 0.150), p, 0.16, 0.5);
      float pebble = smoothstep(0.34, 0.16, texture2D(uNoise, p * 0.11).a) * step(0.6, texture2D(uNoise, p * 0.06).g);
      t.rgb = mix(t.rgb, vec3(0.33, 0.28, 0.21), pebble * 0.4 * (1.0 - far)); t.rgb *= 0.78 + 0.3 * mA.r;
      over(g, t, clamp(mA.r + edge * step(0.01, mA.r), 0.0, 1.0));
      // Rock on steep ground.
      vec2 rp = abs(up.x) > abs(up.z) ? vWPos.zy : vWPos.xy;
      vec4 r = paint(vec3(0.105, 0.10, 0.098), vec3(0.34, 0.325, 0.30), mix(p, rp * vec2(0.5, 1.5), step(up.y, 0.86)), 0.10, 0.45);
      over(g, r, clamp(max(mB.b, smoothstep(0.70, 0.54, up.y)) + edge * 0.6 * step(0.01, mB.b), 0.0, 1.0));
      // Wet gravel and silt beside water.
      float c = texture2D(uNoise, p * 0.17).a, c2 = texture2D(uNoise, p * 0.06 + 0.2).a;
      vec4 w = vec4(mix(vec3(0.26, 0.235, 0.20), vec3(0.115, 0.100, 0.080), smoothstep(0.10, 0.85, c)) * (0.62 + 0.6 * texture2D(uNoise, p * 0.045).b) * (1.05 - c2 * 0.3), 1.0 - c);
      over(g, w, clamp(mA.b * 1.3 + edge * step(0.01, mA.b), 0.0, 1.0));
      g.rgb *= mix(1.0, 0.62, smoothstep(0.55, 1.0, mA.b));
      // Shade gathered under trees.
      g.rgb *= mix(vec3(0.52, 0.60, 0.62), vec3(1.0), mB.a);
      gH = g.a; diffuseColor.rgb = g.rgb;`,
    normal: /* glsl */`
      vec3 gx = dFdx(vWPos), gy = dFdy(vWPos);
      float hs = gH * mix(0.09, 0.16, mA.g) * (1.0 - smoothstep(12.0, 50.0, dist));
      vec3 Rx = cross(gy, up), Ry = cross(up, gx); float det = dot(gx, Rx);
      vec3 grad = sign(det) * (dFdx(hs) * Rx + dFdy(hs) * Ry);
      normal = normalize(mat3(viewMatrix) * normalize(abs(det) * up - grad));
      roughnessFactor = mix(0.96, 0.55, smoothstep(0.6, 1.0, mA.b));`,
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
