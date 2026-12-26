import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, InstancedMesh, LinearFilter, Matrix4, Mesh,
  PlaneGeometry, Quaternion, Vector2, Vector3, Vector4,
} from 'three';
import { CELL, GROUND } from '../rules/land.js';
import { INK, NOISE, matte } from './style.js';

const WATER_LEVEL = -0.4;
const TUFTS = 8; // for each cell
const ink = (name) => ({ value: new Color(INK[name]) });

/**
 * The land under a fight, drawn from the rules' cells. Cell values go into two small textures that
 * are blended and then cut with a soft edge in the shader, so square cells become clean, rounded shapes.
 *
 * cellsA: fire, ice, water, wheat. cellsB: furrow, scorch, mist, trodden.
 */
export class Ground {
  constructor(land, env) {
    this.land = land;
    const count = land.ground.length;
    this.shown = Array.from({ length: 8 }, () => new Float32Array(count));
    this.scorch = new Uint8Array(count);
    this.trodden = new Uint8Array(count);
    this.textures = [0, 1].map(() => {
      const texture = new DataTexture(new Uint8Array(count * 4), land.size, land.size);
      texture.minFilter = texture.magFilter = LinearFilter;
      return texture;
    });
    this.uniforms = {
      cellsA: { value: this.textures[0] }, cellsB: { value: this.textures[1] },
      halfSpan: { value: land.half }, span: { value: land.size * CELL },
      open: { value: land.radius }, time: env.time, wind: { value: new Vector2(1, 0) },
      zone: { value: new Vector4() }, holder: ink('bone'), holding: { value: 0 },
      soil: ink('soil'), turf: ink('turf'), turfDark: ink('turfDark'), bareRock: ink('bare'), ash: ink('ash'), furrow: ink('furrow'),
      water: ink('water'), ripple: ink('ripple'), ice: ink('ice'), iceDark: ink('iceDark'),
      frost: ink('frost'), frostDark: ink('frostDark'), gold: ink('gold'), hot: { value: new Color(INK.fire[1]) },
      wheat: ink('wheat'), wheatDark: ink('wheatDark'),
    };
    this.mesh = this.#createGround();
    this.plants = this.#createPlants();
    this.sync(null, 1);
  }

  heightAt(x, z) {
    return Math.max(WATER_LEVEL, this.land.heightAt(x, z));
  }

  /** The drawn land, which past the valley's edge climbs away in soft hills. */
  surfaceAt(x, z) {
    const out = Math.max(0, Math.hypot(x, z) - this.land.radius - 2);
    const angle = Math.atan2(x, z);
    const uneven = 0.75 + 0.35 * Math.sin(angle * 5 + 1) + 0.2 * Math.sin(angle * 11);
    return this.heightAt(x, z) + Math.min(26, out ** 1.35 * 0.2) * uneven;
  }

