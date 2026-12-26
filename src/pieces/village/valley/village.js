// The village as a self-contained world piece. It needs a renderer once, to draw its sun map, and the camera
// position each frame, to lay grass around the viewer. It owns no loop, camera, input or post effects.
import * as THREE from 'three';
import { HALF, WATER, height, masks, trees, PLACES, HOUSES, BYRES, PENS, NESTS, riverDist, FENCES, MOUND } from './world.js';
import { rng, noise, lerp, clamp, smooth } from './noise.js';
import { SUN_DIR, SUN, SKY_TOP } from './palette.js';
import { buildVillage } from './models.js';
import { makeSpecies, leafTexture } from './flora.js';
import { U, noiseTexture, propMat, terrainMat, treeMat, strandMat, grassMat, flowerMat, skyMat, waterMat, material } from './shading.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// bake: optional { gi, ao } as ArrayBuffers (assets/gi.bin and ao.bin); without it the text copy in bake.js is loaded.
// quality: 'low' | 'medium' | 'high' changes how much grass and how many trees are drawn.
export async function create({ renderer, onProgress = () => {}, bake: baked = null, painted = null, quality = 'high' }) {
const QK = { low: 0.45, medium: 0.72, high: 1 }[quality] ?? 1;
const object = new THREE.Group(); object.name = 'village';
const step = async (label, pct) => { onProgress(pct / 100, label); await new Promise(r => setTimeout(r, 0)); };
await step('Shaping the land', 6);
U.uNoise.value = noiseTexture();
const NH = 401, hs = new Float32Array(NH * NH); for (let j = 0; j < NH; j++) for (let i = 0; i < NH; i++) hs[j * NH + i] = height(i - 200, j - 200);
const H = (x, z) => { const a = clamp(x + 200, 0, 399.99), b = clamp(z + 200, 0, 399.99), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * NH + i; return lerp(lerp(hs[k], hs[k + 1], u), lerp(hs[k + NH], hs[k + NH + 1], u), v); };
{ // height texture is sampled at (x/400+.5); 400 texels centred on half metres keep it aligned
  const n = 400, d = new Uint16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = THREE.DataUtils.toHalfFloat(H(i - 199.5, j - 199.5));
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uHeight.value = t;
}
await step('Laying paths and meadows', 16);
const CN = 800, ctrl = new Uint8Array(CN * CN * 4);
for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { const x = (i + 0.5) / 2 - 200, z = (j + 0.5) / 2 - 200, m = masks(x, z, H(x, z)), k = (j * CN + i) * 4; ctrl[k] = clamp(m.pd / 8 + 0.25) * 255; ctrl[k + 1] = m.gold * 255; ctrl[k + 2] = clamp(m.g / 1.3) * 255; ctrl[k + 3] = m.dirt * 255; }
const tex = (d, w, h, f) => { const t = new THREE.DataTexture(d, w, h, f); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
U.uCtrl.value = tex(ctrl, CN, CN, THREE.RGBAFormat);
const bakeN = b => Math.round(Math.sqrt(b.byteLength));
let bake = baked ? { AO_N: bakeN(baked.ao), AO: baked.ao, GI: baked.gi } : null; if (!bake) try { bake = await import('./bake.js'); } catch (e) { console.warn('no baked light', e); }
const unb = s => typeof s !== 'string' ? new Uint8Array(s) : Uint8Array.from(atob(s), c => c.charCodeAt(0));
{ const N = bake ? bake.AO_N : 1; U.uCtrl2.value = tex(bake ? unb(bake.AO) : new Uint8Array([255]), N, N, THREE.RedFormat); }

const terrain = terrainMat();
{ // near square, then rings out to the hills
  const g = new THREE.BufferGeometry(), p = [], n = [], f = [], ix = []; for (let j = 0; j < NH; j++) for (let i = 0; i < NH; i++) { p.push(i - 200, hs[j * NH + i], j - 200); const v = V(H(i - 201, j - 200) - H(i - 199, j - 200), 2, H(i - 200, j - 201) - H(i - 200, j - 199)).normalize(); n.push(v.x, v.y, v.z); f.push(0); }
  // split in tiles so off-screen ground is skipped
  const set = (g, p, n, f) => { g.setAttribute('position', p); g.setAttribute('normal', n); g.setAttribute('far', f); }; const P = new THREE.Float32BufferAttribute(p, 3), Nn = new THREE.Float32BufferAttribute(n, 3), F = new THREE.Float32BufferAttribute(f, 1);
  for (let a = 0; a < 400; a += 50) for (let b = 0; b < 400; b += 50) { const t = new THREE.BufferGeometry(), id = []; for (let j = b; j < b + 50; j++) for (let i = a; i < a + 50; i++) { const k = j * NH + i; id.push(k, k + NH, k + 1, k + 1, k + NH, k + NH + 1); } set(t, P, Nn, F); t.setIndex(id); t.boundingSphere = new THREE.Sphere(V(a - 175, H(a - 175, b - 175), b - 175), 45); object.add(new THREE.Mesh(t, terrain)); }
  const rs = []; for (let r = 188; r < 2600; r *= 1.035) rs.push(r); const A = 420, fp = [], fn = [], ff = [], fi = []; rs.forEach((r, j) => { for (let i = 0; i <= A; i++) { const a = i / A * 6.28319, x = Math.cos(a) * r, z = Math.sin(a) * r, inside = Math.max(Math.abs(x), Math.abs(z)) < 190; fp.push(x, height(x, z) - (inside ? 1.2 : 0.12), z); const e = r * 0.012, w = V(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); fn.push(w.x, w.y, w.z); ff.push(1); if (j && i) { const c = j * (A + 1) + i, d = c - A - 1; fi.push(d - 1, d, c - 1, d, c, c - 1); } } });
  set(g, new THREE.Float32BufferAttribute(fp, 3), new THREE.Float32BufferAttribute(fn, 3), new THREE.Float32BufferAttribute(ff, 1)); g.setIndex(fi); const m = new THREE.Mesh(g, terrain); m.frustumCulled = false; object.add(m);
}
await step('Raising the hall', 34);
const village = buildVillage(), pm = propMat(painted), strands = { p: [], d: [], q: [] }, props = []; let off = 0; const giAll = bake ? unb(bake.GI) : null, SR = rng(6);
for (const { name, k } of village) {
  const g = k.geometry(), n = k.p.length / 3; g.setAttribute('gi', new THREE.BufferAttribute(giAll && giAll.length >= (off + n) * 3 ? giAll.slice(off * 3, (off + n) * 3) : new Uint8Array(n * 3).fill(150), 3, true)); off += n;
  const m = new THREE.Mesh(g, pm); m.name = name; g.computeBoundingSphere(); object.add(m); props.push(m);
  for (const b of k.blades) { strands.p.push(b[0], b[1], b[2]); strands.d.push(b[3], b[4], b[5]); strands.q.push(b[6], b[7], SR(), SR()); } k.blades = null;
}
if (giAll && giAll.length !== off * 3) console.warn('baked light is out of date: run tools/bake.mjs', giAll.length / 3, off);
const bladeGeo = (rows) => { const p = [], ix = []; for (let i = 0; i < rows; i++) { const t = i / rows; p.push(-0.5, t, 0, 0.5, t, 0); } p.push(0, 1, 0); for (let i = 0; i < rows - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); const l = (rows - 1) * 2; ix.push(l, l + 1, l + 2); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
{ const g = bladeGeo(2); for (const [n, a, s] of [['iP', strands.p, 3], ['iD', strands.d, 3], ['iQ', strands.q, 4]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), s)); const m = new THREE.Mesh(g, strandMat()); m.frustumCulled = false; object.add(m); }

await step('Growing the woods', 56);
const T = trees(), sp = makeSpecies(), leaf = leafTexture(), berry = leafTexture(true), casters = [];
const inst = (geo, list, mat, dmat) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const a = [], b = []; let c = V(0, 0, 0); for (const t of list) { a.push(t.x, t.y, t.z, t.s); b.push(t.r, t.t, 0, 0); c.add(V(t.x, t.y + 6, t.z)); } c.divideScalar(list.length); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iVar', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); g.boundingSphere = new THREE.Sphere(c, Math.max(...list.map(t => c.distanceTo(V(t.x, t.y + 6, t.z)))) + 14); const m = new THREE.Mesh(g, mat); object.add(m); if (dmat) casters.push([m, dmat]); return m; };
const tm = [0, 1, 2, 3].map(k => treeMat(leaf, { kind: k })), td = treeMat(leaf, { depth: true });
const cellOf = t => Math.floor((Math.atan2(t.z, t.x) + 3.1416) / 6.2832 * 10) % 10;
for (let k = 0; k < 4; k++) for (let v = 0; v < 3; v++) {
  const all = T.near.filter(t => t.k === k && t.v === v), geoN = sp.near[k][v].geometry(), geoM = sp.mid[k] && sp.mid[k][v].geometry();
  const by = (l, g) => { const m = new Map(); l.forEach(t => { const c = cellOf(t); (m.get(c) || m.set(c, []).get(c)).push(t); }); m.forEach(q => inst(g, q, tm[k], td)); };
  const close = t => !geoM || QK === 1 && (Math.hypot(t.x, t.z) < 88 || Math.hypot(t.x - 12, t.z - 106) < 40); by(all.filter(close), geoN); by(all.filter(t => !close(t)), geoM);
}
for (let k = 0; k < 2; k++) for (const [d0, d1, q] of [[0, 430, 0], [430, 9e9, 1]]) { const g = sp.far[k][q].geometry(), m = new Map(); T.far.filter((t, i) => (QK === 1 || i % 20 < QK * 20) && t.k === k && Math.hypot(t.x, t.z) >= d0 && Math.hypot(t.x, t.z) < d1).forEach(t => { const c = Math.floor((Math.atan2(t.z, t.x) + 3.1416) / 6.2832 * 14) % 14; (m.get(c) || m.set(c, []).get(c)).push(t); }); m.forEach(q => inst(g, q, tm[k], td)); }
{ const m = new THREE.Mesh(sp.rowan.geometry(), treeMat(berry, { kind: 4, inst: false })); m.position.set(0, H(0, 0) - 0.15, 0); m.updateMatrixWorld(); object.add(m); casters.push([m, treeMat(berry, { kind: 4, depth: true, inst: false })]); }

await step('Sowing grass and barley', 76);
const LODS = [{ s: 9, n: 3400 * QK | 0, r0: -9, r1: 28, rows: 4 }, { s: 18, n: 3000 * QK | 0, r0: 24, r1: 86, rows: 2 }, { s: 36, n: 2900 * QK | 0, r0: 78, r1: 215, rows: 1 }];
LODS.forEach((L, l) => { const g = bladeGeo(L.rows), R = rng(20 + l), a = new Float32Array(L.n * 4); for (let i = 0; i < L.n; i++) { let x = R(), z = R(); if (l === 0) { const c = Math.floor(R() * 260), q = rng(c + 5), cx = q(), cz = q(); x = ((cx + (R() - 0.5) * 0.09) % 1 + 1) % 1; z = ((cz + (R() - 0.5) * 0.09) % 1 + 1) % 1; if (i % 3 === 0) { x = R(); z = R(); } } a[i * 4] = x * L.s; a[i * 4 + 1] = z * L.s; a[i * 4 + 2] = R(); a[i * 4 + 3] = R(); }
  g.setAttribute('iR', new THREE.InstancedBufferAttribute(a, 4)); g.boundingSphere = new THREE.Sphere(V(L.s / 2, 0.5, L.s / 2), L.s * 0.72 + 1.5); L.m = grassMat(l); L.m.uniforms.uRange.value.set(L.r0, L.r1); L.g = g; L.pool = [];
  // skip tiles without any grass
  const w = Math.ceil(400 / L.s); L.w = w; L.has = new Uint8Array(w * w); L.y = new Float32Array(w * w); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let any = 0; for (let b = 0; b < L.s; b += 2) for (let c = 0; c < L.s; c += 2) { const x = Math.min(799, (i * L.s + b) * 2), z = Math.min(799, (j * L.s + c) * 2); if (ctrl[(z * CN + x) * 4 + 2] > 6) any = 1; } L.has[j * w + i] = any; L.y[j * w + i] = H(i * L.s - 200 + L.s / 2, j * L.s - 200 + L.s / 2); } });
function layGrass(c) {
  for (const L of LODS) { let used = 0; const r = L.r1 + L.s, i0 = Math.max(0, Math.floor((c.x - r + 200) / L.s)), i1 = Math.min(L.w - 1, Math.floor((c.x + r + 200) / L.s)), j0 = Math.max(0, Math.floor((c.z - r + 200) / L.s)), j1 = Math.min(L.w - 1, Math.floor((c.z + r + 200) / L.s));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * L.w + i; if (!L.has[k]) continue; const x = i * L.s - 200, z = j * L.s - 200, d = Math.hypot(x + L.s / 2 - c.x, z + L.s / 2 - c.z, L.y[k] - c.y), h = L.s * 0.75; if (d - h > L.r1 || d + h < L.r0) continue;
      let m = L.pool[used]; if (!m) { m = new THREE.Mesh(L.g, L.m); m.matrixAutoUpdate = false; m.renderOrder = 1; object.add(m); L.pool.push(m); } m.visible = true; m.matrix.makeTranslation(x, L.y[k], z); m.matrixWorld.copy(m.matrix); used++; }
    for (let i = used; i < L.pool.length; i++) L.pool[i].visible = false; } }
{ // flowers in drifts
  const p = [], uv = [], ix = []; p.push(-0.012, 0, 0, 0.012, 0, 0, 0, 1, 0); uv.push(0, 0, 0, 0, 0, 0); ix.push(0, 1, 2); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, b = p.length / 3; for (const [q, r, y] of [[0, 0.015, 0], [-0.42, 0.085, 0.022], [0, 0.115, 0.012], [0.42, 0.085, 0.022]]) { p.push(Math.cos(a + q) * r, y, Math.sin(a + q) * r); uv.push(0.7, 0); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } { const b = p.length / 3; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p.push(Math.cos(a) * 0.034, 0.02, Math.sin(a) * 0.034); uv.push(1, 0); } p.push(0, 0.04, 0); uv.push(1, 0); for (let i = 0; i < 6; i++) ix.push(b + i, b + (i + 1) % 6, b + 6); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const R = rng(3), a = [], b = [], pal = [[.74, .69, .58], [.74, .69, .58], [.46, .06, .04], [.12, .17, .42], [.62, .40, .08], [.32, .15, .30]];
  for (let i = 0; i < 90000 && a.length < 4 * 3600 * QK; i++) { const x = (R() * 2 - 1) * 130, z = (R() * 2 - 1) * 125, n = noise(x * 0.075 + 30, z * 0.075), c = noise(x * 0.05 + 90, z * 0.05 + 8); if (n < 0.6 + R() * 0.14) continue; const k = (Math.floor((z + 200) * 2) * CN + Math.floor((x + 200) * 2)) * 4, gh = ctrl[k + 2] / 255 * 1.3; if (gh < 0.13 || ctrl[k + 1] > 150 || H(x, z) < 0) continue; const col = pal[Math.floor(clamp(c * 1.5 - 0.25, 0, 0.999) * 6)]; a.push(x, H(x, z), z, gh * (0.85 + R() * 0.5) + 0.06); b.push(...col, R()); }
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(b), 4)); const m = new THREE.Mesh(g, flowerMat()); m.frustumCulled = false; object.add(m); }

