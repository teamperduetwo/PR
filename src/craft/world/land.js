// Bakes any land description into the textures that the shaders read.
import * as THREE from 'three';
import { clamp } from './noise.js';

/**
 * land = {
 *   size, center: [x, z],
 *   heightAt(x, z) -> metres,
 *   maskAt(x, z, out) fills { path, plough, wet, forest, grass, gold, rock } with 0..1
 * }
 */
export function bakeLand(land, shared, res = 1024) {
  const { size, center: [cx, cz] } = land, minX = cx - size / 2, minZ = cz - size / 2;
  const H = new Float32Array(res * res * 4), A = new Uint8Array(res * res * 4), B = new Uint8Array(res * res * 4);
  const step = size / res, m = {};
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) H[(j * res + i) * 4] = land.heightAt(minX + (i + 0.5) * step, minZ + (j + 0.5) * step);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const k = (j * res + i) * 4;
    const l = H[(j * res + Math.max(0, i - 1)) * 4], r = H[(j * res + Math.min(res - 1, i + 1)) * 4];
    const u = H[(Math.max(0, j - 1) * res + i) * 4], d = H[(Math.min(res - 1, j + 1) * res + i) * 4];
    const nx = (l - r) / (2 * step), nz = (u - d) / (2 * step), n = 1 / Math.hypot(nx, 1, nz);
    H[k + 1] = nx * n; H[k + 2] = nz * n; H[k + 3] = H[k];
    m.path = m.plough = m.wet = m.forest = m.grass = m.gold = m.rock = 0;
    land.maskAt(minX + (i + 0.5) * step, minZ + (j + 0.5) * step, m);
    A[k] = clamp(m.path) * 255; A[k + 1] = clamp(m.plough) * 255; A[k + 2] = clamp(m.wet) * 255; A[k + 3] = clamp(m.forest) * 255;
    B[k] = clamp(m.grass) * 255; B[k + 1] = clamp(m.gold) * 255; B[k + 2] = clamp(m.rock) * 255; B[k + 3] = 255;
  }
  const tex = (data, type) => {
    const t = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, type);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  shared.uLand.value = tex(H, THREE.FloatType);
  shared.uMaskA.value = tex(A, THREE.UnsignedByteType);
  shared.uMaskB.value = tex(B, THREE.UnsignedByteType);
  shared.uLandRect.value.set(minX, minZ, 1 / size, size);
  const look = (map, x, z, c) => {
    const i = Math.floor((x - minX) / step), j = Math.floor((z - minZ) / step);
    return i < 0 || j < 0 || i >= res || j >= res ? 0 : map[(j * res + i) * 4 + c];
  };
  return {
    /** Mask channel c at a place, 0..255. */
    maskA: (x, z, c) => look(A, x, z, c), maskB: (x, z, c) => look(B, x, z, c),
    res, H, A, B, minX, minZ, step,
    /** Records a tree: soft shade on the ground, and its top for water reflections. */
    addCanopy(x, z, radius, top) {
      const r = Math.ceil(radius * 1.35 / step), ci = Math.floor((x - minX) / step), cj = Math.floor((z - minZ) / step);
      for (let j = Math.max(0, cj - r); j <= Math.min(res - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(res - 1, ci + r); i++) {
        const d = Math.hypot(i - ci, j - cj) * step / radius, k = (j * res + i) * 4;
        if (d < 1.35) B[k + 3] = Math.min(B[k + 3], 255 * (0.42 + 0.58 * clamp((d - 0.15) / 1.2)));
        if (d < 1) H[k + 3] = Math.max(H[k + 3], top - d * d * (top - H[k]) * 0.6);
      }
    },
    commit() { shared.uLand.value.needsUpdate = true; shared.uMaskB.value.needsUpdate = true; },
  };
}
