// Close-up grass for the village: soft tufts of broad leaves, and wheat in small sheaves with carved ears.
// It is lit and coloured by the village's own shaders, so it melts into the ground and the far grass.
import * as THREE from 'three';
import { material, U } from '../../pieces/village/valley/shading.js';
import { rng } from './noise.js';

const TILE = 9, HALF = 200, TAU = Math.PI * 2;
const OUTER = 28; // where the village's own, simpler grass takes over
const NEAR = 13; // beyond this, tufts have fewer leaves
const SPACING = { low: 0.48, medium: 0.37, high: 0.32 };

/** Collects ribbons. aS: side offset, height along the ribbon, 0 leaf / 1 stem / 2 ear, which edge. aB: angle, lean, length, root. */
class Ribbons {
  s = []; b = []; index = [];
  ribbon(rows, kind, blade) {
    const first = this.s.length / 4;
    rows.forEach(([half, t], i) => {
      this.s.push(-half, t, kind, -1, half, t, kind, 1); this.b.push(...blade, ...blade);
      if (i) { const a = first + i * 2; this.index.push(a - 2, a - 1, a, a - 1, a + 1, a); }
    });
  }
  geometry() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 4));
    g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 4));
    g.setIndex(this.index);
    return g;
  }
}

const LEAF = [[0.62, 0], [1, 0.36], [0.80, 0.70], [0.06, 1]];
const LEAF_FAR = [[0.75, 0], [1, 0.45], [0.05, 1]];

/** One tuft: an inner ring that stands up and an outer ring that falls away. */
function tuft(leaves, rows, width, seed) {
  const R = rng(seed), out = new Ribbons(), inner = Math.round(leaves * 0.4);
  for (let i = 0; i < leaves; i++) {
    const up = i < inner, n = up ? inner : leaves - inner, angle = (i + (R() - 0.5) * 0.5) / n * TAU + (up ? 0.5 : 0);
    const w = width * (up ? 0.9 : 1.1);
    out.ribbon(rows.map(([half, t]) => [half * w, t]), 0, [angle, up ? 0.22 + R() * 0.15 : 0.66 + R() * 0.24, up ? 0.9 + R() * 0.2 : 0.62 + R() * 0.2, up ? 0.05 : 0.16]);
  }
  return out.geometry();
}

/** An ear is one plump, pointed shape. Its grains are drawn on it as a few clear chevrons. */
const EAR = [[0.42, 0.66], [1, 0.75], [0.84, 0.87], [0.05, 0.99]];
const EAR_FAR = [[0.5, 0.66], [1, 0.78], [0.05, 0.99]];

/** One small sheaf: stalks that lean apart, with a skirt of leaves around their feet. */
function sheaf(stalks, ear, half, leaves, seed) {
  const R = rng(seed), out = new Ribbons();
  for (let i = 0; i < stalks; i++) {
    const blade = [(i + R() * 0.6) / stalks * TAU, 0.16 + R() * 0.34, 0.70 + 0.44 * ((i * 0.618) % 1), 0.06 + R() * 0.16];
    out.ribbon([[0.008, 0.05], [0.006, 0.72]], 1, blade);
    out.ribbon(ear.map(([h, t]) => [h * half, t]), 2, blade);
  }
  for (let i = 0; i < leaves; i++) out.ribbon(LEAF_FAR.map(([h, t]) => [h * 0.030, t]), 0, [(i + R()) / leaves * TAU, 0.5 + R() * 0.35, 0.56 + R() * 0.24, 0.10]);
  return out.geometry();
}