// sky, river, smoke, mist, drifting seeds, birds
{ const s = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), skyMat()); s.frustumCulled = false; s.renderOrder = 2; object.add(s); }
{ const g = new THREE.PlaneGeometry(1500, 1500, 1, 1).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, waterMat()); m.position.set(0, WATER, 0); m.updateMatrixWorld(); m.renderOrder = 3; object.add(m); }
const puffTex = `float puff(vec2 u, float s){ float r=length(u); float n=texture2D(uNoise,u*.16+s).g*.7+texture2D(uNoise,u*.4+s*2.+vec2(0.,uTime*.01)).a*.3; return smoothstep(1.,.15,r+(n-.5)*.9); }`;
const sprites = (list, vs, fs, order) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); const m = new THREE.Mesh(g, material({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vs, fs })); m.frustumCulled = false; m.renderOrder = order; object.add(m); return m; };
{ // chimney smoke
  const L = []; for (const [b, lx, top] of [[HOUSES[0], -4.2, 8.6], [HOUSES[1], 3.1, 7.1], [HOUSES[2], 2.75, 7.1]]) { const x = b.x + Math.cos(b.r) * lx, z = b.z - Math.sin(b.r) * lx, y = H(b.x, b.z) + top; for (let i = 0; i < 16; i++) L.push(x, y, z, i / 16); }
  sprites(L, `attribute vec4 iP; varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ float t=fract(iP.w+uTime*.045); vec3 c=iP.xyz+vec3(5.5*t*t+sin(t*9.+iP.x)*.35*t, 9.*t, 2.*t*t); float s=.32+2.1*t; vec4 v=viewMatrix*vec4(c,1.); v.xy+=position.xy*s; vU=position.xy; vP=c; vK=iP.w*7.+iP.x; vA=smoothstep(0.,.08,t)*pow(1.-t,1.4); gl_Position=projectionMatrix*v; }`, puffTex + `varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ float a=puff(vU,vK)*vA*.42; vec3 c=mix(vec3(.62,.66,.76),vec3(1.12,.98,.80),sat(-vU.x*.4+vU.y*.35+.55)); gl_FragColor=vec4(haze(c,vP),a); }`, 6);
}
{ // low mist over the river and along the woods: separates the layers
  const R = rng(9), L = []; for (let i = 0; i < 400 && L.length < 4 * 80; i++) { const x = -180 + R() * 400, z = -190 + R() * 190, rd = riverDist(x, z); if (rd < 24 || z < -106 || x < -122) if (Math.hypot(x, z) > 85) L.push(x, height(x, z) + 1.6, z, R()); }
  sprites(L, `attribute vec4 iP; varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ vec3 c=iP.xyz; c.x+=sin(uTime*.05+iP.w*20.)*5.; vec4 v=viewMatrix*vec4(c,1.); v.xy+=position.xy*vec2(26.,5.5)*(.7+iP.w*.6); vU=position.xy; vP=c; vK=iP.w*9.; vA=smoothstep(30.,95.,-v.z); gl_Position=projectionMatrix*v; }`, puffTex + `varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ if(uClay>.5) discard; vec3 V=normalize(vP-cameraPosition); float a=puff(vU,vK)*vA*.20; gl_FragColor=vec4(hazeColor(V)*1.04,a); }`, 5);
}
{ // warm breath over the curled rise in the wheat
  const R = rng(31), L = []; for (let i = 0; i < 26; i++) { const a = 0.5 + R() * 4.7, x = MOUND.x + Math.cos(a) * 5, z = MOUND.z + Math.sin(a) * 4.4; L.push(x, height(x, z) + 0.6, z, i / 26); }
  sprites(L, `attribute vec4 iP; varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ float t=fract(iP.w+uTime*.035); vec3 c=iP.xyz+vec3(2.2*t*t+sin(t*7.+iP.x)*.4,3.8*t,.8*t*t); vec4 v=viewMatrix*vec4(c,1.); v.xy+=position.xy*vec2(.55+1.5*t,.6+1.5*t); vU=position.xy; vP=c; vK=iP.w*8.; float breath=.72+.28*sin(uTime*.9); vA=smoothstep(0.,.2,t)*pow(1.-t,1.2)*breath*smoothstep(2.,9.,-v.z); gl_Position=projectionMatrix*v; }`, puffTex + `varying vec2 vU; varying vec3 vP; varying float vA,vK; void main(){ if(uClay>.5) discard; float a=puff(vU,vK)*vA*.52; gl_FragColor=vec4(haze(vec3(1.55,1.12,.66),vP),a); }`, 5);
}
{ // seeds and pollen catch the sun
  const R = rng(12), L = []; for (let i = 0; i < 420; i++) L.push(R() * 60, R() * 14, R() * 60, R()); sprites(L, `attribute vec4 iP; varying vec2 vU; varying float vA; void main(){ vec3 q=iP.xyz+vec3(uTime*(1.1+iP.w),sin(uTime*.6+iP.w*30.)*.8,uTime*.45); vec3 c=mod(q-cameraPosition,vec3(60.,14.,60.))-vec3(30.,5.,30.)+cameraPosition; float g=texture2D(uHeight,c.xz/400.+.5).r; vec4 v=viewMatrix*vec4(c,1.); float d=-v.z; v.xy+=position.xy*(.020+.022*iP.w); vU=position.xy; vec3 V=normalize(c-cameraPosition); vA=smoothstep(1.,4.,d)*smoothstep(30.,14.,d)*step(g+.2,c.y)*(.25+.75*pow(sat(dot(V,uSun)*.5+.5),2.)); gl_Position=projectionMatrix*v; }`, `varying vec2 vU; varying float vA; void main(){ float r=length(vU); gl_FragColor=vec4(vec3(1.6,1.3,.8),smoothstep(1.,.2,r)*vA*.75*(1.-uClay)); }`, 7);
}
{ // light shafts lean out of the western woods
  const L = []; const R = rng(15); for (let i = 0; i < 13; i++) L.push(-101 + R() * 8, 0, -44 + i * 9 + R() * 6, R()); for (let i = 0; i < 9; i++) L.push(-34 + i * 9 + R() * 4, 0, -119 + R() * 5, R());
  sprites(L, `attribute vec4 iP; varying vec2 vU; varying float vA; void main(){ vec3 b=vec3(iP.x,texture2D(uHeight,iP.xz/400.+.5).r-1.,iP.z), top=b+uSun*(30.+10.*iP.w)+vec3(0.); vec3 c=mix(b-uSun*vec3(1.,0.,1.)*6.,top,position.y*.5+.5); vec3 V=normalize(c-cameraPosition), s=normalize(cross(uSun,V)); c+=s*position.x*(1.5+2.6*iP.w); vU=position.xy; vA=pow(sat(dot(V,normalize(vec3(uSun.x,0.,uSun.z)))*.6+.4),1.5)*smoothstep(12.,45.,distance(b,cameraPosition)); gl_Position=projectionMatrix*viewMatrix*vec4(c,1.); }`, `varying vec2 vU; varying float vA; void main(){ float a=smoothstep(1.,.1,abs(vU.x))*smoothstep(-1.,-.55,vU.y)*smoothstep(1.,.1,vU.y)*vA*.11*(1.-uClay); gl_FragColor=vec4(1.25,.98,.58,a); }`, 8);
}
{ // a few birds, very small, for scale
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.35, 0, 0, .4, -.55, 0, .05, .55, 0, .05, -1.25, 0, .25, 1.25, 0, .25], 3)); g.setIndex([0, 2, 1, 0, 1, 3, 2, 4, 1, 3, 1, 5]); const R = rng(2), a = []; for (let i = 0; i < 15; i++) a.push(R() * 26, R() * 9, R() * 22, R()); g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); const m = new THREE.Mesh(g, material({ side: THREE.DoubleSide, vs: `attribute vec4 iP; varying vec3 vP; void main(){ float t=uTime*.055+iP.w*.12; vec3 c=vec3(cos(t)*88.+8.,64.+sin(uTime*.3+iP.w*9.)*2.,sin(t)*70.-30.)+iP.xyz; float f=sin(uTime*(6.+iP.w*2.)+iP.w*40.)*sat(sin(uTime*.5+iP.w*12.)*2.+1.2); vec3 p=position*.5; p.y+=abs(position.x)*f*.42; vec3 F=normalize(vec3(-sin(t),0.,cos(t))), S=vec3(F.z,0.,-F.x); c+=S*p.x+F*-p.z+vec3(0.,p.y,0.); vP=c; gl_Position=projectionMatrix*viewMatrix*vec4(c,1.); }`, fs: `varying vec3 vP; void main(){ gl_FragColor=vec4(haze(vec3(.10,.08,.10),vP),1.); }` })); m.frustumCulled = false; object.add(m); }

  await step('Letting the sun in', 88);
