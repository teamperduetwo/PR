// Ground, water, waterfalls and the painted land map (paths, fields, village earth).
import * as THREE from 'three';
import { G, W, N, CELL, HALF, mat, hAt, rnd } from './core.js';
import { CLIP } from './glsl.js';
import { HOUSES, FIELDS, PATHS, LAND, HALL, fjordX } from './plan.js';

export const LANDFN = /* glsl */`
uniform sampler2D tH,tN,tLand;
vec4 landAt(vec2 p){vec2 u=(p-vec2(${LAND.x0}.,${LAND.z0}.))/${LAND.size}.; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) return vec4(0.); return textureLod(tLand,u,0.);}
float hTex(vec2 p){ vec2 u=clamp((p+HALF)/${CELL}.-.5,vec2(0.),vec2(${N - 2}.)); ivec2 i=ivec2(floor(u)); vec2 f=fract(u);
  return mix(mix(texelFetch(tH,i,0).r,texelFetch(tH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(tH,i+ivec2(0,1),0).r,texelFetch(tH,i+ivec2(1,1),0).r,f.x),f.y); }
vec2 gust(vec2 p){ float t=uTime; float a=nz(p*.0052-vec2(.052,-.071)*t).r; float b=nz(p*.021-vec2(.11,-.16)*t+.4).g; return vec2(smoothstep(.36,.72,a),b); }
// meadow colour is shared by the ground and every blade so the grass never looks pasted on
vec3 meadow(vec2 p,float h,out float gold){
  float a=fbm2(p*.0034),b=nz(p*.017).r; float south=smoothstep(260.,20.,p.y+(a-.5)*260.);
  gold=sat(south*smoothstep(.30,.56,a+.18*b+.05))*smoothstep(170.,60.,h);
  vec3 green=mix(vec3(.105,.185,.040),vec3(.215,.290,.062),b); float br=smoothstep(.35,.68,nz(p*.0085+.5).g); vec3 g=mix(mix(vec3(.37,.225,.050),vec3(.53,.340,.080),b),vec3(.67,.450,.130),br*.75); g=mix(g,vec3(.215,.225,.062),smoothstep(.56,.74,nz(p*.0061+.17).r)*.7);
  vec3 moss=mix(vec3(.10,.150,.045),vec3(.215,.220,.075),b);
  return mix(mix(moss,green,south),g,gold);
}`;

function paintLand() {
  const S = 2048, c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), k = S / LAND.size, X = x => (x - LAND.x0) * k, Z = z => (z - LAND.z0) * k;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.lineCap = g.lineJoin = 'round'; const R = rnd(3);
  // r: trodden earth, g: ploughed soil, b: standing crop
  g.globalCompositeOperation = 'lighter'; g.filter = 'blur(5px)';
  HOUSES.forEach(([x, z, , l]) => { g.fillStyle = 'rgb(105,0,0)'; g.beginPath(); g.ellipse(X(x), Z(z), l * .85 * k, l * .75 * k, 0, 0, 7); g.fill(); });
  g.fillStyle = 'rgb(150,0,0)'; g.beginPath(); g.ellipse(X(-24), Z(-468), 24 * k, 13 * k, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(X(HALL.x + 12), Z(HALL.z - 20), 13 * k, 9 * k, .5, 0, 7); g.fill();
  g.filter = 'blur(1.4px)'; g.globalCompositeOperation = 'lighten';
  PATHS.forEach((p, i) => { g.beginPath(); p.forEach(([x, z], j) => { if (!j) g.moveTo(X(x), Z(z)); else { const a = p[j - 1], n = p[j + 1] || p[j]; g.quadraticCurveTo(X(x), Z(z), X((x + n[0]) / 2), Z((z + n[1]) / 2)); } }); for (const [w, a] of [[5.2, 70], [3.4, 150], [1.9, 235]]) { g.lineWidth = w * k * (i ? 1 : .92); g.strokeStyle = `rgb(${a},0,0)`; g.stroke(); } });
  g.filter = 'none';
  FIELDS.forEach(([x, z, w, d, a, crop]) => {
    g.save(); g.translate(X(x), Z(z)); g.rotate(a); const w2 = w * k, d2 = d * k; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40 * 4, s = t | 0, f = t - s, j = (R() - .5) * 3, P = [[-.5 + f, -.5], [.5, -.5 + f], [.5 - f, .5], [-.5, .5 - f]][Math.min(3, s)]; g.lineTo(P[0] * w2 + j, P[1] * d2 + j); } g.closePath(); g.clip();
    g.globalCompositeOperation = 'source-over'; g.fillStyle = crop ? 'rgb(0,90,150)' : 'rgb(0,150,0)'; g.fillRect(-w2, -d2, w2 * 2, d2 * 2);
    for (let y = -d2 / 2; y < d2 / 2; y += 2.6 * k) { g.strokeStyle = crop ? 'rgb(0,60,255)' : `rgb(0,255,0)`; g.lineWidth = 1.25 * k; g.beginPath(); g.moveTo(-w2 / 2, y); for (let q = -w2 / 2; q < w2 / 2; q += 30) g.lineTo(q, y + Math.sin(q * .02 + y) * 1.3); g.stroke(); }
    g.restore();
  });
  const t = new THREE.DataTexture(new Uint8Array(g.getImageData(0, 0, S, S).data.buffer), S, S); W.landPix = t.image.data; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; G.tLand.value = t;
}
export function landPix(x, z) { const u = (x - LAND.x0) / LAND.size * 2048 | 0, v = (z - LAND.z0) / LAND.size * 2048 | 0; if (u < 0 || v < 0 || u > 2047 || v > 2047) return [0, 0, 0]; const i = (v * 2048 + u) * 4, p = W.landPix; return [p[i], p[i + 1], p[i + 2]]; }

