// The Harrowhorn: load once, spawn many.
import { Box3, Group, MeshPhysicalMaterial, Sphere, Vector3 } from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CLIPS, Pose, clipTime } from './motion.js';
import { enhance } from './materials.js';

const KIND = { Skin: 'skin', HeadSkin: 'skin', Lid: 'skin', Bone: 'horn', Wing: 'wing', Horn: 'horn' };
// eyelid hinge, from the sculpt's eye frame
const EF = new Vector3(0.80, 0.10, 0.60).normalize(), EU = new Vector3(0, 1, 0).cross(EF).normalize().applyAxisAngle(new Vector3(1, 0, 0), 0.20);
const AXIS_L = EU.clone(), AXIS_R = new Vector3(EU.x, -EU.y, -EU.z);

export function prepare(gltf) {
  const done = new Set();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = o.name !== 'Wings' && o.name !== 'Eyes';
    // one generous bound, so wide wing poses are never culled
    o.geometry.boundingSphere = new Sphere(new Vector3(0, 1.6, -1.0), 6);
    o.geometry.boundingBox = new Box3(new Vector3(-4.8, -2, -5), new Vector3(4.8, 6, 2.6));
    const m = o.material;
    if (m.name === 'Eye') { o.material = new MeshPhysicalMaterial({ name: 'Eye', map: m.map, roughness: 0.3, emissive: '#ffffff', emissiveMap: m.map, emissiveIntensity: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.8 }); return; }
    if (m.map) m.map.anisotropy = 8;
    if (!done.has(m)) { done.add(m); if (KIND[m.name]) enhance(m, KIND[m.name]); }
  });
  return gltf;
}

export class Harrowhorn {
  constructor(gltf, { seed = Math.random() * 100 } = {}) {
    this.object = new Group(); this.object.name = 'Harrowhorn';
    this.model = SkeletonUtils.clone(gltf.scene); this.object.add(this.model);
    this.meshes = []; this.joints = [];
    this.model.traverse(o => { if (o.isSkinnedMesh) { this.meshes.push(o); o.boundingSphere = o.geometry.boundingSphere; } });
    // every part shares one skeleton, so joints are uploaded once per dragon
    const sk = this.meshes[0].skeleton; for (const m of this.meshes) m.skeleton = sk;
    this.skeleton = sk;
    const fix = n => n.replace('.', '');
    this.byName = new Map(sk.bones.map(b => [b.name, b]));
    const names = ALL.filter(n => this.byName.has(fix(n)) || this.byName.has(n));
    this.joints = names.map(n => this.byName.get(fix(n)) || this.byName.get(n));
    this.rest = this.joints.map(b => b.position.clone());
    this.hips = names.indexOf('Hips');
    this.pose = new Pose(names); this.from = new Pose(names); this.live = new Pose(names);
    this.eyes = ['Eye.L', 'Eye.R'].map(n => this.joints[names.indexOf(n)]); this.lids = ['Lid.L', 'Lid.R'].map(n => this.joints[names.indexOf(n)]);
    this.look = { head: names.indexOf('Head'), neck: names.indexOf('Neck4') };
    this.clip = 'idle'; this.t = seed; this.fade = 1; this.fadeTime = 0.35; this.rate = 1; this.after = null;
    this.gaze = { x: 0, y: 0 }; this.gazeNow = { x: 0, y: 0 }; this.nextBlink = 1 + (seed % 3); this.blinkT = 1; this.squint = 0;
  }
  play(clip, { fade = 0.35, then = null } = {}) {
    if (!CLIPS[clip] || (clip === this.clip && CLIPS[clip].loop)) return;
    this.from.e.set(this.live.e); this.from.p.set(this.live.p); this.after = CLIPS[clip].loop ? null : (then || (CLIPS[this.clip].loop ? this.clip : 'idle'));
    this.clip = clip; this.t = 0; this.fade = 0; this.fadeTime = fade; this.rate = 1;
  }
  setMotion({ speed = 0, flying = false } = {}) {
    if (this.after && speed < 0.1 && !flying) return;
    const c = flying ? (speed > 11 ? 'glide' : 'fly') : speed < 0.08 ? 'idle' : speed < 2.2 ? 'walk' : 'run';
    this.play(c); this.rate = !flying && CLIPS[c].speed ? Math.min(2.2, Math.max(0.5, speed / CLIPS[c].speed)) : 1;
  }
  lookAt(x, y) { this.gaze.x = x; this.gaze.y = y; }   // -1..1, relative to where the head points
  blink() { this.blinkT = 0; }
  update(dt) {
    this.t += dt * this.rate;
    if (this.after && this.t >= CLIPS[this.clip].duration) this.play(this.after, { fade: 0.3 });
    this.pose.write(this.clip, clipTime(this.clip, this.t));
    this.fade = Math.min(1, this.fade + dt / this.fadeTime);
    const k = this.fade * this.fade * (3 - 2 * this.fade), L = this.live, P = this.pose, F = this.from;
    for (let i = 0; i < L.e.length; i++) L.e[i] = F.e[i] + (P.e[i] - F.e[i]) * k;
    for (let i = 0; i < 3; i++) L.p[i] = F.p[i] + (P.p[i] - F.p[i]) * k;
    for (let i = 0; i < this.joints.length; i++) this.joints[i].rotation.set(L.e[i * 3], L.e[i * 3 + 1], L.e[i * 3 + 2]);
    const h = this.joints[this.hips], r = this.rest[this.hips]; h.position.set(r.x + L.p[0], r.y + L.p[1], r.z + L.p[2]);
    // head and eyes follow the gaze, eyes first
    const g = this.gazeNow, s = 1 - Math.exp(-dt * 5); g.x += (this.gaze.x - g.x) * s; g.y += (this.gaze.y - g.y) * s;
    const hd = this.joints[this.look.head], nk = this.joints[this.look.neck];
    hd.rotation.y += g.x * 0.34; hd.rotation.x -= g.y * 0.22; nk.rotation.y += g.x * 0.22; nk.rotation.x -= g.y * 0.08;
    for (const e of this.eyes) e.rotation.set(-g.y * 0.16, this.gaze.x * 0.10 + g.x * 0.06, 0);
    // blinks
    this.nextBlink -= dt; if (this.nextBlink < 0) { this.blinkT = 0; this.nextBlink = 2.2 + 3.4 * Math.abs(Math.sin(this.t * 12.9)); }
    this.blinkT += dt; const b = this.blinkT < 0.07 ? this.blinkT / 0.07 : this.blinkT < 0.11 ? 1 : Math.max(0, 1 - (this.blinkT - 0.11) / 0.12);
    const a = 0.10 + 2.42 * b * b * (3 - 2 * b);
    this.lids[0].quaternion.setFromAxisAngle(AXIS_L, a); this.lids[1].quaternion.setFromAxisAngle(AXIS_R, a);
  }
}
export const ALL = ['Root','Hips','Spine','Chest','Neck','Neck2','Neck3','Neck4','Neck5','Head','Jaw',...[1,2,3,4,5,6,7,8,9].map(i=>'Tail'+i),
  ...['L','R'].flatMap(s=>['Eye','Lid','WingA','WingB','Hand','Fin0a','Fin0b','Fin1a','Fin1b','Fin2a','Fin2b','Fin3a','Fin3b','Scap','Fore','ForeB','ForePaw','ForeToe','Hind','HindB','HindC','HindPaw','HindToe'].map(n=>n+'.'+s))];
export { CLIPS };
