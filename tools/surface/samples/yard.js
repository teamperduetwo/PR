import { DoubleSide, Group, Mesh, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { egg, ground, hewn, limb, sheet, turned, wobble } from './shapes.js';

/** Colours for hide: any dragon is a handful of values on one shared painting. */
export const BREEDS = {
  Peat: { color: '#4b4038', belly: '#a3917a', mark: '#241f1d', pattern: 'bands', size: 0.42 },
  Tarn: { color: '#565c5b', belly: '#aaa593', mark: '#23292e', pattern: 'dapple', size: 0.34 },
  Lichen: { color: '#5f6247', belly: '#b3a686', mark: '#2f3226', pattern: 'saddle', size: 0.4 },
  Rust: { color: '#6e4030', belly: '#b59678', mark: '#2c1e1b', pattern: 'bands', size: 0.3, seed: 3 },
  Bone: { color: '#a59a86', belly: '#c9bea8', mark: '#4c443d', pattern: 'dapple', size: 0.26, seed: 5 },
};

export const hideOptions = (name) => {
  const { color, ...breed } = BREEDS[name];
  return { color, breed };
};

const RADIUS = 5.2;
const hills = (x, z) => 0.10 * wobble(x * 0.5, 0, z * 0.5) + 0.03 * wobble(x * 2, 3, z * 2);
const track = (x, z) => Math.abs(x - 1.05 - 0.45 * Math.sin(z * 0.75)) - 0.85;
const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One corner of a farmyard, using every painted surface at its real size. */
export function buildYard(library) {
  const yard = new Group();
  const m = (name, options) => library.material(name, options);
  const add = (geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], parent = yard) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Ground: each kind is its own gentle surface, and the highest one shows.
  const land = (x, z) => hills(x, z) - 0.22 * step(RADIUS - 0.45, RADIUS, Math.hypot(x, z)) ** 2;
  const dip = (x, z) => land(x, z) - 0.10 * step(0.3, -0.25, track(x, z)) - 0.10 * step(0.2, -0.3, plot(x, z));
  const plot = (x, z) => Math.max(Math.abs(x - 3.75) - 1.15, Math.abs(z - 1.1) - 2.2);
  add(ground(RADIUS, dip), m('turf', { variation: 0.5 }));
  add(ground(RADIUS - 0.01, (x, z) => land(x, z) - 0.045 + 0.05 * wobble(x * 2.2, 1, z * 2.2) - 0.25 * step(0, 0.5, track(x, z))), m('packed-path', { variation: 0.35 }));
  add(ground(4.85, (x, z) => land(x, z) - 0.03 + 0.055 * Math.cos((x) * Math.PI * 4) - 0.4 * step(-0.1, 0.3, plot(x, z))), m('ploughed-soil', { grain: 'z', relief: 0.8 }));
  add(turned([[RADIUS - 0.75, -1.6], [RADIUS - 0.45, -1.2], [RADIUS - 0.02, -0.75], [RADIUS + 0.05, -0.4], [RADIUS - 0.03, -0.12]], 120), m('rock', { moss: 0.3 }));
  add(ground(RADIUS - 0.7, () => -1.6), m('rock'), [0, 0, 0], [0, 0, 0]).receiveShadow = false;

  hut(add, m);
  props(add, m, yard);
  dragonThings(add, m);
  return yard;
}

