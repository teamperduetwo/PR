// One light model for everything: warm sun with a soft wrapped edge, baked bounce light, cool rim, sunward haze.
import * as THREE from 'three';
import { SUN_DIR, SUN, SKY_TOP, SKY_LOW, GI_SCALE } from './palette.js';
import { rng, noise, fbm } from './noise.js';

export const U = {
  uTime: { value: 0 }, uClay: { value: 0 }, uWind: { value: 1 }, uSun: { value: new THREE.Vector3(...SUN_DIR) },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowFar: { value: null }, uShadowFarM: { value: new THREE.Matrix4() },
  uNoise: { value: null }, uHeight: { value: null }, uCtrl: { value: null }, uCtrl2: { value: null }, uDense: { value: 1 },
  // optional: a moving shadow map for characters, and up to four places where grass parts (x, z, radius)
  uCast: { value: null }, uCastM: { value: new THREE.Matrix4().makeScale(0, 0, 0) }, uPart: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 0)) },
};
export function noiseTexture() { // tileable: r fine, g broad, b streaks, a cells
  const S = 256, d = new Uint8Array(S * S * 4), til = (x, y, f, o, sx = 1) => { let v = 0; for (const [a, b, w] of [[0, 0, (1 - x) * (1 - y)], [1, 0, x * (1 - y)], [0, 1, (1 - x) * y], [1, 1, x * y]]) v += w * fbm((x - a) * f * sx + o + 40, (y - b) * f + o + 40, 4); return v; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, i = (y * S + x) * 4, st = a => Math.max(0, Math.min(255, ((a - 0.5) * 2.3 + 0.5) * 255)); d[i] = st(til(u, v, 22, 0)); d[i + 1] = st(til(u, v, 5, 9)); d[i + 2] = st(til(u, v, 34, 21, 0.09)); d[i + 3] = st(til(u, v, 9, 33)); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const g3 = a => `vec3(${a.map(v => v.toFixed(4)).join(',')})`;
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2D;
uniform float uTime, uClay, uWind, uDense; uniform vec3 uSun; uniform sampler2D uShadow, uShadowFar, uNoise, uHeight, uCtrl, uCtrl2, uCast; uniform mat4 uShadowM, uShadowFarM, uCastM; uniform vec3 uPart[4];
const vec3 SUN = ${g3(SUN)}; const vec3 SKYT = ${g3(SKY_TOP)}; const vec3 SKYL = ${g3(SKY_LOW)};
float sat(float x){ return clamp(x,0.,1.); }
float cloudShade(vec3 p){ vec2 q = (p.xz + uSun.xz/uSun.y*-p.y)*.00115 + vec2(uTime*.0016, uTime*.0005); float n = textureLod(uNoise, q, 0.).g*.7 + textureLod(uNoise, q*2.3+.3, 0.).g*.3; return mix(.26, 1., smoothstep(.36,.52,n)); }
float castAt(vec3 p){ vec3 c=(uCastM*vec4(p,1.)).xyz; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))) return 1.; vec2 px=1.4/vec2(textureSize(uCast,0)); float s=0.; for(int i=0;i<4;i++){ float a=float(i)*1.5708+.6; s+=step(c.z-.0015,texture2D(uCast,c.xy+vec2(cos(a),sin(a))*px).r); } return s*.25; }
float sunMapAt(vec3 p, float soft){
  vec3 c = (uShadowM*vec4(p,1.)).xyz; float s = 0.;
  if(all(greaterThan(c,vec3(.002))) && all(lessThan(c,vec3(.998)))){
    float a0 = fract(sin(dot(floor(p.xz*37.),vec2(12.99,78.23)))*43758.5)*0.;
    for(int i=0;i<9;i++){ float r = sqrt((float(i)+.5)/9.), a = float(i)*2.39996+a0; s += step(c.z-.0011, texture2D(uShadow, c.xy+vec2(cos(a),sin(a))*r*soft/4096.).r); }
    return s/9.;
  }
  c = (uShadowFarM*vec4(p,1.)).xyz; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))) return 1.;
  for(int i=0;i<4;i++){ float a=float(i)*1.5708+.6; s += step(c.z-.0022, texture2D(uShadowFar, c.xy+vec2(cos(a),sin(a))*1.1/2048.).r); } return s/4.;
}
float shadowAt(vec3 p, float soft){ return sunMapAt(p,soft)*castAt(p); }
float sunMapFast(vec3 p){ vec3 c = (uShadowM*vec4(p,1.)).xyz; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))){ c=(uShadowFarM*vec4(p,1.)).xyz; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998)))) return 1.; return step(c.z-.0022, texture2D(uShadowFar,c.xy).r);} float s=0.; for(int i=0;i<4;i++){ float a=float(i)*1.5708+.6; s+=step(c.z-.0013, texture2D(uShadow, c.xy+vec2(cos(a),sin(a))*2.2/4096.).r);} return s*.25; }
float shadowFast(vec3 p){ return sunMapFast(p)*castAt(p); }
vec3 hazeColor(vec3 V){ float s = max(dot(V,uSun),0.); vec3 h = mix(vec3(.42,.54,.64), vec3(.80,.66,.46), sat(.5+.5*dot(normalize(V.xz+1e-4),normalize(uSun.xz)))); return h + vec3(1.,.72,.34)*(pow(s,6.)*.27 + pow(s,40.)*.45); }
vec3 haze(vec3 c, vec3 P){ vec3 d = P-cameraPosition; float D = length(d); vec3 V = d/D;
  float lowmist = exp(-max(P.y-1.,0.)*.09)*smoothstep(40.,280.,D)*.10; float f = 1.-exp(-pow(D*.00082,1.15)); f = sat(f+lowmist*(1.-f))*mix(1.,.30,sat((cameraPosition.y-25.)/150.)); f*=mix(1.,.66,smoothstep(80.,230.,P.y)); return mix(c, hazeColor(V), f*.93); }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
