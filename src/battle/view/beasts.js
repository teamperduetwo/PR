import { BackSide, BufferAttribute, BufferGeometry, Color, DoubleSide, MeshBasicMaterial, MeshToonMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightRamp } from './style.js';

/**
 * Stand-in dragons until the finished models arrive. Each is one clear outline cut from simple
 * tapering forms: type sets the build and hide, and the dragon's own `idea` sets its one big feature.
 * They face +Z, stand on the ground and are about three metres long at size 1.
 */
const HIDE = {
  ember: { back: '#352a26', side: '#5a4034', belly: '#8a5a3c', horn: '#1c1715', skin: '#3f2620', eye: '#ffb14a' },
  frost: { back: '#7f8a8a', side: '#a9b0ac', belly: '#d3d3c9', horn: '#4c5558', skin: '#68777a', eye: '#cfeef5' },
  storm: { back: '#2c3138', side: '#47505a', belly: '#7c8287', horn: '#15181c', skin: '#363c46', eye: '#e8e2ff' },
  stone: { back: '#4f4b43', side: '#726c5f', belly: '#979080', horn: '#33302a', skin: '#57503f', eye: '#e6c26a' },
  tide: { back: '#263530', side: '#3d534a', belly: '#7f8c76', horn: '#1a2421', skin: '#30463f', eye: '#b9e0c8' },
  meadow: { back: '#63492a', side: '#8f7040', belly: '#c2a56c', horn: '#352817', skin: '#6c4a29', eye: '#f3d27a' },
};

/**
 * len: body, girth, legs, neck and tail: lengths. up: how high the neck is carried. head: size.
 * snout: length. wing: [span, chord]. horns: [count, length, back sweep]. crest: what grows on its back.
 */