function hut(add, m) {
  const damp = { ground: 0, reach: 0.75 };
  const post = m('timber-beam', { grain: 'y', damp });
  const beam = m('timber-beam', { grain: 'x' });
  const x0 = -3.9, x1 = -0.55, z = -1.15;
  add(hewn(3.55, 0.72, 0.56, { edge: 0.09, rough: 0.03 }), m('stone-wall', { moss: 0.26, scale: 0.72, damp }), [(x0 + x1) / 2, 0.30, z]);
  add(hewn(0.56, 0.72, 2.3, { edge: 0.09, rough: 0.03, seed: 4 }), m('stone-wall', { moss: 0.26, scale: 0.72, damp }), [x1 - 0.1, 0.30, z - 1.3]);
  add(hewn(3.2, 1.8, 0.24, { rough: 0.02 }), m('daub', { scale: 1.4, damp: { ground: 0.6, reach: 0.4 } }), [(x0 + x1) / 2, 1.50, z]);
  add(hewn(0.24, 1.8, 2.4, { rough: 0.02, seed: 2 }), m('daub', { scale: 1.4, damp: { ground: 0.6, reach: 0.4 } }), [x1 - 0.12, 1.50, z - 1.3]);
  for (const [x, zz, s] of [[x0 + 0.1, z, 1], [x1 - 0.1, z, 2], [x1 - 0.1, z - 2.4, 3], [-2.62, z + 0.03, 5], [-1.62, z + 0.03, 6]]) {
    add(hewn(0.25, 2.55, 0.27, { edge: 0.045, rough: 0.022, seed: s * 3, taper: 0.06 }), post, [x, 1.24, zz]);
  }
  add(hewn(3.85, 0.27, 0.31, { edge: 0.05, rough: 0.02, seed: 8 }), beam, [(x0 + x1) / 2, 2.45, z + 0.02]);
  add(hewn(0.29, 0.27, 3.0, { edge: 0.05, rough: 0.02, seed: 9 }), m('timber-beam', { grain: 'z' }), [x1 - 0.1, 2.45, z - 1.25]);

  // Door: upright planks, iron straps, a ring.
  add(hewn(0.86, 1.98, 0.09, { edge: 0.02, rough: 0.008 }), m('timber-planks', { grain: 'y', scale: 0.62, damp }), [-2.12, 1.02, z + 0.17]);
  for (const y of [0.42, 1.62]) {
    add(hewn(0.74, 0.075, 0.03, { edge: 0.012, rough: 0.006, seed: y }), m('iron'), [-2.17, y, z + 0.225]);
    for (const dx of [-0.28, 0, 0.27]) add(new SphereGeometry(0.022, 16, 12), m('iron'), [-2.17 + dx, y, z + 0.24]);
  }
  add(new TorusGeometry(0.062, 0.013, 12, 36), m('iron'), [-1.80, 1.02, z + 0.24], [0.25, 0, 0]);
  add(hewn(1.35, 0.20, 0.38, { edge: 0.05, rough: 0.02 }), m('timber-beam', { grain: 'x', damp }), [-2.12, 0.03, z + 0.28]);

  // Carved board above the door, mapped along its length.
  add(sheet(60, 6, (u, v) => [(u - 0.5) * 2.96, (v - 0.5) * 0.42 + 0.006 * wobble(u * 9, v, 0), 0.02 * Math.sin(Math.PI * v) ** 0.4]),
    m('carved-band', { mapping: 'uv', repeat: [7, 1] }), [-2.12, 2.20, z + 0.20]);

  // Thatch: a thick, slightly sagging roof with a rolled edge.
  const depth = 2.35, width = 4.7;
  add(sheet(110, 80, (u, v) => {
    const s = v * 1.16 - 0.16; // below 0 the straw curls under the eave
    const x = (u - 0.5) * width;
    const sag = 0.05 * wobble(x * 1.4, 0, s * 4) - 0.10 * Math.sin(Math.PI * Math.min(1, Math.max(0, s)));
    if (s < 0) { const a = (-s / 0.16) * 2.5; return [x, -0.17 + 0.17 * Math.cos(a) + sag, 0.17 * Math.sin(a) + 0.03 * wobble(x * 3, 1, 0)]; }
    return [x, s * depth * 0.80 + sag, -s * depth * 0.72 + 0.03 * wobble(x * 3, 1, 0) * (1 - s)];
  }), m('thatch', { mapping: 'uv', repeat: [width / 1.2, 2.55 / 1.2], moss: 0.20, side: DoubleSide }), [-2.15, 2.72, z + 0.62]);

  // Shingled lean-to on the right side.
  add(sheet(40, 40, (u, v) => [0.10 - v * 1.32 + 0.0, v * 0.62 + 0.02 * wobble(u * 4, v * 3, 0), (0.5 - u) * 2.5]),
    m('shingles', { mapping: 'uv', repeat: [2.5 / 1.2, 1.46 / 1.2], moss: 0.28, side: DoubleSide }), [0.72, 1.78, z - 1.35]);
  add(hewn(0.13, 1.85, 0.13, { edge: 0.03, rough: 0.012 }), post, [0.68, 0.86, z - 0.25]);
  add(hewn(0.13, 1.85, 0.13, { edge: 0.03, rough: 0.012 }), post, [0.68, 0.86, z - 2.45]);
  add(hewn(0.12, 0.12, 2.5, { edge: 0.03, rough: 0.012 }), m('timber-beam', { grain: 'z' }), [0.68, 1.74, z - 1.35]);
}

