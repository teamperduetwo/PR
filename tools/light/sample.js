// A plain meadow for judging light by itself. Run `npm run dev`, open /tools/light/.
// ?mood=golden|morning|day|dusk  ?shot=<name below>  ?quality=low|medium|high  ?still (no loop)
import { apply } from '../../src/craft/light/index.js';
import {
  CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry,
  Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene,
  SphereGeometry, TorusKnotGeometry, Vector2, Vector3, DoubleSide,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { profiles } from '../../src/craft/camera/profiles.js';
import { createEnvironment } from '../../src/core/env.js';
import { View } from '../../src/render/view.js';

const options = new URLSearchParams(location.search);
const quality = options.get('quality') ?? 'high';
const SHOTS = {
  meadow: [[9, 3.2, 17], [-14, 3.4, -20]],
  against: [[7, 2.2, 13], [-10, 4.5, -8]],
  away: [[-9, 4, -9], [6, 1.6, 9]],
  close: [[3.4, 1.9, 6.2], [0, 0.95, 0]],
  sky: [[0, 3, 30], [22, 22, -30]],
  shafts: [[0, 1.8, 7], [-12, 3.6, 1]],
  heaven: [[60, 30, 60], [160, 62, 0]],
  sunward: [[60, 30, 60], [-20, 52, -40]],
  high: [[30, 26, 46], [-10, 0, -20]],
};

let seed = 7;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const bump = (x, z, cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
const heightAt = (x, z) => {
  const r = Math.hypot(x, z);
  const rolling = Math.sin(x * 0.041 + 1) * 1.5 + Math.cos(z * 0.047 + x * 0.018) * 1.3;
  const flat = Math.min(1, Math.max(0, (r - 9) / 26));
  const far = Math.min(1, Math.max(0, (r - 150) / 500));
  const ridge = (Math.sin(x * 0.0061 + z * 0.0023) + Math.sin(z * 0.0083 - x * 0.0031 + 2) + Math.sin(x * 0.0173 + z * 0.013) * 0.35);
  return rolling * flat - bump(x, z, 60, -70, 45, 9) + far * (ridge * 42 + 26) + bump(x, z, -520, -900, 300, 120) + bump(x, z, 300, -1200, 380, 150);
};

function buildMeadow(scene) {
  const land = new PlaneGeometry(3600, 3600, 360, 360).rotateX(-Math.PI / 2);
  const p = land.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    // Denser in the middle.
    const x = Math.sign(p.getX(i)) * (Math.abs(p.getX(i)) / 1800) ** 2.2 * 1800;
    const z = Math.sign(p.getZ(i)) * (Math.abs(p.getZ(i)) / 1800) ** 2.2 * 1800;
    p.setXYZ(i, x, heightAt(x, z), z);
  }
  land.computeVertexNormals();
  const ground = new Mesh(land, new MeshStandardMaterial({ color: 0x7d8030, roughness: 1 }));
  ground.receiveShadow = true;
  scene.add(ground);

  const matrix = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), color = new Color();
  const scatter = (geometry, material, count, near, far, place, cast = true) => {
    const mesh = new InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2, r = near + (far - near) * random() ** 0.7;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      place(mesh, i, x, heightAt(x, z), z);
    }
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  };
  const put = (mesh, i, x, y, z, sx, sy, turn) => mesh.setMatrixAt(
    i, matrix.compose(new Vector3(x, y, z), q.setFromAxisAngle(up, turn), new Vector3(sx, sy, sx)));

  const blade = new PlaneGeometry(0.035, 0.55, 1, 3).translate(0, 0.27, 0);
  const b = blade.attributes.position, n = blade.attributes.normal;
  for (let i = 0; i < b.count; i += 1) {
    const t = b.getY(i) / 0.55;
    b.setX(i, b.getX(i) * (1 - t * 0.9));
    b.setZ(i, t * t * 0.16);
    n.setXYZ(i, 0, 1, 0);
  }
  // Blades take the ground's light from both sides, and stay darker near the root.
  const grass = new MeshLambertMaterial({ color: 0xffffff, side: DoubleSide });
  grass.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(0.45, 1.25, smoothstep(0.0, 0.5, position.y));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  scatter(blade, grass, 90000, 1.5, 42, (mesh, i, x, y, z) => {
    const s = 0.7 + random() * 0.8;
    put(mesh, i, x, y, z, s, s, random() * 6.28);
    mesh.setColorAt(i, color.setHSL(0.155 + random() * 0.05, 0.66, 0.27 + random() * 0.10));
  }, false);

  const bark = new MeshStandardMaterial({ color: 0x6b4a33, roughness: 0.95 });
  const leaves = new MeshLambertMaterial({ color: 0x57752f });
  const crown = new IcosahedronGeometry(1, 6);
  crown.deleteAttribute('uv');
  crown.deleteAttribute('normal');
  const smoothCrown = mergeVertices(crown);
  const c = smoothCrown.attributes.position, v = new Vector3();
  for (let i = 0; i < c.count; i += 1) {
    v.fromBufferAttribute(c, i);
    const k = 1 + 0.13 * Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6) * Math.sin(v.z * 5 + 2) + 0.07 * Math.sin(v.x * 11) * Math.sin(v.z * 12 + v.y * 9);
    c.setXYZ(i, v.x * k, v.y * k * 0.85, v.z * k);
  }
  smoothCrown.computeVertexNormals();
  const spots = [];
  for (let i = 0; i < 260; i += 1) {
    const a = random() * Math.PI * 2, r = 17 + 230 * random() ** 1.3;
    spots.push([Math.cos(a) * r, Math.sin(a) * r, 0.8 + random() * 0.7]);
  }
  const trunks = new InstancedMesh(new CylinderGeometry(0.16, 0.3, 4, 10).translate(0, 2, 0), bark, spots.length);
  const crowns = new InstancedMesh(smoothCrown, leaves, spots.length * 3);
  spots.forEach(([x, z, s], i) => {
    const y = heightAt(x, z) - 0.1;
    put(trunks, i, x, y, z, s, s, 0);
    for (let k = 0; k < 3; k += 1) {
      const a = k * 2.1 + i;
      put(crowns, i * 3 + k, x + Math.cos(a) * s * (k ? 1 : 0.2), y + (4.6 + (k === 0 ? 1 : 0)) * s, z + Math.sin(a) * s * (k ? 1 : 0.2), 1.75 * s * (k ? 0.85 : 1.1), 1.75 * s, a);
      crowns.setColorAt(i * 3 + k, color.setHSL(0.21 + ((i * 13) % 10) * 0.006, 0.42, 0.30 + ((i * 7) % 10) * 0.008));
    }
  });
  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  crowns.material.color.set(0xffffff);

  // Simple round-shouldered huts, only to see how light turns over big forms.
  const wall = new MeshStandardMaterial({ color: 0x8a6343, roughness: 0.85 });
  const thatch = new MeshStandardMaterial({ color: 0xb8954f, roughness: 1 });
  const roof = new LatheGeometry([[0, 4.6], [0.5, 4.45], [1.6, 3.7], [3.0, 2.5], [3.6, 1.9], [3.55, 1.72], [3.1, 1.8]].map((a) => new Vector2(...a)), 48);
  for (const [x, z, s] of [[-13, -9, 1.2], [-4, -17, 1], [12, -13, 1.1], [-20, 5, 1]]) {
    const hut = new Group();
    hut.add(new Mesh(new CylinderGeometry(2.6, 2.75, 2.4, 40).translate(0, 1.1, 0), wall), new Mesh(roof, thatch));
    hut.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    hut.position.set(x, heightAt(x, z), z);
    hut.scale.setScalar(s);
    scene.add(hut);
  }

  // Material samples: matte white, skin-like, cloth-like, bronze, glossy, dark.
  const sample = (geometry, material, x, y, z) => {
    const mesh = new Mesh(geometry, new MeshStandardMaterial(material));
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  sample(new CapsuleGeometry(0.28, 1.04, 12, 32), { color: 0xb0714f, roughness: 0.7 }, 0, 0.8, 0);
  sample(new SphereGeometry(0.42, 48, 32), { color: 0xe6e6e6, roughness: 1 }, -1.3, 0.42, 0.5);
  sample(new SphereGeometry(0.42, 48, 32), { color: 0xc58a3c, roughness: 0.28, metalness: 1 }, 1.2, 0.42, 0.6);
  sample(new SphereGeometry(0.42, 48, 32), { color: 0x24425c, roughness: 0.12 }, 2.2, 0.42, -0.2);
  sample(new TorusKnotGeometry(0.4, 0.13, 160, 20), { color: 0x8c3a2c, roughness: 0.8 }, -2.4, 0.75, -0.4);
  sample(new ConeGeometry(0.4, 1.1, 40), { color: 0x4c4c4c, roughness: 1 }, -0.8, 0.55, -1.6);
}

