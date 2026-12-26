import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicMaterial, MeshToonMaterial, NormalBlending, Object3D, PlaneGeometry,
  Quaternion, RingGeometry, ShaderMaterial, Vector3,
} from 'three';
import { INK, NOISE, lightRamp } from './style.js';

const SHAPES = 48;
const BANK_STONES = 220;

const geometryOf = (points) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  return geometry;
};

/**
 * Fire, mist, lightning, shots and pulses. Everything is a flat cut shape in two or three tones,
 * brightest at the moment it lands and gone quickly.
 */
export class Effects {
  constructor(ground) {
    this.ground = ground;
    this.object = new Group();
    this.flames = this.#createCards(flameMaterial(ground.uniforms), 1);
    this.mist = this.#createCards(mistMaterial(ground.uniforms), 2);
    this.mist.renderOrder = 3;
    this.banks = this.#createBanks();
    this.object.add(this.flames, this.mist, this.banks);
    this.helper = new Object3D();

    this.pulse = new RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
    this.dart = new ConeGeometry(0.12, 1.1, 5).rotateX(Math.PI / 2);
    this.active = [];
    this.free = Array.from({ length: SHAPES }, () => {
      const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false });
      const mesh = new Mesh(this.pulse, material);
      mesh.visible = false;
      mesh.renderOrder = 4;
      mesh.frustumCulled = false;
      this.object.add(mesh);
      return mesh;
    });
  }

  /** One upright card for every `every`th cell. The shader shows it only where the cell needs it. */
  #createCards(material, every) {
    const { land } = this.ground;
    const spots = [];
    for (let cell = 0; cell < land.ground.length; cell += 1) {
      const { x, z } = land.centre(cell);
      const column = cell % land.size;
      const row = (cell - column) / land.size;
      if (Math.hypot(x, z) > land.radius || column % every || row % every) continue;
      const shift = Math.sin(cell * 12.9898) * 0.35;
      spots.push(x + shift, this.ground.heightAt(x, z), z - shift);
    }
    const card = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    card.setAttribute('spot', new InstancedBufferAttribute(new Float32Array(spots), 3));
    const mesh = new InstancedMesh(card, material, spots.length / 3);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** The low ridge of turned earth beside each furrow. */
  #createBanks() {
    const material = new MeshToonMaterial({ color: '#4a3a2b', gradientMap: lightRamp() });
    const mesh = new InstancedMesh(new ConeGeometry(0.62, 0.75, 5).toNonIndexed(), material, BANK_STONES);
    mesh.geometry.computeVertexNormals();
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }

  /** Shows one shape for `life` seconds. `animate(mesh, t)` moves it, with t from 0 to 1. */
  #show(geometry, color, life, animate, blending = NormalBlending) {
    if (!this.free.length) this.#retire(this.active.shift());
    const mesh = this.free.pop();
    mesh.geometry = geometry;
    mesh.material.color.set(color);
    mesh.material.opacity = 1;
    mesh.material.blending = blending;
    mesh.position.set(0, 0, 0);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    mesh.visible = true;
    this.active.push({ mesh, life, age: 0, animate });
    animate(mesh, 0);
  }

  #retire({ mesh }) {
    mesh.visible = false;
    if (mesh.geometry !== this.pulse && mesh.geometry !== this.dart) mesh.geometry.dispose();
    mesh.geometry = this.pulse;
    this.free.push(mesh);
  }

  ring(x, z, radius, color, life = 0.5) {
    const y = this.ground.heightAt(x, z) + 0.25;
    this.#show(this.pulse, color, life, (mesh, t) => {
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(radius * (0.35 + 0.65 * Math.sqrt(t)));
      mesh.material.opacity = 1 - t * t;
    });
  }

  /** A jagged stroke of lightning between two points. */
  bolt(from, to) {
    const points = [];
    const steps = 9;
    const side = new Vector3(to.z - from.z, 0, from.x - to.x);
    if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    side.normalize();
    let before = null;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const spread = Math.sin(t * Math.PI) * (i % 2 ? 1 : -1) * (0.45 + Math.random() * 0.8);
      const at = new Vector3().lerpVectors(from, to, t).addScaledVector(side, spread);
      at.y += spread * 0.4;
      const width = 0.17 * (1 - t * 0.6);
      const pair = [1, -1].map((s) => [at.x + side.x * width * s, at.y + width * s, at.z + side.z * width * s]);
      if (before) points.push(...before[0], ...before[1], ...pair[0], ...pair[0], ...before[1], ...pair[1]);
      before = pair;
    }
    this.#show(geometryOf(points), new Color(INK.bolt).multiplyScalar(2.4), 0.24, (mesh, t) => {
      mesh.material.opacity = t < 0.5 ? 1 : 2 - 2 * t;
      mesh.visible = t < 0.3 || t > 0.42;
    }, AdditiveBlending);
  }

  shot(from, to, color) {
    const direction = new Vector3().subVectors(to, from);
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), direction.clone().normalize());
    this.#show(this.dart, color, Math.min(0.4, 0.05 + direction.length() * 0.035), (mesh, t) => {
      mesh.position.lerpVectors(from, to, t);
      mesh.quaternion.copy(turn);
      mesh.scale.set(1, 1, 1 + 0.6 * (1 - t));
    });
  }

  /** Curved strokes of wind sweeping across a place. */
  gust(x, z, dx, dz, size = 5) {
    const y = this.ground.heightAt(x, z);
    for (let k = -1; k <= 1; k += 1) {
      const points = [];
      let before = null;
      for (let i = 0; i <= 12; i += 1) {
        const t = i / 12;
        const along = (t - 0.5) * size * 1.6;
        const side = k * size * 0.32 + Math.sin(t * 5 + k) * 0.5;
        const width = 0.14 * Math.sin(t * Math.PI);
        const pair = [side + width, side - width].map((s) => [x + dx * along - dz * s, y + 1.2 + k * 0.3, z + dz * along + dx * s]);
        if (before) points.push(...before[0], ...before[1], ...pair[0], ...pair[0], ...before[1], ...pair[1]);
        before = pair;
      }
      this.#show(geometryOf(points), INK.bone, 0.6, (mesh, t) => {
        mesh.position.set(dx * t * 4, 0, dz * t * 4);
        mesh.material.opacity = Math.sin(t * Math.PI) * 0.75;
      });
    }
  }

  update(dt, fight) {
    for (const shape of [...this.active]) {
      shape.age += dt;
      const t = shape.age / shape.life;
      if (t < 1) shape.animate(shape.mesh, t);
      else {
        this.active.splice(this.active.indexOf(shape), 1);
        this.#retire(shape);
      }
    }
    const { helper, banks } = this;
    let count = 0;
    for (const furrow of fight?.furrows ?? []) {
      furrow.shown = Math.min(1, (furrow.shown ?? 0) + dt * 4);
      for (let along = -furrow.width / 2; along <= furrow.width / 2 && count < BANK_STONES; along += 0.62) {
        const x = furrow.x + furrow.dz * along + furrow.dx * 0.5;
        const z = furrow.z - furrow.dx * along + furrow.dz * 0.5;
        const uneven = Math.sin(along * 7 + furrow.x) * 0.5 + 0.5;
        helper.position.set(x, this.ground.heightAt(x, z) + 0.2 * furrow.shown - 0.15, z);
        helper.rotation.set(uneven * 0.3, along * 2, 0.2 - uneven * 0.3);
        helper.scale.setScalar(furrow.shown * (0.75 + uneven * 0.5));
        helper.updateMatrix();
        banks.setMatrixAt(count, helper.matrix);
        count += 1;
      }
    }
    banks.count = count;
    banks.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.active.splice(0).forEach((shape) => this.#retire(shape));
  }

  dispose() {
    this.clear();
    this.object.traverse((mesh) => {
      mesh.geometry?.dispose();
      mesh.material?.dispose();
    });
    this.dart.dispose();
  }
}

