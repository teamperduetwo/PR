// The mountains around the valley: three ranges of designed peaks with clear planes of light, shade and snow.
// Their shape, sun shadows and hollows are painted once into two pictures around the horizon, when the village loads.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { material, U } from '../../pieces/village/valley/shading.js';
import { rng } from './noise.js';

const INNER = 980, OUTER = 2330; // metres from the middle of the village
const SECTORS = 16, STEPS = 96, ROWS = 58; // steps around each sector, rows outward
const WIDTH = { low: 3072, medium: 6144, high: 8192 };

// Every peak: bearing in degrees east of north, distance, height, foot radius, spurs, range (0 near, 1 main, 2 back).
const MAIN = [
  [9, 1640, 385, 560, 5, 1], [-3, 1720, 285, 430, 4, 1], [-15, 1600, 335, 520, 5, 1], [-27, 1690, 255, 420, 4, 1], [-39, 1610, 310, 500, 5, 1],
  [21, 1700, 265, 440, 4, 1], [33, 1620, 325, 520, 5, 1], [46, 1700, 250, 430, 4, 1], [59, 1640, 290, 500, 5, 1],
  [-53, 1700, 250, 440, 4, 1], [-68, 1640, 270, 500, 5, 1], [74, 1700, 215, 460, 4, 1], [-86, 1690, 210, 470, 5, 1], [92, 1680, 200, 480, 5, 1],
  [2, 2080, 400, 480, 4, 2], [-21, 2090, 385, 470, 5, 2], [16, 2110, 360, 420, 4, 2], [-33, 2080, 345, 420, 4, 2], [27, 2090, 395, 460, 5, 2], [-9, 2120, 340, 380, 4, 2],
  [40, 2080, 355, 430, 5, 2], [-46, 2090, 365, 450, 4, 2], [53, 2100, 330, 430, 4, 2], [-60, 2090, 320, 430, 5, 2], [67, 2090, 300, 430, 5, 2], [-76, 2100, 290, 430, 4, 2], [83, 2090, 260, 430, 4, 2],
];
function allPeaks() {
  const R = rng(41), list = [...MAIN];
  // Wooded foothills run all the way round; behind the village's southern rise only these remain.
  for (let b = -180; b < 180; b += 11.25) {
    const north = Math.cos(b * Math.PI / 180) * 0.5 + 0.5;
    list.push([b + (R() - 0.5) * 7, 1230 + R() * 110, 62 + R() * 48 + 26 * north, 250 + R() * 90, 3 + Math.floor(R() * 2), 0]);
    if (Math.abs(b) > 95) list.push([b + 5 + (R() - 0.5) * 6, 1650 + R() * 160, 105 + R() * 70, 420 + R() * 80, 4, 0.5]);
  }
  return list;
}

// The mountains are lit a little more from the south-west than the valley is, so the sides we see carry the shape.
const KEY = { value: new THREE.Vector3(-0.80, 0.50, 0.22).normalize() };

