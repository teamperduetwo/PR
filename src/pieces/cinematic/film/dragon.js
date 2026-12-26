// The stand-in dragons and how they fly. Everything outside this file only calls createDragonFactory().spawn(),
// so the finished dragon can replace them by providing the same few calls.
import * as THREE from 'three';
import { mat, depthOf, inflate } from './core.js';
import { CLIP } from './glsl.js';

async function unpack(d) {
  const u = await inflate(d.data), n = d.nv, f = d.nf, b = u.buffer; let o = 0; const pos = new Int16Array(b, 0, n * 3); o = n * 6;
  const ix = new Uint32Array(b.slice(o, o + f * 12)); o += f * 12; const nor = new Int8Array(b, o, n * 3); o += n * 3; const m = new Uint8Array(b, o, n * 4); o += n * 4; const si = new Uint8Array(b, o, n * 4); o += n * 4; const sw = new Uint8Array(b, o, n * 4);
  const P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = pos[i] / 32767 * d.scale; const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('aM', new THREE.BufferAttribute(m, 4, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12); return g;
}
export const COATS = { // back, belly, wing skin, horn: peat, slate, lichen, rust and old bone
  ember: [[.120, .046, .028], [.34, .22, .14], [.250, .088, .042], [.40, .25, .13]], fern: [[.058, .068, .040], [.29, .27, .17], [.150, .140, .066], [.38, .32, .18]],
  tarn: [[.032, .046, .054], [.27, .27, .24], [.092, .118, .122], [.38, .30, .19]], slate: [[.046, .050, .060], [.29, .275, .25], [.135, .130, .138], [.36, .32, .26]],
  heather: [[.066, .042, .044], [.31, .235, .20], [.175, .100, .092], [.38, .30, .20]], bark: [[.074, .048, .031], [.32, .245, .16], [.205, .122, .064], [.36, .28, .17]],
  wheat: [[.215, .150, .084], [.50, .41, .29], [.330, .205, .100], [.34, .235, .12]] };
const VS = `#include <skinning_pars_vertex>
attribute vec4 aM; varying vec3 vW,vN,vO; varying vec4 vM; void main(){
#include <skinbase_vertex>
 vec3 objectNormal=normal; vec3 transformed=position; mat4 sm=bindMatrixInverse*(skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW)*bindMatrix; vec4 p=sm*vec4(transformed,1.); vec3 n=mat3(sm)*objectNormal; vO=position; vM=aM; vW=(modelMatrix*vec4(p.xyz,1.)).xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const FS = `varying vec3 vW,vN,vO; varying vec4 vM; uniform vec3 cBack,cBelly,cWing,cMark; uniform float uBaby,uSize; void main(){ ${CLIP}
 vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float skin=vM.a; vec3 thru=vec3(0.),c; float ao=vM.b;
 float n=nz(vO.xz*.13+vO.y*.07).r,f=nz(vO.zy*.7+vO.x*.3).b;
 if(skin<.02){ // hide: painted back-to-flank gradient, soft dapples, scale rows, cream belly plates
   float up=sat(.5+.5*normalize(vN).y*0.+ (vO.y+.35)*.55); vec3 fl=mix(cBack,mix(cBelly,cMark,.35),.34); c=mix(fl,cBack*.78,smoothstep(.25,.95,up+(n-.5)*.5));
   vec2 sp=vO.zy*vec2(1.35,1.6)+vO.x*.5; float dap=smoothstep(.61,.66,nz(sp*.19+.2).g)*smoothstep(.15,.5,up); c=mix(c,mix(cMark,cBelly,.35),dap*.22);
   vec2 q=vec2(vO.z*9.5/uSize,(atan(vO.x,vO.y+.1))*7.); q.x+=.5*mod(floor(q.y),2.); vec2 e=fract(q)-.5; float sc=smoothstep(.55,.15,length(e*vec2(1.,.85)-vec2(.12,0.))); float near=exp(-distance(vW,cameraPosition)*.045); c*=mix(1.,.80+.34*sc,near*(1.-vM.r)); N=normalize(N+near*.14*(1.-vM.r)*vec3(0.,e.y,e.x));
   float pl=abs(fract(vO.z*3.4/uSize)-.5)*2.; vec3 be=cBelly*(.80+.24*smoothstep(0.,.35,pl)); c=mix(c,be,vM.r); c=mix(c,mix(vec3(.10,.075,.06),vec3(.55,.45,.31),sat((-vO.z+3.75)*.62)),vM.g); c*=.88+.24*f; }
 else if(vM.g>.3){ float r=vM.r; c=mix(cBack*.62,mix(cBack,cMark,.7),smoothstep(.35,1.,r)); c*=.84+.3*f; thru=cMark*.22; }
 else { // wing skin: glows when the sun is behind it, darker towards the bones, fine veins
   float v=nz(vO.xz*.16).g; float vein=smoothstep(.035,.0,abs(fract(nz(vO.xz*.085+.3).r*5.)-.5))*.35; float edge=smoothstep(.35,.85,skin); c=mix(cBack*.75,cWing,edge*.86); c=mix(c,cMark,smoothstep(.58,.70,nz(vO.xz*.10+.1).g)*.16*edge); c*=.80+.36*v; c*=1.-vein; thru=cWing*mix(vec3(1.),cWing/max(cWing.r,max(cWing.g,cWing.b)),.7)*(.26+.42*edge)*(1.-vein*1.2); }
 vec3 o=shade(c,N,vW,ao,thru,.16); if(skin<.02) o+=uSunCol*gloss(N,vW,38.)*.10*ao*nearShadow(vW,N); gl_FragColor=vec4(o,1.); }`;
const EYE = `varying vec3 vW,vN,vO; uniform vec3 cMark; uniform float uLid; void main(){ ${CLIP} vec3 N=normalize(vN); vec3 d=normalize(vO); vec2 p=d.xy; float r=length(p); if(d.z<0.) r=2.;
 float a=atan(p.y,p.x); vec3 c=mix(vec3(.62,.30,.045),vec3(.95,.66,.20),smoothstep(.15,.6,r)*(.55+.6*nz(vec2(a*1.3,r*.25)).b)); c=mix(c,vec3(.10,.045,.02),smoothstep(.62,.80,r)); float pu=1.-smoothstep(.0,.045,abs(p.x)-.13*sqrt(max(0.,1.-p.y*p.y/.42))); c=mix(c,vec3(.004),pu);
 vec3 o=c*(ambient(N)*1.6+uSunCol*ridgeSun(vW)*.30); float lid=smoothstep(uLid-.04,uLid+.04,d.y+p.x*.10); o=mix(o,shade(cMark*.6,N,vW,.6,vec3(0.),.1),lid);
 vec3 V=normalize(cameraPosition-vW); o+=(1.-lid)*(uSunCol*.30*smoothstep(.10,.05,length(p-vec2(.26,.34)))+skyBase(reflect(-V,N))*.22); gl_FragColor=vec4(o,1.); }`;

const damp = (a, b, k) => a + (b - a) * k;
export async function createDragonFactory(data) {
  const geo = {}; for (const k in data) geo[k] = await unpack(data[k]);
  const eyeG = new THREE.SphereGeometry(1, 28, 18);
  function spawn({ kind = 'adult', coat = 'ember', scale = 1, seed = 0, far = false } = {}) {
    const d = data[kind], root = new THREE.Group(), inner = new THREE.Group(); root.add(inner); inner.scale.setScalar(scale);
    const C = COATS[coat], u = {}; ['cBack', 'cBelly', 'cWing', 'cMark'].forEach((k, i) => u[k] = { value: new THREE.Vector3(...C[i]) }); u.uBaby = { value: kind === 'baby' ? 1 : 0 }; u.uSize = { value: kind === 'baby' ? .62 : 1 }; u.uLid = { value: 1 };
    const m = mat({ side: THREE.DoubleSide, defines: { NOFF: '.36' }, uniforms: u, vs: VS.replace(/boneMatX/g, 'boneMatX'), fs: FS });
    const bones = d.bones.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }), B = {}; d.bones.forEach(([n, p, q], i) => { const a = p < 0 ? [0, 0, 0] : d.bones[p][2]; bones[i].position.set(q[0] - a[0], q[1] - a[1], q[2] - a[2]); if (p >= 0) bones[p].add(bones[i]); B[n] = bones[i]; });
    const sk = new THREE.Skeleton(bones), lo = kind === 'adult' ? geo.adultLow : geo[kind]; const mesh = new THREE.SkinnedMesh(far ? lo : geo[kind], m); mesh.add(bones[0]); inner.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(sk); mesh.frustumCulled = false; mesh.userData.depth = depthOf(m); mesh.userData.depth.fragmentShader = 'void main(){}';
    if (!far) for (const s of [1, -1]) { const e = new THREE.Mesh(eyeG, mat({ uniforms: { cMark: u.cBack, uLid: u.uLid }, vs: `varying vec3 vW,vN,vO; void main(){ vO=position; vW=(modelMatrix*vec4(position,1.)).xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`, fs: EYE })), h = d.bones.find(b => b[0] === 'head')[2]; e.position.set(d.eye[0] * s - h[0], d.eye[1] - h[1], d.eye[2] - h[2]); e.scale.setScalar(d.eyeR); e.rotation.set(-.05, s * 1.12, 0, 'YXZ'); B.head.add(e); }
    const base = B.root.position.clone(), rest = B.wrL.position.clone(); const S = { phase: seed * 2.39, amp: 1, tuck: 0, lookY: 0, lookP: 0, turn: 0, climb: 0, fold: 0, sleep: 0, blink: seed * 1.7, breath: 0 };
    const T = ['neck1', 'neck2', 'neck3'], tails = [1, 2, 3, 4, 5, 6, 7].map(i => B['tail' + i]);
    function pose(t) { // all joints rotate around the model axes: z lifts a wing, y sweeps it, x twists it
      const { phase: p, amp: A, tuck: K, fold: F } = S, sin = Math.sin; const live = 1 - F;
      for (const [s, m] of [['L', 1], ['R', -1]]) {
        const up = Math.max(0, Math.cos(p)) * A, dn = Math.max(0, -Math.cos(p)) * A;
        B['sh' + s].rotation.set((dn * .16 - up * .20) * live, m * (.10 * up + .42 * K - .10 * dn + F * .75), m * ((.60 * A * sin(p) + .13 - .16 * K + .05 * A) * live + F * .42), 'YZX');
        B['el' + s].rotation.set(0, m * (-.26 * up - .62 * K - F * 1.95), m * (.30 * A * sin(p - .75) - .07) * live, 'YZX');
        B['wr' + s].rotation.set((dn * .10 - up * .14) * live, m * (.52 * up + 1.02 * K + F * 2.55), m * (.36 * A * sin(p - 1.35) + .02 - .05 * K) * live - m * F * .25, 'YZX');
        for (let i = 1; i < 5; i++) { const lag = p - 1.75 - i * .12, k = 1 - i * .10, cl = (up * .20 + K * .34) * [1, .55, .15, -.25][i - 1]; B['f' + i + s + 'a'].rotation.set(0, m * (cl + F * [.02, -.36, -.92, -1.45][i - 1]), m * (.20 * A * sin(lag) * k + .05) * live); B['f' + i + s + 'b'].rotation.set(0, m * F * .1, m * (.30 * A * sin(lag - .65) * k + .07) * live); }
      }
      B.root.position.set(base.x, base.y - .22 * A * sin(p - .35), base.z); B.chest.rotation.set(-.07 * A * sin(p + .7) + S.climb * .1, S.turn * .10, 0); B.hip.rotation.set(.08 * A * sin(p + .3), -S.turn * .08, 0);
      const nw = .05 * sin(t * .9 + seed); T.forEach((n, i) => B[n].rotation.set((-S.lookP * .27) + .055 * A * sin(p + .2 - i * .5) + [-.10, .02, .09][i] * (kind === 'baby' ? .7 : 1), S.lookY * .26 + S.turn * .13 + nw, 0)); B.head.rotation.set(-S.lookP * .3 + .07 * A * sin(p - 1.) + .03, S.lookY * .34 + S.turn * .16 + nw, -S.lookY * .18, 'YXZ');
      B.jaw.rotation.x = 0; tails.forEach((b, i) => b.rotation.set(.055 * A * sin(p - 1. - i * .55) - S.climb * .06 + .012, .06 * sin(t * 1.3 + seed * 2 - i * .62) - S.turn * .11, 0));
      if (F > 0) { const br = Math.sin(t * 1.25) * .5 + .5, z = S.sleep; B.root.position.y = base.y + br * .022; T.forEach((n, i) => { B[n].rotation.x = damp(-.30, .24, z) * F + (1 - F) * B[n].rotation.x; B[n].rotation.y = damp(S.lookY * .28, .62, z) * F; }); B.head.rotation.set(damp(.62 - S.lookP * .4, .20, z), damp(S.lookY * .45, .55, z), damp(S.lookY * -.15, .10, z), 'YXZ'); B.hip.rotation.y = -.16 * F; tails.forEach((b, i) => b.rotation.set(.015, -.42 * F - (z ? 0 : .05 * Math.sin(t * 2.2 - i * .6)), 0)); }
      const bl = (t + S.blink) % 3.7; let lid = bl < .16 ? .62 - Math.sin(bl / .16 * Math.PI) * 1.6 : .62; u.uLid.value = damp(lid, -1.1, S.sleep);
    }
    return { object: root, inner, bones: B, state: S, kind, scale, material: m, pose, setFar(f) { mesh.geometry = f ? lo : geo[kind]; }, setPhase(p) { S.phase = p; } };
  }
  return { spawn, coats: Object.keys(COATS) };
}