function props(add, m, yard) {
  const log = (x, y, z, r, length, turn, seed) => {
    const g = new Group();
    g.position.set(x, y, z);
    g.rotation.set(0, turn, 0);
    yard.add(g);
    const lumpy = (t) => r * (1 + 0.05 * Math.sin(t * 7 + seed) + 0.03 * Math.sin(t * 17 + seed));
    const bark = m('bark', { mapping: 'uv', repeat: [Math.max(1, Math.round(r * 6.28 / 0.75)), 1 / 0.75], moss: 0.15 });
    add(limb([[0, 0, -length / 2], [0.02, 0.01, 0], [0, 0, length / 2]], lumpy, { steps: 40 }), bark, [0, 0, 0], [0, 0, 0], g);
    for (const end of [-1, 1]) {
      add(sheet(24, 24, (u, v) => {
        const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
        return [a * Math.sqrt(1 - b * b / 2) * r * 1.11, b * Math.sqrt(1 - a * a / 2) * r * 1.11, 0];
      }), m('cut-wood', { mapping: 'uv' }), [0, 0, end * (length / 2 + 0.004)], [0, end < 0 ? Math.PI : 0, seed], g);
    }
  };
  // Wood store under the lean-to.
  let n = 0;
  for (let row = 0; row < 4; row += 1) for (let k = 0; k < 6 - (row % 2); k += 1) {
    log(-0.16 + (n % 3) * 0.02, 0.17 + row * 0.215, -3.25 + (row % 2) * 0.13 + k * 0.255, 0.122 + ((n * 7) % 5) * 0.004, 0.72, Math.PI / 2, n);
    n += 1;
  }

  // Chopping block, axe.
  add(limb([[0, -0.06, 0], [0.01, 0.25, 0], [0, 0.50, 0.01]], (t) => 0.30 + 0.09 * (1 - t) ** 3 + 0.012 * Math.sin(t * 9)), m('bark', { mapping: 'uv', repeat: [3, 1.33], moss: 0.3, damp: { ground: 0, reach: 0.3 } }), [2.05, 0, -1.65]);
  add(sheet(24, 24, (u, v) => {
    const a = (u - 0.5) * 2, b = (v - 0.5) * 2;
    return [a * Math.sqrt(1 - b * b / 2) * 0.335, 0, -b * Math.sqrt(1 - a * a / 2) * 0.335];
  }), m('cut-wood', { mapping: 'uv' }), [2.05, 0.502, -1.64]);
  const axe = new Group();
  axe.position.set(2.08, 0.50, -1.60);
  axe.rotation.set(0.15, 0.7, -0.62);
  yard.add(axe);
  add(limb([[0, 0.05, 0], [0.03, 0.35, 0], [0, 0.72, 0]], (t) => 0.018 + 0.006 * t ** 4, { sides: 16, steps: 30 }), m('timber-beam', { grain: 'y', scale: 0.4, color: '#ffe2b8' }), [0, 0, 0], [0, 0, 0], axe);
  add(sheet(20, 12, (u, v) => {
    const y = (v - 0.5) * (0.07 + 0.13 * u ** 1.6);
    return [0.02 - u * 0.21, 0.075 + y - 0.02 * u, 0.026 * (1 - u) ** 0.8];
  }), m('iron', { side: DoubleSide, scale: 0.6 }), [0, 0, 0], [0, 0, 0], axe);
  add(sheet(20, 12, (u, v) => {
    const y = (v - 0.5) * (0.07 + 0.13 * u ** 1.6);
    return [0.02 - u * 0.21, 0.075 + y - 0.02 * u, -0.026 * (1 - u) ** 0.8];
  }), m('iron', { side: DoubleSide, scale: 0.6 }), [0, 0, 0], [0, 0, 0], axe);

  // Washing line: dyed wool and linen, with a woven border.
  const poles = [[-3.35, 1.95], [0.02, 2.55]];
  for (const [x, z] of poles) add(limb([[0, -0.1, 0], [0.03, 0.9, 0.02], [-0.02, 1.95, 0]], (t) => 0.052 - 0.014 * t, { sides: 18, steps: 40 }), m('bark', { mapping: 'uv', repeat: [1, 0.7], color: '#d8c4a8' }), [x, 0, z]);
  const onLine = (s) => [poles[0][0] + (poles[1][0] - poles[0][0]) * s, 1.86 - 0.24 * Math.sin(Math.PI * s), poles[0][1] + (poles[1][1] - poles[0][1]) * s];
  add(limb(Array.from({ length: 9 }, (_, i) => onLine(i / 8)), () => 0.009, { sides: 8, steps: 60 }), m('linen', { mapping: 'uv', repeat: [0.3, 8], color: '#c2a273' }));
  const cloth = (from, to, drop, name, options, folds, seed, band) => {
    const along = Math.hypot(poles[1][0] - poles[0][0], poles[1][1] - poles[0][1]);
    const width = (to - from) * along;
    const at = (lift) => (u, v) => {
      const [x, y, z] = onLine(from + (to - from) * u);
      const hang = 1 - v;
      const fold = Math.sin(u * folds * 6.28 + seed + 0.8 * Math.sin(v * 2.4 + seed)) * 0.055 * hang ** 0.7 + 0.05 * Math.sin(u * 3 + seed) * hang;
      return [x + 0.02 * Math.sin(v * 5) * hang, y - hang * drop * (1 + 0.03 * Math.sin(u * 5 + seed)), z + fold + lift];
    };
    add(sheet(110, 60, at(0)), m(name, { mapping: 'uv', repeat: [width / 0.3, drop / 0.3], side: DoubleSide, ...options }));
    if (band) {
      const strip = at(0.007);
      for (const [lift, facing] of [[0.007, 0], [-0.007, 1]]) add(sheet(110, 8, (u, v) => { const q = strip(facing ? 1 - u : u, 0.05 + v * 0.11); q[2] += lift - 0.007; return q; }), m('woven-band', { mapping: 'uv', repeat: [width / 0.30, 1] }));
    }
  };
  cloth(0.09, 0.47, 1.06, 'wool', { color: '#7a4a44' }, 3.2, 1, true);
  cloth(0.53, 0.70, 0.80, 'linen', { color: '#d8cdb6' }, 1.6, 2);
  cloth(0.74, 0.93, 0.92, 'wool', { color: '#56646a' }, 1.7, 4, true);

  // Bench: half log with a sheepskin, a leather bag and a bronze bowl.
  const bench = new Group();
  bench.position.set(-3.1, 0, -0.35);
  bench.rotation.y = 0.12;
  yard.add(bench);
  add(hewn(1.45, 0.11, 0.40, { edge: 0.04, rough: 0.014 }), m('timber-beam', { grain: 'x', scale: 0.7 }), [0, 0.47, 0], [0, 0, 0], bench);
  for (const x of [-0.52, 0.52]) add(hewn(0.13, 0.46, 0.32, { edge: 0.03, rough: 0.014, seed: x }), m('timber-beam', { grain: 'y', scale: 0.7 }), [x, 0.21, 0], [0, 0, 0], bench);
  add(sheet(50, 80, (u, v) => {
    const s = (v - 0.5) * 1.05, edge = Math.max(0, Math.abs(s) - 0.20);
    const w = 0.32 * (1 - 0.35 * Math.sin(v * Math.PI) ** 8) * (1 - 0.5 * Math.max(0, Math.abs(v - 0.5) * 2 - 0.82) / 0.18);
    const thick = 0.045 * (1 - (Math.abs(u - 0.5) * 2) ** 4) * (1 - (Math.abs(v - 0.5) * 2) ** 8);
    const arc = Math.min(1, edge / 0.06);
    return [(u - 0.5) * 2 * w - 0.26, 0.535 + thick * (1 - arc) - Math.max(0, edge - 0.02) + 0.008 * wobble(u * 5, v * 6, 1), -Math.sign(s) * (Math.min(Math.abs(s), 0.20) + (0.03 + thick) * arc)];
  }), m('fur', { mapping: 'uv', repeat: [1.3, 2.1], side: DoubleSide }), [0, 0, 0], [0, 0, 0], bench);
  add(turned([[0, 0], [0.10, 0.005], [0.155, 0.06], [0.165, 0.13], [0.15, 0.17], [0.162, 0.185], [0.150, 0.178], [0.13, 0.10], [0.05, 0.04], [0, 0.035]]), m('bronze', { scale: 0.8, side: DoubleSide }), [0.42, 0.53, 0.0], [0, 0, 0], bench);

  // Shield against the wall.
  const shield = new Group();
  shield.position.set(-1.02, 0.50, -0.70);
  shield.rotation.set(-0.27, 0.05, 0.12);
  yard.add(shield);
  add(new CylinderGeometry(0.42, 0.42, 0.035, 80), m('timber-planks', { grain: 'y', scale: 0.42, color: '#e6c69a' }), [0, 0, 0], [Math.PI / 2, 0, 0], shield).material = m('timber-planks', { grain: 'x', scale: 0.42 });
  add(new TorusGeometry(0.42, 0.026, 14, 90), m('leather', { scale: 0.8 }), [0, 0, 0], [0, 0, 0], shield);
  add(turned([[0.125, 0], [0.12, 0.012], [0.088, 0.016], [0.082, 0.045], [0.05, 0.080], [0, 0.09]]), m('iron'), [0, 0, 0.017], [Math.PI / 2, 0, 0], shield);
  for (let k = 0; k < 8; k += 1) add(new SphereGeometry(0.014, 12, 10), m('bronze'), [Math.cos(k * 0.785) * 0.107, Math.sin(k * 0.785) * 0.107, 0.03], [0, 0, 0], shield);

  // Leather satchel on the step.
  add(turned([[0, 0], [0.13, 0.01], [0.175, 0.09], [0.15, 0.20], [0.075, 0.27], [0.06, 0.30], [0.10, 0.36], [0.09, 0.365], [0.05, 0.30]]), m('leather', { side: DoubleSide }), [-1.42, 0.06, -0.28]).scale.set(1.1, 1, 0.85);
  add(new TorusGeometry(0.066, 0.012, 10, 40), m('leather', { color: '#8a6a58' }), [-1.42, 0.355, -0.28], [Math.PI / 2, 0, 0]);

  // Boulders and a pebble patch.
  for (const [x, z, s, seed] of [[2.65, -3.35, 0.62, 1], [3.45, -2.75, 0.42, 5], [-4.35, 0.9, 0.40, 9], [1.9, -3.75, 0.36, 12], [4.55, -1.55, 0.46, 3], [3.45, -2.05, 0.50, 7], [4.5, -2.75, 0.62, 15]]) {
    const stone = new SphereGeometry(s, 64, 48);
    const p = stone.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 + 0.26 * wobble(a * 1.6 / s + seed, b * 1.6 / s, c * 1.6 / s);
      p.setXYZ(i, a * k * 1.15, b * k * 0.78, c * k);
    }
    stone.computeVertexNormals();
    add(stone, m('rock', { moss: 0.42, scale: 0.6, damp: { ground: 0, reach: 0.25 } }), [x, s * 0.42, z]);
  }
}

