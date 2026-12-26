// The golden half of the film is shot inside the real starting village, lit by the village's own light.
// This file owns the village scene for the film: it rebuilds film materials (dragons, keeper, hall, chaff)
// under the village light, draws a moving shadow map for them, and keeps the wheat out of the hall.
import * as THREE from 'three';
import { G, SOURCE } from './core.js';
import { movingShadowUniforms as MOVE, stopMovingShadow } from '../../../craft/light/painted.js';
import { COMMON as VILLAGE, U } from '../../village/valley/shading.js';

export const uTint = { value: new THREE.Vector3(1, 1, 1) }; // the same tint the picture finish applies; lamplight divides it back out
const SHIM = /* glsl */`
#define GOLD 1
#define uSunCol SUN
#define ridgeSun(p) 1.
#ifndef NOFF
#define NOFF .12
#endif
const float uCold=0.,uWinter=0.,uDawn=1.,uClip=0.,uShadowOn=1.; uniform sampler2D tNoise,tRel; uniform vec3 uTint;
vec4 nz(vec2 p){ return texture2D(tNoise,p); } float coldAt(vec2 p){ return 0.; }
float nearShadow(vec3 P,vec3 N){ return shadowAt(P+N*NOFF,3.); }
vec3 skyBase(vec3 d){ return mix(SKYL,SKYT,smoothstep(0.,.6,abs(d.y)))*.9; }
vec3 ambient(vec3 N){ return skyFill(N)*.95; }
vec3 shade(vec3 a,vec3 N,vec3 P,float ao,vec3 thru,float rim){ vec3 V=normalize(P-cameraPosition); float sh=nearShadow(P,N)*cloudShade(P);
  vec3 c=lightIt(a,N,V,skyFill(N)*mix(vec3(.26,.28,.36),vec3(1.),ao),sh*mix(.6,1.,ao),.30,rim*1.6); float nl=dot(N,uSun); c+=thru*SUN*sh*(sat(-nl)*.5+pow(sat(dot(V,uSun)*.5+.5),3.)*.55); return haze(c,P); }
float gloss(vec3 N,vec3 P,float pw){ vec3 V=normalize(cameraPosition-P); return pow(sat(dot(N,normalize(V+uSun))),pw); }
`;
const made = new WeakMap();
export function goldMat(m) { // the same material, relit by the village
  if (made.has(m)) return made.get(m); const o = SOURCE.get(m), { vs, fs, uniforms = {}, ...rest } = o; if (rest.defines?.NOFF) rest.defines = { ...rest.defines, NOFF: '.9' }; const u = { ...U, tNoise: G.tNoise, tRel: G.tRel, uTint, ...m.uniforms, uTime: U.uTime, uSun: U.uSun }; for (const k of ['uSunCol', 'uCold', 'uWinter', 'uDawn', 'uClip', 'uShadowOn']) delete u[k];
  const q = new THREE.ShaderMaterial({ vertexShader: '#define VERT\n' + VILLAGE + SHIM + vs, fragmentShader: VILLAGE + SHIM + fs, uniforms: u, ...rest }); q.uniforms = u; made.set(m, q); SOURCE.set(q, o); return q;
}
export class GoldAct {
  constructor(renderer, village, land) {
    this.r = renderer; this.v = village; this.scene = new THREE.Scene(); this.guests = new THREE.Group(); this.scene.add(this.guests);
    // The land is listed here without changing its parent, so the village stage can own it while the film still draws it.
    this.scene.children.push(...land.children); this.scene.onBeforeRender = land.onBeforeRender;
    this.H = village.heightAt; this.U = U; this.time = 0; this.focus = new THREE.Vector3(); this.radius = 40; this.inside = [];
    this.rt = new THREE.WebGLRenderTarget(1536, 1536, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 340); this.white = new THREE.Color(1, 1, 1);
  }
  own(o) { this.guests.add(o); o.traverse(q => { if (q.isMesh && SOURCE.has(q.material)) q.material = goldMat(q.material); }); }
  // move an actor between the two halves of the film
  static visit(o, scene, gold) { if (o.parent === scene) return; scene.add(o); o.traverse(q => { if (!q.isMesh) return; const h = q.userData.home ||= q.material; q.material = gold ? goldMat(h) : h; }); }
  carve(x0, x1, z0, z1) { // a second copy of the planting mask with the hall's floor and doorstep left bare
    const t = U.uCtrl.value, n = t.image.width, d = new Uint8Array(t.image.data), k = n / 400; for (let j = Math.floor((z0 + 200) * k); j < (z1 + 200) * k; j++) for (let i = Math.floor((x0 + 200) * k); i < (x1 + 200) * k; i++) d[(j * n + i) * 4 + 2] = 0;
    const c = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); c.minFilter = c.magFilter = THREE.LinearFilter; c.needsUpdate = true; this.grown = t; this.bare = c;
  }
  home(on) { if (this.bare) U.uCtrl.value = on ? this.bare : this.grown; }
  dispose() { // the valley goes on without the film
    this.home(false); stopMovingShadow(); this.scene.children.length = 0; this.rt.dispose(); this.bare?.dispose();
    this.guests.traverse(o => { o.geometry?.dispose(); for (const m of [o.material, o.userData.home, o.userData.depth, o.userData.cast]) m?.dispose(); });
  }
  prepare(rig) {
    const { r, cam, focus: f, radius: R } = this; U.uTime.value = this.time; this.v.update(0, this.time, rig.cam.position); this.scene.updateMatrixWorld(); const s = U.uSun.value;
    cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.position.copy(f).addScaledVector(s, 170); cam.lookAt(f); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const tx = 2 * R / this.rt.width, q = f.clone().set(0, 0, 0).applyMatrix4(cam.matrixWorldInverse); const ox = q.x % tx, oy = q.y % tx; cam.left += ox; cam.right += ox; cam.top += oy; cam.bottom += oy; cam.updateProjectionMatrix();
    // the game's shaders read moving shadows as packed depth, so the film's actors write theirs the same way
    const sw = [], hid = []; this.guests.traverseVisible(o => { if (!o.isMesh) return; const d = o.userData.depth; sw.push([o, o.material]); if (d) o.material = o.userData.cast ||= Object.assign(d.clone(), { uniforms: d.uniforms, colorWrite: true, blending: THREE.NoBlending, fragmentShader: '#include <packing>\nvoid main(){ gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }' }); else hid.push(o); }); for (const o of this.scene.children) if (o !== this.guests && o.visible) hid.push(o); hid.forEach(o => { o.visible = false; });
    const each = this.scene.onBeforeRender, was = r.getClearColor(new THREE.Color()), wasA = r.getClearAlpha(); this.scene.onBeforeRender = () => {}; MOVE.uMoving.value.x = 0; MOVE.uMoving0.value = MOVE.uMoving1.value = null; r.setClearColor(this.white, 1); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam); r.setClearColor(was, wasA); this.scene.onBeforeRender = each; hid.forEach(o => { o.visible = true; }); sw.forEach(([o, m]) => { o.material = m; });
    MOVE.uMoving0.value = MOVE.uMoving1.value = this.rt.texture; MOVE.uMovingM0.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); MOVE.uMovingM1.value.makeScale(0, 0, 0); MOVE.uMoving.value.set(1, this.rt.width, .0015, .0015);
  }
}