// flecks of gold: they wink as the eye moves past
vec3 flecks(vec2 q, vec3 V, float amt){ vec2 c=floor(q*6.5), f=fract(q*6.5)-.5; float h=hash2(c); f-=(vec2(hash2(c+3.),hash2(c+7.))-.5)*.6; float on=step(1.-.075*amt,h)*smoothstep(.17,.05,length(f)); float tw=pow(.5+.5*sin(h*900.+dot(V,vec3(31.,17.,23.))+uTime*(.7+h)),6.); return vec3(2.6,1.55,.35)*on*(.10+1.5*tw); }
vec3 skyFill(vec3 N){ float t = N.y*.5+.5; return mix(vec3(.30,.33,.20), mix(SKYL*.62,SKYT*.95,.55), smoothstep(.0,1.,t))*.92; }
vec3 lightIt(vec3 alb, vec3 N, vec3 V, vec3 gi, float sh, float wrap, float rim){
  float nl = dot(N,uSun), d = smoothstep(-wrap,1.,nl); d = mix(max(nl,0.), d, .8);
  vec3 term = mix(vec3(1.,.62,.48), vec3(1.), smoothstep(0.,.55,d));
  vec3 c = alb*(SUN*term*d*sh + gi);
  float fr = pow(1.-sat(dot(N,-V)),3.); c += fr*rim*(alb*.7+.06)*(mix(vec3(.45,.62,.85),SUN*.55,sat(dot(V,uSun)*.8+.2)*sh)); return c; }
`;
// turf and barley colours, shared by the ground and by every blade so they always melt together
export const MEADOW = /* glsl */`
void meadow(vec2 xz, float gold, out vec3 lo, out vec3 hi){
  float a = texture2D(uNoise, xz*.0052).g, b = texture2D(uNoise, xz*.021+.4).g, c = texture2D(uNoise, xz*.09).r;
  vec3 g0 = mix(vec3(.022,.056,.016), vec3(.046,.082,.018), a), g1 = mix(vec3(.080,.158,.036), vec3(.205,.245,.052), smoothstep(.2,.85,a*.65+b*.35));
  g1 = mix(g1, vec3(.070,.155,.070), smoothstep(.62,.9,b)*.55);
  vec3 y0 = mix(vec3(.130,.088,.020), vec3(.19,.112,.026), b), y1 = mix(vec3(.47,.255,.046), vec3(.64,.375,.090), a*.5+b*.5);
  lo = mix(g0,y0,gold)*(.8+.4*c); hi = mix(g1,y1,gold)*(.86+.28*c); }
float gust(vec2 p){ vec2 q = p - vec2(5.2,1.9)*uTime; float a = textureLod(uNoise, q*.0105, 0.).g, b = textureLod(uNoise, q*.034+vec2(.3,.1), 0.).g; return smoothstep(.34,.82,a*.68+b*.32); }
`;
export function material(o) {
  const m = new THREE.ShaderMaterial({ vertexShader: COMMON + MEADOW + o.vs, fragmentShader: COMMON + MEADOW + o.fs, uniforms: { ...U, ...(o.uniforms || {}) }, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, blending: o.blending ?? THREE.NormalBlending, defines: o.defines || {} });
  m.uniforms = { ...U, ...(o.uniforms || {}) }; m.toneMapped = false; if (o.a2c) m.alphaToCoverage = true; return m;
}

// The Surface team's painted timber, thatch and stone, laid over the vertex colours. Each picture is divided
// by its own average, so the village keeps its palette and gains the brushwork, relief and dark gaps.
const PAINTED = /* glsl */`
uniform sampler2D uTimber, uTimberD, uThatch, uThatchD, uStone, uStoneD; uniform vec3 uTimberK, uThatchK, uStoneK; uniform vec3 uMetres;
struct Paint { vec3 tone; vec3 tilt; float rough; float h; };
void lay(sampler2D colour, sampler2D data, vec3 even, vec2 q, vec2 qx, vec2 qy, vec3 px, vec3 py, float w, inout Paint o){
  if(w<.01) return; vec4 d=textureGrad(data,q,qx,qy); vec2 n=d.xy*2.-1.; float s=qx.x*qy.y-qx.y*qy.x<0.?-1.:1.;
  vec3 T=normalize((px*qy.y-py*qx.y)*s+1e-9), B=normalize((py*qx.x-px*qy.x)*s+1e-9);
  o.tone+=textureGrad(colour,q,qx,qy).rgb*even*w; o.tilt+=(T*n.x+B*n.y)*w; o.rough+=d.z*w; o.h+=d.w*w; }
