import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, LatheGeometry, PlaneGeometry, SphereGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** A gentle, repeatable unevenness, about -1 to 1. */
export const wobble = (x, y, z) =>
  (Math.sin(x * 2.1 + z * 1.3 + 0.7) + Math.sin(y * 2.7 - x * 1.1 + 2.1) + Math.sin(z * 2.3 + y * 1.7 + 4.2)
    + 0.6 * Math.sin(x * 5.3 + y * 4.1) + 0.6 * Math.sin(z * 5.9 - x * 3.7)) / 4.2;

function smooth(geometry) {
  geometry.deleteAttribute('normal');
  const merged = mergeVertices(geometry, 1e-4);
  merged.computeVertexNormals();
  return merged;
}

/** A hand-cut block: soft edges and slightly wandering faces. */
export function hewn(width, height, depth, { edge = 0.03, rough = 0.012, seed = 0, taper = 0 } = {}) {
  const segments = 5;
  const box = new RoundedBoxGeometry(1, 1, 1, segments, 0.12);
  box.deleteAttribute('uv');
  const p = box.attributes.position;
  const size = [width, height, depth];
  const r = Math.min(edge, Math.min(...size) * 0.45);
  for (let i = 0; i < p.count; i += 1) {
    const at = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => {
      // Rebuild the corner with an equal radius on every side, whatever the block's proportions.
      const flat = 0.38;
      const over = Math.max(0, Math.abs(v) - flat) / 0.12;
      return Math.sign(v) * (Math.min(Math.abs(v), flat) / flat * (size[k] / 2 - r) + over * r);
    });
    p.setXYZ(i, ...at);
  }
  const cut = subdivideLong(box, 0.16);
  const q = cut.attributes.position;
  for (let i = 0; i < q.count; i += 1) {
    const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)];
    const narrow = 1 - taper * (y / height + 0.5);
    const d = rough;
    q.setXYZ(i, x * narrow + d * wobble(x * 1.5 + seed, y * 1.5, z * 1.5), y + d * wobble(z * 1.5, x * 1.5 + seed, y * 1.5), z * narrow + d * wobble(y * 1.5, z * 1.5 + seed, x * 1.5));
  }
  return smooth(cut);
}

/** Splits triangles until no edge is longer than `limit`, so that a long block can bend. */
function subdivideLong(geometry, limit) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = source.attributes.position;
  const out = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const split = (p1, p2, p3, depth) => {
    const edges = [p1.distanceTo(p2), p2.distanceTo(p3), p3.distanceTo(p1)];
    const longest = Math.max(...edges);
    if (longest <= limit || depth > 9) {
      out.push(...p1.toArray(), ...p2.toArray(), ...p3.toArray());
      return;
    }
    const k = edges.indexOf(longest);
    const [m, n, o] = k === 0 ? [p1, p2, p3] : k === 1 ? [p2, p3, p1] : [p3, p1, p2];
    const middle = m.clone().add(n).multiplyScalar(0.5);
    split(m, middle, o, depth + 1);
    split(middle, n, o, depth + 1);
  };
  for (let i = 0; i < p.count; i += 3) split(a.fromBufferAttribute(p, i).clone(), b.fromBufferAttribute(p, i + 1).clone(), c.fromBufferAttribute(p, i + 2).clone(), 0);
  const result = new BufferGeometry();
  result.setAttribute('position', new Float32BufferAttribute(out, 3));
  return result;
}

/** Ground as a height function over a circle of ground. */
export function ground(radius, height, cells = 150) {
  const plane = new PlaneGeometry(radius * 2, radius * 2, cells, cells).rotateX(-Math.PI / 2);
  const p = plane.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    // Square grid to disc, so the rim is round and evenly divided.
    const x = p.getX(i) / radius, z = p.getZ(i) / radius;
    const u = x * Math.sqrt(1 - z * z / 2) * radius, w = z * Math.sqrt(1 - x * x / 2) * radius;
    p.setXYZ(i, u, height(u, w), w);
  }
  plane.computeVertexNormals();
  return plane;
}

/** A tube with its own radius along the path. V runs from start to end; UVs are in metres. */
export function limb(points, radiusAt, { sides = 40, steps = 160, squash = 1 } = {}) {
  const curve = new CatmullRomCurve3(points.map((q) => new Vector3(...q)));
  const length = curve.getLength();
  const frames = curve.computeFrenetFrames(steps);
  const position = [], uv = [], index = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const centre = curve.getPointAt(t);
    const r = radiusAt(t);
    const across = new Vector3().crossVectors(new Vector3(0, 1, 0), frames.tangents[i]).normalize();
    const up = new Vector3().crossVectors(frames.tangents[i], across);
    for (let k = 0; k <= sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const at = centre.clone().addScaledVector(across, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * squash);
      position.push(...at.toArray());
      uv.push(k / sides, t * length);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < steps; i += 1) for (let k = 0; k < sides; k += 1) {
    const a = i * row + k;
    index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A sheet over (u, v) in 0..1, from a function that gives each point. */
export function sheet(columns, rows, at) {
  const plane = new PlaneGeometry(1, 1, columns, rows);
  const p = plane.attributes.position;
  const uv = plane.attributes.uv;
  for (let i = 0; i < p.count; i += 1) p.setXYZ(i, ...at(uv.getX(i), uv.getY(i)));
  plane.computeVertexNormals();
  return plane;
}

/** A turned form from [radius, height] pairs, smoothed. */
export function turned(profile, sides = 72) {
  const curve = new CatmullRomCurve3(profile.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  return new LatheGeometry(curve.getPoints(profile.length * 10).map((q) => new Vector2(Math.max(0, q.x), q.y)), sides);
}

export function egg(height) {
  const ball = new SphereGeometry(0.5, 72, 56);
  const p = ball.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const y = p.getY(i);
    const narrow = 0.80 - 0.26 * y;
    p.setXYZ(i, p.getX(i) * narrow * height, y * height, p.getZ(i) * narrow * height);
  }
  ball.computeVertexNormals();
  return ball;
}