function sunMap(size, half, cx, cz, uniT, uniM, only) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType), format: THREE.RedFormat }); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const c = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900), s = V(...SUN_DIR); c.position.set(cx, 0, cz).addScaledVector(s, 420); c.lookAt(cx, 0, cz); c.updateMatrixWorld(); const pv = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  const S = new THREE.Scene(), solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); const add = (g, m, src) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; if (src) { q.position.copy(src.position); } S.add(q); };
  if (!only) props.forEach(p => add(p.geometry, solid)); object.children.filter(o => o.material === terrain).forEach(o => add(o.geometry, solid)); for (const [m, d] of casters) { d.uniforms.uDepthM.value = pv; add(m.geometry, d, m); }
  const old = [U.uShadow.value, U.uShadowFar.value]; U.uShadow.value = U.uShadowFar.value = blank; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(S, c); renderer.setRenderTarget(null); [U.uShadow.value, U.uShadowFar.value] = old;
  U[uniT].value = rt.depthTexture; U[uniM].value = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(pv);
}
const blank = tex(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); U.uShadow.value = U.uShadowFar.value = blank; U.uCast.value ??= blank;
sunMap(4096, 128, -4, -2, 'uShadow', 'uShadowM'); sunMap(2048, 330, 0, -40, 'uShadowFar', 'uShadowFarM', true);