const clumpMaterial = (wheat, range) => material({
  side: THREE.DoubleSide, defines: wheat ? { WHEAT: 1 } : {}, uniforms: { uRange: { value: new THREE.Vector2(...range) } },
  vs: /* glsl */`
attribute vec4 iR, aS, aB; uniform vec2 uRange; varying vec3 vC, vP, vN; varying float vS, vT, vA; varying vec2 vE;
void main(){
  vec2 o = modelMatrix[3].xz + iR.xy, uv = o/400. + .5; vec4 k = texture2D(uCtrl, uv); vec4 hid = vec4(2.,2.,2.,1.);
  float y = texture2D(uHeight, uv).r, D = distance(vec3(o.x,y,o.y), cameraPosition), r1 = iR.z, r2 = iR.w;
#ifdef WHEAT
  float kind = step(.5, k.g);
#else
  float kind = step(k.g, .5);
#endif
  // Tufts sink away at the outer edge, where the simpler grass rises.
  float show = kind * smoothstep(uRange.x-.01, uRange.x+.01, D) * (1.-smoothstep(uRange.y-5.+4.*r1, uRange.y+1., D));
  // Neighbours share their height, so the meadow swells and dips in soft mounds.
  float mound = smoothstep(.25, .75, textureLod(uNoise, o*.034, 0.).g);
  float H = k.b*1.3, h = H*(.72+.42*mound+.16*r1)*show;
#ifndef WHEAT
  h = min(h, .62);
#endif
  if(h < .03){ gl_Position = hid; return; }
  float t = aS.y, turn = r2*6.2832, a = aB.x + turn; vec2 dir = vec2(cos(a), sin(a));
  float g = gust(o), flick = sin(uTime*(1.8+r1)+o.x*.7+o.y*.5+aB.x)*.5;
  vec2 sway = normalize(vec2(1.,.36))*(.06+g*.42+flick*.07*(.4+g))*uWind;
  for(int i=0;i<4;i++){ vec2 q=o-uPart[i].xy; float r=uPart[i].z; if(r>0.){ float w=smoothstep(r,r*.35,length(q)); sway+=normalize(q+1e-3)*w*1.1; h*=1.-.55*w; } }
#ifdef WHEAT
  float size = h, spread = 1., turf = 0.;
#else
  // Short turf has fewer tufts with broad leaves, so a lawn reads as calm ground with a few drawn shapes.
  float turf = 1.-smoothstep(.16, .34, h); if(fract(r1*7.31) < .52*turf){ gl_Position = hid; return; }
  float size = max(h, .19), spread = mix(1., 1.35, turf);
#endif
  float len = aB.z*size, curl = t*t; vec2 out2 = dir*(aB.y*spread*pow(t,1.6)*len) + sway*len*curl;
  vec3 p = vec3(o.x, y-.03, o.y); p.xz += dir*aB.w*mix(.5,1.,sat(size*2.)) + out2;
  p.y += len*(t - .34*(aB.y*spread+length(sway))*curl);
#ifndef WHEAT
  p.y -= max(0., size-h)*t;
#endif
  vec2 cf = normalize(cameraPosition.xz-p.xz+1e-3), face = vec2(-cf.y,cf.x), across = vec2(-dir.y,dir.x); across *= dot(across,face)<0.?-1.:1.;
  vec2 s = aS.z>.5 ? face : normalize(mix(across, face, .55));
  float W = aS.x * (aS.z>.5 ? 1. : mix(1., 1.45, turf)*mix(.8,1.1,mound));
  p.xz += s*W;
  // One colour shape per tuft: deep at the foot, one clear body colour, a lighter tip.
  vec3 lo, hi; meadow(o, k.g, lo, hi); float tone = smoothstep(.40,.60, textureLod(uNoise, o*.055+.2, 0.).g*.7+r1*.3);
  vec3 body = mix(lo, hi, mix(.60, .86, tone)), tip = hi*1.14+vec3(.030,.030,.006);
#ifdef WHEAT
  // The field has depth: shaded feet, a clear body, and ears that catch the light. Short stalks stay in the shade.
  float above = smoothstep(.70, 1.08, aB.z);
  vec3 c = mix(lo, mix(lo,hi,.72), smoothstep(.10,.85,t));
  if(aS.z>1.5) c = mix(mix(lo,hi,.34), hi*1.10+vec3(.04,.03,.01), mix(.55,1.,above));
#else
  vec3 c = mix(mix(lo,hi,.42), body, smoothstep(.0,.45,t)); c = mix(c, tip, smoothstep(.55,.95,t)*(.55+.35*tone));
#endif
  c = mix(c, hi*1.18+vec3(.04,.036,.01), g*curl*.4); if(y<-.2) c = mix(c, vec3(.16,.26,.07)*(.5+t), .7);
  // Close to the simpler grass, the tufts take its even tone.
  c = mix(c, mix(lo,hi,.62+.25*t), .45*smoothstep(uRange.y*.6, uRange.y, D)*step(20.,uRange.y));
  vec2 e = vec2(1.5/400.,0.); vec3 tn = normalize(vec3(texture2D(uHeight,uv-e.xy).r-texture2D(uHeight,uv+e.xy).r,3.,texture2D(uHeight,uv-e.yx).r-texture2D(uHeight,uv+e.yx).r));
  // Rounded like a cushion: light rolls over the tuft and not over each leaf.
  vN = normalize(tn + vec3(dir.x,0.,dir.y)*aB.y*(.25+.6*t)
#ifdef WHEAT
    + vec3(s.x,0.,s.y)*sign(aS.x)*step(1.5,aS.z)*.8
#endif
    );
  vS = shadowFast(vec3(o.x, y+.25+h*.7, o.y)); vA = mix(.50,1.,smoothstep(0.,.6,t))*texture2D(uCtrl2,uv).r; vT = t; vE = vec2(aS.w, step(1.5,aS.z)); vC = c; vP = p;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`,
  fs: /* glsl */`
varying vec3 vC, vP, vN; varying float vS, vT, vA; varying vec2 vE;
void main(){
  vec3 V = normalize(vP-cameraPosition), a = uClay>.5 ? vec3(.52,.49,.45) : vC; float sh = vS*cloudShade(vP)*mix(.68,1.,vT);
#ifdef WHEAT
  float grain = fract(vT*22. - abs(vE.x)*.8), soft = fwidth(vT)*22.;
  a *= mix(1., mix(.66, 1.08, smoothstep(.16-soft,.30+soft,grain)*smoothstep(1.02+soft,.90-soft,grain)), vE.y*smoothstep(.9,.25,soft));
#endif
  vec3 gi = skyFill(vec3(0.,1.,0.))*mix(vec3(.18,.21,.30),vec3(1.),vA);
  vec3 c = lightIt(a, normalize(vN), V, gi, sh, .45, 0.);
  c += a*vec3(1.15,1.,.55)*SUN*.46*pow(sat(dot(V,uSun)*.5+.5),2.4)*sh*vT;
  gl_FragColor = vec4(haze(c,vP),1.);
}`,
});

