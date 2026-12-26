import * as THREE from 'three';
import { COMMON } from './glsl.js';
export const HALF = 1536, N = 1536, CELL = 2;

// ---------- data ----------
export async function inflate(packed) {
  return new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
function un16(u, n) { const o = new Float32Array(n * n), k = n * n; for (let y = 0; y < n; y++) { let a = 0; for (let x = 0; x < n; x++) { const i = y * n + x; a = (a + (u[i] << 8) + u[i + k]) & 65535; o[i] = a / 64 - 60; } } return o; }
function un8(u, n) { const o = new Uint8Array(n * n); for (let y = 0; y < n; y++) { let a = 0; for (let x = 0; x < n; x++) { const i = y * n + x; a = (a + u[i]) & 255; o[i] = a; } } return o; }

// ---------- shared uniforms ----------
const EL = 17 * Math.PI / 180, AZ = 35 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), -Math.cos(AZ) * Math.cos(EL));
export const G = {
  uSun: { value: SUN.clone() }, uSunCol: { value: new THREE.Vector3(3.1, 2.05, 1.12) }, uDawn: { value: 1 }, uCold: { value: 0 }, uWinter: { value: 0 }, uTime: { value: 0 }, uClip: { value: 0 }, uShadowOn: { value: 0 }, uSOff: { value: 0 },
  tNoise: { value: null }, tRel: { value: null }, tS: { value: null }, tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() },
  tH: { value: null }, tN: { value: null }, tLand: { value: null }, uFocus: { value: new THREE.Vector3() },
};
export function setDawn(d, cold = 0) { // 0: blue hour, 1: the sun has cleared the ridge
  G.uDawn.value = d; const e = (-1.5 + 18.5 * d) * Math.PI / 180;
  G.uSun.value.set(Math.sin(AZ) * Math.cos(e), Math.sin(e), -Math.cos(AZ) * Math.cos(e));
  const k = Math.pow(d, 1.5); const m = (a, b) => a + (b - a) * cold; G.uCold.value = cold; G.uSunCol.value.set(m(3.1, 2.35) * k, m(2.05, 2.12) * Math.pow(k, 1.12), m(1.12, 1.95) * Math.pow(k, 1.3)); G.uSOff.value = (1 - d) * 60;
}