// ---------- what a game needs to know ----------
const walls = []; // [x0, z0, x1, z1]: fences and shelter sides, 0.2 m thick
const poly = (p) => { for (let i = 1; i < p.length; i++) walls.push([...p[i - 1], ...p[i]]); };
FENCES.forEach(poly);
PENS.forEach((p, i) => { const gap = i ? -2.2 : 2.4; poly(Array.from({ length: 25 }, (_, j) => { const a = gap + 0.28 + j / 24 * (6.2832 - 0.56); return [p.x + Math.cos(a) * p.a, p.z + Math.sin(a) * p.a]; })); });
for (const b of BYRES) { const at = (x, z) => [b.x + x * Math.cos(b.r) + z * Math.sin(b.r), b.z - x * Math.sin(b.r) + z * Math.cos(b.r)]; poly([at(-3.8, 3.6), at(-3.4, 0), at(-2.6, -2.9), at(2.6, -2.9), at(3.4, 0), at(3.8, 3.6)]); }
const solids = [...T.near.map(t => [t.x, t.z, t.k === 3 ? 0.9 : 0.5 * t.s]), [0, 0, 2.3], ...NESTS.map(n => [n.x, n.z, 1.6]), [11.5, 21, 1.5]];
function collide(p, radius = 0.35) { for (const [x, z, r] of solids) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = r + radius; if (d < m && d > 1e-4) { p.x = x + dx / d * m; p.z = z + dz / d * m; } } for (const b of HOUSES) { const c = Math.cos(b.r), s = Math.sin(b.r), dx = p.x - b.x, dz = p.z - b.z; let a = dx * c - dz * s, o = dx * s + dz * c; const ex = b.L / 2 + 0.25 + radius, ez = b.W / 2 + 0.25 + radius; if (Math.abs(a) < ex && Math.abs(o) < ez) { if (ex - Math.abs(a) < ez - Math.abs(o)) a = Math.sign(a) * ex; else o = Math.sign(o) * ez; p.x = b.x + a * c + o * s; p.z = b.z - a * s + o * c; } } for (const [x0, z0, x1, z1] of walls) { const ex = x1 - x0, ez = z1 - z0, t = clamp(((p.x - x0) * ex + (p.z - z0) * ez) / (ex * ex + ez * ez)), dx = p.x - x0 - ex * t, dz = p.z - z0 - ez * t, d = Math.hypot(dx, dz), m = radius + 0.1; if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); } }
  for (const s of [-1, 1]) if (p.x > 52.5 && p.x < 74.5) { const z = -8.7 + s * 1.62, d = p.z - z; if (Math.abs(d) < radius + 0.1) p.z = z + Math.sign(d) * (radius + 0.1); }
  p.x = clamp(p.x, -150, 150); p.z = clamp(p.z, -150, 150); }