const view = new View(document.getElementById('view'));
view.setQuality(quality);
const env = createEnvironment();
// The finish the valley uses, so both are judged alike.
const look = {
  ...profiles.village, toneMapping: 'film', exposure: 0.8, bloomThreshold: 1.5, saturation: 1.1, contrast: 1,
};
const scene = new Scene();
buildMeadow(scene);
const camera = new PerspectiveCamera(48, 1, 0.1, 4000);
const lit = await apply({ scene, camera, env, quality, renderer: view.renderer, breathe: () => new Promise((r) => setTimeout(r)) });

lit.light.setShafts([
  { position: new Vector3(-9, heightAt(-9, 3), 3), width: 2.2, length: 13 },
  { position: new Vector3(-7.2, heightAt(-7.2, 4), 4), width: 0.9, length: 12, strength: 0.8 },
  { position: new Vector3(-11, heightAt(-11, 1), 1), width: 1.2, length: 14, strength: 0.9 },
]);

const sample = {
  view, scene, camera, env, light: lit.light, time: 0,
  async mood(name) { lit.light.setMood(name); await lit.light.prepare(); },
  shot(name) {
    const [from, to] = SHOTS[name];
    camera.position.set(...from);
    camera.position.y += heightAt(from[0], from[2]);
    camera.lookAt(...to);
  },
  draw(dt = 0) {
    this.time += dt;
    env.time.value = this.time;
    lit.update(dt, this.time);
    view.render({ scene, camera }, look, this.time, 0);
  },
};
if (options.has('mood')) await sample.mood(options.get('mood'));
sample.shot(options.get('shot') ?? 'meadow');
window.sample = sample;
if (!options.has('still')) {
  addEventListener('resize', () => view.resize());
  let last = performance.now();
  view.renderer.setAnimationLoop((now) => {
    sample.draw(Math.min((now - last) / 1000, 0.1));
    last = now;
  });
}