const FORMS = {
  kilnhide: { len: 1.5, girth: 0.52, legs: 0.42, neck: 0.5, up: 0.12, tail: 1, head: 1.15, snout: 0.4, horns: [2, 0.35, 0.3], crest: ['plates', 7, 0.42] },
  slagtail: { len: 1.5, girth: 0.27, legs: 0.42, neck: 0.65, up: 0.25, tail: 2.1, head: 0.9, snout: 0.5, horns: [2, 0.4, 1], crest: ['spines', 6, 0.2], tailEnd: ['lumps', 0.3] },
  charrow: { len: 1.05, girth: 0.25, legs: 0.3, neck: 0.6, up: 0.2, tail: 1.6, head: 0.85, snout: 0.55, horns: [2, 0.55, 1], wing: [2.7, 0.9], crest: ['spines', 4, 0.16], tailEnd: ['fork', 0.6] },
  bellowmaw: { len: 1.3, girth: 0.42, legs: 0.5, neck: 0.8, up: 0.45, tail: 1.1, head: 1, snout: 0.45, horns: [4, 0.3, 0.8], crest: ['spines', 7, 0.18], throat: 0.36 },
  rimeback: { len: 1.6, girth: 0.56, legs: 0.5, neck: 0.4, up: -0.02, tail: 0.8, head: 1.25, snout: 0.4, horns: [2, 0.6, -0.4], crest: ['shingles', 9, 0.55] },
  hoarfang: { len: 1.4, girth: 0.33, legs: 0.6, neck: 0.55, up: 0.2, tail: 1.2, head: 1.2, snout: 0.55, horns: [2, 0.3, 1], crest: ['ruff', 16, 0.5], fangs: 0.4 },
  shardwing: { len: 1.05, girth: 0.26, legs: 0.32, neck: 0.65, up: 0.3, tail: 1.4, head: 0.85, snout: 0.5, horns: [2, 0.35, 1], wing: [2.5, 0.7, 'blades'], crest: ['spines', 6, 0.3] },
  palejaw: { len: 1.2, girth: 0.23, legs: 0.36, neck: 0.9, up: 0.3, tail: 1.6, head: 1.15, snout: 0.75, horns: [2, 0.25, 1], wing: [2.8, 0.95, 'torn'], crest: ['spines', 5, 0.14], jaw: true },
  thrumback: { len: 1.4, girth: 0.6, legs: 0.42, neck: 0.4, up: 0.08, tail: 0.9, head: 1, snout: 0.4, horns: [2, 0.45, 0.6], crest: ['rods', 5, 0.55] },
  coppervane: { len: 1.2, girth: 0.32, legs: 0.62, neck: 0.8, up: 0.55, tail: 1.2, head: 0.95, snout: 0.5, horns: [0, 0, 0], crest: ['vane', 7, 0.85] },
  forkwing: { len: 1, girth: 0.22, legs: 0.26, neck: 0.5, up: 0.15, tail: 1.7, head: 0.85, snout: 0.6, horns: [2, 0.4, 1.1], wing: [3.2, 0.6, 'scythe'], crest: ['spines', 3, 0.12], tailEnd: ['fork', 0.8] },
  galecrest: { len: 1.15, girth: 0.3, legs: 0.34, neck: 0.85, up: 0.45, tail: 1.3, head: 1, snout: 0.5, horns: [0, 0, 0], wing: [2.9, 1.05], crest: ['spines', 5, 0.2], fan: 0.95 },
  cairnback: { len: 1.6, girth: 0.6, legs: 0.42, neck: 0.4, up: 0, tail: 0.9, head: 1.15, snout: 0.38, horns: [2, 0.25, 0.4], crest: ['slabs', 5, 0.8] },
  quernjaw: { len: 1.4, girth: 0.54, legs: 0.36, neck: 0.3, up: 0.05, tail: 0.8, head: 1.9, snout: 0.42, horns: [2, 0.28, 0.2], crest: ['plates', 6, 0.28], jaw: true },
  screehorn: { len: 1.5, girth: 0.44, legs: 0.55, neck: 0.4, up: -0.08, tail: 0.9, head: 1.15, snout: 0.45, horns: [2, 1.1, -0.9], crest: ['plates', 6, 0.35], hunch: 0.22 },
  lodeward: { len: 1.4, girth: 0.42, legs: 0.5, neck: 0.65, up: 0.35, tail: 1.1, head: 0.95, snout: 0.42, horns: [2, 0.35, 0.9], crest: ['float', 8, 0.55] },
  fenwallow: { len: 1.8, girth: 0.55, legs: 0.3, neck: 0.45, up: 0, tail: 1.5, head: 1.25, snout: 0.65, horns: [0, 0, 0], crest: ['reeds', 18, 0.75], tailEnd: ['paddle', 0.5] },
  millrace: { len: 1.5, girth: 0.28, legs: 0.34, neck: 0.6, up: 0.15, tail: 1.8, head: 0.9, snout: 0.5, horns: [2, 0.2, 1], crest: ['fin', 9, 0.35], tailEnd: ['paddle', 0.6] },
  reedlance: { len: 1.1, girth: 0.28, legs: 0.85, neck: 1.35, up: 0.95, tail: 1, head: 0.75, snout: 1.05, horns: [2, 0.3, 1.1], crest: ['fin', 5, 0.25] },
  mistmere: { len: 1.2, girth: 0.27, legs: 0.3, neck: 0.75, up: 0.3, tail: 1.9, head: 0.9, snout: 0.45, horns: [2, 0.3, 1], wing: [2.5, 1.25, 'torn'], crest: ['fin', 8, 0.5], tailEnd: ['paddle', 0.7] },
  sheafback: { len: 1.6, girth: 0.52, legs: 0.5, neck: 0.55, up: 0.12, tail: 1, head: 1.1, snout: 0.45, horns: [2, 0.4, 0.8], crest: ['wheat', 40, 0.6] },
  firstdragon: { len: 1.15, girth: 0.29, legs: 0.42, neck: 0.65, up: 0.35, tail: 1.5, head: 0.95, snout: 0.5, horns: [2, 0.5, 1], wing: [2.9, 1.15], crest: ['spines', 6, 0.2] },
  briarhorn: { len: 1.35, girth: 0.35, legs: 0.68, neck: 0.65, up: 0.35, tail: 1, head: 0.95, snout: 0.5, horns: [0, 0, 0], crest: ['spines', 7, 0.18], antlers: 0.9 },
  fallowmane: { len: 1.15, girth: 0.26, legs: 0.4, neck: 0.8, up: 0.4, tail: 1.5, head: 0.95, snout: 0.5, horns: [2, 0.3, 1], wing: [2.4, 1, 'torn'], crest: ['ruff', 22, 0.6] },
};

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};

