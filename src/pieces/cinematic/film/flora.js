// Trees and grass. Trees are real meshes with rounded, brushed foliage; three levels of detail per cell.
import * as THREE from 'three';
import { G, W, HALF, mat, depthOf, hAt, rnd } from './core.js';
import { CLIP } from './glsl.js';
import { LANDFN, landPix } from './land.js';
import { HOUSES, FIELDS, HALL, fjordX } from './plan.js';

class Geo { constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  v(x, y, z, nx, ny, nz, r, g, b, sway) { this.p.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; this.n.push(nx / l, ny / l, nz / l); this.c.push(r, g, b, sway); return this.p.length / 3 - 1; }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i); return g; } }
// colour channels: r light on the clump, g 1 = leaf 0 = bark, b occlusion, a sway
function trunk(g, h, r0, r1, seg, bend, R, birch = 0) { const n = 6; let b = g.p.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, r = r0 + (r1 - r0) * t + (i ? 0 : r0 * .5), x = Math.sin(t * 2.2) * bend; for (let k = 0; k < seg; k++) { const a = k / seg * 6.283; g.v(x + Math.cos(a) * r, h * t, Math.sin(a) * r, Math.cos(a), .1, Math.sin(a), birch, 0, .55 + .45 * Math.min(1, t * 3), t * .2); } } for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = b + i * seg + k, c = b + i * seg + (k + 1) % seg; g.i.push(a, a + seg, c, c, a + seg, c + seg); } }
function spruce(seed, tiers, pts) { // unit height; drooping layered boughs with split, uplifted tips
  const g = new Geo(), R = rnd(seed); trunk(g, .9, .018, .004, pts > 8 ? 6 : 4, 0, R); const lean = (R() - .5) * .04;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = .13 + .80 * Math.pow(f, .92), r = (.205 * Math.pow(1 - f, .82) + .018) * (.88 + R() * .24), drop = .075 * (1 - f * .55) * (12 / (tiers + 2)), top = y + .115 * (1 - f * .35) * (13 / (tiers + 3)) + (t === tiers - 1 ? .03 : 0), o = R() * 6, n = Math.max(5, Math.round(pts * (1 - f * .35))), cx = lean * y;
    const c = g.v(cx, top, 0, 0, 1, 0, .55 + f * .3, 1, .38 + .3 * f, y);
    const ring = []; for (let k = 0; k < n * 2; k++) { const a = o + k / (n * 2) * 6.283 + (R() - .5) * .12, tip = k % 2 === 0, rr = r * (tip ? .92 + R() * .22 : .60 + R() * .08), yy = y - drop * (tip ? .85 + R() * .3 : .50) ; const X = Math.cos(a), Z = Math.sin(a);
      const mid = g.v(cx + X * rr * .50, y + (top - y) * .38, Z * rr * .50, X * .8, .75, Z * .8, .42 + f * .2, 1, .62, y); const e = g.v(cx + X * rr, yy + (tip ? .012 : 0), Z * rr, X, .42, Z, tip ? 1 : .35, 1, tip ? 1 : .42, y + .1); ring.push([mid, e]); }
    const under = pts > 8, uc = under ? g.v(cx, y - drop * .1, 0, 0, -1, 0, 0, 1, .10, y) : 0;
    for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; g.i.push(c, b[0], a[0], a[0], b[0], a[1], b[0], b[1], a[1]); if (under) g.i.push(uc, a[1], b[1]); }
  }
  return g.done();
}
function far(k) { // a few facets are enough past a few hundred metres
  const g = new Geo(), n = 5, cone = (y0, y1, r, l) => { const t = g.v(0, y1, 0, 0, 1, 0, l, 1, .8, y1), e = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + y0 * 9; e.push(g.v(Math.cos(a) * r, y0, Math.sin(a) * r, Math.cos(a), .45, Math.sin(a), l * .75, 1, .55, y0)); } for (let i = 0; i < n; i++) g.i.push(t, e[(i + 1) % n], e[i]); return e; };
  if (!k) { cone(.10, .66, .20, .55); cone(.40, 1.02, .135, .75); } else { const w = k === 1 ? .22 : .31, a = cone(.62, 1.0, w, .8), b = g.v(0, .26, 0, 0, -1, 0, .2, 1, .4, .3); for (let i = 0; i < n; i++) g.i.push(b, a[i], a[(i + 1) % n]); }
  return g.done();
}
function broad(seed, cards, birch) { // unit height; crown built from rounded clumps, each a shell of brushed leaf sprays
  const g = new Geo(), R = rnd(seed); trunk(g, .62, birch ? .020 : .034, .010, 6, .03, R, birch); const clumps = []; const nC = birch ? 9 : 8;
  for (let i = 0; i < nC; i++) { const f = i / (nC - 1), a = i * 2.4 + R(), rr = birch ? .15 * Math.sin(Math.PI * (.18 + f * .72)) : .235 * Math.sin(Math.PI * (.22 + .62 * f)); clumps.push([Math.cos(a) * rr, (birch ? .34 : .40) + f * (birch ? .52 : .42), Math.sin(a) * rr, (birch ? .125 : .175) * (1 - f * .3) * (.85 + R() * .35)]); }
  const cy = birch ? .6 : .62;
  for (const [x, y, z, r] of clumps) for (let k = 0; k < cards; k++) { // fibonacci shell
    const u = 1 - 2 * (k + .5) / cards, s = Math.sqrt(1 - u * u), a = k * 2.39996 + R() * .6; let nx = Math.cos(a) * s, ny = u, nz = Math.sin(a) * s; if (ny < -.75) continue;
    const L = r * (cards > 20 ? .62 : .95) * (.8 + R() * .45), px = x + nx * r * .86, py = y + ny * r * .80, pz = z + nz * r * .86; const N = [nx * .75 + (px) * 1.6, ny * .75 + (py - cy) * 1.5 + .12, nz * .75 + pz * 1.6];
    let tx = -Math.sin(a), tz = Math.cos(a), ty = (R() - .5) * .8; let bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; const q = .38, ao = .45 + .55 * Math.min(1, Math.max(0, .5 + ny * .5 + Math.hypot(px, pz) * 1.1)), lit = .35 + .65 * R();
    // five-sided spray, tilted a little off the shell so edges catch light
    const c = g.v(px + nx * L * .22, py + ny * L * .22, pz + nz * L * .22, ...N, lit, 1, ao, y); const e = []; for (let j = 0; j < 5; j++) { const b = j / 5 * 6.283 + R() * .7, l = L * (.62 + R() * .5), A = Math.cos(b) * l, B = Math.sin(b) * l; e.push(g.v(px + tx * A + bx * B - nx * q * l * .5, py + ty * A + by * B - ny * q * l * .5 - l * .12, pz + tz * A + bz * B - nz * q * l * .5, N[0] + tx * A * 2, N[1] + ty * A * 2, N[2] + tz * A * 2, lit * .7 + .3 * R(), 1, ao * .86, y + .1)); }
    for (let j = 0; j < 5; j++) g.i.push(c, e[j], e[(j + 1) % 5]);
  }
  return g.done();
}
const TREE_VS = `attribute vec4 color; attribute vec4 iP; attribute vec4 iQ; varying vec3 vW,vN; varying vec4 vC,vI; 
void main(){ float a=iQ.x; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); vec3 p=position*vec3(iQ.y,1.,iQ.y)*iP.w; p.xz=R*p.xz; vec3 n=normal; n.xz=R*n.xz; vW=iP.xyz+p; float w=nz(iP.xz*.006-vec2(.05,-.07)*uTime).r-.35; float s=color.a*color.a*iP.w; vW.xz+=vec2(.45,-.62)*s*(.022*w+.006*sin(uTime*2.1+iP.x+position.y*7.)); vN=n; vC=color; vI=iQ; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const TREE_FS = `varying vec3 vW,vN; varying vec4 vC,vI; void main(){ ${CLIP} vec3 N=normalize(vN); if(!gl_FrontFacing&&vC.g>.5) N=normalize(N+vec3(0.,-.25,0.)); float h=vI.z,k=vI.w; vec3 leaf,dk;
  if(k<.5){dk=mix(vec3(.020,.052,.034),vec3(.034,.062,.026),h);leaf=mix(vec3(.105,.190,.078),vec3(.185,.225,.066),h);}
  else if(k<1.5){dk=mix(vec3(.105,.105,.018),vec3(.170,.105,.014),h);leaf=mix(vec3(.50,.44,.075),vec3(.78,.46,.07),h);}
  else {dk=mix(vec3(.040,.072,.018),vec3(.075,.075,.016),h);leaf=mix(vec3(.21,.30,.060),vec3(.40,.36,.070),h);}
  float n=nz(vW.xz*.21+vW.y*.17).b; vec3 c=mix(dk,leaf,sat(vC.r*.85+(n-.5)*.7)); vec3 bark=mix(vec3(.130,.085,.060),vec3(.62,.58,.52)*(step(.32,nz(vec2(vW.y*.9,vW.x*.1)).b)*.75+.25),vC.r); c=mix(bark,c,vC.g);
  float cd=coldAt(vW.xz)*vC.g; c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.75,.95,1.05),cd*.55); c=mix(c,vec3(.78,.84,.93),cd*smoothstep(.15,.75,N.y*.9+(vC.r-.4)*.5+(n-.5)*.6)); vec3 o=shade(c,N,vW,vC.b*vC.b*.4+vC.b*.6,leaf*vC.g*.42*vC.b*(1.-cd),.18*vC.g); gl_FragColor=vec4(o,1.); }`;

export function makeTrees(scene) {
  const R = rnd(9), cells = new Map(), CS = 128;
  const nzv = (x, z) => Math.sin(x * .013 + Math.sin(z * .011) * 1.7) * Math.cos(z * .0145 + Math.sin(x * .009) * 1.9) * .5 + .5, nz2 = (x, z) => Math.sin(x * .041 + z * .017) * Math.sin(z * .037 - x * .013) * .5 + .5;
  const slope = (x, z) => Math.hypot(hAt(x + 3, z) - hAt(x - 3, z), hAt(x, z + 3) - hAt(x, z - 3)) / 6;
  const add = (x, z, k, s) => { const key = ((x + HALF) / CS | 0) + ',' + ((z + HALF) / CS | 0) + ',' + k; let c = cells.get(key); if (!c) cells.set(key, c = { k, a: [] }); c.a.push(x, hAt(x, z) - .25, z, s, R() * 6.28, .85 + R() * .4, R(), k); };
  const clear = (x, z, m = 0) => { for (const h of HOUSES) if (Math.hypot(x - h[0], z - h[1]) < h[3] * .75 + 5 + m) return false; const l = landPix(x, z); if (l[0] > 40 || l[1] > 20 || l[2] > 20) return false; const hx = x - HALL.x, hz = z - HALL.z, along = hx * .52 - hz * .85, side = hx * .85 + hz * .52; if (along > -26 && along < 240 && Math.abs(side) < 26 + Math.max(0, along) * .52) return false; return Math.hypot(hx, hz) > 34; };
  for (let i = 0; i < 90000; i++) { // northern slopes and cliff ledges
    const x = (R() * 2 - 1) * 1300, z = 30 + R() * 1480, h = hAt(x, z); if (h < 2.5 || h > 330 + 60 * R()) continue; const sl = slope(x, z), nr = Math.abs(x - fjordX(z)) < 210; if (sl > (nr ? 1.45 : 1.0)) continue; if (!nr && R() > .42) continue; const n = nzv(x, z) * .7 + nz2(x, z) * .3; if (R() > (n - .22) * 1.5 * (nr ? 1.4 : 1)) continue; if (!clear(x, z)) continue; add(x, z, z < 330 && R() < .22 ? 1 : 0, (9 + R() * 11) * (1 - .35 * h / 380) * (sl > 1 ? .62 : 1));
  }
  for (let i = 0; i < 60000; i++) { // southern woods and lone groves, leaving the meadows open
    const x = (R() * 2 - 1) * 1450, z = 60 - R() * 1520, h = hAt(x, z); if (h < 2.5) continue; const d = Math.hypot(x + 40, z + 440); let n = nzv(x + 400, z - 90) * .72 + nz2(x, z) * .28; const need = d < 420 ? .80 : .62 - Math.min(.10, (d - 420) / 5000); if (n < need && R() > .006) continue; if (R() > .30 + (n - need) * 1.8) continue; if (slope(x, z) > .9 || !clear(x, z)) continue; const e = n < need + .05; add(x, z, e || R() < .28 ? (R() < .42 ? 1 : 2) : 0, e ? 7 + R() * 5 : 9 + R() * 9);
  }
  HOUSES.forEach(h => { for (let i = 0; i < 3; i++) { const a = R() * 6.28, d = h[3] * .75 + 7 + R() * 5, x = h[0] + Math.cos(a) * d, z = h[1] + Math.sin(a) * d; if (hAt(x, z) > 3 && landPix(x, z)[0] < 60) add(x, z, R() < .5 ? 1 : 2, 6 + R() * 4); } });
  const geos = [[spruce(1, 11, 11), spruce(1, 5, 5), far(0)], [broad(3, 34, 1), broad(3, 7, 1), far(1)], [broad(5, 38, 0), broad(5, 8, 0), far(2)]];
  const m = mat({ side: THREE.DoubleSide, vs: TREE_VS, fs: TREE_FS }), dm = depthOf(m); dm.fragmentShader = 'void main(){}'; const list = []; let total = 0;
  for (const c of cells.values()) { const arr = new Float32Array(c.a), ib = new THREE.InstancedInterleavedBuffer(arr, 8), n = arr.length / 8; total += n; const box = new THREE.Box3(); for (let i = 0; i < arr.length; i += 8) { box.expandByPoint(new THREE.Vector3(arr[i], arr[i + 1], arr[i + 2])); box.expandByPoint(new THREE.Vector3(arr[i], arr[i + 1] + arr[i + 3], arr[i + 2])); } box.expandByScalar(4); const sp = box.getBoundingSphere(new THREE.Sphere());
    c.box = box; c.lod = geos[c.k].map(g => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; q.attributes.position = g.attributes.position; q.attributes.normal = g.attributes.normal; q.attributes.color = g.attributes.color; q.setAttribute('iP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); q.setAttribute('iQ', new THREE.InterleavedBufferAttribute(ib, 4, 4)); q.instanceCount = n; q.boundingSphere = sp; const o = new THREE.Mesh(q, m); o.userData.depth = dm; o.visible = false; scene.add(o); return o; }); list.push(c); }
  return { total, list, reflect(on, cam) { for (const c of list) { if (on) { c.keep = c.lod.map(o => o.visible); const d = c.box.distanceToPoint(cam.position); c.lod[0].visible = false; c.lod[1].visible = d < 62; c.lod[2].visible = d >= 62 && d < 700; } else c.lod.forEach((o, i) => o.visible = c.keep[i]); } }, update(cam, near = 1) { for (const c of list) { const d = c.box.distanceToPoint(cam.position) / near, l = d < 62 ? 0 : d < 330 ? 1 : 2; for (let i = 0; i < 3; i++) c.lod[i].visible = i === l && d < 4200; } } };
}

export function makeGrass(scene) { // three rings of blades that travel with the camera; roots stay fixed in the world
  const rings = [], fl = `varying vec3 vW,vN; varying vec4 vK; varying vec3 vCol; void main(){ ${CLIP} vec3 N=normalize(vN); float t=vK.x; vec3 o=shade(vCol,N,vW,mix(vK.z,1.,smoothstep(0.,.55,t)),vCol*(.35+.65*t)*.46*vK.y,.10); gl_FragColor=vec4(o,1.); }`;
  const make = (count, L, seg, wid, hgt, inner, seed, flower, fan = 1) => {
    const g = new THREE.InstancedBufferGeometry(), p = [], ix = [], R = rnd(seed);
    for (let i = 0; i < seg; i++) { p.push(-1, i / seg, 0, 1, i / seg, 0); } p.push(0, 1, 0); for (let i = 0; i < seg - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } ix.push(seg * 2 - 2, seg * 2 - 1, seg * 2); { const n0 = p.length / 3, q = p.slice(), x = ix.slice(); for (let k = 1; k < fan; k++) { for (let i = 0; i < q.length; i += 3) p.push(q[i], q[i + 1], k); x.forEach(i => ix.push(i + n0 * k)); } }
    if (flower) { p.length = 0; ix.length = 0; p.push(-.03, 0, 0, .03, 0, 0, 0, 1, 0); ix.push(0, 1, 2); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, b = p.length / 3; p.push(0, 2, 0, Math.cos(a), 2.3, Math.sin(a), Math.cos(a + .9), 2.3, Math.sin(a + .9)); ix.push(b, b + 1, b + 2); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const a = new Float32Array(count * 4); const n = Math.ceil(Math.sqrt(count)); for (let i = 0; i < count; i++) { a[i * 4] = ((i % n) + R()) / n * L; a[i * 4 + 1] = ((i / n | 0) + R()) / n * L; a[i * 4 + 2] = R(); a[i * 4 + 3] = R(); } g.setAttribute('iG', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
    const m = mat({ side: THREE.DoubleSide, uniforms: { uL: { value: L }, uIn: { value: inner }, uWH: { value: new THREE.Vector2(wid, hgt) } }, vs: LANDFN + `