Paint paintAt(float id, vec3 P, vec3 N, vec2 g, vec2 gx, vec2 gy, vec3 px, vec3 py){
  Paint o=Paint(vec3(0.),vec3(0.),0.,0.);
  if(id==1.){ float m=1./uMetres.x; lay(uTimber,uTimberD,uTimberK,g*m,gx*m,gy*m,px,py,1.,o); }
  else if(id==2.){ float m=1./uMetres.y; vec2 k=vec2(1.,1.35)*m; lay(uThatch,uThatchD,uThatchK,vec2(g.x,P.y)*k,vec2(gx.x,px.y)*k,vec2(gy.x,py.y)*k,px,py,1.,o); }
  else { float m=1./uMetres.z; vec3 w=pow(abs(N),vec3(8.)); w/=w.x+w.y+w.z;
    lay(uStone,uStoneD,uStoneK,P.xy*m,px.xy*m,py.xy*m,px,py,w.z,o); lay(uStone,uStoneD,uStoneK,P.xz*m+.4,px.xz*m,py.xz*m,px,py,w.y,o); lay(uStone,uStoneD,uStoneK,P.zy*m+.7,px.zy*m,py.zy*m,px,py,w.x,o); }
  return o; }
`;
const paintedUniforms = p => { const even = s => new THREE.Vector3(...s.mean.map(v => 1 / v)); return {
  uTimber: { value: p.timber.color }, uTimberD: { value: p.timber.data }, uTimberK: { value: even(p.timber) },
  uThatch: { value: p.thatch.color }, uThatchD: { value: p.thatch.data }, uThatchK: { value: even(p.thatch) },
  uStone: { value: p.stone.color }, uStoneD: { value: p.stone.data }, uStoneK: { value: even(p.stone) },
  uMetres: { value: new THREE.Vector3(p.timber.metres, p.thatch.metres, p.stone.metres * 0.6) } }; };

export const propMat = (painted = null) => material({ side: THREE.DoubleSide, defines: painted ? { PAINTED: 1 } : {}, uniforms: painted ? paintedUniforms(painted) : {}, vs: /* glsl */`
attribute vec3 color, gi; attribute vec4 aux; varying vec3 vC, vG, vN, vP; varying vec4 vA;
void main(){ vC=color; vG=gi*gi*${GI_SCALE.toFixed(2)}; vA=aux; vN=normal; vec3 p=position; if(aux.x>4.5&&aux.x<5.5||aux.x>6.5&&aux.x<7.5){ float w=sin(uTime*2.1+p.x*1.7+p.y*2.6)*.5+sin(uTime*3.3+p.y*4.)*.25; p.z+=w*.1*sat(aux.w<.01?aux.z:0.)*uWind*(aux.z<1.001?1.:0.); } vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fs: /* glsl */`
${painted ? PAINTED : ''}
varying vec3 vC, vG, vN, vP; varying vec4 vA;
void main(){ vec2 gx=dFdx(vA.yz), gy=dFdy(vA.yz); vec3 px=dFdx(vP), py=dFdy(vP); float open=1., id=floor(vA.x+.5); vec3 a=vC, N=normalize(vN), V=normalize(vP-cameraPosition); vec2 g=vA.yz; float spec=0.; vec3 glint=vec3(0.);
#ifdef PAINTED
  if(id>=1.&&id<=3.){ Paint o=paintAt(id,vP,N,g,gx,gy,px,py); if(id==3.) o.tone=mix(vec3(1.),o.tone,.7); float k=texture2D(uNoise,id==1.?g*vec2(.10,.33):vP.xz*.16+vP.y*.11).g;
    a*=o.tone*mix(vec3(.86,.90,.98),vec3(1.10,1.03,.94),k); N=normalize(N+o.tilt); open=mix(.62,1.,smoothstep(.0,.6,o.h)); spec=id==2.?.02:.10*(1.-o.rough); }
  else
#endif
  if(id==1.){ float s=texture2D(uNoise, vec2(g.x*.045, g.y*.62)).b, f=texture2D(uNoise, vec2(g.x*.16,g.y*1.6)).b, k=texture2D(uNoise,g*vec2(.10,.33)).g; float line=smoothstep(.36,.27,s); a*=.80+.42*s; a=mix(a,a*vec3(.44,.36,.36),line*.75); a=mix(a,a*1.28+.012,smoothstep(.6,.8,f)*.42); a*=mix(vec3(.86,.9,1.),vec3(1.12,1.02,.9),k); spec=.05; }
  else if(id==2.){ float s=texture2D(uNoise, vec2(g.y*.10, g.x*1.1)).b; a*=.72+.56*s; }
  else if(id==3.){ float n=texture2D(uNoise,vP.xz*.16+vP.y*.11).g, f=texture2D(uNoise,(vP.xy+vP.zz)*.5).r; a*=mix(vec3(.80,.84,.95),vec3(1.12,1.07,.98),n); a*=.92+.18*f; spec=.03; }
  else if(id==4.){ a*=.8+.4*texture2D(uNoise,vP.xz*.4).r; }
  else if(id==5.){ a*=.9+.2*texture2D(uNoise,g*vec2(5.,9.)).r; }
  else if(id==6.){ a*=.72+.55*texture2D(uNoise,vP.xz*.55).r; glint=flecks(vP.xz*1.0+vP.y*.7,V,1.)*(1.-smoothstep(16.,42.,length(vP-cameraPosition))); }
  else if(id>=7.){ float sx=id<7.5?.30:.36, sy=id<7.5?.165:.36; vec2 e=vec2((g.x-.5)/sx,(g.y-.4)/sy); e.x*=1.+.16*-e.y; float r=length(e), fw=fwidth(r)+.01; float ring=smoothstep(fw,0.,abs(r-.86)-.13), yolk=smoothstep(fw,-fw,r-.42); float bd=id<7.5?max(smoothstep(.405,.415,abs(g.x-.5)),smoothstep(.035,.025,g.y)):0.; a=mix(a*mix(1.,.72,g.y),vec3(.95,.82,.58),max(max(ring,yolk),bd)); a*=.9+.2*texture2D(uNoise,g*vec2(5.,9.)).r; }
  if(uClay>.5) a=vec3(.56,.52,.48);
  float sh=shadowAt(vP+N*.06,2.4)*cloudShade(vP); vec3 c=lightIt(a,N,V,vG*open,sh,.22,.5);
  if(id==5.||id==7.) c+=a*SUN*.32*sat(-dot(N,uSun))*sh; vec3 H=normalize(uSun-V); c+=SUN*spec*pow(sat(dot(N,H)),24.)*sh;
  c+=vC*vA.w*(uClay>.5?.3:1.)+glint*(.35+.65*sh)*(1.-uClay); gl_FragColor=vec4(haze(c,vP),1.); }` });