/** Collects forms, then joins them into one geometry. `limb` is (swing phase, how much it swings). */
class Sculpt {
  constructor() {
    this.parts = [];
  }

  #push(positions, colors, limbs, index) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    geometry.setAttribute('limb', new BufferAttribute(new Float32Array(limbs), 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.parts.push(geometry);
  }

  /**
   * A tapering form along points [x, y, z, radius, height = radius], smoothed between them.
   * `paint(around, along)` gives the color; around is 1 on top and -1 underneath.
   */
  tube(points, paint, { sides = 9, steps = 4, limb = () => [0, 0] } = {}) {
    const rings = [];
    const pick = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
    for (let i = 0; i < points.length - 1; i += 1) {
      const [p0, p1, p2, p3] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)].map((p) => [...p.slice(0, 4), p[4] ?? p[3]]);
      const last = i === points.length - 2 ? 1 : 0;
      for (let s = 0; s < steps + last; s += 1) {
        const t = s / steps;
        rings.push(p1.map((v, k) => {
          const curve = 0.5 * (2 * v + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * v + 4 * p2[k] - p3[k]) * t * t + (3 * v - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
          return k > 2 ? Math.max(0.004, curve) : curve;
        }));
      }
    }
    const positions = [];
    const colors = [];
    const limbs = [];
    const index = [];
    rings.forEach((ring, r) => {
      const ahead = unit(minus(rings[Math.min(rings.length - 1, r + 1)], rings[Math.max(0, r - 1)]));
      const side = unit(cross(Math.abs(ahead[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], ahead));
      const up = cross(ahead, side);
      const along = r / (rings.length - 1);
      for (let a = 0; a < sides; a += 1) {
        const angle = (a / sides) * Math.PI * 2;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        positions.push(...add(add(ring, side, x * ring[3]), up, y * ring[4]));
        const color = paint(y, along, x);
        colors.push(color.r, color.g, color.b);
        limbs.push(...limb(along));
        if (r === rings.length - 1) continue;
        const next = (a + 1) % sides;
        const [p, q, s, t] = [r * sides + a, r * sides + next, (r + 1) * sides + a, (r + 1) * sides + next];
        index.push(p, q, s, q, t, s);
      }
    });
    this.#push(positions, colors, limbs, index);
  }

  /** A blade from `base` along `reach`: a flattened spike with hard edges. */
  blade(base, reach, across, width, thick, color, tip = color) {
    const side = unit(across);
    const flat = unit(cross(reach, side));
    const belly = add(base, reach, 0.35);
    const corners = [
      add(base, side, width * 0.6), add(base, flat, thick), add(base, side, -width * 0.6), add(base, flat, -thick),
      add(belly, side, width), add(belly, flat, thick), add(belly, side, -width), add(belly, flat, -thick), add(base, reach),
    ];
    const faces = [];
    for (let i = 0; i < 4; i += 1) {
      const n = (i + 1) % 4;
      faces.push([i, n, 4 + i], [n, 4 + n, 4 + i], [4 + i, 4 + n, 8]);
    }
    this.faces(corners, faces, (i) => (i === 8 ? tip : color));
  }

  /** Flat faces with their own corners, so that the edges stay hard. */
  faces(corners, list, paint) {
    const positions = [];
    const colors = [];
    const limbs = [];
    const index = [];
    for (const face of list) {
      for (const i of face) {
        index.push(positions.length / 3);
        positions.push(...corners[i]);
        const color = paint(i);
        colors.push(color.r, color.g, color.b);
        limbs.push(0, 0);
      }
    }
    this.#push(positions, colors, limbs, index);
  }

  join() {
    const joined = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    return joined;
  }
}

