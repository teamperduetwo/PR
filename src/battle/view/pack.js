import {
  BufferAttribute, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  Vector3,
} from 'three';
import { CLAN_STYLE } from './style.js';

const SCALE = 1.2; // dragons are drawn a little larger than the rules' reach, so they read from above
const FLY = 3.1;
const LIFT = 2;
const LIMIT = 40;

/** One dragon on the field: follows its place in the rules and acts out what happens to it. */
class Figure {
  constructor(pack, dragon, clan) {
    const { beasts, ground } = pack;
    const { kind } = dragon;
    const shape = beasts.shape(kind);
    this.pack = pack;
    this.kind = kind;
    this.clan = clan;
    this.ground = ground;
    this.color = new Color(CLAN_STYLE[clan].color);
    this.dress = beasts.dress(clan === pack.own ? this.color : this.color.clone().multiplyScalar(0.62));
    this.object = new Group();
    this.lean = new Group();
    this.object.add(this.lean);
    const body = new Mesh(shape.body, this.dress.hide);
    const outline = new Mesh(shape.body, this.dress.outline);
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = outline.frustumCulled = false;
    this.lean.add(outline, body);
    this.wings = [];
    if (shape.wing) {
      for (const side of [1, -1]) {
        const wing = new Mesh(shape.wing, beasts.wingMaterial);
        wing.castShadow = true;
        wing.position.set(shape.shoulder[0] * side, shape.shoulder[1], shape.shoulder[2]);
        wing.scale.x = side;
        wing.userData.side = side;
        this.lean.add(wing);
        this.wings.push(wing);
      }
    }
    this.tall = shape.tall;
    const scale = kind.size * SCALE;
    this.object.scale.setScalar(scale);
    this.x = this.fromX = dragon.x;
    this.z = this.fromZ = dragon.z;
    this.height = kind.fly ? FLY : 0;
    this.heading = Math.atan2(dragon.faceX ?? -dragon.x, dragon.faceZ ?? -dragon.z);
    this.phase = (dragon.index ?? 0) * 1.7;
    this.lunge = 0;
    this.flash = 0;
    this.iced = 0;
    this.speed = 0;
    this.gone = 0;
    this.health = 1;
    this.shield = 0;
    this.power = 0;
    this.top = new Vector3();
    this.update(0, 0, dragon, 1);
  }

  /** Call after each rules step, before moving on, so that drawing can go smoothly from old to new. */
  mark(dragon) {
    this.fromX = this.toX ?? dragon.x;
    this.fromZ = this.toZ ?? dragon.z;
    this.toX = dragon.x;
    this.toZ = dragon.z;
  }