/** Tiles of tufts that follow the camera. `heightAt(x, z)` is the village's ground. */
export function createClumps({ heightAt, quality }) {
  const object = new THREE.Group(), side = Math.ceil(2 * HALF / TILE); object.name = 'clumps';
  const gap = SPACING[quality] ?? SPACING.medium;
  const place = (geometry, spacing, seed) => {
    const R = rng(seed), n = Math.round(TILE / spacing), cell = TILE / n, a = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a.push((i + (j % 2) * 0.5 + 0.15 + R() * 0.6) * cell, (j + 0.15 + R() * 0.7) * cell, R(), R());
    geometry.setAttribute('iR', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); return geometry;
  };
  const layer = (wheat, from, to, geometry) => ({ wheat, from, to, geometry, material: clumpMaterial(wheat, [from, to]), pool: [] });
  const layers = [
    layer(false, 0, NEAR, place(tuft(10, LEAF, 0.022, 4), gap, 11)),
    layer(false, NEAR, OUTER, place(tuft(6, LEAF_FAR, 0.034, 4), gap, 11)),
    layer(true, 0, NEAR, place(sheaf(6, EAR, 0.036, 5, 8), gap * 1.5, 12)),
    layer(true, NEAR, OUTER, place(sheaf(6, EAR_FAR, 0.040, 3, 8), gap * 1.5, 12)),
  ];

  // What grows in each tile, read from the village's own planting map.
  const { data, width } = U.uCtrl.value.image, texel = width / (2 * HALF);
  const grows = [new Uint8Array(side * side), new Uint8Array(side * side)];
  for (let j = 0; j < width; j += 2) for (let i = 0; i < width; i += 2) {
    const k = (j * width + i) * 4; if (data[k + 2] <= 6) continue;
    grows[data[k + 1] >= 127 ? 1 : 0][Math.floor(j / texel / TILE) * side + Math.floor(i / texel / TILE)] = 1;
  }

  function lay({ x: cx, y: cy, z: cz }) {
    const reach = OUTER + TILE, first = (v) => Math.max(0, Math.floor((v - reach + HALF) / TILE)), last = (v) => Math.min(side - 1, Math.floor((v + reach + HALF) / TILE));
    for (const l of layers) l.used = 0;
    for (let j = first(cz); j <= last(cz); j++) for (let i = first(cx); i <= last(cx); i++) {
      const x = i * TILE - HALF, z = j * TILE - HALF, mx = x + TILE / 2, mz = z + TILE / 2, y = heightAt(mx, mz), d = Math.hypot(mx - cx, y - cy, mz - cz), half = TILE * 0.78;
      for (const l of layers) {
        if (!grows[l.wheat ? 1 : 0][j * side + i] || d - half > l.to || d + half < l.from) continue;
        let mesh = l.pool[l.used++];
        if (!mesh) {
          mesh = new THREE.Mesh(l.geometry, l.material); mesh.matrixAutoUpdate = false; mesh.renderOrder = 1;
          l.pool.push(mesh); object.add(mesh);
        }
        mesh.visible = true; mesh.matrix.makeTranslation(x, y, z); mesh.matrixWorld.copy(mesh.matrix);
      }
    }
    for (const l of layers) for (let i = l.used; i < l.pool.length; i++) l.pool[i].visible = false;
  }
  for (const l of layers) l.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(TILE / 2, 0.5, TILE / 2), TILE * 0.78 + 1);
  return { object, update: lay, dispose() { for (const l of layers) { l.geometry.dispose(); l.material.dispose(); } } };
}