/** Builds { body, wing } for a dragon. `wing` is the left one, hinged at its own origin, or null. */
function sculptDragon(kind) {
  const form = FORMS[kind.id];
  const hide = Object.fromEntries(Object.entries(HIDE[kind.type]).map(([name, value]) => [name, new Color(value)]));
  const { len, girth: g, legs, neck, up, tail, head, snout, hunch = 0 } = form;
  const sculpt = new Sculpt();
  const skin = (around) => (around > 0.35 ? hide.back : around > -0.45 ? hide.side : hide.belly);

  const hipY = legs + g * 0.85;
  const chestY = hipY + g * 0.12 + hunch;
  const neckStart = [0, chestY + g * 0.25, len * 0.5];
  const headAt = [0, chestY + g * 0.3 + up * 1.15, len * 0.5 + neck * (1 - Math.max(0, up) * 0.35)];
  const spine = [
    [0, 0.28, -len * 0.5 - tail, 0.02],
    [0, 0.22 + legs * 0.35, -len * 0.5 - tail * 0.62, g * 0.2],
    [0, hipY * 0.86, -len * 0.5 - tail * 0.22, g * 0.5],
    [0, hipY, -len * 0.36, g * 0.86, g * 0.9],
    [0, hipY - g * 0.02, 0, g * 0.94, g],
    [0, chestY, len * 0.32, g, g * 1.08],
    [...neckStart, g * 0.7, g * 0.74],
    [0, (neckStart[1] + headAt[1]) / 2 + up * 0.12, (neckStart[2] + headAt[2]) / 2 + 0.04, g * 0.42 + 0.05, g * 0.45 + 0.05],
    [...headAt, 0.14 * head, 0.15 * head],
  ];
  sculpt.tube(spine, skin, { sides: 11 });

  // Head: a wedge with a heavy brow, a separate lower jaw and a small bright eye.
  const [, hy, hz] = headAt;
  const h = head * 0.2;
  const bony = form.jaw ? hide.belly : null;
  sculpt.tube([
    [0, hy, hz - h * 0.7, h * 0.7], [0, hy + h * 0.25, hz + h * 0.3, h * 1.02, h * 0.9],
    [0, hy + h * 0.05, hz + h + snout * 0.45, h * 0.62, h * 0.5], [0, hy - h * 0.18, hz + h + snout, h * 0.36, h * 0.3],
    [0, hy - h * 0.25, hz + h + snout * 1.08, h * 0.1],
  ], (around) => (around > 0.1 ? hide.back : bony ?? hide.side), { sides: 8, steps: 3 });
  const jawDrop = form.jaw ? 0.75 : 0.5;
  sculpt.tube([
    [0, hy - h * 0.5, hz - h * 0.1, h * 0.62, h * 0.4], [0, hy - h * jawDrop, hz + h + snout * 0.35, h * (form.jaw ? 0.68 : 0.46), h * 0.24],
    [0, hy - h * (jawDrop + 0.08), hz + h + snout * 0.92, h * 0.2, h * 0.12],
  ], () => bony ?? hide.belly, { sides: 7, steps: 2 });
  for (const s of [-1, 1]) {
    sculpt.blade([s * h * 0.8, hy + h * 0.42, hz + h * 0.9], [s * h * 0.12, h * 0.08, -h * 0.62], [0, 1, 0.2], h * 0.15, h * 0.1, hide.eye);
    sculpt.blade([s * h * 0.62, hy + h * 0.72, hz + h * 1.25], [s * h * 0.3, h * 0.22, -h * 1.5], [1, 0, 0], h * 0.26, h * 0.12, hide.back);
    if (form.fangs) sculpt.blade([s * h * 0.45, hy - h * 0.6, hz + h + snout * 0.7], [s * 0.04, form.fangs, 0.02], [0, 0, 1], 0.045, 0.035, new Color('#dcecef'));
  }

  const [hornCount, hornLength, sweep] = form.horns;
  for (let i = 0; i < hornCount; i += 1) {
    const s = i % 2 ? 1 : -1;
    const row = Math.floor(i / 2);
    const root = [s * h * (0.55 + row * 0.25), hy + h * (0.85 - row * 0.5), hz - h * 0.15];
    const size = hornLength * (1 - row * 0.3);
    sculpt.tube([
      [...root, h * 0.3], [root[0] + s * size * 0.32, root[1] + size * 0.34, root[2] - sweep * size * 0.45, h * 0.21],
      [root[0] + s * size * 0.36, root[1] + size * (sweep < 0 ? 0.5 : 0.62), root[2] - sweep * size, 0.012],
    ], () => hide.horn, { sides: 6, steps: 3 });
  }
  if (form.antlers) {
    for (const s of [-1, 1]) {
      const a = form.antlers;
      const at = [s * h * 0.6, hy + h * 0.8, hz - h * 0.2];
      sculpt.tube([[...at, 0.05], [at[0] + s * a * 0.4, at[1] + a * 0.4, at[2] - a * 0.25, 0.04], [at[0] + s * a * 0.45, at[1] + a, at[2] - a * 0.05, 0.012]], () => hide.horn, { sides: 5, steps: 3 });
      for (const [t, dx, dy, dz] of [[0.35, 0.3, 0.12, 0.3], [0.6, 0.32, 0.22, -0.2], [0.8, -0.12, 0.25, 0.28]]) {
        const base = [at[0] + s * a * 0.42 * Math.min(1, t * 1.7), at[1] + a * t, at[2] - a * 0.2];
        sculpt.blade(base, [s * dx * a, dy * a, dz * a], [0, 0, 1], 0.04, 0.03, hide.horn, hide.belly);
      }
    }
  }
  if (form.fan) {
    for (let i = -3; i <= 3; i += 1) {
      const lean = i / 3;
      sculpt.blade([lean * h * 0.7, hy + h * 0.6, hz - h * 0.3], [lean * form.fan * 0.75, form.fan * (1 - Math.abs(lean) * 0.45), -form.fan * 0.5], [1, 0, 0], 0.11, 0.02, hide.back, hide.belly);
    }
  }
  if (form.throat) {
    for (let i = 0; i < 4; i += 1) {
      const t = i / 3;
      const y = chestY + (hy - chestY) * t - form.throat * 0.75;
      const z = len * 0.5 + (hz - len * 0.5) * t + 0.1;
      sculpt.tube([[0, y + 0.1, z - 0.09, form.throat * 0.35], [0, y, z, form.throat * (0.95 - t * 0.35)], [0, y + 0.05, z + 0.09, form.throat * 0.35]], () => (i % 2 ? hide.belly : new Color('#a8512c')), { sides: 9, steps: 2 });
    }
  }

  // Legs.
  [[-1, len * 0.3, 0], [1, len * 0.3, Math.PI], [-1, -len * 0.34, Math.PI], [1, -len * 0.34, 0]].forEach(([s, z, phase], i) => {
    const front = i < 2;
    const top = front ? chestY : hipY;
    const wide = g * 0.34 + 0.05;
    const bend = front ? -0.1 : 0.14;
    const swing = { sides: 7, steps: 3, limb: (along) => [phase, along] };
    const x = s * g * 0.86;
    sculpt.tube([
      [s * g * 0.6, top - g * 0.1, z, wide * 0.9, wide * 1.2], [x + s * 0.05, top * 0.52, z + bend * 1.2, wide * 0.72],
      [x + s * 0.04, top * 0.22, z - bend * 0.7, wide * 0.44], [x + s * 0.05, 0.07, z + 0.05, wide * 0.55, 0.08], [x + s * 0.05, 0.04, z + 0.24, wide * 0.36, 0.04],
    ], (around, along) => (along > 0.86 ? hide.horn : along < 0.4 ? hide.back : hide.side), swing);
  });

  addCrest(sculpt, form, hide, spine);

  if (form.tailEnd) {
    const [what, size] = form.tailEnd;
    const end = spine[0];
    if (what === 'fork') for (const s of [-1, 1]) sculpt.blade(add(end, [0, 0, 0.15]), [s * size * 0.45, 0.03, -size], [0, 0, 1], 0.07, 0.025, hide.back);
    if (what === 'paddle') for (const s of [-1, 1]) sculpt.blade(add(end, [0, 0, 0.35]), [s * size * 0.35, 0.02, -size * 0.9], [1, 0, 0.3], size * 0.32, 0.03, hide.skin, hide.side);
    if (what === 'lumps') {
      for (let i = 0; i < 6; i += 1) {
        const at = [Math.sin(i * 2.4) * 0.1, 0.3 + Math.cos(i * 2.4) * 0.09, end[2] + i * 0.13];
        sculpt.blade(at, [Math.sin(i * 2.4) * size, Math.cos(i * 2.4) * size + 0.05, -0.12], [0, 0, 1], 0.11, 0.1, hide.horn, new Color('#a8431c'));
      }
    }
  }
  return { body: sculpt.join(), wing: form.wing ? sculptWing(form.wing, hide) : null, shoulder: [g * 0.6, chestY + g * 0.55, len * 0.2], tall: Math.max(hy, chestY) + 0.3 };
}