function dragonThings(add, m) {
  // A sleeping dragon's tail curls in from behind; only its hide is ours to show here.
  const path = [[4.35, -0.55, -2.65], [4.05, 0.30, -2.0], [3.4, 0.46, -1.15], [2.35, 0.34, -0.35], [1.15, 0.24, 0.45], [0.55, 0.19, 1.45], [1.05, 0.15, 2.45], [2.05, 0.12, 2.85], [2.75, 0.10, 2.45]];
  const girth = (t) => 0.60 * (1 - t) ** 1.15 + 0.045;
  add(limb(path, girth, { steps: 260, sides: 56, squash: 0.94 }), m('hide', { mapping: 'uv', repeat: [3, 1 / 0.8], ...hideOptions('Tarn') }));

  // A nest of eggs, one for each breed.
  add(turned([[0.0, 0.03], [0.30, 0.03], [0.44, 0.10], [0.54, 0.21], [0.64, 0.17], [0.70, 0.02], [0.70, -0.08]]), m('thatch', { grain: 'x', scale: 0.8, variation: 0.4, side: DoubleSide }), [-0.95, 0.02, 0.85]);
  Object.keys(BREEDS).forEach((name, i) => {
    const a = i * (Math.PI * 2 / 5) + 0.35;
    add(egg(0.40), m('hide', { scale: 0.42, ...hideOptions(name), breed: { ...BREEDS[name], size: BREEDS[name].size * 0.5 } }), [-0.95 + Math.cos(a) * 0.255, 0.29, 0.85 + Math.sin(a) * 0.255], [0.30 * Math.sin(a), i, -0.30 * Math.cos(a)]);
  });

  // A shed wing skin drying on a horn frame, against the sun.
  const base = [-2.75, 0.02, 3.15];
  const spar = (to, r) => add(limb([[0, 0, 0], [to[0] * 0.45 - 0.08, to[1] * 0.55, to[2] * 0.4], to], (t) => r * (1 - 0.75 * t) + 0.004, { sides: 20, steps: 50 }), m('horn', { mapping: 'uv', repeat: [1, 1.6], color: '#a08c74' }), base);
  const tips = [[-1.35, 0.95, -0.20], [-0.95, 1.55, 0.0], [-0.20, 1.72, 0.20], [0.55, 1.25, 0.32]];
  tips.forEach((tip) => spar(tip, 0.045));
  const bow = (tip, s) => {
    const q = [[0, 0, 0], [tip[0] * 0.45 - 0.08, tip[1] * 0.55, tip[2] * 0.4], tip];
    const a = (1 - s) * (1 - 2 * s), b = 4 * s * (1 - s), c = s * (2 * s - 1);
    return [0, 1, 2].map((k) => q[0][k] * a + q[1][k] * b + q[2][k] * c);
  };
  add(sheet(90, 60, (u, v) => {
    const f = u * (tips.length - 1), i = Math.min(tips.length - 2, Math.floor(f)), t = f - i;
    const s = Math.max(0.001, v * (1 - 0.16 * Math.sin(Math.PI * t)));
    const p = bow(tips[i], s), q = bow(tips[i + 1], s);
    const belly = 0.10 * Math.sin(Math.PI * t) * v;
    return [0, 1, 2].map((k) => base[k] + p[k] * (1 - t) + q[k] * t + [belly, 0, -belly * 0.6][k]);
  }), m('membrane', { mapping: 'uv', repeat: [2.2, 1.7], side: DoubleSide, color: '#80604f', relief: 1.4 }));
}