export const terrainMat = () => material({ vs: /* glsl */`varying vec3 vP,vN; attribute float far; varying float vF; void main(){ vP=position; vN=normal; vF=far; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fs: /* glsl */`
varying vec3 vP,vN; varying float vF;
void main(){ vec3 N=normalize(vN),V=normalize(vP-cameraPosition),lo,hi; float D=length(vP-cameraPosition); vec2 uv=vP.xz/${'400.'}+.5; vec4 k=texture2D(uCtrl,uv); vec4 k2=texture2D(uCtrl2,uv); float ins=(1.-vF)*smoothstep(199.,168.,max(abs(vP.x),abs(vP.z)));
  float n1=texture2D(uNoise,vP.xz*.11).g, n2=texture2D(uNoise,vP.xz*.37).r, n0=texture2D(uNoise,vP.xz*.0031+.2).g;
  float gold=mix(smoothstep(.56,.74,n0)*.62, k.g, ins); meadow(vP.xz,gold,lo,hi);
  float cover=ins*k.b*1.3; vec3 a=mix(lo,hi,mix(.78,mix(.34,.66,smoothstep(14.,90.,D)),ins)); a*=1.-.10*smoothstep(.2,1.,cover)*(1.-smoothstep(40.,120.,D));
  if(ins<1.){ float o=1.-ins, up=smoothstep(26.,95.,vP.y+n1*22.); a=mix(a,vec3(.12,.24,.12),up*.75*o);
    // a quilt of wheat strips across the valley floor
    vec2 fq=mat2(.96,.28,-.28,.96)*vP.xz/vec2(120.,64.); vec2 fc=floor(fq), ff=abs(fract(fq)-.5); float pick=step(.42,hash2(fc))*smoothstep(.47,.44,max(ff.x,ff.y+.012))*smoothstep(24.,12.,vP.y)*smoothstep(.985,.995,N.y+.008); a=mix(a,mix(vec3(.40,.225,.045),vec3(.55,.33,.080),hash2(fc+9.))*(.86+.28*n1),pick*.92*o);
    float cold=smoothstep(140.,225.,vP.y+n1*60.), rock=smoothstep(.86,.70,N.y); a=mix(a,vec3(.25,.29,.36),smoothstep(75.,135.,vP.y+n1*40.)); a=mix(a,vec3(.80,.88,1.0),cold*(1.-rock*.75)); }
  vec3 soil=mix(vec3(.20,.125,.072),vec3(.36,.25,.145),n1); soil=mix(soil,soil*.62,smoothstep(.62,.8,n2)*.6);
  float pd=(k.r-.25)*8.; float path=smoothstep(.28,-.12,pd+(n1-.5)*1.3+(n2-.5)*.5)*ins; float dirt=smoothstep(.32,.62,k.a+(n2-.5)*.32)*ins;
  vec3 road=mix(soil,vec3(.44,.33,.21),.6); road*=mix(.80,1.06,smoothstep(-.1,-.9,pd)); float peb=smoothstep(.70,.78,texture2D(uNoise,vP.xz*.62).r); road=mix(road,vec3(.62,.56,.47),peb*.6);
  a=mix(a,soil*.92,dirt); a=mix(a,road,path);
  float wet=smoothstep(-.35,-.95,vP.y+(n1-.5)*.4); vec3 sand=mix(vec3(.46,.37,.22),vec3(.30,.27,.20),smoothstep(-.9,-1.5,vP.y)); a=mix(a,sand*(.8+.4*n2),wet);
  vec3 glint=flecks(vP.xz,V,max(wet*step(-1.6,vP.y),dirt*.45))*ins*(1.-smoothstep(14.,38.,D));
  if(uClay>.5) { a=vec3(.50,.47,.43); glint=vec3(0.); }
  float ao=mix(1.,k2.r,ins); float sh=shadowAt(vP+N*.05,2.6)*cloudShade(vP); vec3 gi=skyFill(N)*mix(vec3(.22,.24,.34),vec3(1.),ao); vec3 c=lightIt(a,N,V,gi,sh,.35,.12)+glint*(.3+.7*sh);
  gl_FragColor=vec4(haze(c,vP),1.); }` });

// kind of tree picks its colours; tone.b marks wood
export const treeMat = (tex, o = {}) => material({ side: THREE.DoubleSide, a2c: !o.depth, defines: { KIND: o.kind ?? 0, ...(o.depth ? { DEPTH: 1 } : {}), ...(o.inst === false ? {} : { INST: 1 }) }, uniforms: { uLeaf: { value: tex }, uDepthM: { value: new THREE.Matrix4() } }, vs: /* glsl */`
attribute vec4 tone; attribute vec4 iPos; attribute vec4 iVar; uniform mat4 uDepthM; varying vec4 vT; varying vec3 vN,vP,vW; varying vec2 vU; varying float vR,vS;
void main(){ vT=tone; vU=uv; vec3 p=position,n=normal;
#ifdef INST
  float c=cos(iVar.x),s=sin(iVar.x); mat2 r=mat2(c,-s,s,c); p.xz=r*p.xz; n.xz=r*n.xz; float ph=iPos.x*.3+iPos.z*.2; vec3 b=iPos.xyz; float S=iPos.w; vR=iVar.y;
#else
  vec3 b=vec3(iOrigin); float S=1., ph=0.; vR=.5;
#endif
  p*=S; 
#ifndef DEPTH
  float g=.35+.65*gust(b.xz); p.x+=(sin(uTime*1.1+ph)*.05+.09*g)*p.y*p.y*.012*uWind; p+=n*tone.a*(1.-tone.b)*sin(uTime*2.7+ph+p.x*1.3+p.y*1.1)*.045*uWind*(.4+g);
#endif
  vec3 w=p+b; vP=w; vW=p; vN=n; vS=shadowFast(w+n*.3+uSun*.5);
#ifdef DEPTH
  gl_Position=uDepthM*vec4(w,1.);
#else
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
#endif
}`.replace('vec3(iOrigin)', 'modelMatrix[3].xyz'), fs: /* glsl */`
uniform sampler2D uLeaf; varying vec4 vT; varying vec3 vN,vP,vW; varying vec2 vU; varying float vR,vS;
void main(){ bool wood=vT.b>.5, core=vU.x<-.5; vec4 t=vec4(.45,.45,.45,1.); 
  if(!wood&&!core){ t=texture2D(uLeaf,vU);
#ifdef DEPTH
    if(t.a<.45) discard; }
  gl_FragColor=vec4(1.);
#else
    float lod=max(0.,log2(max(length(dFdx(vU)),length(dFdy(vU)))*1024.)); float al=t.a*(1.+lod*.22); al=(al-.42)/max(fwidth(al),.0001)+.5; if(al<.05) discard; t.a=sat(al); }
  vec3 N=normalize(vN),V=normalize(vP-cameraPosition),a;
  if(wood){
#if KIND==2
    float m=texture2D(uNoise,vec2(vU.x*.7,vU.y*2.4)).b; a=mix(vec3(.80,.75,.66),vec3(.07,.05,.05),smoothstep(.40,.30,m)); a=mix(a,vec3(.16,.11,.09),smoothstep(1.2,.1,vW.y));
#else
    float m=texture2D(uNoise,vec2(vU.y*.35,vU.x*2.)).b; a=mix(vec3(.10,.060,.045),vec3(.36,.235,.155),m); a=mix(a,vec3(.16,.23,.05),smoothstep(.45,.8,texture2D(uNoise,vP.xz*.5+vP.y*.2).g)*smoothstep(2.6,.2,vW.y)*.7);
#endif
  } else {
    float v=t.r*.75+vT.r*.28, r=vR; vec3 lo,mi,hi;
#if KIND==0
    lo=mix(vec3(.012,.042,.022),vec3(.026,.052,.016),r); mi=mix(vec3(.048,.120,.032),vec3(.095,.145,.028),r); hi=mix(vec3(.165,.265,.060),vec3(.285,.300,.062),r);
#elif KIND==1
    lo=vec3(.007,.028,.024); mi=mix(vec3(.020,.066,.044),vec3(.034,.078,.036),r); hi=mix(vec3(.080,.160,.075),vec3(.135,.185,.066),r);
#elif KIND==2
    lo=vec3(.050,.066,.018); mi=mix(vec3(.17,.185,.034),vec3(.29,.205,.030),r); hi=mix(vec3(.40,.365,.072),vec3(.58,.375,.066),r);
#elif KIND==3
    lo=vec3(.014,.044,.022); mi=mix(vec3(.052,.120,.032),vec3(.095,.140,.030),r); hi=mix(vec3(.170,.260,.060),vec3(.270,.285,.066),r);
#else
    lo=vec3(.085,.010,.014); mi=mix(vec3(.30,.026,.018),vec3(.42,.062,.020),vT.r); hi=mix(vec3(.62,.110,.032),vec3(.72,.205,.046),vT.r);
#endif
    a=mix(lo,mi,smoothstep(.15,.55,v)); a=mix(a,hi,smoothstep(.5,.98,v)*.85);
#if KIND==4
    float red=smoothstep(.25,.6,t.r-t.g); a=mix(a,vec3(.85,.018,.02),red);
#endif
  }
  if(uClay>.5) a=vec3(.52,.49,.45);
  float occ=vT.g, sh=vS*cloudShade(vP); 
#ifndef FARLOD
  sh=mix(sh,shadowAt(vP+N*.35+uSun*.35,5.)*cloudShade(vP),.7);
#endif
  sh*=mix(.25,1.,occ); vec3 gi=skyFill(N)*mix(vec3(.16,.20,.30),vec3(1.05),occ); vec3 c=lightIt(a,N,V,gi,sh,wood?.2:.42,wood?.2:.35);
  if(!wood){ float th=pow(sat(dot(V,uSun)*.5+.5),2.5); c+=a*vec3(1.25,1.05,.45)*SUN*.55*th*sat(.55-dot(N,uSun)*.45)*sh*smoothstep(.25,.9,occ)*(.5+t.r*.7); }
  gl_FragColor=vec4(haze(c,vP),t.a);
#endif
}` });

// loose blades placed on roofs, nests and hay
export const strandMat = () => material({ side: THREE.DoubleSide, vs: /* glsl */`
attribute vec3 iP,iD; attribute vec4 iQ; varying vec3 vP,vN,vC; varying float vT,vS;
void main(){ float t=position.y, k=iQ.y; vec3 D=normalize(iD), V=normalize(iP-cameraPosition), S=normalize(cross(D,V)+vec3(iQ.z-.5,0.,iQ.w-.5)*.9); float fl=(k>1.5&&k<4.5)?1.:0.; float w=(k>4.5?.016:.028)*(1.-t*.85); if(fl>.5&&t>.6) w=.07*(1.-abs(t-.84)*4.); float L=iQ.x*(fl>.5?1.25:1.);
  vec3 p=iP+D*L*t+S*w*position.x*2.; float g=gust(iP.xz); p.x+=(k>4.5?.02:.13)*t*t*(g+.3*sin(uTime*3.+iP.z*3.+iP.x))*uWind; p.y-=(k>4.5?0.:.22)*t*t*L; vP=p; vN=normalize(mix(D,vec3(0.,1.,0.),.4)); vT=t; vS=shadowFast(iP+vN*.15);
  vec3 lo,hi; meadow(iP.xz*3.,k==1.?.62:0.,lo,hi); if(k==0.||k==1.) vC=mix(lo,hi,.12+.95*t)*(.8+.5*iQ.z); else if(k>4.5) vC=mix(vec3(.42,.25,.06),vec3(1.,.74,.28),t*.65+iQ.z*.4); else { vec3 f=k<2.5?vec3(.72,.66,.54):k<3.5?vec3(.50,.10,.07):vec3(.62,.38,.07); vC=t>.6?f:mix(lo,hi,t); }
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fs: /* glsl */`
varying vec3 vP,vN,vC; varying float vT,vS; void main(){ vec3 V=normalize(vP-cameraPosition), a=uClay>.5?vec3(.52,.49,.45):vC; float sh=vS*cloudShade(vP); vec3 c=lightIt(a,normalize(vN),V,skyFill(vec3(0.,1.,0.))*mix(.45,1.,vT),sh,.4,.1); c+=a*SUN*.35*pow(sat(dot(V,uSun)*.5+.5),2.)*sh*vT; gl_FragColor=vec4(haze(c,vP),1.); }` });