/** What grows on a dragon's back. Every kind is rows of blades with its own rhythm. */
function addCrest(sculpt, { crest: [what, count, size], girth: g, len }, hide, spine) {
  const along = (t) => {
    const at = t * (spine.length - 2) + 1;
    const i = Math.min(spine.length - 2, Math.floor(at));
    const f = at - i;
    const [a, b] = [spine[i], spine[i + 1]];
    const mid = a.map((v, k) => v + (b[k] - v) * f);
    return { x: 0, y: mid[1] + (mid[4] ?? mid[3]) * 0.82, z: mid[2], r: mid[3] };
  };
  const random = (i) => Math.abs(Math.sin(i * 12.9898 + count) * 43758.5453) % 1;
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    if (what === 'spines' || what === 'fin' || what === 'rods') {
      const { y, z } = along(0.12 + t * 0.72);
      const tall = size * (what === 'rods' ? 1 : 0.55 + 0.45 * Math.sin((0.15 + t * 0.8) * Math.PI));
      sculpt.blade([0, y, z], [0, tall, -tall * (what === 'fin' ? 0.9 : 0.55)], [0, 0, 1], what === 'rods' ? 0.045 : what === 'fin' ? 0.16 : 0.075, 0.035, what === 'fin' ? hide.skin : hide.horn, what === 'rods' ? hide.eye : hide.side);
    } else if (what === 'plates' || what === 'shingles') {
      const { y, z, r } = along(0.2 + t * 0.55);
      for (const s of [-1, 0, 1]) {
        const lift = what === 'shingles' ? 0.3 : 0.55;
        sculpt.blade([s * r * 0.75, y - Math.abs(s) * r * 0.42, z + 0.12], [s * size * 0.42, size * lift, -size * 0.75], [1, s * -0.6, 0], size * 0.42, 0.07, what === 'shingles' ? hide.belly : hide.horn, what === 'shingles' ? new Color('#dfe9ea') : hide.side);
      }
    } else if (what === 'slabs') {
      const { y, z } = along(0.3 + t * 0.42);
      const tall = size * (0.5 + 0.5 * Math.sin((0.1 + t * 0.8) * Math.PI));
      const w = g * 0.55;
      const lean = (random(i) - 0.5) * 0.25;
      const corners = [[-w, -0.15, -0.1], [w, -0.15, -0.1], [w, -0.15, 0.1], [-w, -0.15, 0.1], [-w * 0.7 + lean, tall, -0.09], [w * 0.75 + lean, tall * 0.86, -0.08], [w * 0.7 + lean, tall * 0.84, 0.08], [-w * 0.7 + lean, tall * 0.97, 0.09]]
        .map(([cx, cy, cz]) => [cx, y + cy, z + cz - cy * 0.25]);
      sculpt.faces(corners, [[0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0], [4, 7, 6], [4, 6, 5]], (c) => (c > 3 ? new Color('#6d7150') : hide.side));
    } else if (what === 'vane') {
      const { y, z } = along(0.45 + t * 0.4);
      const tall = size * (0.45 + 0.55 * Math.sin((0.2 + t * 0.7) * Math.PI));
      sculpt.blade([0, y, z], [0, tall, -tall * 0.35], [0, 0, 1], 0.12, 0.02, new Color('#5c7466'), new Color('#a26a3e'));
    } else if (what === 'float') {
      const { y, z, r } = along(0.3 + (i % 4) * 0.13);
      const s = i % 2 ? 1 : -1;
      sculpt.blade([s * (r + 0.2), y - (i < 4 ? 0.05 : 0.4), z], [s * 0.1, size * 0.8, -size * 0.35], [0, 0.2, 1], size * 0.36, 0.05, hide.horn, hide.side);
    } else if (what === 'reeds') {
      const { y, z } = along(0.18 + random(i) * 0.55);
      const x = (random(i + 40) - 0.5) * g * 1.1;
      sculpt.blade([x, y - Math.abs(x) * 0.4, z], [(random(i + 9) - 0.5) * 0.3, size * (0.6 + random(i + 3) * 0.5), -0.12], [0, 0, 1], 0.03, 0.015, new Color('#6b7040'), new Color('#4e3220'));
    } else {
      // Ruff and wheat: a mane around the neck; wheat runs on down the back.
      const wheat = what === 'wheat';
      const { y, z, r } = along(wheat ? 0.28 + random(i) * 0.52 : 0.6 + random(i) * 0.2);
      const angle = (random(i + 17) - 0.5) * (wheat ? 2.2 : 4.4);
      const out = [Math.sin(angle), Math.cos(angle), 0];
      const root = [out[0] * r * 0.8, y - r * 0.8 + out[1] * r * 0.8, z];
      const long = size * (0.7 + random(i + 5) * 0.5);
      const tone = wheat ? new Color('#8a6229') : hide.back;
      sculpt.blade(root, [out[0] * long * 0.7, out[1] * long * 0.7, -long * 0.75], [out[1], -out[0], 0], wheat ? 0.05 : 0.075, 0.03, tone, wheat ? new Color('#c99b45') : hide.belly);
    }
  }
}