  /** `between` is how far time has moved from the last rules step to the next, 0 to 1. */
  update(dt, t, dragon, between) {
    const { object, lean, kind } = this;
    if (this.gone > 0) {
      this.#leave(dt, t);
      return;
    }
    const toX = this.toX ?? dragon.x;
    const toZ = this.toZ ?? dragon.z;
    const x = this.fromX + (toX - this.fromX) * between;
    const z = this.fromZ + (toZ - this.fromZ) * between;
    const moved = Math.hypot(x - this.x, z - this.z);
    this.speed += ((dt > 0 ? Math.min(moved / dt, 14) : 0) - this.speed) * Math.min(1, dt * 8);
    this.x = x;
    this.z = z;
    const wanted = Math.atan2(dragon.faceX ?? -x, dragon.faceZ ?? -z);
    const turn = Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading));
    this.heading += turn * Math.min(1, dt * 9);
    const goal = kind.fly ? FLY + (dragon.lift ?? 0) * LIFT + Math.sin(t * 1.8 + this.phase) * 0.2 : 0;
    this.height += (goal - this.height) * Math.min(1, dt * 4);
    object.position.set(x, this.ground.heightAt(x, z) + this.height, z);
    object.rotation.y = this.heading;

    this.lunge = Math.max(0, this.lunge - dt * 3.6);
    this.flash = Math.max(0, this.flash - dt * 7);
    const frozen = dragon.stun > 0 && dragon.iceSafe > 0;
    this.iced += ((frozen ? 1 : dragon.chill > 0 ? 0.35 : 0) - this.iced) * Math.min(1, dt * 9);
    const u = this.dress.uniforms;
    const stopped = frozen ? 0 : 1;
    u.stride.value += dt * (4 + this.speed * 1.9) * stopped;
    u.gait.value += ((kind.fly ? 0.12 : Math.min(1, this.speed / 2.5)) - u.gait.value) * Math.min(1, dt * 7);
    u.sway.value += dt * (1.6 + this.speed * 0.5) * stopped;
    u.lunge.value = Math.sin(this.lunge * Math.PI) * 1.1;
    u.flash.value = this.flash;
    u.iced.value = this.iced;
    lean.rotation.z = kind.fly ? Math.max(-0.5, Math.min(0.5, -turn * 0.7)) : 0;
    lean.rotation.x = kind.fly ? Math.min(0.25, this.speed * 0.03) + u.lunge.value * 0.3 : u.lunge.value * 0.12;
    lean.position.y = kind.fly ? 0 : Math.abs(Math.sin(u.stride.value)) * 0.05 * u.gait.value;
    this.#beat(t * stopped, this.speed > 5 ? 9 : 6.5);

    this.health = Math.max(0, (dragon.hp ?? 1) / (dragon.full ?? 1));
    this.shield = (dragon.shield ?? 0) / (dragon.full ?? 1);
    this.power = 1 - Math.max(0, Math.min(1, (dragon.powerIn ?? 1) / kind.power.cooldown));
    this.top.set(x, object.position.y + (this.tall + 0.35) * object.scale.y, z);
  }

  #beat(t, pace) {
    for (const wing of this.wings) {
      const beat = Math.sin(t * pace + this.phase);
      wing.rotation.z = wing.userData.side * (0.22 + beat * 0.5);
      wing.rotation.y = wing.userData.side * beat * -0.12;
    }
  }

  /** A beaten dragon crumples, then picks itself up and makes for its camp. */
  leave(home) {
    this.gone = 0.0001;
    this.home = home;
  }

  #leave(dt, t) {
    this.gone += dt;
    const { object, lean } = this;
    const fall = Math.min(1, this.gone / 0.5);
    this.dress.uniforms.gait.value = 0;
    this.dress.uniforms.flash.value = 0;
    lean.rotation.z = fall * 1.1 * (this.phase % 2 > 1 ? 1 : -1) * (this.gone < 1.4 ? 1 : Math.max(0, 1 - (this.gone - 1.4) * 2));
    const low = this.ground.heightAt(this.x, this.z);
    object.position.y += (low - object.position.y) * Math.min(1, dt * 9) * (this.gone < 1.4 ? 1 : 0);
    if (this.gone > 1.4) {
      const dx = this.home.x - object.position.x;
      const dz = this.home.z - object.position.z;
      const away = Math.hypot(dx, dz) || 1;
      const step = Math.min(away, dt * 11);
      object.position.x += (dx / away) * step;
      object.position.z += (dz / away) * step;
      object.rotation.y = Math.atan2(dx, dz);
      object.scale.multiplyScalar(1 - Math.min(0.5, dt * 0.9));
      this.#beat(t, 11);
    }
    if (this.gone > 2.8) object.visible = false;
  }

  hit() {
    this.flash = 1;
  }

  strike() {
    this.lunge = 1;
  }

  /** The middle of the body, for shots and lightning. */
  heart(target) {
    return target.set(this.object.position.x, this.object.position.y + 0.8 * this.object.scale.y, this.object.position.z);
  }

  dispose() {
    this.dress.hide.dispose();
    this.dress.outline.dispose();
  }
}

/** All dragons on the field, with the ring and health bar that say whose they are. */
export class Pack {
  constructor({ beasts, ground, own = 0 }) {
    this.beasts = beasts;
    this.ground = ground;
    this.own = own;
    this.object = new Group();
    this.figures = [];
    this.rings = createMarks(RING);
    this.bars = createMarks(BAR);
    this.bars.renderOrder = 6;
    this.rings.renderOrder = 2;
    this.object.add(this.rings, this.bars);
    this.chosen = null;
  }

  add(dragon, clan) {
    const figure = new Figure(this, dragon, clan);
    this.object.add(figure.object);
    this.figures.push(figure);
    return figure;
  }

  remove(figure) {
    this.object.remove(figure.object);
    figure.dispose();
    this.figures.splice(this.figures.indexOf(figure), 1);
  }

  clear() {
    for (const figure of [...this.figures]) this.remove(figure);
    this.chosen = null;
  }