const CARD_VERTEX = /* glsl */ `
  attribute vec3 spot;
  varying vec2 vUv; varying float vSeed, vAmount;
  uniform sampler2D cellsA, cellsB; uniform float halfSpan, span, time; uniform vec2 wind;
  ${NOISE}
  const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);
  /** Turns the card to the camera and lets the wind bend its top. */
  vec4 place(vec2 size, float rise) {
    vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
    vec3 at = spot + right * position.x * size.x + vec3(0.0, position.y * size.y + rise, 0.0);
    at.xz += wind * position.y * position.y * size.y * 0.55;
    return projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;

const tone = (value) => ({ value: new Color(value) });

function flameMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, dark: tone(INK.fire[0]), mid: tone(INK.fire[1]), core: tone(INK.fire[2]) },
    side: DoubleSide,
    vertexShader: /* glsl */ `${CARD_VERTEX}
      void main() {
        vUv = uv; vSeed = hash21(spot.xz);
        vAmount = smoothstep(0.35, 0.9, texture2D(cellsA, (spot.xz + halfSpan) / span).r);
        gl_Position = vAmount < 0.02 ? NOWHERE : place(vec2(1.7, 1.5 + vSeed * 1.5) * vAmount, -0.1);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vSeed, vAmount; uniform float time; uniform vec3 dark, mid, core;
      ${NOISE}
      void main() {
        float t = floor(time * 14.0) / 14.0; // held frames, like drawn fire
        float lick = noise21(vec2(vUv.x * 3.5 + vSeed * 20.0, vUv.y * 2.2 - t * 3.2 + vSeed * 9.0));
        float x = abs(vUv.x - 0.5 + (lick - 0.5) * 0.35 * vUv.y) * 2.0;
        float body = 1.0 - x - pow(vUv.y, 1.3) * (0.75 + lick * 0.6);
        if (body < 0.02) discard;
        gl_FragColor = vec4(body > 0.52 ? core * 1.9 : body > 0.22 ? mid * 1.5 : dark, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

function mistMaterial(uniforms) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, veil: tone('#a9b1ad') },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `${CARD_VERTEX}
      void main() {
        vUv = uv; vSeed = hash21(spot.xz);
        vAmount = texture2D(cellsB, (spot.xz + halfSpan) / span).b;
        vec2 size = vec2(5.2, 2.6 + vSeed) * (0.5 + 0.5 * vAmount);
        gl_Position = vAmount < 0.03 ? NOWHERE : place(size, -0.4 + 0.2 * sin(time + vSeed * 6.0));
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vSeed, vAmount; uniform float time; uniform vec3 veil;
      ${NOISE}
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.42)) * vec2(2.0, 2.4);
        float edge = 1.0 - length(p) - 0.45 * noise21(vUv * 4.0 + vSeed * 10.0 + time * 0.15);
        if (edge < 0.0) discard;
        gl_FragColor = vec4(veil * (edge > 0.16 ? 1.0 : 0.82), (edge > 0.16 ? 0.4 : 0.25) * vAmount);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