function sculptWing([span, chord, cut], hide) {
  const sculpt = new Sculpt();
  const wrist = [span * 0.42, 0.22, chord * 0.32];
  const scythe = cut === 'scythe';
  const tips = [
    [span, 0.05, scythe ? -chord * 1.2 : -chord * 0.15], [span * 0.82, 0, -chord * (scythe ? 1.1 : 0.85)],
    [span * 0.52, -0.02, -chord], [span * 0.16, -0.02, -chord * 0.8],
  ];
  const bone = (points) => sculpt.tube(points, () => hide.horn, { sides: 5, steps: 2 });
  bone([[0, 0, 0, 0.085], [...wrist, 0.06]]);
  if (cut === 'blades') {
    // Separate long blades instead of one skin.
    for (let i = 0; i < 7; i += 1) {
      const t = i / 6;
      const from = [wrist[0] * (0.25 + t * 0.75), wrist[1] * t, wrist[2] * t];
      const reach = [span * (0.08 + t * 0.52), -0.05, -chord * (1.5 - t * 1.05)];
      sculpt.blade(from, reach, [1, 0, 0.4], 0.1, 0.02, hide.skin, new Color('#dcebec'));
    }
    return sculpt.join();
  }
  tips.forEach((tip) => bone([[...wrist, 0.05], [(wrist[0] + tip[0]) / 2, 0.16, (wrist[2] + tip[2]) / 2, 0.035], [...tip, 0.01]]));
  const corners = [wrist, [0, 0, 0.05], [0, 0, -chord * 0.55]];
  const list = [];
  const edge = [...tips, corners[2]];
  for (let i = 0; i < edge.length - 1; i += 1) {
    const [a, b] = [edge[i], edge[i + 1]];
    const deep = cut === 'torn' ? 0.42 + (i % 2) * 0.2 : 0.24;
    const middle = a.map((v, k) => (v + b[k]) / 2 + (wrist[k] - (v + b[k]) / 2) * deep);
    const n = corners.push(a, middle, b);
    list.push([0, n - 3, n - 2], [0, n - 2, n - 1]);
  }
  list.push([0, corners.length - 1, 1]);
  sculpt.faces(corners, list, (i) => (i < 2 ? hide.back : hide.skin));
  return sculpt.join();
}