// ---------- noise textures ----------
function rnd(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export { rnd };
function noise2D() {
  const S = 256, d = new Uint8Array(S * S * 4), R = rnd(5);
  const layer = f => { const g = new Float32Array(f * f).map(() => R()); return (x, y) => { x *= f / S; y *= f / S; const X = x | 0, Y = y | 0; let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => g[((b % f) * f) + (a % f)]; return (q(X, Y) * (1 - u) + q(X + 1, Y) * u) * (1 - v) + (q(X, Y + 1) * (1 - u) + q(X + 1, Y + 1) * u) * v; }; };
  const L = [8, 16, 32, 64, 128].map(layer), M = [12, 24, 48, 96].map(layer), K = [32, 64, 128].map(layer);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    d[i] = 255 * (L[0](x, y) * .5 + L[1](x, y) * .27 + L[2](x, y) * .15 + L[3](x, y) * .08);
    d[i + 1] = 255 * (M[0](x, y) * .5 + M[1](x, y) * .27 + M[2](x, y) * .15 + M[3](x, y) * .08);
    d[i + 2] = 255 * (K[0](x, y) * .5 + K[1](x, y) * .3 + K[2](x, y) * .2); d[i + 3] = 255 * R();
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function reliefOf(tex) { // slopes of the noise texture: xy from the broad channel, zw from the fine one
  const S = 256, s = tex.image.data, d = new Uint8Array(S * S * 4), q = (x, y, k) => s[(((y + S) % S) * S + (x + S) % S) * 4 + k];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; [[0, 5], [2, 2.2]].forEach(([k, g], j) => { d[i + j * 2] = 128 + Math.max(-127, Math.min(127, (q(x - 1, y, k) - q(x + 1, y, k)) * g)); d[i + j * 2 + 1] = 128 + Math.max(-127, Math.min(127, (q(x, y - 1, k) - q(x, y + 1, k)) * g)); }); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function noise3D() { // billowy cloud shapes: inverted cell noise over soft value noise, tileable
  const S = 64, d = new Uint8Array(S * S * S * 2), R = rnd(11);
  const cells = f => { const p = new Float32Array(f * f * f * 3).map(() => R()); return (x, y, z) => { x *= f / S; y *= f / S; z *= f / S; const X = x | 0, Y = y | 0, Z = z | 0; let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const a = X + i, b = Y + j, c = Z + k, q = (((c + f) % f) * f * f + ((b + f) % f) * f + (a + f) % f) * 3, u = a + p[q] - x, v = b + p[q + 1] - y, w = c + p[q + 2] - z, r = u * u + v * v + w * w; if (r < m) m = r; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const A = cells(4), B = cells(8), C = cells(16);
  for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i += 2) { const a = A(x, y, z), b = B(x, y, z), c = C(x, y, z); d[i] = 255 * Math.min(1, a * .62 + b * .26 + c * .12); d[i + 1] = 255 * Math.min(1, b * .55 + c * .45); }
  const t = new THREE.Data3DTexture(d, S, S, S); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export const W = { h: null, far: null, farN: 512, farHalf: 9600, land: null };
export function hAt(x, z) {
  const u = Math.min(N - 1.001, Math.max(0, (x + HALF) / CELL - .5)), v = Math.min(N - 1.001, Math.max(0, (z + HALF) / CELL - .5)), X = u | 0, Y = v | 0, a = u - X, b = v - Y, h = W.h, i = Y * N + X;
  return (h[i] * (1 - a) + h[i + 1] * a) * (1 - b) + (h[i + N] * (1 - a) + h[i + N + 1] * a) * b;
}
export async function loadWorld(data) {
  const [h, s, ao, fl, far] = await Promise.all([data.h, data.s, data.ao, data.flow, data.far].map(inflate));
  W.h = un16(h, N); const M = N / 2, S = un16(s, M), A = un8(ao, M), F = un8(fl, M); W.far = un16(far, data.farN); W.farN = data.farN; W.farHalf = data.farHalf; W.ao = A; W.S = S; W.M = M;
  let t = new THREE.DataTexture(W.h, N, N, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; G.tH.value = t;
  const sh = new Uint16Array(M * M); for (let i = 0; i < M * M; i++) sh[i] = THREE.DataUtils.toHalfFloat(S[i]);
  t = new THREE.DataTexture(sh, M, M, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; G.tS.value = t;
  const n = new Uint8Array(N * N * 4), H = W.h;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, l = H[x ? i - 1 : i], r = H[x < N - 1 ? i + 1 : i], u = H[y ? i - N : i], d = H[y < N - 1 ? i + N : i]; let a = (l - r) / 4, b = (u - d) / 4; const q = 127 / Math.sqrt(a * a + b * b + 1), k = (y >> 1) * M + (x >> 1);
    n[i * 4] = 128 + a * q; n[i * 4 + 1] = 128 + b * q; n[i * 4 + 2] = A[k]; n[i * 4 + 3] = F[k];
  }
  t = new THREE.DataTexture(n, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; G.tN.value = t;
  G.tNoise.value = noise2D(); G.tRel.value = reliefOf(G.tNoise.value); W.vol = noise3D();
}
export const SOURCE = new WeakMap(); // the parts a material was made from, so the golden act can rebuild it under the village's light
export function mat(o) { // ShaderMaterial with the shared light rig
  const { vs, fs, uniforms = {}, ...rest } = o;
  const m = new THREE.ShaderMaterial({ uniforms: { ...G, ...uniforms }, vertexShader: '#define VERT\n' + COMMON + vs, fragmentShader: COMMON + fs, ...rest }); SOURCE.set(m, o); return m;
}
// depth-only twin for the shadow pass
export function depthOf(m, fs) { const d = m.clone(); d.uniforms = m.uniforms; d.fragmentShader = fs || 'void main(){}'; if (fs) d.fragmentShader = COMMON + fs; d.side = THREE.DoubleSide; d.colorWrite = false; return d; }

// ---------- renderer ----------
const FS = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export class Rig {
  constructor(canvas, renderer) { // pass the game's own renderer to share its context
    const r = this.r = renderer || new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!globalThis.__keep, stencil: false, depth: false });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.shadowMap.enabled = false;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(45, 16 / 9, .3, 16000);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    this.sh = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType), format: THREE.RedFormat }); G.tShadow.value = this.sh.depthTexture;
    this.shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900); this.shRadius = 0; this.steps = { fog: 22, cloud: 44 }; this.scale = 1; this.reflect = true;
    const post = (fs, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    const v = () => ({ value: null });
    this.uVol = { ...G, tD: v(), tV: { value: W.vol }, uIP: { value: new THREE.Matrix4() }, uIV: { value: new THREE.Matrix4() }, uCloud: { value: 1 }, uMist: { value: 1 }, uFog: { value: 1 }, uSteps: { value: new THREE.Vector2() }, uCP: { value: new THREE.Vector3() } };
    this.mVol = post(VOL, this.uVol); this.mVol.vertexShader = FS;
    this.uComp = { tC: v(), tVol: v(), tD: v(), uNF: { value: new THREE.Vector2(.3, 16000) }, uVR: { value: new THREE.Vector2() } }; this.mComp = post(COMP, this.uComp);
    this.uDown = { t: v(), px: { value: new THREE.Vector2() }, first: { value: 0 } }; this.mDown = post(DOWN, this.uDown);
    this.uUp = { t: v(), px: { value: new THREE.Vector2() } }; this.mUp = post(UP, this.uUp); this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    this.uFin = { tC: v(), tB: v(), uTime: G.uTime, uFade: { value: 1 }, uFlash: { value: 0 }, uSpeed: { value: 0 }, uAsp: { value: 1 }, uBars: { value: 0 }, uExp: { value: 1 }, uSunP: { value: new THREE.Vector3() }, uVig: { value: 1 }, uSat: { value: 1.1 }, uGold: { value: 0 }, uVeil: { value: 0 }, uRaw: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } }; this.mFin = post(FIN, this.uFin);
  }
  size(w, h, pr = 1) {
    this.r.setPixelRatio(1); this.w = Math.max(2, Math.round(w * pr)); this.h = Math.max(2, Math.round(h * pr)); this.r.setSize(this.w, this.h, false); this.cam.aspect = w / h; this.uFin.uAsp.value = w / h;
    [this.main, this.a, this.vol, this.refl, ...(this.mips || [])].forEach(t => t && t.dispose());
    const T = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = T(this.w, this.h, { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(this.w, this.h, THREE.UnsignedIntType) });
    this.a = T(this.w, this.h); this.vol = T(this.w / 2, this.h / 2); this.refl = T(this.w / 2, this.h / 2, { depthBuffer: true }); this.mips = []; for (let i = 1; i < 7; i++) this.mips.push(T(this.w >> i, this.h >> i));
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.qs, this.qc); }
  bloomAndFinish(src0) { // glow, then the picture finish shared by both halves of the film
    let src = src0; this.mips.forEach((m, i) => { this.uDown.t.value = src.texture; this.uDown.px.value.set(1 / src.width, 1 / src.height); this.uDown.first.value = i ? 0 : 1; this.pass(this.mDown, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const s = this.mips[i]; this.uUp.t.value = s.texture; this.uUp.px.value.set(1 / s.width, 1 / s.height); this.pass(this.mUp, this.mips[i - 1]); }
    this.uFin.tC.value = src0.texture; this.uFin.tB.value = this.mips[0].texture; this.pass(this.mFin, this.target || null);
  }
  shadow() {
    G.uShadowOn.value = 0; if (!this.shRadius || G.uDawn.value < .3) return; const c = this.shCam, R = this.shRadius, f = G.uFocus.value;
    c.left = c.bottom = -R; c.right = c.top = R; c.position.copy(f).addScaledVector(G.uSun.value, 450); c.lookAt(f); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const tx = 2 * R / 2048, q = new THREE.Vector3().copy(f).applyMatrix4(c.matrixWorldInverse); c.left += q.x % tx; c.right += q.x % tx; 
    G.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const sw = []; this.scene.traverseVisible(o => { if (o.isMesh || o.isInstancedMesh) { if (o.userData.depth) { sw.push([o, o.material]); o.material = o.userData.depth; } else { sw.push([o, o.material, 1]); o.visible = false; } } });
    G.tShadow.value = null; this.r.setRenderTarget(this.sh); this.r.clear(); this.r.render(this.scene, c); sw.forEach(([o, m, h]) => { o.material = m; if (h) o.visible = true; });
    G.tShadow.value = this.sh.depthTexture; G.uShadowOn.value = 1;
  }
  render() {
    const { r, cam } = this; r.info.autoReset = false; r.info.reset(); cam.far = this.act ? 4200 : 16000; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.uFin.uGold.value = this.act ? 1 : 0;
    if (this.act) { this.act.prepare(this); r.setRenderTarget(this.main); r.clear(); r.render(this.act.scene, cam); this.stats = [r.info.render.triangles]; this.bloomAndFinish(this.main); return; }
    this.shadow();
    this.beforeView?.(cam);
    this.stats = [r.info.render.triangles]; if (this.water) {
      const on = this.reflect && cam.position.y < 130 && this.water.visible; this.water.material.uniforms.uHasR.value = on ? 1 : 0;
      if (on) {
        const m = this.mirror ||= new THREE.PerspectiveCamera(); m.copy(cam, false); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false;
        m.matrixWorld.copy(cam.matrixWorld).premultiply(new THREE.Matrix4().makeScale(1, -1, 1)); m.matrixWorld.multiply(new THREE.Matrix4().makeScale(1, -1, 1)); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(cam.projectionMatrix);
        // flipping both in world and in view keeps triangle winding, so culling still works; the lookup un-flips v
        G.uClip.value = 1; this.water.visible = false; const hid = (this.noReflect || []).filter(o => o.visible); hid.forEach(o => o.visible = false); this.onMirror?.(true, cam);
        r.setRenderTarget(this.refl); r.clear(); m.position.setFromMatrixPosition(m.matrixWorld); r.render(this.scene, m); hid.forEach(o => o.visible = true); this.onMirror?.(false, cam); this.water.visible = true; G.uClip.value = 0; this.water.material.uniforms.tR.value = this.refl.texture;
      }
    }
    this.stats.push(r.info.render.triangles); r.setRenderTarget(this.main); r.clear(); r.render(this.scene, cam);
    const u = this.uVol; u.tD.value = this.main.depthTexture; u.uIP.value.copy(cam.projectionMatrixInverse); u.uIV.value.copy(cam.matrixWorld); u.uCP.value.setFromMatrixPosition(cam.matrixWorld); u.uSteps.value.set(this.steps.fog, this.steps.cloud); this.pass(this.mVol, this.vol);
    const c = this.uComp; c.tC.value = this.main.texture; c.tVol.value = this.vol.texture; c.tD.value = this.main.depthTexture; c.uNF.value.set(cam.near, cam.far); c.uVR.value.set(this.vol.width, this.vol.height); this.pass(this.mComp, this.a);
    this.bloomAndFinish(this.a);
  }
  dispose() {
    const drop = m => [m].flat().forEach(q => q?.dispose?.());
    this.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); drop(o.material); drop(o.userData.depth); });
    [this.sh, this.main, this.a, this.vol, this.refl, ...this.mips].forEach(t => { t.depthTexture?.dispose(); t.dispose(); });
    [this.mVol, this.mComp, this.mDown, this.mUp, this.mFin, this.quad.geometry].forEach(q => q.dispose());
    for (const k in G) if (G[k].value?.isTexture) { G[k].value.dispose(); G[k].value = null; }
    W.vol.dispose(); for (const k of ['h', 's', 'S', 'ao', 'far', 'land', 'landPix', 'vol']) W[k] = null;
  }
}
const VOL = COMMON + `
varying vec2 vUv; uniform sampler2D tD; uniform sampler3D tV; uniform mat4 uIP,uIV; uniform float uCloud,uMist,uFog; uniform vec2 uSteps; uniform vec3 uCP;
#define LO 296.
#define HI 432.
float cover(vec2 p){ // the cloud sea lies over the northern peaks and thins out towards the valley
  float n=nz(p*.00042+.13).r; float c=mix(smoothstep(330.,980.,p.y+(n-.5)*620.),1.,uWinter); 
  return c*(.60+.62*smoothstep(.30,.68,nz(p*.0011+uTime*.0002).g));
}
float cloudD(vec3 p,bool fine){
  float h=(p.y-LO)/(HI-LO); if(h<0.||h>1.) return 0.;
  float c=cover(p.xz)*uCloud; if(c<.02) return 0.;
  vec3 w=vec3(uTime*2.2,0.,uTime*.9); float a=textureLod(tV,(p+w)*vec3(.0021,.0030,.0021),0.).r;
  float top=.40+.62*smoothstep(.35,.78,nz((p.xz+w.xz)*.0009).r+ .25*(a-.5)); float shape=smoothstep(0.,.10,h)*(1.-smoothstep(top-.30,top,h));
  float d=a*1.18*shape+c-1.10; if(d<=0.) return 0.;
  if(fine){float b=textureLod(tV,(p+w*1.6)*.0098,0.).g; float b2=textureLod(tV,(p+w*2.)*.027,0.).g; d-=((1.-b)*.30+(1.-b2)*.13)*(1.-sat(d*1.3));}
  return max(d,0.)*.15;
}
void main(){
  float z=texture(tD,vUv).r; vec4 q=uIP*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 v=q.xyz/q.w; float far=length(v); vec3 rd=normalize(mat3(uIV)*v); vec3 ro=uCP;
  bool isSky=z>=1.; float D=isSky?20000.:far;
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float mu=dot(rd,uSun); float ph=.42+1.25*pow(sat(mu*.5+.5),7.)+1.6*pow(sat(mu),40.);
  vec3 amb=skyBase(normalize(vec3(rd.x,abs(rd.y)*.4+.10,rd.z)));
  vec3 L=vec3(0.); float T=1.; vec4 fogOut;
  // --- valley haze and light shafts
  float end=min(D,1500.); float n=uSteps.x; float litAvg=0.,wt=0.; float t0=0.;
  for(float i=0.;i<n;i++){
    float a=(i+1.)/n; float t1=end*a*a; float t=mix(t0,t1,jit); float dt=t1-t0; t0=t1; vec3 p=ro+rd*t;
    float wet=nz(p.xz*.0023+uTime*.0016).r; float low=exp(-max(p.y,0.)/46.)*(.35+1.5*smoothstep(.38,.75,wet));
    float north=smoothstep(40.,420.,p.z);
    float den=(.00008+.00017*exp(-max(p.y-20.,0.)/150.)+.0021*low*uMist*mix(.16,1.,north)+.0011*north*uMist*exp(-max(p.y-60.,0.)/190.)*(.4+.9*nz(p.xz*.004+vec2(p.y*.006)).g))*uFog;
    float s=ridgeSun(p); float e=exp(-den*dt); vec3 c=amb*.50*mix(vec3(.72,1.02,1.05),vec3(1.),1.-north*.8)+uSunCol*.24*ph*s;
    L+=T*c*(1.-e); T*=e; litAvg+=s*dt; wt+=dt;
  }
  if(D>1500.){ float dd=min(D,9000.)-1500.; float y0=ro.y+rd.y*1500.; float k=rd.y; float H=170.; float od=abs(k)<.001?exp(-max(y0,0.)/H)*dd:(exp(-max(y0,0.)/H)-exp(-max(y0+k*dd,0.)/H))*H/k; od=od*mix(.00023,.00036,uCold)+dd*.000035; if(isSky) od=min(od,.9)*.55; float e=exp(-max(od,0.)*uFog); L+=T*(amb*.85+uSunCol*.10*ph)*(1.-e); T*=e; }
  // --- the sea of clouds
  if(uCloud>.01){
    float ta=(LO-ro.y)/rd.y,tb=(HI-ro.y)/rd.y; if(ta>tb){float x=ta;ta=tb;tb=x;} ta=max(ta,0.); tb=min(tb,min(D,5200.));
    if(tb>ta){
      float m=uSteps.y; vec3 C=vec3(0.); float K=1.; float len=tb-ta; float prev=ta; float dist=0.,dw=0.;
      for(float i=0.;i<m;i++){ if(K<.015) break;
        float a=(i+1.)/m; float nt=ta+len*mix(a,a*a,sat(len/900.)); float dt=nt-prev; float t=mix(prev,nt,jit); prev=nt; vec3 p=ro+rd*t;
        float d=cloudD(p,t<1600.); if(d<=0.) continue;
        float od=0.; od+=cloudD(p+uSun*14.,false)*18.; od+=cloudD(p+uSun*42.,false)*34.; od+=cloudD(p+uSun*95.,false)*62.;
        float h=(p.y-LO)/(HI-LO); float sun=(exp(-od*.62)+.36*exp(-od*.15))*(1.-.55*exp(-d*70.))*ridgeSun(p+vec3(0.,22.,0.));
        vec3 c=uSunCol*sun*(.24+.34*ph)+mix(vec3(.13,.17,.30),vec3(.34,.40,.55),sat(h*1.4))*mix(.25,1.,uDawn);
        float e=exp(-d*dt); C+=K*c*(1.-e); dist+=t*K*(1.-e); dw+=K*(1.-e); K*=e;
      }
      if(dw>0.){ dist/=dw; float hz=1.-exp(-dist*.00022); C=mix(C,(amb*1.0+uSunCol*.06*ph)*(1.-K),hz); }
      L=C+L*mix(K,1.,ro.y<LO?1.:0.)*1.; if(ro.y<LO) L=L-C+C*T; T*=K;
    }
  }
  gl_FragColor=vec4(L,T);
}`;
const COMP = `precision highp float; varying vec2 vUv; uniform sampler2D tC,tVol,tD; uniform vec2 uNF,uVR;
float lin(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
void main(){ vec3 c=texture2D(tC,vUv).rgb; float d=lin(texture2D(tD,vUv).r); vec4 s=vec4(0.); float w=0.; vec2 px=1./uVR;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 u=vUv+vec2(i,j)*px*1.05; float e=lin(texture2D(tD,u).r); float k=exp(-abs(e-d)/(d*.05+.4))*(i==0&&j==0?1.6:1.)+1e-4; s+=texture2D(tVol,u)*k; w+=k; }
  s/=w; c=c*s.a+s.rgb; if(!(c.r>=0.&&c.r<1e4&&c.g>=0.&&c.b>=0.)) c=s.rgb; gl_FragColor=vec4(c,1.); }`;
