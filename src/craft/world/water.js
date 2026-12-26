// Rivers and lakes: clear shallows, coloured depths, moving ripples, reflected trees and soft foam.
import * as THREE from 'three';
import { patch } from './shared.js';

function ribbon({ points, width, level }) {
  const pos = [], flow = [], idx = [], across = 6; let run = 0;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; if (i) run += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
    for (let k = 0; k <= across; k++) { const s = (k / across - 0.5) * (p[2] ?? width); pos.push(p[0] - dz * s, p[3] ?? level, p[1] + dx * s); flow.push(dx, dz, k / across, run); }
    if (i) for (let k = 0; k < across; k++) { const c = i * (across + 1) + k, d = c - across - 1; idx.push(d, d + 1, c, d + 1, c + 1, c); }
  });
  return { pos, flow, idx };
}
function pool({ x, z, radius, level }) {
  const pos = [x, level, z], flow = [0.4, 0.25, 0.5, 0], idx = [], n = 48;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pos.push(x + Math.cos(a) * radius, level, z + Math.sin(a) * radius); flow.push(0.4, 0.25, 0.5, 0); if (i) idx.push(0, i + 1, i); }
  return { pos, flow, idx };
}

export function createWater({ rivers = [], lakes = [] }, shared) {
  const pos = [], flow = [], idx = [];
  for (const s of [...rivers.map(ribbon), ...lakes.map(pool)]) { const b = pos.length / 3; pos.push(...s.pos); flow.push(...s.flow); idx.push(...s.idx.map((i) => i + b)); }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4)); g.setIndex(idx); g.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  patch(mat, shared, {
    key: 'water', foliage: false,
    vertexPars: 'attribute vec4 aFlow; varying vec4 vFlow;', vertex: 'wPos = (modelMatrix * vec4(position, 1.0)).xyz; vFlow = aFlow;',
    pars: /* glsl */`
      varying vec4 vFlow; vec3 wN; float wDepth;
      vec2 ripple(vec2 p, float s){ float e = 0.35; float h = texture2D(uNoise, p * s).g; return vec2(texture2D(uNoise, (p + vec2(e, 0.0)) * s).g - h, texture2D(uNoise, (p + vec2(0.0, e)) * s).g - h) / e; }`,
    color: /* glsl */`
      vec2 p = vWPos.xz, uvL = landUv(p); float ground = texture2D(uLand, uvL).r;
      if (uvL.x < 0.0 || uvL.y < 0.0 || uvL.x > 1.0 || uvL.y > 1.0) ground = vWPos.y - 1.4;
      wDepth = vWPos.y - ground;
      float still = smoothstep(0.0, 0.7, wDepth);
      vec2 fl = normalize(vFlow.xy) * mix(0.35, 0.95, still);
      // Two copies of the ripples take turns, so the current never stretches them.
      float ph0 = fract(uTime * 0.16), ph1 = fract(uTime * 0.16 + 0.5), mixP = abs(ph0 - 0.5) * 2.0;
      vec2 o0 = p - fl * ph0 * 6.0, o1 = p - fl * ph1 * 6.0 + 7.7;
      vec2 rp = mix(ripple(o0, 0.085) + ripple(o0, 0.031) * 0.7, ripple(o1, 0.085) + ripple(o1, 0.031) * 0.7, mixP);
      float calm = smoothstep(130.0, 12.0, distance(cameraPosition, vWPos)), gst = gustAt(p);
      wN = normalize(vec3(-rp.x * (0.20 + 0.32 * gst), 1.0, -rp.y * (0.20 + 0.32 * gst)) * vec3(mix(0.25, 1.0, calm), 1.0, mix(0.25, 1.0, calm)));
      vec3 vDir = normalize(cameraPosition - vWPos);
      float path = wDepth / max(0.25, vDir.y) ;
      vec3 absorb = exp(-vec3(1.15, 0.42, 0.50) * max(0.0, path) * 0.85);
      float bed = texture2D(uNoise, (p + wN.xz * wDepth * 1.6) * 0.42).a;
      vec3 silt = mix(vec3(0.30, 0.255, 0.17), vec3(0.105, 0.088, 0.058), smoothstep(0.15, 0.6, bed));
      // Light that ripples gather on the bed in the shallows.
      float caus = pow(1.0 - abs(mix(texture2D(uNoise, o0 * 0.06 + 0.2).g, texture2D(uNoise, o1 * 0.06 + 0.2).g, mixP) - 0.5) * 2.0, 9.0) * smoothstep(0.05, 0.35, wDepth) * exp(-wDepth * 1.2);
      vec3 body = vec3(0.018, 0.078, 0.112);
      diffuseColor.rgb = mix(body, silt * (0.8 + caus * 1.5), absorb);
      // Foam gathers where the water thins out.
      float fn = mix(texture2D(uNoise, o0 * 0.11).g, texture2D(uNoise, o1 * 0.11).g, mixP);
      float line = smoothstep(0.17, 0.02, wDepth + (fn - 0.5) * 0.14) * smoothstep(0.40, 0.62, fn);
      float streak = smoothstep(0.70, 0.80, texture2D(uNoise, vec2(dot(o0, vec2(-vFlow.y, vFlow.x)) * 0.16, dot(o0, vFlow.xy) * 0.025)).g) * 0.16 * (1.0 - mixP) * smoothstep(0.9, 0.3, wDepth);
      float foam = clamp(line * 0.85 + streak, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.80, 0.75), foam);
      diffuseColor.a = smoothstep(0.0, 0.13, wDepth);`,
    normal: 'normal = normalize(mat3(viewMatrix) * wN); roughnessFactor = mix(0.09, 0.8, foam);',
  });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', /* glsl */`
      #include <lights_fragment_maps>
      { // What the surface mirrors: the sky, or the banks and trees if the mirrored ray meets them.
        vec3 rd = reflect(-vDir, normalize(vec3(wN.x * 0.34, 1.0, wN.z * 0.34))); rd.y = max(rd.y, 0.03);
        #ifndef USE_ENVMAP
          radiance = mix(uHorizonColor, uSkyColor * vec3(0.72, 0.98, 1.28), pow(clamp(rd.y, 0.0, 1.0), 0.32));
        #endif
        float t = 1.2, hit = 0.0; float gHit = 0.0;
        for (int i = 0; i < 14; i++) {
          vec3 q = vWPos + rd * t; vec4 l = textureLod(uLand, landUv(q.xz), 0.0);
          float over = max(l.a, l.r) - q.y;
          if (over > 0.0) { float back = t; for (int k = 0; k < 4; k++) { back *= 0.915; vec3 r = vWPos + rd * back; vec4 m = textureLod(uLand, landUv(r.xz), 0.0); float o = max(m.a, m.r) - r.y; if (o < 0.0) break; over = o; } hit = smoothstep(0.0, 2.2, over + 0.9); gHit = step(l.r + 0.8, l.a); break; }
          t *= 1.42;
        }
        vec3 q = vWPos + rd * t;
        vec3 bank = mix(meadowTint(q.xz, 0.45) * 0.62, vec3(0.045, 0.082, 0.020) * (0.6 + 0.9 * texture2D(uNoise, vec2(q.x + q.z, q.y * 2.0) * 0.03).g), gHit);
        radiance = mix(radiance, bank * 1.15, hit * 0.92);
        radiance *= 1.0 - foam;
      }`);
  };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.name = 'water'; mesh.renderOrder = 2;
  return { object: mesh, dispose() { g.dispose(); mat.dispose(); } };
}