const BEND = /* glsl */ `
  float swing = sin(stride + limb.x) * limb.y * gait;
  transformed.z += swing * 0.34;
  transformed.y += max(0.0, cos(stride + limb.x)) * limb.y * gait * 0.14;
  float rear = smoothstep(0.3, 3.0, -position.z);
  transformed.x += sin(sway + position.z * 1.4) * rear * 0.28;
  float fore = smoothstep(0.35, 1.5, position.z);
  transformed.x += sin(sway * 0.7) * fore * 0.06;
  transformed.z += lunge * fore * 0.4;
  transformed.y -= lunge * fore * 0.12;`;

const bendable = (material, uniforms, grow = 0) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 limb; uniform float stride, gait, sway, lunge;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${BEND}\n${grow ? `transformed += normal * ${grow.toFixed(3)};` : ''}`);
    if (grow) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float flash, iced;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.78), iced * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.93, 0.82), flash * 0.7);`);
  };
  material.customProgramCacheKey = () => `beast${grow}`;
  return material;
};

/** Shapes and materials for every kind of dragon, built the first time each is needed. */
export class Beasts {
  constructor() {
    this.shapes = new Map();
    this.wingMaterial = new MeshToonMaterial({ vertexColors: true, gradientMap: lightRamp(), side: DoubleSide });
  }

