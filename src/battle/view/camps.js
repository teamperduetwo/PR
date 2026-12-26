import {
  CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshToonMaterial, Object3D, PlaneGeometry,
  SRGBColorSpace, ShaderMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculptSleeper } from './beasts.js';
import { CLAN_STYLE, INK, NOISE, lightRamp } from './style.js';

const toon = (options) => new MeshToonMaterial({ gradientMap: lightRamp(), ...options });

/** A clan's camp: a tall banner and the fire that is its life in the match. */
class Camp {
  constructor(clan, parts, time) {
    this.object = new Group();
    this.banner = new Mesh(parts.cloth, bannerMaterial(clan, time));
    this.banner.position.set(-1.6, 0, -0.6);
    const posts = new Mesh(parts.posts, parts.wood);
    posts.castShadow = true;
    this.banner.castShadow = true;
    this.flame = new Mesh(parts.flame, campfireMaterial(time));
    this.flame.position.y = 0.3;
    this.object.add(posts, this.banner, this.flame);
    this.warmth = 1;
  }

  update(dt, camera) {
    const { value } = this.flame.material.uniforms.warmth;
    this.flame.material.uniforms.warmth.value += (this.warmth - value) * Math.min(1, dt * 2.5);
    const { position } = this.object;
    this.flame.rotation.y = Math.atan2(camera.position.x - position.x, camera.position.z - position.z) - this.object.rotation.y;
  }

  dispose() {
    this.banner.material.map.dispose();
    this.banner.material.dispose();
    this.flame.material.dispose();
  }
}

/** Everything standing on the field that isn't a fighting dragon: camps, stones and the Sleeper. */
export class Landmarks {
  constructor({ ground, clans, time }) {
    this.ground = ground;
    this.object = new Group();
    this.parts = createParts();
    this.camps = clans.map((clan) => {
      const camp = new Camp(clan.id, this.parts, time);
      this.object.add(camp.object);
      return camp;
    });

    const stones = ground.land.stones.slice(1);
    this.stones = new InstancedMesh(createStone(), toon({ color: '#6d675a' }), stones.length);
    const helper = new Object3D();
    stones.forEach(({ x, z, radius }, i) => {
      helper.position.set(x, ground.heightAt(x, z) - 0.25, z);
      helper.rotation.set(0.05 * Math.sin(i * 5), i * 2.4, 0.09 * Math.cos(i * 3));
      helper.scale.set(radius, radius * (1.7 + 0.5 * Math.sin(i * 7)), radius);
      helper.updateMatrix();
      this.stones.setMatrixAt(i, helper.matrix);
    });
    this.stones.castShadow = this.stones.receiveShadow = true;
    this.stones.frustumCulled = false;

    this.sleeper = new Mesh(sculptSleeper(), toon({ vertexColors: true, emissive: '#000000' }));
    this.sleeper.castShadow = this.sleeper.receiveShadow = true;
    this.sleeper.position.y = ground.heightAt(0, 0) - 0.25;
    this.breath = 0;
    this.object.add(this.stones, this.sleeper);
  }

  /** Moves the camps in with the frost and sets how high their fires burn. */
  arrange(match) {
    match.clans.forEach((clan, i) => {
      const { object } = this.camps[i];
      const { x, z } = match.camp(clan.id);
      const away = Math.hypot(x, z);
      const back = (away + 3) / away;
      object.position.set(x * back, this.ground.heightAt(x * back, z * back), z * back);
      object.rotation.y = Math.atan2(-x, -z);
      this.camps[i].warmth = clan.out ? 0 : Math.max(0.12, clan.fire / 100);
      this.camps[i].banner.visible = !clan.out;
    });
  }

  breathe() {
    this.breath = 1;
  }

  update(dt, t, camera) {
    for (const camp of this.camps) camp.update(dt, camera);
    this.breath = Math.max(0, this.breath - dt * 0.6);
    const swell = 1 + Math.sin(t * 0.9) * 0.012 + Math.sin(this.breath * Math.PI) * 0.09;
    this.sleeper.scale.set(1 + (swell - 1) * 0.5, swell, 1 + (swell - 1) * 0.5);
    this.sleeper.material.emissive.set(INK.gold).multiplyScalar(Math.sin(this.breath * Math.PI) * 0.4);
  }

