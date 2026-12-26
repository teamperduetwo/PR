// The film: seven shots, one valley. Every value is a function of time, so the film can be scrubbed, skipped or replayed.
import * as THREE from 'three';
import { G, setDawn, hAt } from './core.js';
import { HALL, fjordX } from './plan.js';
import { LAMPS, uLit, LANTERNS } from './build.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export function track(keys) { // smooth path through timed points
  const n = keys.length, d = keys[0].length - 1, m = keys.map((k, i) => { const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)], dt = b[0] - a[0] || 1; return k.slice(1).map((_, j) => (b[j + 1] - a[j + 1]) / dt); });
  return t => { let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h; if (u < 0) return a.slice(1).map((v, j) => v + m[i][j] * (t - a[0])); if (u > 1) return b.slice(1).map((v, j) => v + m[i + 1][j] * (t - b[0])); const u2 = u * u, u3 = u2 * u, r = []; for (let j = 0; j < d; j++) r.push((2 * u3 - 3 * u2 + 1) * a[j + 1] + (u3 - 2 * u2 + u) * h * m[i][j] + (3 * u2 - 2 * u3) * b[j + 1] + (u3 - u2) * h * m[i + 1][j]); return r; };
}
const at = f => t => V(...f(t)), shake = (t, a) => V(Math.sin(t * 7.1) + Math.sin(t * 12.7) * .5, Math.sin(t * 8.3 + 1) + Math.sin(t * 15.1) * .4, 0).multiplyScalar(a);
const FD = V(.5218, 0, -.8531), SD = V(.8531, 0, .5218); // out of the hall door, and across it
const out = (d, s, y) => [HALL.x + FD.x * d + SD.x * s, y, HALL.z + FD.z * d + SD.z * s];

export const CUTS = [0, 8.2, 14.2, 20.6, 31.6, 41, 50, 62.2]; export const DURATION = CUTS[7];
export const TITLE = [34.2, 40.2];

