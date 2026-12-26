// Endless ground cover: tiles of GPU-placed plants that follow the camera.
import * as THREE from 'three';
import { rng } from './noise.js';

/** Fraction of plants kept at a distance; the shader widens the ones that stay. */
export const KEEP_GLSL = /* glsl */`
uniform vec4 uKeep; // full distance, falloff power, inner radius, outer radius
float keepAt(float d){ return pow(min(1.0, uKeep.x / max(d, 0.01)), uKeep.y); }`;

export class TileScatter {
  constructor({ geometry, material, perTile, tile, inner = 0, outer, full = 12, power = 1.3, seed = 1, heightAt, name, grows = () => true }) {
    Object.assign(this, { tile, inner, outer, full, power, perTile, heightAt, grows });
    this.object = new THREE.Group(); this.object.name = name;
    const r = rng(seed), a = new Float32Array(perTile * 4);
    // Stratified positions, shuffled so that any leading share is still evenly spread.
    const side = Math.ceil(Math.sqrt(perTile)), cells = Array.from({ length: side * side }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    for (let i = 0; i < perTile; i++) {
      a[i * 4] = ((cells[i] % side) + r()) / side; a[i * 4 + 1] = (Math.floor(cells[i] / side) + r()) / side;
      a[i * 4 + 2] = (i + 0.5) / perTile; a[i * 4 + 3] = r();
    }
    const inst = new THREE.InstancedBufferAttribute(a, 4);
    this.tiles = []; this.pool = [];
    const reach = Math.ceil(outer / tile);
    this.reach = reach;
    for (let z = -reach; z <= reach; z++) for (let x = -reach; x <= reach; x++) {
      const near = Math.hypot(Math.max(0, Math.abs(x) - 1), Math.max(0, Math.abs(z) - 1)) * tile;
      const farthest = Math.hypot(Math.abs(x) + 1, Math.abs(z) + 1) * tile;
      if (near > outer || farthest < inner) continue;
      const g = new THREE.InstancedBufferGeometry();
      g.index = geometry.index;
      for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
      g.setAttribute('aInst', inst);
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false;
      m.userData = { ox: x, oz: z, sphere: new THREE.Sphere(new THREE.Vector3(), tile * 0.75 + 3) };
      this.tiles.push(m); this.object.add(m);
    }
    this.cell = null;
  }
  cull(camera, frustum) {
    const t = this.tile, cx = Math.floor(camera.position.x / t), cz = Math.floor(camera.position.z / t);
    const moved = !this.cell || this.cell[0] !== cx || this.cell[1] !== cz;
    if (moved) this.cell = [cx, cz];
    for (const m of this.tiles) {
      const u = m.userData, x = (cx + u.ox) * t, z = (cz + u.oz) * t;
      if (moved) {
        m.matrix.makeScale(t, 1, t).setPosition(x, 0, z); m.matrixWorldNeedsUpdate = true;
        u.sphere.center.set(x + t / 2, this.heightAt(x + t / 2, z + t / 2), z + t / 2);
        // A tile where nothing can grow is never drawn.
        u.empty = true;
        for (let j = 0; j <= 4 && u.empty; j++) for (let i = 0; i <= 4; i++) if (this.grows(x + i * t / 4, z + j * t / 4)) { u.empty = false; break; }
      }
      if (u.empty) { m.visible = false; continue; }
      const dx = Math.max(x - camera.position.x, 0, camera.position.x - x - t), dz = Math.max(z - camera.position.z, 0, camera.position.z - z - t);
      const d = Math.hypot(dx, dz, 0);
      m.visible = d < this.outer && frustum.intersectsSphere(u.sphere);
      if (m.visible) m.geometry.instanceCount = Math.max(1, Math.ceil(this.perTile * Math.pow(Math.min(1, this.full / Math.max(d, 0.01)), this.power)));
    }
  }
  get keep() { return new THREE.Vector4(this.full, this.power, this.inner, this.outer); }
}

/** GLSL: resolves the plant's world spot, mirrored per tile so the pattern never lines up. */
export const PLACE = /* glsl */`
  vec2 org = modelMatrix[3].xz; float tileSize = modelMatrix[0][0];
  vec2 cell = floor(org / tileSize + 0.5);
  float th = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 lp = aInst.xy; if (th > 0.5) lp.x = 1.0 - lp.x; if (fract(th * 7.0) > 0.5) lp.y = 1.0 - lp.y; if (fract(th * 13.0) > 0.5) lp = lp.yx;
  vec2 gp = org + lp * tileSize;
  float rnd = aInst.w, rnk = aInst.z;
  float dist = distance(cameraPosition.xz, gp);
  float keep = keepAt(dist);
  vec2 luv = landUv(gp);
  vec4 L = textureLod(uLand, luv, 0.0), mA = textureLod(uMaskA, luv, 0.0), mB = textureLod(uMaskB, luv, 0.0);
  vec3 gN = vec3(L.g, sqrt(max(0.0, 1.0 - L.g * L.g - L.b * L.b)), L.b);
  float alive = smoothstep(rnk - 0.0, rnk * 0.85 - 0.001, 0.0) + smoothstep(rnk * 0.85, rnk + 0.0001, keep);
  alive = min(1.0, alive) * step(uKeep.z, dist + (fract(rnd * 17.0) - 0.5) * 8.0) * step(dist + (fract(rnd * 17.0) - 0.5) * 8.0, uKeep.w);
  if (luv.x < 0.002 || luv.y < 0.002 || luv.x > 0.998 || luv.y > 0.998) alive = 0.0;
`;