const deck = (x, z) => { let y = H(x, z); if (x > 52.5 && x < 74.5 && Math.abs(z + 8.7) < 1.5) { const t = (x - 52.5) / 22; y = Math.max(y, lerp(H(52.5, -8.7), H(74.5, -8.7), t) + 0.25 + 1.75 * Math.sin(t * Math.PI) ** 0.9); } return y; };

const place = (x, z, heading = 0) => ({ position: V(x, H(x, z), z), heading });
return {
  object, uniforms: U, heightAt: deck, collide, waterLevel: WATER,
  update(dt, t, eye) { U.uTime.value = t; layGrass(eye); },
  // points: up to four { x, z, radius } where grass and wheat bend aside
  setParting(points) { for (let i = 0; i < 4; i++) { const p = points[i]; U.uPart.value[i].set(p ? p.x : 0, p ? p.z : 0, p ? p.radius : 0); } },
  setGrassDensity(v) { U.uDense.value = v; },
  spawn: place(12.5, 101, Math.PI + 0.1),
  // heading 0 looks along +z
  anchors: { dragon: place(-49, 11.5, 1.4), eggs: place(2.2, 11.4, Math.PI), hall: place(-14, -26, Math.PI), fields: place(23, 42, 1.6), shallows: place(53, 16, 1.57), mound: place(17.5, 78, 1.57), clearing: place(15, -86, Math.PI), launch: place(-87, -60.7, 1.82), shelters: BYRES.map(b => place(b.x + Math.sin(b.r) * 5.5, b.z + Math.cos(b.r) * 5.5, b.r)) },
  // plain data for anyone who wants their own collision code
  solids: { circles: solids, boxes: HOUSES.map(b => ({ x: b.x, z: b.z, rotationY: b.r, halfX: b.L / 2, halfZ: b.W / 2 })), walls },
  environment: { sunDirection: V(...SUN_DIR), sunColor: new THREE.Color(...SUN), skyColor: new THREE.Color(...SKY_TOP), groundColor: new THREE.Color(0.30, 0.33, 0.20), fogColor: new THREE.Color(0.80, 0.80, 0.70), fogDensity: 0.0008, wind: new THREE.Vector2(5.2, 1.9), time: U.uTime },
  dispose() { const seen = new Set(); object.traverse(o => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); } }); for (const k of ['uShadow', 'uShadowFar', 'uNoise', 'uHeight', 'uCtrl', 'uCtrl2']) U[k].value?.dispose(); },
};
}