const POLAR = `const float R0 = ${INNER}.0, R1 = ${OUTER}.0;
vec2 fromUv(vec2 uv){ float a = uv.x*6.2831853, r = mix(R0,R1,uv.y); return vec2(sin(a),-cos(a))*r; }
vec2 toUv(vec2 p){ return vec2(fract(atan(p.x,-p.y)/6.2831853+1.), (length(p)-R0)/(R1-R0)); }`;
const PASS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** Paints height (metres), range, and how close to a crest each place is. */
const shapePass = (peaks) => new THREE.ShaderMaterial({
  vertexShader: PASS, depthTest: false, depthWrite: false,
  uniforms: {
    uNoise: U.uNoise,
    uA: { value: peaks.map(([b, d, h, r]) => { const a = b * Math.PI / 180; return new THREE.Vector4(Math.sin(a) * d, -Math.cos(a) * d, h, r); }) },
    uB: { value: peaks.map(([, , , , spurs, range], i) => new THREE.Vector4(spurs, range, (i * 0.618) % 1, 0)) },
  },
  fragmentShader: /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uNoise; uniform vec4 uA[${peaks.length}], uB[${peaks.length}]; ${POLAR}
float tri(float x){ return abs(fract(x)-.5)*2.; }
float n2(vec2 p){ return textureLod(uNoise, p, 0.).g; }
void main(){
  vec2 p = fromUv(vUv);
  // Bend the plan a little, so crests wander and no two faces are alike.
  vec2 w = p + (vec2(n2(p*.00055), n2(p*.00055+.43))-.5)*190. + (vec2(n2(p*.0021+.2), n2(p*.0021+.7))-.5)*46.;
  float best = 0., range = 0., crest = 0.;
  for(int i=0;i<${peaks.length};i++){
    vec2 q = w-uA[i].xy; float R = uA[i].w, r = length(q); if(r > R*1.05) continue;
    float a = atan(q.y,q.x)/6.2831853, k = uB[i].x, s = uB[i].z;
    // Spurs run down from the summit; between them the faces are nearly flat planes.
    float big = tri(a*k+s), small = tri(a*k*3.+s*5.+r/R*.35);
    float e = r/R*(1.+.62*big+.17*small*smoothstep(.10,.45,r/R));
    float soft = uB[i].y < .75 ? 1.12 : 1.36;
    float h = uA[i].z*pow(max(0.,1.-e), soft);
    if(h > best){ best = h; range = uB[i].y; crest = 1.-big; }
  }
  // Broken ledges, only where the ground is high.
  best += (tri(n2(p*.0036)*2.)-.5)*9.*smoothstep(60.,220.,best);
  gl_FragColor = vec4(best, range, crest, 1.);
}`,
});

/** Paints slope, sun shadow and hollows from the finished shape. */
const lightPass = (shape, width, height) => new THREE.ShaderMaterial({
  vertexShader: PASS, depthTest: false, depthWrite: false,
  uniforms: { uShape: { value: shape }, uSun: KEY, uPx: { value: new THREE.Vector2(1 / width, 1 / height) } },
  fragmentShader: /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D uShape; uniform vec3 uSun; uniform vec2 uPx; ${POLAR}
float H(vec2 p){ return texture2D(uShape, toUv(p)).r; }
void main(){
  vec2 p = fromUv(vUv); float h = texture2D(uShape, vUv).r, e = max(length(p)*6.2831853*uPx.x, 3.);
  vec3 N = normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)), 2.*e, H(p-vec2(0.,e))-H(p+vec2(0.,e))));
  float lit = 1.; vec2 d = normalize(uSun.xz); float rise = uSun.y/length(uSun.xz);
  for(int i=1;i<=40;i++){ float s = 5.+float(i*i)*.55; lit = min(lit, sat01((h+rise*s-H(p+d*s))/(2.+s*.035)+.5)); }
  float around = 0.; for(int i=0;i<12;i++){ float a = float(i)*.5236; around += H(p+vec2(cos(a),sin(a))*(mod(float(i),2.)<.5?22.:58.)); }
  float hollow = clamp((h-around/12.)/22.+.5, 0., 1.);
  gl_FragColor = vec4(N.x*.5+.5, N.z*.5+.5, lit, hollow);
}`.replace('float H(', 'float sat01(float x){ return clamp(x,0.,1.); }\nfloat H('),
});

