// The film: seven shots. Four in the frozen fjord, three in the real starting village (gold.js). Every value is a function of time, so the film can be scrubbed, skipped or replayed.
import * as THREE from 'three';
import { G, setDawn } from './core.js';
import { fjordX } from './plan.js';
import { GoldAct, uTint } from './gold.js';
import { LAMPS, uGilt, uLit, LANTERNS } from './build.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export function track(keys) { // smooth path through timed points
  const n = keys.length, d = keys[0].length - 1, m = keys.map((k, i) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)], dt = b[0] - a[0] || 1; return k.slice(1).map((_, j) => (b[j + 1] - a[j + 1]) / dt); });
  return t => { let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h; if (u < 0) return a.slice(1).map((v, j) => v + m[i][j] * (t - a[0])); if (u > 1) return b.slice(1).map((v, j) => v + m[i + 1][j] * (t - b[0])); const u2 = u * u, u3 = u2 * u, r = []; for (let j = 0; j < d; j++) r.push((2 * u3 - 3 * u2 + 1) * a[j + 1] + (u3 - 2 * u2 + u) * h * m[i][j] + (3 * u2 - 2 * u3) * b[j + 1] + (u3 - u2) * h * m[i + 1][j]); return r; };
}
const at = f => t => V(...f(t)), shake = (t, a) => V(Math.sin(t * 7.1) + Math.sin(t * 12.7) * .5, Math.sin(t * 8.3 + 1) + Math.sin(t * 15.1) * .4, 0).multiplyScalar(a);
// The gate hall stands on Wheat Rise. Its door looks north over the village, the same view the player starts with.
export const HALL = { x: 12.5, z: 125.5, yaw: Math.PI, base: 8.72 };
const FD = V(0, 0, -1), SD = V(1, 0, 0); // out of the hall door, and across it
const out = (d, s, y) => [HALL.x + FD.x * d + SD.x * s, y, HALL.z + FD.z * d + SD.z * s];

export const CUTS = [0, 8.2, 14.2, 20.6, 31.6, 41, 50, 62.2]; export const DURATION = CUTS[7];
export const TITLE = [34.2, 40.2];