const DOWN = `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 g(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(24.)); if(first>.5){float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.2,l); c/=1.+.18*l;} return c;}
void main(){ gl_FragColor=vec4(g(vec2(0.))*.25+(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125+(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625,1.); }`;
const UP = `precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main(){ vec3 c=texture2D(t,vUv).rgb*.25; c+=(texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.125; c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb)*.0625; gl_FragColor=vec4(c*.86,1.); }`;
const FIN = `precision highp float; varying vec2 vUv; uniform sampler2D tC,tB; uniform float uTime,uFade,uFlash,uSpeed,uAsp,uBars,uExp,uVig,uSat,uGold,uVeil,uRaw; uniform vec3 uTint;
vec3 toneV(vec3 x){ x*=.80; return (x*(2.2*x+.10))/(x*(2.05*x+.86)+.17); } // the village's own curve
void main(){ vec2 u=vUv; vec2 c=u-.5; vec3 col;
  if(uSpeed>.001){ col=vec3(0.); float w=0.; float r=dot(c,c); float jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<7;i++){ float k=(float(i)+jt)/7.; col+=texture2D(tC,.5+c*(1.-uSpeed*r*k)).rgb; w+=1.; } col/=w; } else col=texture2D(tC,u).rgb;
  col+=texture2D(tB,u).rgb*mix(.10,.045,uGold); col*=uExp*uTint; col=mix(col,vec3(1.10,.90,.58)*2.1,uVeil);
  if(uRaw>.5){ gl_FragColor=vec4(max(col,0.)*uFade,1.); return; } // for a game that applies its own finish
  col=toneV(max(col,0.)); float l=dot(col,vec3(.25,.65,.10)); col=mix(vec3(l),col,uSat); col=mix(col,col*vec3(.93,.99,1.10),(1.-smoothstep(0.,.35,l))*.6);
  vec2 q=c*vec2(uAsp,1.)*.72; col*=1.-.20*uVig*smoothstep(.25,.95,length(q)); col=pow(clamp(col,0.,1.),vec3(1./2.2));
  col+= (fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5)-.5)/255.;
  col=mix(col,vec3(1.,.95,.84),uFlash); col*=uFade; float b=uBars*.5*max(0.,1.-uAsp/2.2); col*=smoothstep(b-.0008,b,u.y)*smoothstep(b-.0008,b,1.-u.y); gl_FragColor=vec4(col,1.); }`;