  shape(kind) {
    if (!this.shapes.has(kind.id)) this.shapes.set(kind.id, sculptDragon(kind));
    return this.shapes.get(kind.id);
  }

  /** Materials for one dragon: its hide, and the outline in its clan's color. */
  dress(outline) {
    const uniforms = {
      stride: { value: 0 }, gait: { value: 0 }, sway: { value: 0 }, lunge: { value: 0 }, flash: { value: 0 }, iced: { value: 0 },
    };
    return {
      uniforms,
      hide: bendable(new MeshToonMaterial({ vertexColors: true, gradientMap: lightRamp() }), uniforms),
      outline: bendable(new MeshBasicMaterial({ color: outline, side: BackSide }), uniforms, 0.045),
    };
  }

  dispose() {
    for (const { body, wing } of this.shapes.values()) {
      body.dispose();
      wing?.dispose();
    }
    this.wingMaterial.dispose();
  }
}

/** The Sleeper: an old dragon coiled on its mound, half taken back by the ground. */
export function sculptSleeper() {
  const sculpt = new Sculpt();
  const back = new Color('#5a5139');
  const side = new Color('#8b7544');
  const belly = new Color('#b7995a');
  const horn = new Color('#d0c4a2');
  const path = [];
  for (let i = 0; i <= 12; i += 1) {
    const t = i / 12;
    const angle = 0.4 + t * Math.PI * 2.15;
    const away = 0.55 + t * 1.65;
    const thick = 0.12 + 0.72 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * (t > 0.86 ? 0.7 : 1);
    path.push([Math.sin(angle) * away, thick * 0.62 + (1 - t) * 0.75, Math.cos(angle) * away, thick, thick * 0.92]);
  }
  sculpt.tube(path, (around, along) => (around > 0.3 ? (Math.floor(along * 46) % 2 ? back : new Color('#66603a')) : around > -0.2 ? side : belly), { sides: 13, steps: 5 });
  const at = path.at(-1);
  const ahead = unit(minus(at, path.at(-2)));
  const out = unit([ahead[2], 0, -ahead[0]]);
  const place = (forward, right, height) => add(add([at[0], height, at[2]], ahead, forward), out, right);
  sculpt.tube([
    [...place(-0.2, 0, 0.5), 0.5], [...place(0.4, 0, 0.55), 0.56, 0.5], [...place(1.1, 0, 0.42), 0.36, 0.32], [...place(1.65, 0, 0.32), 0.24, 0.2], [...place(1.78, 0, 0.3), 0.06],
  ], (around) => (around > 0 ? back : side), { sides: 10, steps: 4 });
  for (const s of [-1, 1]) {
    sculpt.tube([
      [...place(0, s * 0.38, 0.92), 0.17], [...place(-0.7, s * 0.7, 1.35), 0.13], [...place(-1.35, s * 0.6, 1.95), 0.02],
    ], () => horn, { sides: 7, steps: 4 });
    sculpt.blade(place(0.62, s * 0.5, 0.72), minus(place(0.2, s * 0.6, 0.8), place(0.62, s * 0.5, 0.72)), [0, 1, 0], 0.05, 0.05, new Color('#ffcf6a'));
  }
  for (let i = 1; i < path.length - 1; i += 1) {
    const [x, y, z, r] = path[i];
    const outward = unit([x, 0, z]);
    for (const f of [0, 0.5]) {
      const next = path[i + 1];
      const p = [x + (next[0] - x) * f, y + r * 0.78, z + (next[2] - z) * f];
      sculpt.blade(p, [outward[0] * 0.12, 0.34 + r * 0.45, outward[2] * 0.12], minus(next, path[i]), 0.17, 0.05, horn, back);
    }
  }
  return sculpt.join();
}