  #createGround() {
    const span = this.land.radius * 2 + 130;
    const geometry = new PlaneGeometry(span, span, 200, 200).rotateX(-Math.PI / 2);
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      position.setY(i, this.surfaceAt(x, z));
    }
    geometry.computeVertexNormals();

    const material = matte();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', GROUND_FUNCTIONS)
        .replace('#include <color_fragment>', GROUND_COLOR)
        .replace('#include <emissivemap_fragment>', /* glsl */ `
          float heat = cut(0.3, A.r + (n3 - 0.5) * 0.35);
          totalEmissiveRadiance += hot * heat * (0.35 + 0.5 * cut(0.55, noise21(p * 2.5 - time)));`);
    };
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Wheat and rough grass share one mesh. What a tuft is, and whether it is burnt, comes from its cell. */
  #createPlants() {
    const { land } = this;
    const spots = [];
    let seed = 7;
    const chance = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let cell = 0; cell < land.ground.length; cell += 1) {
      const { x, z } = land.centre(cell);
      if (land.ground[cell] === GROUND.water || Math.hypot(x, z) > land.radius + 5) continue;
      const many = land.ground[cell] === GROUND.bare ? 1 : TUFTS;
      for (let i = 0; i < many; i += 1) spots.push([x + (chance() - 0.5) * CELL, z + (chance() - 0.5) * CELL, chance()]);
    }
    const material = matte({ side: DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', PLANT_FUNCTIONS)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', PLANT_SHAPE);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
          varying float vTall, vUp, vBurnt, vCold, vTone;
          uniform vec3 wheat, wheatDark, turf, turfDark, ash, frost, frostDark;`)
        // Both sides of a blade take the light of the ground they grow from.
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <color_fragment>', /* glsl */ `
          vec3 stalk = mix(wheatDark, wheat, smoothstep(0.1, 0.75, vUp)) * (0.94 + 0.12 * vTone);
          vec3 leaf = mix(turfDark, turf * 1.12, smoothstep(0.0, 0.8, vUp)) * (0.94 + 0.12 * vTone);
          vec3 tone = mix(leaf, stalk, step(0.5, vTall));
          tone = mix(tone, mix(frostDark, frost, step(0.4, vUp)), vCold);
          diffuseColor.rgb = mix(tone, ash, step(0.35, vBurnt));`);
    };
    const mesh = new InstancedMesh(createTuft(), material, spots.length);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    spots.forEach(([x, z, r], i) => {
      const scale = 0.85 + r * 0.4;
      matrix.compose(
        new Vector3(x, this.heightAt(x, z) - 0.03, z), turn.setFromAxisAngle(up, r * 40), new Vector3(scale, scale, scale),
      );
      mesh.setMatrixAt(i, matrix);
    });
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Eases the picture toward the fight's cells. With no fight it shows the resting land. */
  sync(fight, dt) {
    const { land, shown, scorch, trodden } = this;
    const ease = 1 - Math.exp(-dt * 7);
    const [a, b] = this.textures.map((texture) => texture.image.data);
    trodden.fill(0);
    if (fight) {
      for (const d of fight.dragons) {
        if (!d.down && !d.kind.fly) land.around(d.x, d.z, 1.2, (cell) => { trodden[cell] = 1; });
      }
    }
    const show = (row, i, goal) => {
      const values = shown[row];
      values[i] += (goal - values[i]) * ease;
      (row < 4 ? a : b)[i * 4 + (row % 4)] = values[i] * 255;
    };
    for (let i = 0; i < land.ground.length; i += 1) {
      const burning = fight?.burn[i] > 0;
      if (burning) scorch[i] = 1;
      else if (land.wheat[i] > 0.5) scorch[i] = 0;
      const pool = land.ground[i] === GROUND.water || fight?.water[i] > 0;
      show(0, i, burning ? 1 : 0);
      show(1, i, fight?.ice[i] > 0 ? 1 : 0);
      show(2, i, pool ? 1 : fight?.wet[i] > 0 ? 0.48 : 0);
      show(3, i, land.wheat[i] > 0.3 ? 0.5 + land.wheat[i] / 2 : 0);
      show(4, i, fight?.bare[i] ? 1 : 0);
      show(5, i, scorch[i]);
      show(6, i, fight?.mist[i] > 0 ? 1 : 0);
      show(7, i, trodden[i]);
    }
    for (const texture of this.textures) texture.needsUpdate = true;
  }

  /** The line of frost, eased. */
  setOpen(open, dt) {
    const { value } = this.uniforms.open;
    this.uniforms.open.value += (open - value) * (1 - Math.exp(-dt * 2.5));
  }

  dispose() {
    for (const mesh of [this.mesh, this.plants]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.plants.dispose();
    this.textures.forEach((texture) => texture.dispose());
  }
}

/** Six bent blades, one metre tall. The ears of wheat fold into the blade's tip where a tuft is grass. */
function createTuft() {
  const points = [];
  const folded = [];
  const blade = (angle, lean, tall) => {
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const at = (up, side) => [
      x * (lean * up * up + 0.14) - z * side, up * tall, z * (lean * up * up + 0.14) + x * side,
    ];
    const stem = [at(0, -0.045), at(0, 0.045), at(0.55, 0.034), at(0.55, -0.034)];
    const tip = at(1, 0);
    const ear = [at(0.58, 0), at(0.76, 0.075), tip, at(0.76, -0.075)];
    const faces = [stem[0], stem[1], stem[2], stem[0], stem[2], stem[3], stem[3], stem[2], tip];
    for (const p of faces) {
      points.push(...p);
      folded.push(...p);
    }
    for (const p of [ear[0], ear[1], ear[2], ear[0], ear[2], ear[3]]) {
      points.push(...p);
      folded.push(...tip);
    }
  };
  for (let i = 0; i < 6; i += 1) blade(i * 1.05 + 0.3, 0.2 + (i % 3) * 0.1, 0.8 + (i % 2) * 0.2);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute('folded', new BufferAttribute(new Float32Array(folded), 3));
  return geometry;
}

const GROUND_FUNCTIONS = /* glsl */ `#include <common>
  varying vec3 vSpot;
  uniform sampler2D cellsA, cellsB;
  uniform float halfSpan, span, open, time, holding;
  uniform vec4 zone;
  uniform vec3 holder, soil, turf, turfDark, bareRock, ash, furrow, water, ripple, ice, iceDark, frost, frostDark, gold, hot, wheatDark;
  ${NOISE}
  float cut(float edge, float v) { float w = fwidth(v) + 0.035; return smoothstep(edge - w, edge + w, v); }
  float stroke(float d, float width) { float w = fwidth(d) + 1e-4; return 1.0 - smoothstep(width, width + w * 1.5, abs(d)); }
  // How far a point is from the edge of its shard, for cracks in ice.
  float shards(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    float a = 8.0, b = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      float d = length(g + vec2(hash21(i + g), hash21(i + g + 7.7)) - f);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    return b - a;
  }`;

const GROUND_COLOR = /* glsl */ `
  vec2 p = vSpot.xz;
  float away = length(p);
  float n1 = noise21(p * 0.35), n2 = noise21(p * 1.4), n3 = noise21(p * 4.0);
  vec2 warp = vec2(noise21(p * 0.55 + 3.0), noise21(p * 0.55 + 9.0)) - 0.5;
  vec2 at = (p + warp * 1.1 + halfSpan) / span;
  float inside = step(away, halfSpan - 2.0);
  vec4 A = texture2D(cellsA, at) * inside, B = texture2D(cellsB, at) * inside;

  vec3 land = mix(turfDark, turf, smoothstep(0.3, 0.7, n1 * 0.7 + n2 * 0.3));
  land = mix(land, soil, smoothstep(0.62, 0.72, noise21(p * 0.22 + 20.0) * 0.75 + n2 * 0.25) * 0.8);
  land = mix(land, bareRock, smoothstep(-0.8, 0.6, 7.6 + (n2 - 0.5) * 2.0 - away));
  land = mix(land, wheatDark, cut(0.45, A.a));

  land = mix(land, ash, cut(0.42, B.g + (n3 - 0.5) * 0.3) * (0.62 + 0.25 * n2));
  land = mix(land, furrow * (0.88 + 0.3 * n3), cut(0.42, B.r));
  land *= 1.0 - 0.4 * cut(0.3, A.b + (n3 - 0.5) * 0.15);

  vec3 pool = water * (0.85 + 0.3 * cut(0.5, noise21(p * 0.5 + time * 0.05)));
  float wave = abs(fract(away * 0.8 + n1 * 3.0 - time * 0.25) - 0.5);
  pool = mix(pool, ripple, 0.55 * (1.0 - smoothstep(0.02, 0.07, wave)) * smoothstep(0.55, 0.75, noise21(p * 0.7 + 5.0 - time * 0.1)));
  pool = mix(water * 1.35, pool, smoothstep(0.68, 0.9, A.b));
  land = mix(land, pool, cut(0.68, A.b));
  land = mix(land, ripple, 0.6 * stroke(A.b - 0.7, 0.025) * inside);

  float crack = shards(p * 0.62);
  vec3 sheet = mix(ice, iceDark, cut(0.5, n1 * 0.5 + n2 * 0.5));
  sheet = mix(vec3(0.95), sheet, cut(0.045, crack));
  land = mix(land, sheet, cut(0.45, A.g + (n2 - 0.5) * 0.25));

  // Everything past the frost line belongs to the cold.
  float rim = away + (n1 - 0.5) * 2.4 + (n3 - 0.5) * 0.7 - open;
  vec3 rime = mix(frostDark, frost, cut(0.47, n2 * 0.5 + n1 * 0.5));
  rime = mix(vec3(0.95), rime, cut(0.04, crack));
  land = mix(land, rime, cut(0.0, rim));
  land = mix(land, vec3(0.97), stroke(rim - 0.1, 0.12));

  float dash = step(0.35, fract(atan(p.y, p.x) * 9.0 / 3.14159));
  land = mix(land, holder, stroke(away - 7.0, 0.09 + 0.09 * holding) * max(dash, holding));
  float reach = length(p - zone.xy) - zone.z;
  land = mix(land, gold, zone.w * (stroke(reach, 0.08) + 0.12 * step(reach, 0.0)) * step(rim, -1.0));
  diffuseColor.rgb = land;`;

const PLANT_FUNCTIONS = /* glsl */ `#include <common>
  uniform sampler2D cellsA, cellsB;
  uniform float halfSpan, span, time, open;
  uniform vec2 wind;
  attribute vec3 folded;
  varying float vTall, vUp, vBurnt, vCold, vTone;
  ${NOISE}`;

const PLANT_SHAPE = /* glsl */ `
  vec3 root = vec3(instanceMatrix[3]);
  vec2 at = (root.xz + halfSpan) / span;
  vec4 A = texture2D(cellsA, at), B = texture2D(cellsB, at);
  vTone = hash21(root.xz);
  vTall = smoothstep(0.35, 0.6, A.a);
  vBurnt = clamp(max(B.g, A.r * 1.2), 0.0, 1.0);
  vCold = step(open, length(root.xz) + (vTone - 0.5) * 2.0);
  vUp = position.y;
  float covered = max(max(step(0.6, A.b), step(0.4, B.r)), step(0.5, A.g) * 0.55);
  float grass = 0.36 * smoothstep(0.3, 0.7, vTone * 0.5 + noise21(root.xz * 0.3) * 0.7) * (1.0 - B.g);
  float tall = mix(grass, 1.0, vTall) * (1.0 - covered) * (1.0 - 0.72 * B.a);
  tall = max(tall, 0.22 * B.g * step(0.45, vTone) * (1.0 - covered));
  float wide = mix(0.75, 1.0, vTall);
  vec3 transformed = mix(folded, position, vTall) * vec3(wide, tall, wide);
  float gust = 0.55 + 0.45 * sin(dot(root.xz, wind) * 0.55 - time * 2.6) + 0.25 * sin(time * 5.0 + vTone * 6.3);
  float lean = position.y * position.y * tall * 0.42 * gust * (1.0 - vCold * 0.9) + B.a * position.y * 0.3;
  // The instance is only turned about the vertical, so undo that turn for the wind.
  transformed.x += dot(wind, normalize(instanceMatrix[0].xz)) * lean;
  transformed.z += dot(wind, normalize(instanceMatrix[2].xz)) * lean;`;