export const grassMat = lod => material({ side: THREE.DoubleSide, defines: { LOD: lod }, uniforms: { uRange: { value: new THREE.Vector2() }, uEye: U.uEye }, vs: /* glsl */`
attribute vec4 iR; uniform vec2 uRange; varying vec3 vC,vP,vN; varying float vS,vT,vA; varying vec2 vE;
void main(){ vec2 o=modelMatrix[3].xz+iR.xy; vec2 uv=o/400.+.5; vec4 k=texture2D(uCtrl,uv); float H=k.b*1.3, y=texture2D(uHeight,uv).r, r1=iR.z, r2=iR.w, r3=fract(r1*57.3+r2*13.7); float t=position.y;
  vec3 b=vec3(o.x,y-.03,o.y); float D=distance(b,cameraPosition); float edge=smoothstep(uRange.x-2.,uRange.x+3.+r3*8.,D+.001)*(1.-smoothstep(uRange.y*.78+r1*uRange.y*.2,uRange.y+1.,D));
  float keep=step(r3,uDense*1.01); float h=H*(.62+.62*r1)*edge*keep; bool bar=k.g>.55; float W;
#if LOD==0
  W=.018+.013*r2;
#elif LOD==1
  W=.052+.03*r2;
#else
  W=.16+.10*r2;
#endif
  float prof=1.-t*t; if(k.g>.4){ float ear=smoothstep(.55,.66,t)*(1.-smoothstep(.86,1.,t)); prof=mix(prof,.26+.92*ear-.2*step(.99,t),smoothstep(.4,.7,k.g)); }
  vE=vec2(position.x*2.,smoothstep(.55,.75,k.g));
  float a=r2*6.2832; vec2 cf=normalize(cameraPosition.xz-o+1e-3); vec2 s=normalize(vec2(-cf.y,cf.x)+vec2(cos(a),sin(a))*.75);
  if(h<.035){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float g=gust(o), fl=sin(uTime*(2.4+r1)+o.x*.8+o.y*.5+r2*6.)*.5; vec2 wd=normalize(vec2(1.,.36)); vec2 lean=vec2(cos(a),sin(a))*(.16+.3*r3) + wd*(.10+g*.62+fl*.10*(.4+g))*uWind; for(int i=0;i<4;i++){ vec2 q=o-uPart[i].xy; float r=uPart[i].z; if(r>0.){ float w=smoothstep(r,r*.35,length(q)); lean+=normalize(q+1e-3)*w*1.3; h*=1.-.62*w; } } float L=length(lean)*t*t; 
  vec3 p=b; p.xz+=s*position.x*W*2.*prof+lean*h*t*t; p.y+=h*t*(1.-.32*L*min(1.,L));
  vec3 lo,hi; meadow(o,k.g,lo,hi); vec3 c=mix(lo,hi,pow(t,.85)*.92+.06); c*=.80+.42*r3; c=mix(c,hi*1.22+vec3(.05,.045,.012),g*t*t*.62); 
  if(k.g>.55) c=mix(c,vec3(.74,.48,.18),smoothstep(.55,.9,t)*(.16+.42*r1)); if(y<-.2) c=mix(c,vec3(.16,.26,.07)*(.5+t),.7);
#if LOD>0
  c=mix(c,mix(lo,hi,.62+.25*t),.45);
#endif
  float ao=texture2D(uCtrl2,uv).r; vS=shadowFast(b+vec3(0.,.25+h*t,0.)); vA=mix(.30,1.,t)*ao; vT=t; vC=c; vP=p; vec2 e=vec2(1.5/400.,0.); vec3 tn=normalize(vec3(texture2D(uHeight,uv-e.xy).r-texture2D(uHeight,uv+e.xy).r,3.,texture2D(uHeight,uv-e.yx).r-texture2D(uHeight,uv+e.yx).r)); vN=normalize(tn+vec3(s.x*position.x,0.,s.y*position.x)*.5+vec3(lean.x,0.,lean.y)*.35*t);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fs: /* glsl */`
varying vec3 vC,vP,vN; varying float vS,vT,vA; varying vec2 vE;
void main(){ vec3 V=normalize(vP-cameraPosition), a=uClay>.5?vec3(.52,.49,.45):vC;
#if LOD==0
  float grain=abs(fract(vT*24.-abs(vE.x)*.7)-.5)*2.; a*=mix(1.,.62+.62*grain,vE.y*smoothstep(.55,.64,vT)*(1.-smoothstep(5.,16.,length(vP-cameraPosition))));
#endif
  float sh=vS*cloudShade(vP)*mix(.5,1.,vT); vec3 gi=skyFill(vec3(0.,1.,0.))*mix(vec3(.18,.21,.30),vec3(1.),vA); vec3 c=lightIt(a,normalize(vN),V,gi,sh,.38,.0); c+=a*vec3(1.15,1.,.55)*SUN*.52*pow(sat(dot(V,uSun)*.5+.5),2.4)*sh*vT; gl_FragColor=vec4(haze(c,vP),1.); }` });

export const flowerMat = () => material({ side: THREE.DoubleSide, vs: /* glsl */`
attribute vec4 iP; attribute vec4 iC; varying vec3 vC,vP; varying float vS; void main(){ vec3 p=position; float a=iC.w*6.28; float c=cos(a),s=sin(a); p.xz=mat2(c,-s,s,c)*p.xz; float st=step(uv.x,.5); float h=iP.w; p.xz*=st>.5?1.:(.75+iC.w*.5); p.y=st>.5?p.y*h:h+p.y; float g=gust(iP.xz); p.x+=(.05+.2*g+.03*sin(uTime*3.+iP.x*3.))*h*(st>.5?position.y*position.y:1.); vec3 w=p+iP.xyz; vP=w; vS=shadowFast(w+vec3(0.,.2,0.)); vC=st>.5?vec3(.10,.22,.03):uv.x>.9?vec3(1.,.62,.06):iC.rgb; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fs: /* glsl */`
varying vec3 vC,vP; varying float vS; void main(){ vec3 V=normalize(vP-cameraPosition); float sh=vS*cloudShade(vP); vec3 a=uClay>.5?vec3(.55):vC; vec3 c=lightIt(a,vec3(0.,1.,0.),V,skyFill(vec3(0.,1.,0.)),sh,.5,0.)+a*SUN*.25*sh; gl_FragColor=vec4(haze(c,vP),1.); }` });

export const SKYFN = /* glsl */`
vec3 skyCol(vec3 V, bool clouds){ float y=max(V.y,0.), s=max(dot(V,uSun),0.); vec3 c=mix(vec3(.36,.53,.69),vec3(.075,.185,.40),smoothstep(.03,.62,y)); vec3 hz=hazeColor(normalize(vec3(V.x,.0,V.z)+vec3(0.,V.y,0.))); c=mix(hz,c,smoothstep(-.01,.24,y)); c+=vec3(1.,.70,.32)*(pow(s,9.)*.24+pow(s,90.)*.55)+vec3(1.,.9,.7)*(smoothstep(.9975,.9999,s)*3.5+pow(s,400.)*1.2);
  if(!clouds||V.y<.012) return c; 
  // two painted layers: thin streaks high up, soft heaps lower down
  vec2 q=V.xz/(V.y+.10); vec2 w=vec2(uTime*.0011,0.); float n=texture2D(uNoise,q*vec2(.020,.062)+w).g*.62+texture2D(uNoise,q*vec2(.055,.17)+w*1.6+.3).g*.28+texture2D(uNoise,q*vec2(.16,.45)+w*2.).r*.10; float d=smoothstep(.53,.78,n)*smoothstep(.02,.15,V.y);
  float n2=texture2D(uNoise,(q+uSun.xz*.35)*vec2(.020,.062)+w).g*.7+.3*texture2D(uNoise,(q+uSun.xz*.35)*vec2(.055,.17)+w*1.6+.3).g; float lit=sat(.62+(n-n2)*2.2); vec3 cc=mix(vec3(.40,.42,.54),vec3(1.06,.90,.70),lit); cc+=vec3(1.,.6,.3)*pow(s,5.)*.45; c=mix(c,cc,d*.86);
  float az=atan(V.z,V.x); float turn=az/6.283185; float base=textureLod(uNoise,vec2(turn*3.+uTime*.0004,.37),0.).g; float hp=0.; vec2 uvh=vec2(turn*4.,V.y*2.2)+vec2(uTime*.0006,0.); float f=textureLod(uNoise,uvh,0.).g*.6+textureLod(uNoise,uvh*3.+.2,0.).a*.27+textureLod(uNoise,uvh*7.,0.).r*.13; float top=mix(.03,.235,smoothstep(.40,.72,base)); float m=smoothstep(-.045,.055,(top-V.y)+(f-.5)*.17)*smoothstep(.012,.06,V.y)*smoothstep(.36,.56,base);
  float f2=textureLod(uNoise,uvh+vec2(-.022,.030),0.).g*.6+textureLod(uNoise,(uvh+vec2(-.022,.030))*3.+.2,0.).a*.27+.065; float l2=sat(.55+(f-f2)*2.8+(V.y-top*.5)*2.2); vec3 c2=mix(vec3(.34,.39,.52),vec3(1.08,.93,.74),smoothstep(.15,.85,l2)); c2=mix(c2,hz*1.02,smoothstep(.13,.02,V.y)*.75); c2+=vec3(1.,.62,.3)*pow(s,4.)*.35; c=mix(c,c2,m*.93); return c; }
`;
export const skyMat = () => { const m = material({ side: THREE.BackSide, depthWrite: false, vs: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, fs: SKYFN + `varying vec3 vD; void main(){ vec3 V=normalize(vD); gl_FragColor=vec4(uClay>.5?mix(vec3(.62,.64,.66),vec3(.42,.47,.54),sat(V.y*2.)):skyCol(V,true),1.); }` }); m.depthFunc = THREE.LessEqualDepth; return m; };

export const waterMat = () => material({ transparent: true, depthWrite: false, vs: `varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`, fs: SKYFN + /* glsl */`
varying vec3 vP; attribute_none
void main(){ vec2 uv=vP.xz/400.+.5; bool ins=all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.))); float bed=ins?texture2D(uHeight,uv).r:-2.4; float dep=vP.y-bed; vec3 V=normalize(vP-cameraPosition); float D=length(vP-cameraPosition);
  vec2 fl=vec2(-.10,.30)*uTime; float a=texture2D(uNoise,vP.xz*.075+fl*.05).g, b=texture2D(uNoise,vP.xz*.19-fl*.10+.3).r, c0=texture2D(uNoise,vP.xz*.21+fl*.12+vec2(a*.2,0.)).a; vec2 e=vec2(.35,0.); float h0=texture2D(uNoise,vP.xz*.11+fl*.07).a+.5*b, hx=texture2D(uNoise,(vP.xz+e.xy)*.11+fl*.07).a+.5*texture2D(uNoise,(vP.xz+e.xy)*.19-fl*.10+.3).r, hz=texture2D(uNoise,(vP.xz+e.yx)*.11+fl*.07).a+.5*texture2D(uNoise,(vP.xz+e.yx)*.19-fl*.10+.3).r;
  float far=smoothstep(200.,30.,D); vec3 N=normalize(vec3((h0-hx)*.55*far,1.,(h0-hz)*.55*far)); float F=.04+.96*pow(1.-sat(dot(N,-V)),4.); vec3 R=reflect(V,N); R.y=abs(R.y);
  vec3 deep=mix(vec3(.050,.27,.27),vec3(.018,.115,.17),smoothstep(.2,1.4,dep)); float sh=shadowAt(vP,5.)*cloudShade(vP); vec3 c=deep*(.42+.85*sh); 
  // banks and trees darken the mirror near the edge
  vec3 sky=skyCol(R,false); float bank=ins?smoothstep(1.35,.45,dep)*smoothstep(.5,.05,R.y):0.; sky=mix(sky,vec3(.075,.13,.05),bank*.65); c=mix(c,sky,F*.9);
  vec3 H=normalize(uSun-V); c+=SUN*pow(sat(dot(N,H)),320.)*1.6*sh; c+=SUN*.10*smoothstep(.70,.82,c0*.6+b*.4)*sh*sat(dot(V,uSun)*.6+.5);
  c+=flecks((vP.xz+V.xz/max(-V.y,.2)*dep*.6)*.8,V,1.4)*smoothstep(1.7,.4,dep)*sh*(ins?1.:0.)*(1.-smoothstep(15.,45.,D))*(1.-uClay); float ring=dep+ (a-.5)*.35+.05*sin(uTime*.9+a*9.); float foam=ins?(smoothstep(.16,.05,ring)*.8+smoothstep(.05,.02,abs(ring-.36))*.4*smoothstep(.45,.6,b)):0.; c=mix(c,vec3(.92,.95,.90)*(.35+.75*sh),sat(foam)); if(uClay>.5) c=vec3(.45,.48,.50)*(.6+.4*sh)+F*.2;
  gl_FragColor=vec4(haze(c,vP),ins?sat(smoothstep(-.02,.75,dep)*.62+.30+F*.4+foam):1.); }`.replace('attribute_none', '') });