  /** `dragons` line up with the figures. */
  update(dt, t, dragons, between) {
    this.figures.forEach((figure, i) => figure.update(dt, t, dragons[i], between));
    this.#place(this.rings, (figure) => {
      const { x, z } = figure.object.position;
      return [x, this.ground.heightAt(x, z) + 0.12, z];
    });
    this.#place(this.bars, (figure) => [figure.top.x, figure.top.y, figure.top.z]);
  }

  #place(marks, where) {
    const { spot, tint, state } = marks.geometry.attributes;
    let count = 0;
    for (const figure of this.figures) {
      if (figure.gone > 0 || count >= LIMIT) continue;
      spot.setXYZ(count, ...where(figure));
      tint.setXYZ(count, figure.color.r, figure.color.g, figure.color.b);
      const own = figure.clan === this.own ? 1 : 0;
      state.setXYZW(count, figure.health, figure.shield, figure.power, own + (figure === this.chosen ? 2 : 0));
      count += 1;
    }
    marks.geometry.instanceCount = count;
    for (const attribute of [spot, tint, state]) attribute.needsUpdate = true;
  }

  dispose() {
    this.clear();
    for (const marks of [this.rings, this.bars]) {
      marks.geometry.dispose();
      marks.material.dispose();
    }
  }
}

function createMarks({ size, flat, fragment }) {
  const card = new PlaneGeometry(...size);
  if (flat) card.rotateX(-Math.PI / 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = card.index;
  geometry.setAttribute('position', card.attributes.position);
  geometry.setAttribute('uv', new BufferAttribute(card.attributes.uv.array, 2));
  for (const [name, width] of [['spot', 3], ['tint', 3], ['state', 4]]) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(LIMIT * width), width).setUsage(DynamicDrawUsage));
  }
  geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: Boolean(flat),
    vertexShader: /* glsl */ `
      attribute vec3 spot, tint; attribute vec4 state; varying vec2 vUv; varying vec3 vTint; varying vec4 vState;
      void main() {
        vUv = uv; vTint = tint; vState = state;
        ${flat ? 'gl_Position = projectionMatrix * viewMatrix * vec4(spot + position, 1.0);' : `
        vec4 at = viewMatrix * vec4(spot, 1.0);
        at.xy += position.xy * -at.z * 0.034 * (state.w > 0.5 ? 1.15 : 0.85);
        gl_Position = projectionMatrix * at;`}
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vTint; varying vec4 vState;\n${fragment}`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

const RING = {
  size: [3.4, 3.4], flat: true,
  // Yours have a second line. A chosen dragon's ring fills in.
  fragment: /* glsl */ `
    void main() {
      float d = length(vUv - 0.5) * 2.0, w = fwidth(d);
      float own = mod(vState.w, 2.0), chosen = step(1.5, vState.w);
      float a = 1.0 - smoothstep(0.05, 0.05 + w, abs(d - 0.84));
      a = max(a, own * (1.0 - smoothstep(0.022, 0.022 + w, abs(d - 0.68))));
      a = max(a, (chosen * 0.35 + 0.16) * step(d, 0.84));
      if (a < 0.02) discard;
      gl_FragColor = vec4(vTint * 1.25, a);
    }`,
};

const BAR = {
  size: [1.7, 0.3], flat: false,
  // Health in the clan's color, shield in bone at its end; below it, for yours, the power filling up.
  fragment: /* glsl */ `
    void main() {
      vec2 p = vec2(vUv.x * 1.04 - 0.02, vUv.y);
      float own = mod(vState.w, 2.0);
      float low = own > 0.5 ? 0.36 : 0.2;
      vec3 c = vec3(0.012);
      float a = 0.9;
      if (p.y < 0.12 && own < 0.5) discard;
      if (p.x > 0.0 && p.x < 1.0) {
        if (p.y > low && p.y < 0.88) {
          c = p.x < vState.x ? vTint * 1.2 : vec3(0.05);
          if (p.x >= vState.x && p.x < vState.x + vState.y) c = vec3(0.8, 0.76, 0.66);
          if (abs(fract(p.x * 4.0) - 0.0) < 0.03) c *= 0.55;
        } else if (own > 0.5 && p.y > 0.1 && p.y < 0.26) c = p.x < vState.z ? vec3(0.82, 0.78, 0.68) : vec3(0.05);
      }
      gl_FragColor = vec4(c, a);
    }`,
};
