// The land beyond the playable square: rolling meadow, woods and several ridgelines, one mesh.
import * as THREE from 'three';
import { patch } from './shared.js';
import { fbm, lerp, smooth } from './noise.js';

/** Used when a land does not describe its own distance. */
export function defaultFar(land) {
  const [cx, cz] = land.center;
  return (x, z) => {
    const r = Math.hypot(x - cx, z - cz) - land.size / 2;
    const ridge = (s, o) => 1 - Math.abs(2 * fbm(x * s + o, z * s - o, 4) - 1);
    return (fbm(x * 0.004, z * 0.004, 3) - 0.4) * 26 + 46 * smooth(180, 520, r) * ridge(0.0026, 3) + 90 * smooth(600, 1150, r) * ridge(0.0016, 9) + 230 * smooth(1300, 2300, r) * ridge(0.0009, 21) ** 1.6;
  };
}

export function createHorizon(land, shared, reach = 3200) {
  const side = 64, rings = 46, half = land.size / 2, [cx, cz] = land.center, own = land.farHeightAt || defaultFar(land);
  const pos = [], idx = [], per = side * 4;
  const rim = (k) => { const s = Math.floor(k / side) % 4, t = (k % side) / side * 2 - 1; return [[t, -1], [1, t], [-t, 1], [-1, -t]][s]; };
  for (let j = 0; j <= rings; j++) {
    const m = j === 0 ? 0.985 : lerp(1, reach / half, Math.pow((j - 1) / (rings - 1), 2.3)), round = smooth(1, 3, m);
    for (let k = 0; k < per; k++) {
      const [u, v] = rim(k), l = Math.hypot(u, v), x = cx + u * half * m * lerp(1, 1.15 / l, round), z = cz + v * half * m * lerp(1, 1.15 / l, round);
      const e = smooth(half, half * 1.35, Math.max(Math.abs(x - cx), Math.abs(z - cz)));
      const y = e < 1 ? lerp(land.heightAt(x, z), own(x, z), e) : own(x, z);
      pos.push(x, y - (j === 0 ? 0.9 : j === 1 ? 0.12 : 0), z);
      if (j) { const a = (j - 1) * per + k, b = (j - 1) * per + (k + 1) % per, c = j * per + k, d = j * per + (k + 1) % per; idx.push(a, b, c, b, d, c); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(per * 20) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  const mat = patch(new THREE.MeshLambertMaterial(), shared, {
    key: 'horizon', foliage: false, vertex: 'wPos = position; wNrm = normal;',
    color: /* glsl */`
      vec2 p = vWPos.xz; float slope = 1.0 - normalize(cross(dFdx(vWPos), dFdy(vWPos))).y;
      float n = texture2D(uNoise, p * 0.0017).g, n2 = texture2D(uNoise, p * 0.0075).g, n3 = texture2D(uNoise, p * 0.031).a;
      float woods = smoothstep(0.50, 0.60, n * 0.72 + n2 * 0.30 + smoothstep(20.0, 110.0, vWPos.y) * 0.16);
      vec3 grass = meadowTint(p, 0.42) * (0.70 + 0.35 * n2 + 0.22 * gustAt(p));
      vec3 crowns = mix(vec3(0.090, 0.150, 0.030), vec3(0.030, 0.062, 0.020), smoothstep(0.1, 0.55, n3)) * (0.8 + 0.5 * n2);
      diffuseColor.rgb = mix(grass, crowns, woods);
      float high = smoothstep(120.0, 230.0, vWPos.y + (n2 - 0.5) * 90.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.17, 0.165, 0.16), vec3(0.30, 0.29, 0.27), n3), high);`,
    normal: 'normal = normalize(normal + vec3(dFdx(n3), dFdy(n3), 0.0) * -0.5 * woods);',
  });
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'horizon'; mesh.frustumCulled = false;
  return { object: mesh, dispose() { g.dispose(); mat.dispose(); } };
}