  dispose() {
    this.camps.forEach((camp) => camp.dispose());
    Object.values(this.parts).forEach((part) => part.dispose());
    for (const mesh of [this.stones, this.sleeper]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.stones.dispose();
  }
}

function createParts() {
  const pole = (x, z, tall, thick) => new CylinderGeometry(thick * 0.7, thick, tall, 6).translate(x, tall / 2, z);
  const log = (angle) => new CylinderGeometry(0.09, 0.12, 1.5, 6).rotateZ(1.15).rotateY(angle).translate(0, 0.2, 0);
  const posts = mergeGeometries([
    pole(-1.6, -0.6, 4.8, 0.09), new CylinderGeometry(0.05, 0.05, 1.5, 6).rotateZ(Math.PI / 2).translate(-1.6, 4.5, -0.6),
    log(0), log(1.2), log(2.4), log(3.6), log(4.8),
    ...[-2.6, 2.4, 3.1].map((x, i) => pole(x, -1.3 - i * 0.2, 1.3 + i * 0.25, 0.12)),
  ]);
  return {
    posts, wood: toon({ color: '#4a3625' }),
    cloth: new PlaneGeometry(1.25, 2.5, 6, 10).translate(0, 3.2, 0.09),
    flame: new PlaneGeometry(2.2, 3.4, 1, 1).translate(0, 1.7, 0),
  };
}

function createStone() {
  const stone = new IcosahedronGeometry(1, 1).toNonIndexed();
  const { position } = stone.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const uneven = 1 + 0.12 * Math.sin(x * 7 + y * 3) * Math.cos(z * 6);
    position.setXYZ(i, x * uneven * (1 - y * 0.18), y * 0.75 + 0.7, z * uneven * (1 - y * 0.18));
  }
  stone.computeVertexNormals();
  return stone;
}

function bannerMaterial(clan, time) {
  const { color, mark } = CLAN_STYLE[clan];
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const c = canvas.getContext('2d');
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(128, 0);
  c.lineTo(128, 256);
  c.lineTo(64, 214);
  c.lineTo(0, 256);
  c.fill();
  c.fillStyle = '#17130f';
  c.fillRect(0, 0, 128, 14);
  c.fillRect(0, 22, 128, 4);
  c.translate(16, 62);
  c.scale(4, 4);
  c.fill(new Path2D(mark));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = toon({ map, alphaTest: 0.5, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float hang = (1.0 - uv.y);
        transformed.z += sin(time * 2.4 + uv.y * 5.0 + ${clan.toFixed(1)}) * 0.22 * hang + hang * 0.25;`);
  };
  return material;
}

function campfireMaterial(time) {
  const tone = (value) => ({ value: new Color(value) });
  return new ShaderMaterial({
    uniforms: { time, warmth: { value: 0 }, dark: tone(INK.fire[0]), mid: tone(INK.fire[1]), core: tone(INK.fire[2]) },
    side: DoubleSide,
    vertexShader: 'varying vec2 vUv; uniform float warmth; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position * vec3(0.45 + warmth * 0.55, 0.2 + warmth * 0.8, 1.0), 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float time, warmth; uniform vec3 dark, mid, core;
      ${NOISE}
      void main() {
        float t = floor(time * 14.0) / 14.0;
        float lick = noise21(vec2(vUv.x * 4.0, vUv.y * 2.4 - t * 2.8));
        float x = abs(vUv.x - 0.5 + (lick - 0.5) * 0.35 * vUv.y) * 2.0;
        float body = 1.0 - x - pow(vUv.y, 1.2) * (0.65 + lick * 0.6);
        if (body < 0.02 || warmth < 0.02) discard;
        gl_FragColor = vec4(body > 0.5 ? core * 1.9 : body > 0.22 ? mid * 1.5 : dark, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