export class Film {
  constructor(rig, set) { // set: { lone, flock[], ship, hall, keeper, motes, burst, smoke }
    this.rig = rig; this.set = set; this.eye = V(0, 0, 0); this.aim = V(0, 0, 0); this.duration = DURATION; const R = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }; this.R = R;
    // 1 – above the frozen north
    const lone1 = at(track([[-1, -176, 474, 1590], [1.6, -112, 465.5, 1486], [4, -50, 459, 1392], [7, 34, 457, 1262], [10, 128, 455, 1130]]));
    // 2 – beside the traveller, then down through the cloud
    const lone2 = at(track([[-1, 176, 446, 1330], [0, 160, 447, 1300], [2.8, 116, 443, 1216], [4.2, 88, 421, 1172], [6, 48, 352, 1112], [7, 20, 300, 1080]]));
    // 3 – the small ship in the ice
    const lone3 = at(track([[-1, -20, 175, 1165], [0, -34, 140, 1120], [2, -58, 66, 1034], [3.4, -70, 22, 965], [4.6, -77, 15, 902], [6.4, -66, 21, 812], [8, -30, 24, 735]]));
    // 4 – down the fjord, winter into gold
    const fz = track([[-1, 852], [0, 805], [5, 512], [9, 300], [11, 196], [13, 80]]), fy = track([[-1, 15], [0, 14], [1.6, 9], [3.4, 7], [5.4, 16], [7.4, 9], [9.2, 15], [11, 26], [13, 40]]);
    const lane = z => fjordX(z) * S(80, 220, z) + 20 * (1 - S(80, 220, z)); const lone4 = t => { const z = fz(t)[0]; return V(lane(z) + 13 * Math.sin(t * 1.02 + .4), fy(t)[0], z); };
    const cam4 = t => { const q = t - .30, z = fz(q)[0] + 4; return V(lane(z) * .97 + 5 * Math.sin(q * .9 + .2), Math.max(4.2, fy(q)[0] + 3.4), z); };
    // 5 – the valley opens
    const lone5 = at(track([[-1, 24, 30, 226], [0, 23, 33, 172], [2.2, 24, 48, 62], [4.4, 26, 66, -40], [7, 14, 74, -168], [10, -30, 66, -316]]));
    const cam5p = at(track([[0, 27, 30, 222], [2.2, 27, 46, 128], [4.6, 40, 78, 62], [7, 60, 98, 24], [9.6, 74, 106, 0]])), cam5l = at(track([[0, 24, 33, 40], [2.2, 26, 42, -110], [4.6, 20, 30, -300], [7, 6, 22, -390], [9.6, -4, 20, -420]]));
    // 6 – the wheat wakes
    const o6 = this.o6 = V(-196, 0, -262); const look6 = V(.5736, 0, -.8192), side6 = V(.8192, 0, .5736); this.nests = set.flock.map((d, i) => { const f = 13 + 6.2 * i + R(i) * 4, s = (i % 2 ? 1 : -1) * (3.5 + R(i + 40) * (5 + f * .34)); const p = o6.clone().addScaledVector(look6, f).addScaledVector(side6, s); p.y = hAt(p.x, p.z) - .35; return { p, t0: 2.3 + i * .27 + R(i + 9) * .35, a: Math.atan2(look6.x, look6.z) + (R(i + 5) - .5) * 1.5 + (i % 2 ? -.35 : .35) }; });
    const lone6 = at(track([[-1, -262, 40, -196], [0, -248, 33, -216], [1.4, -226, 23, -240], [2.6, -206, 19.5, -266], [4, -176, 25, -304], [6, -124, 44, -366], [9.5, -20, 74, -480]]));
    const cam6p = t => { const q = o6.clone().addScaledVector(look6, t * .75).addScaledVector(side6, Math.sin(t * .3) * .8); q.y = hAt(q.x, q.z) + mix(1.02, 2.1, S(2, 7.5, t)); return q; }, cam6l = t => cam6p(t).addScaledVector(look6, 20).add(V(0, mix(1.0, 9.5, S(2.6, 6.8, t)), 0));
    // 7 – over the roofs and home
    const W = [[-1, 118, 60, -360], [0, 92, 57, -384], [2.2, 28, 44, -446], [4, -42, 38, -506], [5.6, -112, 35, -520], [7, -160, 31, -468], [8.4, -176, 25, -378], [9.7, ...out(148, 2, 23.5)], [10.8, ...out(78, .5, 39)], [11.6, ...out(36, 0, 50.2)], [12.2, ...out(17, 0, 49.2)], [12.9, ...out(6, 0, 48.9)]];
    const cam7 = at(track(W)); const lead = t => cam7(Math.min(t, 10.4) + mix(.62, .5, S(0, 8, t))).add(V(0, -1.6, 0)); const lone7 = t => { const k = S(9.2, 11.6, t); const p = lead(t); if (t > 10.4) p.addScaledVector(FD, -(t - 10.4) * 40 * 1); return p.add(V(0, k * 26 * (t - 9.2) * .55, 0)).addScaledVector(SD, k * 6); };
    this.shots = [
      { cold: 1, cloud: 1, lone: lone1, amp: t => .55 + .45 * Math.sin(t * .8), cam: t => [at(track([[0, -108, 458, 1492], [8.2, -78, 466, 1452]]))(t), at(track([[0, 262, 446, 1000], [3.5, 250, 456, 1010], [8.2, 330, 450, 1000]]))(t), mix(46, 40, S(0, 8.2, t))], motes: .55 },
      { cold: 1, cloud: 1, lone: lone2, tuck: t => S(2.7, 4, t), amp: t => .85 - .8 * S(2.5, 3.6, t), cam: t => { const p = lone2(t), k = S(2.4, 4.4, t); const o = V(mix(-9.5, -3, k), mix(1.6, 6.5, k), mix(-4.5, 17, k)); return [p.clone().add(o).add(shake(t, .02 + .10 * k)), lone2(t + mix(.02, .28, k)).add(V(0, mix(.7, -1, k), 0)), mix(40, 56, k)]; }, motes: 1, speed: t => .28 * S(3, 5, t), white: t => S(4.9, 5.9, t) },
      { cold: 1, cloud: .9, lone: lone3, tuck: t => 1 - S(2.2, 3.4, t), amp: t => S(2.6, 3.8, t) * .95, ship: t => V(-74 + Math.sin(t * .2), 0, 905 - t * 1.9), cam: t => { const p = at(track([[0, -48, 30, 1004], [3, -60, 7.5, 932], [6.4, -64, 4.6, 921]]))(t); return [p, at(track([[0, -74, 5, 905], [2.4, -74, 6, 900], [4.2, -78, 13, 868], [6.4, -66, 18, 780]]))(t), mix(52, 47, S(0, 5, t))]; }, motes: 1, white: t => 1 - S(0, .9, t) },
      { cold: t => 1 - S(2.2, 7.6, t), cloud: t => 1 - S(4, 8, t), lone: lone4, tuck: t => .25 * S(1.5, 2.6, t) * (1 - S(4, 5, t)), amp: t => .35 + .75 * Math.pow(Math.sin(t * .62 + .6), 2), cam: t => [cam4(t).add(shake(t, .06)), lone4(t + .22).lerp(cam4(t + 1.1), .42).add(V(0, 1 + 5 * S(8.4, 11, t), 0)), 54, .4], motes: t => 1 - S(1, 7, t), speed: () => .22 },
      { cold: 0, cloud: 0, lone: lone5, amp: t => .25 + .6 * S(3.4, 5, t), flock5: true, cam: t => [cam5p(t), cam5l(t), mix(50, 54, S(0, 5, t))], motes: .0, speed: t => .2 * (1 - S(0, 2.4, t)) },
      { cold: 0, cloud: 0, lone: lone6, amp: t => .3 + .7 * S(3, 5, t), rise: true, cam: t => [cam6p(t), cam6l(t), mix(44, 58, S(2, 7, t))], motes: t => .55 + .45 * S(2, 4, t), warm: 1 },
      { cold: 0, cloud: 0, lone: lone7, amp: t => .45 + .5 * Math.pow(Math.sin(t * .9), 2), fleet: cam7, cam: t => { const p = cam7(t), l = cam7(t + .95).lerp(V(...out(4, 0, 49.4)), S(7.6, 9.8, t)); if (t > 11.3) l.copy(V(...out(-8, 0, 49))); return [p, l, mix(56, 50, S(8, 11, t)), .8]; }, motes: t => .5 * S(6, 8.5, t), warm: 1, dark: t => S(11.95, 12.2, t) },
    ];
    this.f = V(0, 0, 0); this.pv = V(0, 0, 0);
  }
  fly(d, path, t, o = {}) { // pose a dragon from its path: heading, climb and a coordinated bank
    const e = .16, p = path(t), a = path(t - e), b = path(t + e), v = b.clone().sub(a).multiplyScalar(.5 / e), sp = v.length() || 1, acc = b.clone().add(a).addScaledVector(p, -2).multiplyScalar(1 / (e * e)), r = V(-v.z, 0, v.x).normalize(), lat = acc.dot(r), bank = Math.max(-.85, Math.min(.85, Math.atan(lat / 18))), cl = Math.asin(Math.max(-1, Math.min(1, v.y / sp)));
    d.object.visible = true; d.object.position.copy(p); d.object.rotation.set(-cl * .85 - .05 * (o.amp ?? .8), Math.atan2(v.x, v.z), bank, 'YXZ'); const s = d.state; s.fold = o.fold || 0; s.sleep = o.sleep || 0; s.amp = o.amp ?? .8; s.tuck = o.tuck || 0; s.turn = -bank * .5; s.climb = cl; s.lookY = o.lookY ?? -bank * .5; s.lookP = -cl * .4 + (o.lookP || 0); s.phase = t * (o.rate || 4.7) / Math.sqrt(d.scale) + (o.ph || 0); d.setFar(p.distanceTo(this.rig.cam.position) > 48); d.pose(t);
  }
  update(T) {
    const { rig, set, R } = this; T = Math.min(T, DURATION - .001); let i = 0; while (T >= CUTS[i + 1]) i++; const s = this.shots[i], t = T - CUTS[i], g = (v, d = 0) => typeof v === 'function' ? v(t) : v ?? d; this.shot = i; G.uWinter.value = i < 3 ? 1 : 0;
    G.uTime.value = T + 20; setDawn(1, g(s.cold)); rig.uVol.uCloud.value = g(s.cloud); rig.uVol.uFog.value = 1; rig.uVol.uMist.value = i === 3 ? mix(1.1, .7, S(5, 10, t)) : 1; LAMPS.uLampOn.value = 0; set.hall.inn.visible = i === 6 && t > 8; uLit.value.fill(0);
    const calm = this.calm, len = CUTS[i + 1] - CUTS[i], late = i === 6 && t > 6.4, tc = calm ? (late ? 10.3 : [4, 1.2, 5.4, 2.2, 6.4, 5.6, 1.4][i]) : t; let [p, l, fov, bankK = 0] = s.cam(tc); if (calm) { bankK = 0; const q = l.clone().sub(p).normalize(); p.addScaledVector(q, (t - len / 2) * .12); } this.place(p, l, fov); if (bankK) { const c0 = s.cam(t - .25)[0], c1 = s.cam(t + .25)[0], v = c1.clone().sub(c0), a = c1.clone().add(c0).addScaledVector(p, -2).multiplyScalar(16), r = V(-v.z, 0, v.x).normalize(); rig.cam.rotateZ(-.165 * Math.tanh(a.dot(r) / 22 * bankK)); }
    if (calm) set.motes.u.uVel.value.set(0, 0, 0); else set.motes.u.uVel.value.copy(p).sub(s.cam(t - .02)[0]).multiplyScalar(50);
    this.fly(set.lone, s.lone, t, { amp: g(s.amp, .8), tuck: g(s.tuck), rate: 4.9 });
    if (this.ghost && set.hall.out.material === this.ghost) set.hall.out.material = set.village.mesh.material; set.ship.visible = !!s.ship; if (s.ship) { const q = s.ship(t); set.ship.position.copy(q); set.ship.position.y = .15 + .08 * Math.sin(T * 1.3); set.ship.rotation.set(.012 * Math.sin(T * 1.1), Math.PI, .025 * Math.sin(T * .9)); }
    set.flock.forEach((d, k) => {
      d.object.visible = false; const a = R(k + 1), b = R(k + 20), c = R(k + 33);
      if (s.flock5) this.fly(d, q => { const w = q * (.12 + .05 * a) + a * 6.28, r = 46 + 95 * b; return V(40 + Math.cos(w) * r * 1.4 - 30, 38 + 46 * c + 5 * Math.sin(q * .7 + a * 9), -285 - 70 * a + Math.sin(w) * r); }, t, { amp: .35 + .55 * Math.pow(Math.sin(t * .7 + a * 9), 2), ph: a * 9 });
      else if (s.rise) { const n = this.nests[k], u = Math.max(0, t - n.t0), dir = V(Math.sin(n.a), 0, Math.cos(n.a)); const path = q => { const w = Math.max(0, q - n.t0); return n.p.clone().add(V(0, -.05 + .9 * S(0, .5, w) + 2.1 * w * w * (1 - .13 * Math.min(w, 5)) * .86, 0)).addScaledVector(dir, 1.4 * w * w + .4 * w + .01 * q); }; const f = 1 - S(-.35, .42, t - n.t0); this.fly(d, path, t, { fold: f, sleep: S(.0, 1, 1 - S(-1.3, -.3, t - n.t0)), amp: 1.38 - .4 * S(1.5, 3.5, u), rate: 6.0, ph: 1.2 - n.t0 * 6.0 / Math.sqrt(d.scale) }); if (f > .5) { d.object.rotation.set(0, n.a, 0); } }
      else if (s.fleet) { if (k > 9) return; const off = 1.0 + .42 * (k >> 1) + .12 * a, sd = (k % 2 ? 1 : -1) * (11 + 7 * (k >> 1) + 4 * b), up = -5 + 11 * c + S(7.4, 11, t) * (18 + 16 * a); this.fly(d, q => { const m = s.fleet(Math.min(q, 9.6) + off), n = s.fleet(Math.min(q, 9.6) + off + .3).sub(m).normalize(); const ex = Math.max(0, q - 9.6); return m.add(V(-n.z * sd * (1 + .5 * S(7, 10, q)), up + Math.sin(q * .8 + a * 8) * 1.4 + ex * 13, n.x * sd * (1 + .5 * S(7, 10, q)))).addScaledVector(n, ex * 26); }, t, { amp: .4 + .55 * Math.pow(Math.sin(t * .75 + a * 7), 2), ph: a * 9 }); }
    });
    set.burst.mesh.visible = !!s.rise; if (s.rise) set.burst.u.uT.value = t;
    set.motes.u.uAmt.value = g(s.motes); set.motes.u.uKind.value = s.warm ? 1 : 0; set.motes.mesh.visible = g(s.motes) > .01; set.ice.visible = i < 4; set.keeper.visible = false;
    const F = rig.uFin; F.uFlash.value = 0; F.uSpeed.value = g(s.speed); F.uBars.value = .13; F.uFade.value = S(0, 2.2, T) * (1 - g(s.dark)); F.uExp.value = 1; F.uSat.value = 1.10 + .05 * (1 - g(s.cold)); this.white = g(s.white); F.uFlash.value = this.white * .0; rig.uVol.uFog.value += this.white * 26; if (i === 4) rig.uVol.uFog.value = .72;
    if (calm) { F.uSpeed.value = 0; F.uFade.value = S(0, .6, t) * (1 - S(len - .6, len - .05, t)) * (i === 6 ? 1 - S(5.9, 6.4, t) * (1 - S(6.4, 6.9, t)) : 1); } if (i === 4) F.uExp.value = 1 + .55 * (1 - S(0, 1.6, t));
    G.uFocus.value.copy(i >= 4 ? l : set.lone.object.position); rig.shRadius = i === 5 ? 46 : i === 6 ? 80 : i === 4 ? 230 : 30; if (i === 6 && t > 8.8) { G.uFocus.value.set(HALL.x + 10, 46, HALL.z - 16); rig.shRadius = 42; } if (i === 4) G.uFocus.value.set(-30, 8, -480);
  }
  place(p, l, fov) { const c = this.rig.cam; c.position.copy(p); c.up.set(0, 1, 0); c.lookAt(l); c.fov = fov; c.near = .3; }
  // The waiting picture: the hall door before sunrise. k is loading progress 0..1, t seconds since it opened.
  waiting(t, k, mx = 0, my = 0) { this.hallView(t, k, 0, mx, my); }
  // The door is open: walk out into the light. a runs 0..1.
  arrive(t, a, mx = 0, my = 0) { this.hallView(t, 1, a, mx, my); }
  hallView(t, k, a, mx, my) {
    const { rig, set } = this, F = rig.uFin, base = hAt(HALL.x, HALL.z) + .35; const day = mix(.10, 1, S(.02, 1, k)); G.uTime.value = 100 + t; setDawn(day, 0); G.uWinter.value = 0; F.uSat.value = 1.2; rig.uVol.uCloud.value = 0; rig.uVol.uFog.value = mix(1.5, 1, k); rig.uVol.uMist.value = 1.6;
    set.flock.forEach((d, i) => { d.object.visible = i < 5; if (i < 5) this.fly(d, q => { const w = q * .10 + i * 1.7; return V(-40 + Math.cos(w) * (110 + 22 * i), 62 + 9 * i, -420 + Math.sin(w) * (90 + 15 * i)); }, t, { amp: .3 + .4 * Math.pow(Math.sin(t * .6 + i), 2), ph: i }); }); set.ship.visible = false; set.ice.visible = false; set.burst.mesh.visible = false; set.hall.inn.visible = true;
    this.set.hall.out.material = this.ghost ||= Object.assign(set.hall.out.material.clone(), { colorWrite: false, depthWrite: false }); const E = a * a * (3 - 2 * a), z = mix(5.4, 18.0, E) + .35 * S(0, 14, t), p = V(...out(z, mix(0, 1.9, E) + mx * .28, base + mix(2.55, 2.5, E) + my * .12)), l = V(...out(z + 10, mix(.0, .6, E) + mx * mix(.5, 3.5, E), base + mix(2.72, -.2, E) + my * mix(.2, 1.6, E))); this.place(p, l, mix(50, 52, E));
    const kp = V(...out(23.6, .75, 0)); kp.y = hAt(kp.x, kp.z) - .02; set.keeper.visible = true; set.keeper.position.copy(kp); set.keeper.rotation.y = HALL.yaw + .10; const L = set.lone, q = V(...out(25.2, -2.7, 0)); q.y = hAt(q.x, q.z) + .52 * L.scale; L.object.visible = true; L.object.position.copy(q); L.object.rotation.set(.05, HALL.yaw - .75, 0, 'YXZ'); const wake = S(.72, .98, k); Object.assign(L.state, { fold: 1, amp: 0, tuck: 0, sleep: 1 - wake, lookY: wake * (.9 + .15 * Math.sin(t * .5)), lookP: .1, turn: 0, climb: 0 }); L.setFar(false); L.pose(t);
    LANTERNS.forEach((_, i) => { const on = S(i / 7 + .01, i / 7 + .075, k + .005) * (1 - .55 * S(.8, 1, k)); uLit.value[i] = on; LAMPS.uLamp.value[i].w = on * 3.4; }); LAMPS.uLampOn.value = 1 - .6 * E;
    set.motes.mesh.visible = true; set.motes.u.uAmt.value = .5 * S(.35, 1, k); set.motes.u.uKind.value = 1; set.motes.u.uVel.value.set(0, 0, 0); F.uSpeed.value = 0; F.uBars.value = 0; F.uFlash.value = 0; F.uFade.value = S(.1, 1.8, t); F.uExp.value = mix(1.75, 1, S(.1, .9, k)); G.uFocus.value.set(...out(34, 0, 44)); rig.shRadius = 44;
  }
}
export function makeBurst(scene, nests, mat) { // straw thrown up as each sleeper breaks out of the wheat
  const per = 90, n = nests.length * per, P = new Float32Array(n * 4), Q = new Float32Array(n * 4); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; nests.forEach((e, i) => { for (let k = 0; k < per; k++) { const j = (i * per + k) * 4; P.set([e.p.x, e.p.y, e.p.z, e.t0], j); Q.set([R(), R(), R(), R()], j); } });
  const g = new THREE.InstancedBufferGeometry(); g.copy(new THREE.PlaneGeometry(1, 1)); g.instanceCount = n; g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(Q, 4)); const u = { uT: { value: 0 } };
  const m = mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vs: `attribute vec4 aP,aQ; uniform float uT; varying vec2 vU; varying float vA,vK; varying vec3 vW; void main(){ vU=uv; float t=uT-aP.w-aQ.w*.55; float a=aQ.x*6.283; float dust=step(.80,aQ.z); vK=dust; float r=.6+2.4*sqrt(aQ.y); vec3 v=vec3(cos(a)*(2.+4.*aQ.y),3.+5.5*aQ.z*(1.-dust*.7),sin(a)*(2.+4.*aQ.y)); float d=max(t,0.); float e=(1.-exp(-d*1.5))/1.5; vW=aP.xyz+vec3(cos(a)*r,.5,sin(a)*r)+v*e+vec3(.9,0.,-1.3)*d*.8-vec3(0.,.55*d*d*(1.-dust*.8),0.); vA=step(0.,t)*smoothstep(0.,.12,t)*smoothstep(3.6,1.2,t); vec4 c=viewMatrix*vec4(vW,1.); float q=aQ.y*30.+t*(3.+6.*aQ.w); vec2 s=dust>.5?vec2(1.2+d*1.9):vec2(.022,.17)*(.6+aQ.w); mat2 M=mat2(cos(q),sin(q),-sin(q),cos(q)); c.xy+=M*(position.xy*s*vec2(1.,dust>.5?1.:max(.25,abs(cos(q*1.7))))); gl_Position=projectionMatrix*c; }`, fs: `varying vec2 vU; varying float vA,vK; varying vec3 vW; void main(){ if(vA<.01) discard; float sh=ridgeSun(vW); vec3 V=normalize(cameraPosition-vW); float b=pow(sat(dot(-V,uSun)*.5+.5),4.); vec3 c=vec3(.80,.58,.24)*(ambient(vec3(0.,1.,0.))+uSunCol*sh*(.25+.8*b)); float a=vA; if(vK>.5){ float r=length(vU-.5)*2.; float n=nz(vU*.4+vW.xz*.02).r; a*=smoothstep(1.,.1,r+(n-.5)*.9)*.17; } gl_FragColor=vec4(c,a); }` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; scene.add(o); return { mesh: o, u };
}