const GROUND_FS = /* glsl */`
varying vec3 vW; varying vec3 vG; 
void main(){ ${CLIP}
  vec3 P=vW; float dist=distance(P,cameraPosition);
  #ifdef FAR
    vec3 N=normalize(vG); float ao=1.,flow=.2; vec4 land=vec4(0.);
  #else
    vec4 t=texture(tN,(P.xz+HALF)/(2.*HALF)); vec3 N; N.xz=(t.rg*255.-128.)/127.; N.y=sqrt(max(.02,1.-dot(N.xz,N.xz))); N=normalize(N); float ao=t.b,flow=t.a; vec4 land=landAt(P.xz);
  #endif
  vec3 bw=pow(abs(N),vec3(4.)); bw/=bw.x+bw.y+bw.z;
  float near=exp(-dist*.0045), mid=exp(-dist*.0011);
  // sculpted rock relief, projected from three sides
  vec4 nx=nz(P.zy*vec2(.021,.013)),nzz=nz(P.xy*vec2(.021,.013)),ny=nz(P.xz*.02);
  vec4 fx=nz(P.zy*vec2(.11,.05)),fz=nz(P.xy*vec2(.11,.05));
  float big=nx.r*bw.x+nzz.r*bw.z+ny.r*bw.y, fine=fx.g*bw.x+fz.g*bw.z+nz(P.xz*.13).g*bw.y;
  float slope=1.-N.y;
  float lay=P.y*.052+(big-.5)*1.7+P.x*.004; float band=abs(fract(lay)-.5)*2.; float strata=smoothstep(.0,.28,band)*(1.-.35*smoothstep(.55,1.,band)); float bandId=fract(sin(floor(lay)*17.31)*437.5);
  float cr=smoothstep(.40,.52,abs(fine-.5)*2.+big*.55);
  vec3 rock=mix(vec3(.135,.120,.115),vec3(.335,.285,.235),big*1.25-.12); rock=mix(rock,vec3(.225,.235,.265),bandId*.55); rock*=.62+.42*strata; rock*=.80+.42*fine;
  float gold; vec3 grass=meadow(P.xz,P.y,gold);
  float gr=smoothstep(.40,.24,slope+(big-.5)*.30+(fine-.5)*.14);
  float moss=smoothstep(.44,.66,big*.55+fine*.35+(1.-strata)*.35+N.y*.35)*smoothstep(380.,180.,P.y); vec3 mossC=mix(vec3(.075,.125,.032),vec3(.185,.235,.055),fine*1.3-.1);
  vec3 c=mix(rock,mossC,moss*.88);
  // distant meadow gets the same wind ripples as the blades
  vec2 g=gust(P.xz); vec3 gc=grass*(.74+.42*g.x*gold+.34*nz(P.xz*vec2(.09,.05)).b); 
  float tuft=nz(P.xz*.31).b; gc*=mix(1.,.62+.76*tuft,near*.8);
  float wood=smoothstep(.50,.60,nz(P.xz*.0041+.21).g)*smoothstep(520.,300.,P.y); gc=mix(gc,vec3(.075,.110,.032),wood*.55*(1.-gold*.6));
  c=mix(c,gc,gr);
  // relief from the noise slopes, laid over the ground from three sides
  vec4 rx=texture(tRel,P.zy*vec2(.021,.013))*2.-1.,rz=texture(tRel,P.xy*vec2(.021,.013))*2.-1.,ry=texture(tRel,P.xz*.03)*2.-1.; vec4 qx=texture(tRel,P.zy*vec2(.11,.05))*2.-1.,qz=texture(tRel,P.xy*vec2(.11,.05))*2.-1.,qy=texture(tRel,P.xz*.13)*2.-1.;
  vec2 ax=rx.xy*1.1+rx.zw*.7+qx.zw*.9*near,az=rz.xy*1.1+rz.zw*.7+qz.zw*.9*near,ay=ry.xy*.35+ry.zw*.35*near+qy.zw*.55*near;
  float kb=mix(.30,1.15,1.-gr)*mix(.45,1.,mid); vec3 Nn=normalize(N+kb*(vec3(0.,ax.y,ax.x)*bw.x+vec3(az.x,az.y,0.)*bw.z+vec3(ay.x,0.,ay.y)*bw.y));
  // wet dark stone and pebble shore at the waterline
  float sh=smoothstep(2.6,.3,P.y+(fine-.5)*2.); c=mix(c,mix(vec3(.24,.205,.155),vec3(.35,.30,.23),fine)*(.55+.5*smoothstep(-.2,1.4,P.y)),sh*smoothstep(.55,.2,slope)); c*=mix(1.,.6,smoothstep(1.6,.0,P.y));
  float path=sat(land.r*1.25+(fine-.5)*.5*step(.05,land.r)); vec3 earth=mix(vec3(.215,.140,.078),vec3(.345,.245,.145),fine); c=mix(c,earth,path*.92*smoothstep(.6,.3,slope));
  float soil=land.g; if(soil>.02&&land.b<.1) c=mix(c,mix(vec3(.105,.062,.036),vec3(.235,.145,.082),smoothstep(.55,1.,soil))*(.85+.3*fine),smoothstep(.05,.4,soil));
  if(land.b>.1) c=mix(c,mix(vec3(.20,.13,.06),vec3(.62,.46,.13)*(.8+.5*g.x),smoothstep(.55,.95,land.b)),smoothstep(.1,.5,land.b));
  float cd=coldAt(P.xz); float snow=smoothstep(300.,430.,P.y+(big-.5)*150.+(fine-.5)*40.)*smoothstep(.52,.26,slope+(fine-.5)*.2); snow=max(snow,cd*smoothstep(.70,.42,slope+(fine-.5)*.34+(1.-strata)*.18+(big-.5)*.2)); c=mix(c,mix(vec3(dot(c,vec3(.33))),c,.45)*vec3(.80,.90,1.02),cd*.8); c=mix(c,vec3(.80,.85,.93)*(.86+.2*tuft),snow);
  ao=mix(1.,ao*ao*1.1,.92)*mix(.72,1.08,strata*(1.-gr)+gr); ao=min(ao,1.);
  vec3 o=shade(c,Nn,P,ao,grass*gold*gr*.10*(1.-snow),.05+.20*gr);
  o+=snow*uSunCol*pow(sat(dot(Nn,uSun)),2.)*.05*ridgeSun(P); 
  gl_FragColor=vec4(o,1.); }`;