const rangeMaterial = (shape, light) => material({
  uniforms: { uShape: { value: shape }, uLight: { value: light }, uKey: KEY },
  vs: /* glsl */`
uniform sampler2D uShape; varying vec3 vP; varying vec2 vQ;
void main(){ vQ = uv; vec4 s = textureLod(uShape, uv, 0.); vP = vec3(position.x, s.r-2., position.z); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
  fs: /* glsl */`
uniform sampler2D uShape, uLight; uniform vec3 uKey; varying vec3 vP; varying vec2 vQ;
float edge(float v, float w){ float f = max(fwidth(v), w); return smoothstep(-f, f, v); }
void main(){
  vec4 s = texture2D(uShape, vQ), l = texture2D(uLight, vQ); vec2 nx = l.xy*2.-1.; vec3 N = vec3(nx.x, sqrt(max(.02, 1.-dot(nx,nx))), nx.y);
  vec3 V = normalize(vP-cameraPosition); float h = vP.y, range = s.g, back = smoothstep(1.2,1.8,range);
  float n = texture2D(uNoise, vP.xz*.0061).g, fine = texture2D(uNoise, vec2(vQ.x*190., h*.012)).g, grain = texture2D(uNoise, vec2(vQ.x*700., h*.045)).r;
  // Two clear tones of sun, with one softer step between them.
  float sun = l.z*(.45*edge(dot(N,uKey)-.06,.09)+.55*edge(dot(N,uKey)-.42,.14)); sun *= mix(.72,1.,cloudShade(vP));
  float sky = mix(.62, 1.06, l.w);
  // Snow lies on the gentler planes and in the gullies, and thins out downhill with a drawn edge.
  float line = h - (128.+60.*(n-.5)) + (N.y-.72)*170. - (l.w-.5)*60. + (fine-.5)*30. + (grain-.5)*5. + 90.*smoothstep(190.,290.,h);
  float snow = edge(line, 2.);
  vec3 rockLit = mix(vec3(.66,.55,.45), vec3(.76,.64,.51), fine), rockDim = vec3(.27,.36,.52);
  vec3 snowLit = vec3(1.52,1.31,1.03), snowDim = mix(vec3(.43,.59,.88), vec3(.60,.74,.96), l.w);
  vec3 lit = mix(rockLit, snowLit, snow), dim = mix(rockDim, snowDim, snow);
  // Woods climb the lower slopes in pointed tongues, higher in the hollows.
  float wood = edge(96.+38.*(n-.5)-(l.w-.5)*46.+(fine-.5)*34.+(grain-.5)*20.-h, 2.);
  float tuft = texture2D(uNoise, vec2(vQ.x*520., h*.030)).a;
  vec3 woodLit = mix(vec3(.15,.27,.10), vec3(.27,.37,.12), smoothstep(.45,.62,tuft)), woodDim = mix(vec3(.050,.125,.110), vec3(.085,.175,.130), smoothstep(.45,.62,tuft));
  lit = mix(lit, woodLit, wood); dim = mix(dim, woodDim, wood);
  // Open meadows between the woods on the foothills.
  float mead = wood*edge(.36-texture2D(uNoise, vP.xz*.0043+.6).g, .01)*step(range,.75); lit = mix(lit, vec3(.40,.47,.13), mead); dim = mix(dim, vec3(.13,.24,.10), mead);
  float plain = edge(17.+(n-.5)*26.+(fine-.5)*8.-h, 2.); lit = mix(lit, vec3(.42,.46,.12), plain); dim = mix(dim, vec3(.15,.24,.10), plain);
  vec3 c = mix(dim*sky, lit*mix(.86,1.05,l.w), sun);
  if(uClay>.5) c = vec3(.50,.47,.43)*(.45+.8*sun);
  // Air gathers in layers: each range stands clear of the one behind it, and every foot fades into mist.
  float foot = exp(-max(h,0.)/mix(30., 80., smoothstep(.2,1.,range)));
  float air = mix(mix(.42,.26,smoothstep(.5,1.,range)), .60, back); air = air+(1.-air)*foot*mix(.30,.42,smoothstep(.4,1.,range));
  // The foothills carry on the cool tone of the hills before them. Mist at the feet and the ranges behind stay pale.
  vec3 tone = mix(hazeColor(V), vec3(.52,.69,.82), .55*(1.-smoothstep(.5,1.,range))*(1.-foot)+.22*back);
  gl_FragColor = vec4(mix(c, tone, air), 1.);
}`,
});

/** One slice of the ring. Its height comes from the painted shape. */
function sector(index) {
  const position = [], uv = [], ix = [], w = STEPS + 1;
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= STEPS; i++) {
    const u = (index + i / STEPS) / SECTORS, v = j / ROWS, a = u * Math.PI * 2, r = INNER + (OUTER - INNER) * v;
    position.push(Math.sin(a) * r, 0, -Math.cos(a) * r); uv.push(u, v);
    if (i && j) { const k = j * w + i; ix.push(k - w - 1, k - w, k - 1, k - w, k, k - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  g.computeBoundingSphere(); g.boundingSphere.center.y = 180; g.boundingSphere.radius += 260;
  return g;
}

export function createMountains({ renderer, quality }) {
  const width = Math.min(WIDTH[quality] ?? WIDTH.medium, renderer.capabilities.maxTextureSize), height = quality === 'low' ? 384 : 768;
  const paint = (type, w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }); t.texture.anisotropy = 4; return t; };
  const shape = paint(THREE.HalfFloatType, width, height), light = paint(THREE.UnsignedByteType, width, height);
  const before = renderer.getRenderTarget(), quad = new FullScreenQuad();
  for (const [target, pass] of [[shape, () => shapePass(allPeaks())], [light, () => lightPass(shape.texture, width, height)]]) {
    quad.material = pass(); renderer.setRenderTarget(target); quad.render(renderer); quad.material.dispose();
  }
  renderer.setRenderTarget(before); quad.dispose();

  const object = new THREE.Group(), look = rangeMaterial(shape.texture, light.texture); object.name = 'mountains';
  for (let i = 0; i < SECTORS; i++) object.add(new THREE.Mesh(sector(i), look));
  return { object, dispose() { for (const m of object.children) m.geometry.dispose(); look.dispose(); shape.dispose(); light.dispose(); } };
}

const clear = (r) => THREE.MathUtils.smoothstep(r, 820, 1150);
const SUNK = -7; // below the plain that the ranges stand on
/** Height of the far land at (x, z) once the ranges have replaced it: `y` is what it was. */
export const levelled = (x, z, y) => THREE.MathUtils.lerp(y, SUNK, clear(Math.hypot(x, z)));

/** Lowers the village's own far land where the new ranges stand, and drops what they hide. */
export function clearFarLand(mesh) {
  const { position, normal } = mesh.geometry.attributes, { index } = mesh.geometry, kept = [];
  const radius = (i) => Math.hypot(position.getX(i), position.getZ(i));
  for (let i = 0; i < position.count; i++) {
    const k = clear(radius(i)); if (!k) continue;
    position.setY(i, THREE.MathUtils.lerp(position.getY(i), SUNK, k));
    const n = new THREE.Vector3().fromBufferAttribute(normal, i).lerp(new THREE.Vector3(0, 1, 0), k).normalize(); normal.setXYZ(i, n.x, n.y, n.z);
  }
  for (let i = 0; i < index.count; i += 3) { const a = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (a.some((v) => radius(v) < 1500)) kept.push(...a); }
  mesh.geometry.setIndex(kept); position.needsUpdate = normal.needsUpdate = true;
}