attribute vec4 iG; uniform float uL,uIn; uniform vec2 uWH; varying vec3 vW,vN,vCol; varying vec4 vK;
void main(){ vec2 c=cameraPosition.xz; vec2 r=mod(iG.xy-c+uL*.5,uL)-uL*.5; vec2 w=c+r; 
#ifndef FLOWER
 if(position.z>.5){ float q=position.z*2.4+iG.z*6.3; w+=vec2(cos(q),sin(q))*uWH.x*(2.6+2.2*fract(position.z*.618+iG.w)); }
#endif
 float d=length(r); float f=smoothstep(uL*.5,uL*.36,d)*(uIn<.01?1.:smoothstep(uIn*.72,uIn,d+iG.z*uIn*.2));
  float h=hTex(w); vec3 gx=vec3(hTex(w+vec2(1.5,0.))-h,hTex(w+vec2(0.,1.5))-h,0.)/1.5; float slope=length(gx.xy); vec4 land=landAt(w); float gold; vec3 col=meadow(w,h,gold);
  float patchy=smoothstep(.18,.55,nz(w*.036).r+.35*nz(w*.14).g); float keep=f*smoothstep(.95,.6,slope)*smoothstep(1.3,2.6,h)*(1.-smoothstep(.12,.42,land.r+(iG.w-.5)*.25))*(1.-smoothstep(.04,.2,land.g*(1.-step(.1,land.b))));
  float crop=step(.1,land.b); vec2 hd=w-vec2(${HALL.x}.,${HALL.z}.); hd=vec2(hd.x*.8531-hd.y*-.5218,hd.x*.5218-hd.y*.8531); keep*=smoothstep(0.,1.5,max(abs(hd.x)-8.6,abs(hd.y)-15.2));
  vec2 g=gust(w); float a=iG.z*6.283;
#ifndef FLOWER
 a+=position.z*2.1;
#endif
 keep*=smoothstep(.5,1.5,d);
  #ifdef FLOWER
    keep*=step(.80,nz(w*.021+.3).g+.42*iG.w)*step(iG.z,.5+.5*gold);
    float H=mix(.42,.72,iG.w)*keep; vec2 dir=vec2(cos(a),sin(a)); float s=.075*(.7+.6*iG.z); vec3 p=position.y>1.5?vec3(position.x*s,H+(position.y-2.)*s*.9,position.z*s):vec3(position.x*.5,position.y*H,0.); float t=min(position.y,1.); vec2 b=vec2(.45,-.62)*(.10+.42*g.x)*H*t*t; p.xz+=b; vW=vec3(w.x,h,w.y)+p*step(.02,keep); vN=normalize(vec3(-gx.x,1.,-gx.y)); float k=nz(w*.012+.7).r; vec3 fc=k<.46?vec3(.90,.86,.78):k<.56?vec3(.86,.34,.10):vec3(.42,.40,.80); vCol=position.y>1.5?(position.y<2.1?vec3(.95,.62,.10):fc):vec3(.2,.28,.06); vK=vec4(1.,.5,1.,0.);
  #else
    float tall=mix(.62,1.,iG.w)*mix(.62,1.18,gold)*mix(.55,1.2,patchy)*mix(1.,.95,crop); float H=uWH.y*tall*keep; vec2 dir=vec2(cos(a),sin(a)); float t=position.y; 
    float bend=.16+.24*iG.z+g.x*.62+.11*sin(uTime*(2.4+iG.w)+iG.z*30.+w.x*.7)*(.3+g.x); vec2 wd=normalize(vec2(.45,-.62)+dir*.35); vec2 q=wd*bend*t*t*H; float y=H*t*(1.-.26*bend*t);
    float head=smoothstep(.62,.80,t)*gold*(1.-step(.999,t)); float wdth=uWH.x*(1.-t*.72+head*.85)*mix(.7,1.25,iG.w)*step(.02,keep); vec3 sd=vec3(dir.x,0.,dir.y); vW=vec3(w.x,h-.04,w.y)+vec3(q.x,y,q.y)+sd*position.x*wdth; 
    vec3 up=normalize(vec3(-gx.x,1.,-gx.y)); vec3 bn=normalize(cross(sd,vec3(q.x,H,q.y)+1e-4)); if(bn.y<0.) bn=-bn; vN=normalize(mix(up,bn,.38)+sd*position.x*.35); vec3 seed=mix(vec3(.60,.43,.19),vec3(.78,.60,.32),iG.z); col=mix(col,vec3(dot(col,vec3(.35,.5,.15)))*vec3(1.12,.98,.66),.22); vCol=col*(.78+.5*iG.w)*(.78+.42*g.x*gold); vCol=mix(vCol*mix(.62,1.12,t),seed,smoothstep(.60,.85,t)*gold*.75); if(crop>.5) vCol=mix(vec3(.45,.33,.09),vec3(.95,.72,.25),t); float farR=smoothstep(12.,60.,d); vN=normalize(mix(vN,up,farR*.8)); vCol*=mix(1.,1.12,farR); vK=vec4(t,.35+.65*gold,mix(.42,.95,farR),0.);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`, fs: fl, defines: flower ? { FLOWER: 1 } : {} });
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.visible = false; scene.add(q); rings.push(q);
  };
  make(62000, 34, 4, .017, .82, 0, 31); make(52000, 104, 2, .036, .92, 14, 32, false, 3); make(52000, 330, 1, .095, 1.05, 44, 33, false, 5); make(9000, 90, 1, 1, 1, 0, 34, true);
  return { rings, update(cam) { const h = cam.position.y - Math.max(0, hAt(cam.position.x, cam.position.z)), on = h < 75 && Math.abs(cam.position.z) < 1500 && cam.position.z < 330; rings.forEach((r, i) => r.visible = on && (i === 2 || h < 34)); } };
}
