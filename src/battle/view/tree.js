import { BufferAttribute, Color, CylinderGeometry, IcosahedronGeometry } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { INK } from './style.js';

/** Two greens, a yellow birch and the one rowan. */
export const TREE_COLORS = ['#8fae3c', '#6f9a35', '#dcc043', '#e2603c'];

/** A bent trunk under a few leafy masses, about 3 m tall. Leaves are pale so that each tree can tint them. */
export function createTree() {
  const bark = new Color(INK.timber);
  const trunk = mergeVertices(new CylinderGeometry(0.1, 0.2, 1.7, 7, 3).toNonIndexed().deleteAttribute('uv'));
  trunk.translate(0, 0.8, 0);
  const parts = [paint(trunk, () => bark)];
  const masses = [[0, 2.3, 0, 0.95], [0.75, 1.9, 0.15, 0.62], [-0.65, 1.95, 0.35, 0.68], [-0.1, 1.85, -0.75, 0.66], [0.2, 2.95, 0.1, 0.6]];
  const low = new Color('#a9b488');
  const high = new Color('#ffffff');
  const mixed = new Color();
  for (const [x, y, z, radius] of masses) {
    const leaf = mergeVertices(new IcosahedronGeometry(radius, 3).deleteAttribute('uv').deleteAttribute('normal'));
    const { position } = leaf.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const p = [position.getX(i), position.getY(i), position.getZ(i)];
      const swell = 1 + 0.09 * Math.sin(p[0] * 9 + x * 5) * Math.sin(p[1] * 8 + y) * Math.sin(p[2] * 9 + z * 7) * 1.6;
      position.setXYZ(i, p[0] * swell + x, p[1] * swell * 0.86 + y, p[2] * swell + z);
    }
    leaf.computeVertexNormals();
    parts.push(paint(leaf, (height) => mixed.lerpColors(low, high, Math.min(1, Math.max(0, (height - 1.3) / 1.7)))));
  }
  return mergeGeometries(parts);
}

function paint(geometry, tone) {
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) tone(position.getY(i)).toArray(colors, i * 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}