const cam6at = o => V(o.x - 40, o.y + 8, o.z - 19);
export class Film {
  constructor(rig, set) { // set: { lone, flock[], ship, hall, keeper, motes, burst, smoke }
    this.rig = rig; this.set = set; const H = set.gold.H; this.eye = V(0, 0, 0); this.aim = V(0, 0, 0); this.duration = DURATION; const R = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }; this.R = R;
    // 1 – above the frozen north
    const lone1 = at(track([[-1, -176, 474, 1590], [1.6, -112, 465.5, 1486], [4, -50, 459, 1392], [7, 34, 457, 1262], [10, 128, 455, 1130]]));
    // 2 – beside the traveller, then down through the cloud
    const lone2 = at(track([[-1, 176, 446, 1330], [0, 160, 447, 1300], [2.8, 116, 443, 1216], [4.2, 88, 421, 1172], [6, 48, 352, 1112], [7, 20, 300, 1080]]));
    // 3 – the small ship in the ice
    const lone3 = at(track([[-1, -20, 175, 1165], [0, -34, 140, 1120], [2, -58, 66, 1034], [3.4, -70, 22, 965], [4.6, -77, 15, 902], [6.4, -66, 21, 812], [8, -30, 24, 735]]));
    // 4 – down the fjord, winter into gold
    const fz = track([[-1, 852], [0, 805], [5, 512], [9, 300], [11, 196], [13, 80]]), fy = track([[-1, 15], [0, 14], [1.6, 9], [3.4, 7], [5.4, 16], [7.4, 9], [9.2, 15], [11, 26], [13, 40]]);
    const lane = z => fjordX(z) * S(80, 220, z) + 20 * (1 - S(80, 220, z)); const lone4 = t => { const z = fz(t)[0]; return V(lane(z) + 13 * Math.sin(t * 1.02 + .4), fy(t)[0], z); };
    const cam4 = t => { const q = t - .62, z = fz(q)[0] + 6; return V(lane(z) * .97 + 5 * Math.sin(q * .9 + .2), Math.max(4.2, fy(q)[0] + 3.4), z); };
    // 5 – over the rise, and there it is: the village, seen from where the player will first stand
    const lone5 = at(track([[-1, 20, 12.5, 205], [0, 19, 13.5, 180], [1.6, 17, 16, 138], [3.0, 7, 21, 98], [4.6, -12, 26, 44], [6.4, -26, 31, -18], [8.2, -12, 37, -84], [10, 22, 42, -130]]));
    const cam5p = at(track([[0, 24, 10.2, 158], [1.4, 21, 10.6, 142], [2.8, 15.5, 11.4, 126], [4.6, 10.5, 12.9, 117.5], [7, 8.7, 13.4, 114.5], [9.6, 7.6, 13.9, 112]])), cam5l = at(track([[0, 20, 13.2, 60], [1.4, 17, 12.6, 40], [2.8, 9, 9.8, 10], [4.6, 4, 9.6, 0], [7, 3, 10.4, 0], [9.6, 2.5, 10.9, 0]]));
    // 6 – the wheat wakes
    const o6 = this.o6 = V(64, 0, 113); const look6 = V(-.905, 0, -.425).normalize(), side6 = V(-look6.z, 0, look6.x); const L6 = (f, y, s) => { const p = o6.clone().addScaledVector(look6, f).addScaledVector(side6, s); return [p.x, y, p.z]; };
    // one leader crosses the open sky; four sleepers answer it, well apart and smaller
    this.nests = [[78, 24], [92, -22], [104, 44], [116, -44]].map(([f, side], i) => { const p = o6.clone().addScaledVector(look6, f).addScaledVector(side6, side); p.y = H(p.x, p.z) - .35; return { p, t0: 2.9 + i * .55, a: Math.atan2(look6.x, look6.z) + (i % 2 ? -.5 : .5) }; });
    const lone6 = at(track([[-1, ...L6(-16, 38, 12)], [0, ...L6(6, 33, 10)], [1.4, ...L6(34, 27, 6)], [2.8, ...L6(56, 25, 1)], [4.4, ...L6(74, 28, -4)], [6.5, ...L6(94, 36, -7)], [9.5, ...L6(126, 50, -2)]]));
    const cam6p = t => { const q = o6.clone().addScaledVector(look6, t * .75).addScaledVector(side6, Math.sin(t * .3) * .8); q.y = H(q.x, q.z) + mix(1.7, 2.5, S(2, 7.5, t)); return q; }, cam6l = t => cam6p(t).addScaledVector(look6, 20).add(V(0, mix(.4, 7.5, S(2.6, 6.8, t)), 0));
    // 7 – off Perch Hill, past the great rowan, and home to the hall on the rise
    const W = [[-1, -112, 40, -62], [0, -95, 37, -56], [2.0, -62, 29, -40], [4, -30, 21, -8], [5.6, -11, 16.5, 17], [7, 3, 14.2, 38], [8.6, 11, 13.6, 62], [9.8, ...out(41, 0, 12.6)], [10.8, ...out(27, 0, HALL.base + 3.3)], [11.6, ...out(17.5, 0, HALL.base + 2.8)], [12.2, ...out(11, 0, HALL.base + 2.7)], [12.9, ...out(4, 0, HALL.base + 2.6)]];
    const cam7 = at(track(W)); const lead = t => cam7(Math.min(t, 9.6) + mix(1.7, 1.2, S(0, 8, t))); const lone7 = t => { const k = S(8.2, 10.6, t), p = lead(t).add(V(0, 2.6 * (1 - S(7, 9, t)), 0)); if (t > 9.6) p.addScaledVector(FD, -(t - 9.6) * 20); return p.add(V(0, k * 11 * Math.max(0, t - 8.2), 0)).addScaledVector(SD, k * 5); };
    this.shots = [
      { cold: 1, cloud: 1, lone: lone1, amp: t => .55 + .45 * Math.sin(t * .8), cam: t => [at(track([[0, -108, 458, 1492], [8.2, -78, 466, 1452]]))(t), at(track([[0, 262, 446, 1000], [3.5, 250, 456, 1010], [8.2, 330, 450, 1000]]))(t), mix(46, 40, S(0, 8.2, t))], motes: .55 },
      { cold: 1, cloud: 1, lone: lone2, tuck: t => S(2.7, 4, t), amp: t => .85 - .8 * S(2.5, 3.6, t), cam: t => { const p = lone2(t), k = S(2.4, 4.4, t); const o = V(mix(-34, -9, k), mix(7, 15, k), mix(-15, 36, k)); return [p.clone().add(o).add(shake(t, .02 + .10 * k)), lone2(t + mix(.02, .28, k)).add(V(0, mix(.7, -1, k), 0)), mix(40, 56, k)]; }, motes: 1, speed: t => .14 * S(3, 5, t), white: t => S(4.9, 5.9, t) },
      { cold: 1, cloud: .9, lone: lone3, tuck: t => 1 - S(2.2, 3.4, t), amp: t => S(2.6, 3.8, t) * .95, ship: t => V(-74 + Math.sin(t * .2), 0, 905 - t * 1.9), cam: t => { const p = at(track([[0, -48, 30, 1004], [3, -60, 7.5, 932], [6.4, -64, 4.6, 921]]))(t); return [p, at(track([[0, -74, 5, 905], [2.4, -74, 6, 900], [4.2, -78, 13, 868], [6.4, -66, 18, 780]]))(t), mix(52, 47, S(0, 5, t))]; }, motes: 1, white: t => 1 - S(0, .9, t) },
      { cold: t => 1 - .5 * S(7.5, 11, t), cloud: t => 1 - S(6, 10, t), lone: lone4, tuck: t => .25 * S(1.5, 2.6, t) * (1 - S(4, 5, t)), amp: t => .35 + .75 * Math.pow(Math.sin(t * .62 + .6), 2), cam: t => [cam4(t).add(shake(t, .06)), lone4(t + .22).lerp(cam4(t + 1.1), .42).add(V(0, 1 + 5 * S(8.4, 11, t), 0)), 54, .4], motes: t => 1 - S(1, 7, t), speed: () => .11, veil: t => S(9.7, 10.95, t) },
      { cold: 0, cloud: 0, lone: lone5, amp: t => .25 + .6 * S(3.4, 5, t), flock5: true, cam: t => [cam5p(t), cam5l(t), mix(46, 39, S(0, 5, t))], motes: .25, warm: 1, speed: t => .08 * (1 - S(0, 2.4, t)), veil: t => 1 - S(0, 1.5, t) },
      { cold: 0, cloud: 0, lone: lone6, amp: t => .3 + .7 * S(3, 5, t), rise: true, cam: t => [cam6p(t), cam6l(t), mix(44, 58, S(2, 7, t))], motes: t => .55 + .45 * S(2, 4, t), warm: 1 },
      { cold: 0, cloud: 0, lone: lone7, amp: t => .45 + .5 * Math.pow(Math.sin(t * .9), 2), fleet: cam7, cam: t => { const p = cam7(t), l = cam7(t + 1.3).add(V(0, 1.2, 0)).lerp(V(...out(4, 0, HALL.base + 3.4)), S(6.4, 9, t)); if (t > 11.3) l.copy(V(...out(-8, 0, HALL.base + 2.6))); return [p, l, mix(56, 50, S(8, 11, t)), .8]; }, motes: t => .5 * S(6, 8.5, t), warm: 1, dark: t => S(11.35, 11.85, t) },
    ];
    this.f = V(0, 0, 0); this.pv = V(0, 0, 0);
  }
  fly(d, path, t, o = {}) { // pose a dragon from its path: heading, climb and a coordinated bank
    const e = .16, p = path(t), a = path(t - e), b = path(t + e), v = b.clone().sub(a).multiplyScalar(.5 / e), sp = v.length() || 1, acc = b.clone().add(a).addScaledVector(p, -2).multiplyScalar(1 / (e * e)), r = V(-v.z, 0, v.x).normalize(), lat = acc.dot(r), bank = Math.max(-.85, Math.min(.85, Math.atan(lat / 18))), cl = Math.asin(Math.max(-1, Math.min(1, v.y / sp)));
    d.object.visible = true; d.object.position.copy(p); d.object.rotation.set(-cl * .85 - .05 * (o.amp ?? .8), Math.atan2(v.x, v.z), bank, 'YXZ'); const s = d.state; s.fold = o.fold || 0; s.sleep = o.sleep || 0; s.amp = o.amp ?? .8; s.tuck = o.tuck || 0; s.turn = -bank * .5; s.climb = cl; s.lookY = o.lookY ?? -bank * .5; s.lookP = -cl * .4 + (o.lookP || 0); s.phase = t * (o.rate || 4.7) / Math.sqrt(d.scale) + (o.ph || 0); d.setFar(p.distanceTo(this.rig.cam.position) > 48); d.pose(t);
  }
  update(T) {
    const { rig, set, R } = this; T = Math.min(T, DURATION - .001); let i = 0; while (T >= CUTS[i + 1]) i++; const s = this.shots[i], t = T - CUTS[i], g = (v, d = 0) => typeof v === 'function' ? v(t) : v ?? d; this.shot = i; G.uWinter.value = 1; this.enter(i >= 4, i === 6);
    G.uTime.value = T + 20; setDawn(1, g(s.cold)); rig.uVol.uCloud.value = g(s.cloud); rig.uVol.uFog.value = 1; rig.uVol.uMist.value = i === 3 ? mix(1.1, .7, S(5, 10, t)) : 1; LAMPS.uLampOn.value = 0; set.hall.inn.visible = i === 6 && t > 7; set.hall.shell.visible = i === 6 && t > 11.75; uLit.value.fill(0); uGilt.value = 1;
    const calm = this.calm, len = CUTS[i + 1] - CUTS[i], late = i === 6 && t > 6.4, tc = calm ? (late ? 10.3 : [4, 1.2, 5.4, 2.2, 6.4, 5.6, 1.4][i]) : t; let [p, l, fov, bankK = 0] = s.cam(tc); if (calm) { bankK = 0; const q = l.clone().sub(p).normalize(); p.addScaledVector(q, (t - len / 2) * .12); } this.place(p, l, fov); if (bankK) { const c0 = s.cam(t - .25)[0], c1 = s.cam(t + .25)[0], v = c1.clone().sub(c0), a = c1.clone().add(c0).addScaledVector(p, -2).multiplyScalar(16), r = V(-v.z, 0, v.x).normalize(); rig.cam.rotateZ(-.165 * Math.tanh(a.dot(r) / 22 * bankK)); }
    if (calm) set.motes.u.uVel.value.set(0, 0, 0); else set.motes.u.uVel.value.copy(p).sub(s.cam(t - .02)[0]).multiplyScalar(50);
    this.fly(set.lone, s.lone, t, { amp: g(s.amp, .8), tuck: g(s.tuck), rate: 4.9 });
    this.ghosted(false); set.ship.visible = !!s.ship; if (s.ship) { const q = s.ship(t); set.ship.position.copy(q); set.ship.position.y = .15 + .08 * Math.sin(T * 1.3); set.ship.rotation.set(.012 * Math.sin(T * 1.1), Math.PI, .025 * Math.sin(T * .9)); }
    set.flock.forEach((d, k) => {
      d.object.visible = false; const a = R(k + 1), b = R(k + 20), c = R(k + 33);
      if (s.flock5) { if (k < 5) this.fly(d, q => { const w = q * (.12 + .05 * a) + a * 6.28, r = 46 + 95 * b; return V(-8 + Math.cos(w) * r * 1.2, 36 + 38 * c + 4 * Math.sin(q * .7 + a * 9), -190 - 60 * a + Math.sin(w) * r * .8); }, t, { amp: .35 + .55 * Math.pow(Math.sin(t * .7 + a * 9), 2), ph: a * 9 }); }
      else if (s.rise) { if (k >= this.nests.length) return; const n = this.nests[k], u = Math.max(0, t - n.t0), dir = V(Math.sin(n.a), 0, Math.cos(n.a)); const path = q => { const w = Math.max(0, q - n.t0); return n.p.clone().add(V(0, -.05 + .9 * S(0, .5, w) + 2.1 * w * w * (1 - .13 * Math.min(w, 5)) * .86, 0)).addScaledVector(dir, 1.4 * w * w + .4 * w + .01 * q); }; const f = 1 - S(-.35, .42, t - n.t0); this.fly(d, path, t, { fold: f, sleep: S(.0, 1, 1 - S(-1.3, -.3, t - n.t0)), amp: 1.38 - .4 * S(1.5, 3.5, u), rate: 6.0, ph: 1.2 - n.t0 * 6.0 / Math.sqrt(d.scale) }); if (f > .5) { d.object.rotation.set(0, n.a, 0); } }
      else if (s.fleet) { if (k > 2) return; // one clear leader; the others hang back, higher and wider, against the sky
        const w0 = a * 6.28, r = 100 + 50 * b; this.fly(d, q => { const w = w0 + q * (.13 + .05 * c); return V(10 + Math.cos(w) * r * 1.3, 40 + 24 * c + 3 * Math.sin(q * .7 + a * 9), 60 + 34 * a + Math.sin(w) * r); }, t, { amp: .35 + .5 * Math.pow(Math.sin(t * .75 + a * 7), 2), ph: a * 9 }); }
    });
    set.burst.mesh.visible = !!s.rise; if (s.rise) set.burst.u.uT.value = t;
    set.motes.u.uAmt.value = g(s.motes); set.motes.u.uKind.value = s.warm ? 1 : 0; set.motes.mesh.visible = g(s.motes) > .01; rig.uFin.uVeil.value = g(s.veil); uTint.value.set(1, 1, 1); if (i < 4) rig.uFin.uTint.value.set(.84, .975, 1.17); else rig.uFin.uTint.value.set(1, 1, 1); set.ice.visible = i < 4; set.keeper.visible = false;
    const F = rig.uFin; F.uFlash.value = 0; F.uSpeed.value = g(s.speed); F.uBars.value = .13; F.uFade.value = S(0, 2.2, T) * (1 - g(s.dark)); F.uExp.value = 1; F.uSat.value = 1.10; this.white = g(s.white); F.uFlash.value = this.white * .0; rig.uVol.uFog.value += this.white * 26;
    if (calm) { F.uSpeed.value = 0; F.uFade.value = S(0, .6, t) * (1 - S(len - .6, len - .05, t)) * (i === 6 ? 1 - S(5.9, 6.4, t) * (1 - S(6.4, 6.9, t)) : 1); }
    G.uFocus.value.copy(set.lone.object.position); rig.shRadius = 30; const A = set.gold; A.time = T + 20; A.focus.copy(i === 5 ? cam6at(this.o6) : i === 6 && t > 7.5 ? V(HALL.x, HALL.base, HALL.z - 10) : l); A.radius = i === 5 ? 62 : i === 6 ? 46 : 70; if (i >= 4) A.v.setParting([]);
  }
  enter(gold, hall) { // which half of the film we are in, and who has walked over to it
    const { rig, set } = this, A = set.gold; set.hall.group.visible = gold && !!hall; if (rig.act !== (gold ? A : null)) { rig.act = gold ? A : null; for (const d of [set.lone, ...set.flock]) GoldAct.visit(d.object, gold ? A.guests : rig.scene, gold); GoldAct.visit(set.motes.mesh, gold ? A.guests : rig.scene, gold); } if (gold) A.home(hall);
  }
  ghosted(on) { const o = this.set.hall.out; this.solid ||= o.material; this.ghost ||= Object.assign(this.solid.clone(), { colorWrite: false, depthWrite: false }); o.material = on ? this.ghost : this.solid; }
  place(p, l, fov) { const c = this.rig.cam; c.position.copy(p); c.up.set(0, 1, 0); c.lookAt(l); c.fov = fov; c.near = .3; }
  // The waiting picture: the hall door before sunrise. k is loading progress 0..1, t seconds since it opened.
  waiting(t, k, mx = 0, my = 0) { this.hallView(t, k, 0, mx, my); }
  // The door is open: walk out into the light. a runs 0..1.
  arrive(t, a, mx = 0, my = 0) { this.hallView(t, 1, a, mx, my); }
  hallView(t, k, a, mx, my) {
    const { rig, set } = this, F = rig.uFin, base = HALL.base, A = set.gold; this.enter(true, true); const day = Math.pow(S(.05, 1, k), 1.5); A.time = 100 + t; G.uTime.value = 100 + t; F.uSat.value = mix(.92, 1.1, day); F.uVeil.value = 0; F.uTint.value.set(mix(.10, 1, Math.pow(day, 1.25)), mix(.15, 1, day), mix(.30, 1, Math.pow(day, .8))); uTint.value.copy(F.uTint.value);
    set.flock.forEach((d, i) => { d.object.visible = i < 3; if (i < 3) this.fly(d, q => { const w = q * .10 + i * 1.7; return V(-10 + Math.cos(w) * (90 + 20 * i), 50 + 7 * i, -110 + Math.sin(w) * (60 + 12 * i)); }, t, { amp: .3 + .4 * Math.pow(Math.sin(t * .6 + i), 2), ph: i }); }); set.ship.visible = false; set.ice.visible = false; set.burst.mesh.visible = false; set.hall.inn.visible = set.hall.shell.visible = true; uGilt.value = mix(.55, 1, S(.7, 1, k));
    this.ghosted(true); const E = a * a * (3 - 2 * a), z = mix(5.4, 17.8, E) + .35 * S(0, 14, t), p = V(...out(z, mix(0, -.8, E) + mx * .28, base + mix(2.55, 2.9, E) + my * .12)), l = V(...out(z + 10, mix(.0, .4, E) + mx * mix(.5, 3.5, E), base + mix(2.62, 2.0, E) + my * mix(.2, 1.6, E))); this.place(p, l, mix(50, 46, E));
    const kp = V(...out(32, -6.6, 0)); kp.y = A.H(kp.x, kp.z) - .02; set.keeper.visible = true; set.keeper.position.copy(kp); set.keeper.rotation.y = HALL.yaw + .10; set.lone.object.visible = false; A.v.setParting([{ x: kp.x, z: kp.z, radius: 1.3 }]);
    LANTERNS.forEach((_, i) => { const on = S(i / 7 + .01, i / 7 + .075, k + .005) * (1 - .55 * S(.8, 1, k)); uLit.value[i] = on; LAMPS.uLamp.value[i].w = on * 3.4; }); LAMPS.uLampOn.value = 1 - .6 * E;
    set.motes.mesh.visible = true; set.motes.u.uAmt.value = .5 * S(.35, 1, k); set.motes.u.uKind.value = 1; set.motes.u.uVel.value.set(0, 0, 0); F.uSpeed.value = 0; F.uBars.value = 0; F.uFlash.value = 0; F.uFade.value = S(.1, 1.8, t); F.uExp.value = 1; A.focus.set(...out(24, 0, base)); A.radius = 34;
  }
}
export function makeBurst(scene, nests, mat) { // straw thrown up as each sleeper breaks out of the wheat
  const per = 90, n = nests.length * per, P = new Float32Array(n * 4), Q = new Float32Array(n * 4); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; nests.forEach((e, i) => { for (let k = 0; k < per; k++) { const j = (i * per + k) * 4; P.set([e.p.x, e.p.y, e.p.z, e.t0], j); Q.set([R(), R(), R(), R()], j); } });
  const g = new THREE.InstancedBufferGeometry(); g.copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = n; g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4)); const u = { uT: { value: 0 } };
  const m = mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vs: `attribute vec4 aP,aQ; uniform float uT; varying vec2 vU; varying float vA,vK; varying vec3 vW; void main(){ vU=uv; float t=uT-aP.w-aQ.w*.55; float a=aQ.x*6.283; float dust=step(.80,aQ.z); vK=dust; float r=.6+2.4*sqrt(aQ.y); vec3 v=vec3(cos(a)*(2.+4.*aQ.y),3.+5.5*aQ.z*(1.-dust*.7),sin(a)*(2.+4.*aQ.y)); float d=max(t,0.); float e=(1.-exp(-d*1.5))/1.5; vW=aP.xyz+vec3(cos(a)*r,.5,sin(a)*r)+v*e+vec3(.9,0.,-1.3)*d*.8-vec3(0.,.55*d*d*(1.-dust*.8),0.); vA=step(0.,t)*smoothstep(0.,.12,t)*smoothstep(3.6,1.2,t); vec4 c=viewMatrix*vec4(vW,1.); float q=aQ.y*30.+t*(3.+6.*aQ.w); vec2 s=dust>.5?vec2(1.2+d*1.9):vec2(.022,.17)*(.6+aQ.w); mat2 M=mat2(cos(q),sin(q),-sin(q),cos(q)); c.xy+=M*(position.xy*s*vec2(1.,dust>.5?1.:max(.25,abs(cos(q*1.7))))); gl_Position=projectionMatrix*c; }`, fs: `varying vec2 vU; varying float vA,vK; varying vec3 vW; void main(){ if(vA<.01) discard; float sh=ridgeSun(vW); vec3 V=normalize(cameraPosition-vW); float b=pow(sat(dot(-V,uSun)*.5+.5),4.); vec3 c=vec3(.80,.58,.24)*(ambient(vec3(0.,1.,0.))+uSunCol*sh*(.25+.8*b)); float a=vA; if(vK>.5){ float r=length(vU-.5)*2.; float n=nz(vU*.4+vW.xz*.02).r; a*=smoothstep(1.,.1,r+(n-.5)*.9)*.17; } gl_FragColor=vec4(c,a); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; scene.add(o); return { mesh: o, u };
}