export function makeGround(scene) {
  paintLand(); const group = new THREE.Group(); scene.add(group);
  const lods = [64, 32, 16, 8].map((s, l) => {
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], n = s + 1, st = 64 / s;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) v.push(x * st, 0, y * st);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = y * n + x; ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const rim = []; for (let i = 0; i < s; i++) rim.push(i); for (let i = 0; i < s; i++) rim.push(i * n + s); for (let i = s; i > 0; i--) rim.push(s * n + i); for (let i = s; i > 0; i--) rim.push(i * n);
    const b = v.length / 3; rim.forEach(i => v.push(v[i * 3], -(6 + 9 * l), v[i * 3 + 2])); rim.forEach((i, k) => { const j = (k + 1) % rim.length; ix.push(i, rim[j], b + k, rim[j], b + j, b + k); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(24 * 24 * 2), 2); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aO', at); g.instanceCount = 0; return g;
  });
  const m = mat({ vs: `uniform sampler2D tH; attribute vec2 aO; varying vec3 vW; varying vec3 vG; void main(){ vec2 c=min(aO+position.xz,vec2(${N - 1}.)); float h=texelFetch(tH,ivec2(c),0).r+position.y; vW=vec3((c.x+.5)*${CELL}.-HALF,h,(c.y+.5)*${CELL}.-HALF); vG=vec3(0.,1.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`, fs: LANDFN + GROUND_FS });
  const meshes = lods.map(g => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; group.add(q); return q; });
  const C = []; for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { let a = 1e9, b = -1e9; for (let j = 0; j <= 64; j += 4) for (let i = 0; i <= 64; i += 4) { const h = W.h[Math.min(N - 1, y * 64 + j) * N + Math.min(N - 1, x * 64 + i)]; a = Math.min(a, h); b = Math.max(b, h); } C.push({ x: x * 64, y: y * 64, box: new THREE.Box3(new THREE.Vector3(x * 128 - HALF, a - 8, y * 128 - HALF), new THREE.Vector3(x * 128 + 130 - HALF, b + 8, y * 128 + 130 - HALF)) }); }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  group.userData.update = cam => { // choose detail per tile; reflections reuse the same choice, so tiles keep a generous margin
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const cnt = [0, 0, 0, 0];
    for (const c of C) { if (!fr.intersectsBox(c.box)) continue; const d = c.box.distanceToPoint(cam.position), l = d < 190 ? 0 : d < 460 ? 1 : d < 1000 ? 2 : 3, a = lods[l].attributes.aO; a.array[cnt[l] * 2] = c.x; a.array[cnt[l] * 2 + 1] = c.y; cnt[l]++; }
    lods.forEach((g, i) => { g.instanceCount = cnt[i]; g.attributes.aO.needsUpdate = true; meshes[i].visible = cnt[i] > 0; });
  };
  // far country around the valley
  const F = W.farN, H = W.farHalf, S = 256, v = new Float32Array((S + 1) ** 2 * 3), nn = new Float32Array((S + 1) ** 2 * 3), ix = [], fh = (x, y) => { const h = W.far[Math.min(F - 1, Math.max(0, y)) * F + Math.min(F - 1, Math.max(0, x))]; return h; };
  for (let y = 0, i = 0; y <= S; y++) for (let x = 0; x <= S; x++, i += 3) { const X = x * 2, Y = y * 2, px = (X + .5) / F * 2 * H - H, pz = (Y + .5) / F * 2 * H - H; let h = fh(X, Y); const e = Math.max(Math.abs(px), Math.abs(pz)); if (e < 1500) h = Math.min(h, -30) - 60; v[i] = px; v[i + 1] = h; v[i + 2] = pz; const a = (fh(X - 1, Y) - fh(X + 1, Y)) / 75, b = (fh(X, Y - 1) - fh(X, Y + 1)) / 75, q = 1 / Math.sqrt(a * a + b * b + 1); nn[i] = a * q; nn[i + 1] = q; nn[i + 2] = b * q; if (x < S && y < S) { const a = y * (S + 1) + x; ix.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(v, 3)); fg.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); fg.setIndex(ix);
  const fm = mat({ defines: { FAR: 1 }, vs: `varying vec3 vW; varying vec3 vG; void main(){ vW=position; vG=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fs: LANDFN + GROUND_FS }); const fmsh = new THREE.Mesh(fg, fm); fmsh.frustumCulled = false; group.add(fmsh);
  return group;
}
export function makeSky(scene) {
  const m = mat({ side: THREE.BackSide, depthWrite: false, vs: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, fs: `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyFull(d); float s=dot(d,uSun); c+=uSunCol*(smoothstep(.99955,.9998,s)*9.+.8*pow(max(s,0.),900.))*smoothstep(-.02,.01,d.y); gl_FragColor=vec4(c,1.); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); s.frustumCulled = false; s.renderOrder = 5; scene.add(s); return s;
}
export function makeWater(scene) {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = mat({ uniforms: { tR: { value: null }, uHasR: { value: 0 } }, vs: `varying vec3 vW; void main(){ vW=vec3(position.x*3000.,0.,position.z*3000.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`, fs: LANDFN + `
varying vec3 vW; uniform sampler2D tR; uniform float uHasR;
vec3 wv(vec2 p,float s,vec2 d){ vec2 e=vec2(.35,0.); vec2 q=p*s+d*uTime; float a=nz(q).b,b=nz(q+e.xy*s).b,c=nz(q+e.yx*s).b; return vec3(a-b,0.,a-c); }
void main(){ vec3 P=vW; float dist=distance(P,cameraPosition); vec3 V=normalize(cameraPosition-P); 
  float calm=nz(P.xz*.004+uTime*.004).r; float amp=mix(.35,1.,smoothstep(.35,.65,calm));
  vec3 n=(wv(P.xz,.020,vec2(.012,.017))*2.1+wv(P.xz,.061,vec2(-.02,.026))*1.5+wv(P.xz+7.,.19,vec2(.05,-.04))*.9*exp(-dist*.012))*amp; vec3 N=normalize(vec3(n.x*1.3,1.,n.z*1.3)/vec3(1.+dist*.0035,1.,1.+dist*.0035));
  float depth=-hTex(P.xz); vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 rc=skyBase(R);
  if(uHasR>.5){ vec2 s=gl_FragCoord.xy/vec2(textureSize(tR,0))*.5; s.y=1.-s.y; s+=N.xz*vec2(.42,.62)*mix(1.,.35,sat(dist*.002)); vec3 q=texture(tR,clamp(s,.002,.998)).rgb; rc=mix(q,skyBase(R),.10); }
  float f=.03+.97*pow(1.-sat(dot(N,V)),4.6);
  float sh=ridgeSun(P); vec3 deep=mix(vec3(.010,.050,.060),vec3(.018,.105,.110),calm); vec3 shallow=vec3(.11,.24,.19); vec3 body=mix(shallow,deep,smoothstep(0.,7.5,depth)); body*=ambient(vec3(0.,1.,0.))*2.4+uSunCol*sh*.36*uSun.y*2.4;
  float cd=coldAt(P.xz); body*=mix(vec3(1.),vec3(.75,.62,.72),cd); vec3 c=mix(body,rc,f);
  float fl=nz(P.xz*.0125+.2).r*.62+nz(P.xz*.047).g*.38; float fm=smoothstep(.585,.600,fl+.10*(cd-1.)+.02*calm)*step(.05,cd); if(fm>0.){ float in1=smoothstep(.60,.66,fl); vec3 ic=mix(vec3(.30,.50,.58),vec3(.80,.87,.94),in1*.7+.3*nz(P.xz*.11).b); c=mix(c,shade(ic,normalize(N+vec3(0.,2.,0.)),P+vec3(0.,.3,0.),1.,vec3(0.),.1),fm*.94); }
  vec3 H=normalize(V+uSun); float gl=pow(sat(dot(normalize(N+vec3(n.x,0.,n.z)*.9),H)),340.); c+=uSunCol*gl*5.5*sh; 
  float fo=nz(P.xz*.09+uTime*.012).b*.6+nz(P.xz*.31-uTime*.02).b*.4; float line=smoothstep(1.35,.05,depth+(fo-.5)*1.7+.18*sin(uTime*.9+P.x*.05)); vec3 fc=vec3(.80,.86,.86)*(ambient(vec3(0.,1.,0.))*1.3+uSunCol*sh*.32); c=mix(c,fc,line*.72*smoothstep(.42,.62,fo+.12));
  if(depth<-.6) discard; gl_FragColor=vec4(c,1.); }` });
  const w = new THREE.Mesh(g, m); w.frustumCulled = false; w.position.set(0, 0, 0); scene.add(w); return w;
}
// ribbons of falling water on the fjord walls: found by walking up the wall from the shore
export function makeFalls(scene) {
  const v = [], uv = [], ix = [], mist = [], R = rnd(21);
  for (const [z, side, w] of [[812, -1, 9], [742, 1, 6], [655, -1, 6], [604, 1, 11], [528, -1, 13], [470, 1, 5], [395, -1, 7], [330, 1, 8]]) {
    const cx = fjordX(z), path = []; let start = null; for (let d = 25; d < 190; d += 1.5) { const x = cx + side * d, h = hAt(x, z); if (h > 1 && start === null) start = d; if (start !== null) { path.push([x, h, d]); if (h > 150 || d - start > 100) break; } }
    if (path.length < 6) continue; const b = v.length / 3; let len = 0, py = path[0]; let maxH = -9; const pts = path.map(p => { maxH = Math.max(maxH, p[1]); return [p[0], maxH, p[2]]; });
    pts.forEach((p, i) => { len += Math.hypot(p[0] - py[0], p[1] - py[1]); py = p; const ww = w * (1 - .45 * i / pts.length) * (.85 + .2 * Math.sin(i * .9)); for (let k = 0; k < 5; k++) { const f = k / 4 - .5, zz = z + f * ww + Math.sin(i * .35 + z) * 1.6; const hh = Math.max(hAt(p[0], zz), i ? pts[i][1] - 6 : 0); v.push(p[0] - side * (1.5 + 1.3 * (1 - 4 * f * f)), hh + 1.2 + (1 - 4 * f * f) * .9, zz); uv.push(k / 4, len, i / pts.length, w); } if (i) for (let k = 0; k < 4; k++) { const a = b + (i - 1) * 5 + k; ix.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } });
    for (let i = 0; i < 10; i++) mist.push([pts[0][0] - side * (3 + R() * 10), 1 + R() * 7, z + (R() - .5) * w * 2.4, 9 + R() * 12 + w * .5, R()]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(uv, 4)); g.setIndex(ix);
  const m = mat({ side: THREE.DoubleSide, transparent: true, depthWrite: false, vs: `attribute vec4 q; varying vec4 vq; varying vec3 vW; void main(){ vq=q; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fs: `varying vec4 vq; varying vec3 vW; void main(){ ${CLIP} vec2 p=vec2(vq.x*vq.w*.055,vq.y*.011); float t=uTime*.30; float a=nz(p*vec2(1.,1.)+vec2(0.,t*.42)).b,b=nz(p*vec2(2.3,1.7)+vec2(.3,t*.8)).g,c=nz(p*vec2(5.,.9)+vec2(.7,t*.55)).b; float s=a*.42+b*.33+c*.35; float e=smoothstep(0.,.28,vq.x)*smoothstep(1.,.72,vq.x); float al=e*smoothstep(.33,.58,s+.16*e); float sh=ridgeSun(vW); vec3 col=mix(vec3(.40,.60,.64),vec3(1.),smoothstep(.45,.70,s))*(ambient(vec3(0.,1.,0.))*2.+uSunCol*sh*.5); gl_FragColor=vec4(col,al*.92*smoothstep(1.,.93,vq.z)); }` });
  const f = new THREE.Mesh(g, m); f.renderOrder = 6; f.frustumCulled = false; scene.add(f);
  const ig = new THREE.InstancedBufferGeometry(); ig.copy(new THREE.PlaneGeometry(1, 1)); ig.instanceCount = mist.length; ig.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(mist.flat().length), 1)); ig.deleteAttribute('a');
  ig.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(mist.flatMap(q => q.slice(0, 4))), 4)); ig.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(mist.map(q => q[4])), 1));
  const p = new THREE.Mesh(ig, puffMat(`vec3 P=aP.xyz; float t=fract(uTime*.10+aS); P.y+=t*13.; P.xz+=vec2(sin(aS*40.),cos(aS*31.))*t*5.; float S=aP.w*(.6+t); vA=sin(t*3.14159)*.42;`)); p.frustumCulled = false; p.renderOrder = 7; scene.add(p);
  return [f, p];
}
export function puffMat(body, tint = 'vec3(.9,.97,1.)') { // soft camera-facing puffs: spray, smoke
  return mat({ transparent: true, depthWrite: false, vs: `attribute vec4 aP; attribute float aS; varying vec2 vU; varying float vA,vS; varying vec3 vW; void main(){ ${body} vU=uv; vS=aS; vW=P; vec4 v=viewMatrix*vec4(P,1.); float r=aS*6.28+uTime*.12*(aS-.5); vec2 q=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy; v.xy+=q*S; gl_Position=projectionMatrix*v; }`,
    fs: `varying vec2 vU; varying float vA,vS; varying vec3 vW; void main(){ ${CLIP} vec2 c=vU-.5; float r=length(c)*2.; float n=nz(vU*.24+vS*3.7).r*.6+nz(vU*.6+vS*2.).g*.4; float a=smoothstep(1.,.05,r+(n-.5)*1.1)*vA; if(a<.004) discard; float sh=ridgeSun(vW); vec3 V=normalize(cameraPosition-vW); float b=pow(sat(dot(-V,uSun)*.5+.5),4.); gl_FragColor=vec4(${tint}*(ambient(vec3(0.,1.,0.))*1.7+uSunCol*sh*(.22+.5*b)),a); }` });
}
