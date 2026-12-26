import {
  BackSide, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshStandardMaterial, NeutralToneMapping,
  PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AssetStore } from '../../../src/core/assets.js';
import { SurfaceLibrary, surfaceInfo, surfaceNames } from '../../../src/craft/surface/index.js';
import { ground, hewn, sheet, wobble } from './shapes.js';
import { BREEDS, buildYard, hideOptions } from './yard.js';

const GROUPS = {
  Wood: ['timber-planks', 'timber-beam', 'carved-band', 'cut-wood', 'bark'],
  'Roof, wall and stone': ['thatch', 'shingles', 'stone-wall', 'rock', 'daub'],
  Ground: ['turf', 'meadow-soil', 'ploughed-soil', 'packed-path', 'gravel', 'forest-floor'],
  'Cloth, leather and metal': ['wool', 'linen', 'woven-band', 'fur', 'leather', 'iron', 'bronze'],
  'Hero and dragons': ['skin', 'hair', 'horn', 'hide', 'membrane'],
};
const DYES = {
  cloth: ['#ffffff', '#b4503a', '#3f8a86', '#d9a441', '#7d8f42', '#8a5a6a', '#6b4a36'],
  skin: ['#f2c4a4', '#dba27c', '#b87850', '#8a5438', '#5c3626'],
  hair: ['#c79a55', '#8a4a26', '#4a2f22', '#b9b2a4', '#2b2321'],
  horn: ['#ffffff', '#b9a589', '#6d5a50', '#3a3234'],
  membrane: ['#80604f', '#56686a', '#6b5a50', '#7a4a44', '#a08a62'],
};
const dyesFor = (name) => DYES[name] ?? (surfaceInfo(name).tint ? DYES.cloth : null);
const title = (name) => (name[0].toUpperCase() + name.slice(1)).replaceAll('-', ' ');

const canvas = document.querySelector('#view');
const status = document.querySelector('#status');
const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.toneMapping = NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;

const scene = new Scene();
const camera = new PerspectiveCamera(32, 1, 0.05, 80);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = 1.62;
controls.minDistance = 0.5;
controls.maxDistance = 24;

// The Light team's starting values, so surfaces are judged in the game's own light.
const sun = new DirectionalLight(new Color(1.0, 0.86, 0.68), 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
scene.add(sun, sun.target, new HemisphereLight(new Color(0.62, 0.70, 0.84), new Color(0.40, 0.38, 0.22), 1.5));

const sky = new Mesh(new SphereGeometry(40, 48, 32), new ShaderMaterial({
  side: BackSide, depthWrite: false,
  uniforms: { sunDirection: { value: new Vector3() }, glow: { value: 1 } },
  vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: /* glsl */ `
    uniform vec3 sunDirection; uniform float glow; varying vec3 vWay;
    void main() {
      vec3 way = normalize( vWay );
      float up = way.y, near = max( dot( way, sunDirection ), 0.0 );
      vec3 c = mix( vec3( 0.86, 0.80, 0.64 ), vec3( 0.42, 0.58, 0.72 ), smoothstep( -0.02, 0.62, up ) );
      c = mix( c, vec3( 0.62, 0.60, 0.44 ), smoothstep( 0.02, -0.30, up ) );
      c += vec3( 1.0, 0.66, 0.34 ) * ( pow( near, 6.0 ) * 0.30 + pow( near, 220.0 ) * 6.0 * glow );
      gl_FragColor = vec4( c, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
scene.add(sky);
const pmrem = new PMREMGenerator(renderer);

function setSun(heading) {
  const height = 0.49;
  const way = new Vector3(Math.sin(heading) * Math.cos(height), Math.sin(height), Math.cos(heading) * Math.cos(height));
  sun.position.copy(way).multiplyScalar(18);
  sky.material.uniforms.sunDirection.value.copy(way);
  sky.material.uniforms.glow.value = 1;
  const bright = new Scene();
  bright.add(sky);
  scene.environment?.dispose();
  scene.environment = pmrem.fromScene(bright, 0.02).texture;
  scene.environmentIntensity = 0.55;
  scene.add(sky);
  sky.material.uniforms.glow.value = 0.2;
}

const library = new SurfaceLibrary(new AssetStore(renderer).forPiece((share) => {
  status.textContent = share < 1 ? `Loading the paintings, ${Math.round(share * 100)}%` : '';
}));
const state = { surface: undefined, dye: null, breed: 'Peat', moss: 0, damp: 0, sun: 0.9 };
let yard;
let study;

/** One surface on three forms: a rounded block, a ball and a hanging sheet or a slope. */
function buildStudy(name) {
  const group = new Group();
  const info = surfaceInfo(name);
  const small = info.metres <= 0.6;
  const zoom = small ? 0.42 : 1; // cloth, leather and metal are seen from closer by
  const base = { moss: state.moss, damp: state.damp ? { ground: 0, reach: state.damp * 1.6 * zoom } : undefined };
  if (state.dye) base.color = state.dye;
  if (name === 'hide') Object.assign(base, hideOptions(state.breed));
  const flat = ['cut-wood', 'carved-band', 'woven-band'].includes(name);
  const add = (geometry, options, x, y, z, turn = 0) => {
    const mesh = new Mesh(geometry, library.material(name, { ...base, ...options }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const m = info.metres / zoom;
  if (flat) {
    const tall = name === 'cut-wood' ? 1.5 : name === 'woven-band' ? 0.62 : 0.62;
    const wide = name === 'cut-wood' ? 1.5 : 3.6;
    const bend = name === 'cut-wood' ? 0 : 0.32;
    add(sheet(120, 24, (u, v) => [(u - 0.5) * wide, (v - 0.5) * tall, bend * Math.sin(u * 7)]), { mapping: 'uv', repeat: [name === 'cut-wood' ? 1 : wide / tall * (name === 'woven-band' ? 0.42 : 1), 1], side: DoubleSide }, 0, 0.95, 0.1);
    if (name === 'cut-wood') group.children[0].rotation.x = -0.12;
  } else {
    const scale = 1 / zoom;
    const strand = name === 'hair';
    add(new SphereGeometry(0.62, 96, 72), strand ? { mapping: 'uv', repeat: [5, 2.4] } : { scale }, 0, 0.62, 0.35);
    add(hewn(1.05, 1.15, 0.8, { edge: 0.09, rough: 0.02 }), { scale }, -1.38, 0.56, -0.15, 0.45);
    add(sheet(90, 90, (u, v) => {
      const hang = 1 - v;
      const cloth = small ? 0.09 * Math.sin(u * 13 + v * 1.5) * (0.35 + hang) : 0.05 * wobble(u * 3, v * 3, 1);
      return [(u - 0.5) * 1.35, v * 1.62, -0.25 * v + cloth];
    }), { mapping: 'uv', repeat: [1.35 / m, 1.62 / m], side: DoubleSide }, 1.42, 0.02, 0.05, -0.38);
  }
  const floor = new Mesh(ground(3.1, () => 0, 40), new MeshStandardMaterial({ color: '#8d7f6a', roughness: 0.95 }));
  floor.receiveShadow = true;
  group.add(floor);
  return group;
}

function show(name) {
  const changed = name !== state.surface;
  if (changed) Object.assign(state, { surface: name, moss: 0, damp: 0, dye: name && dyesFor(name)?.[['wool', 'horn'].includes(name) ? 1 : 0] });
  refresh();
  if (changed) {
    if (name) {
      controls.target.set(0, 0.72, 0);
      camera.position.set(0.5, 1.75, 6.6);
    } else {
      controls.target.set(-0.2, 1.15, -0.2);
      camera.position.set(5.2, 3.7, 13.2);
    }
    controls.update();
  }
  buildPanel();
}

function refresh() {
  if (study) {
    scene.remove(study);
    study.traverse((mesh) => mesh.geometry?.dispose());
    study = null;
  }
  yard.visible = !state.surface;
  if (state.surface) scene.add(study = buildStudy(state.surface));
}

function buildPanel() {
  const { surface: name } = state;
  document.querySelector('#about').textContent = name
    ? `${title(name)}. One tile is ${surfaceInfo(name).metres} m wide in the game.`
    : 'A corner of a farmyard that uses the materials at their real size. Drag to turn, scroll to come closer.';
  const box = document.querySelector('#controls');
  box.replaceChildren();
  const slider = (text, key, min, max, change) => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step: 0.01 });
    input.value = state[key];
    input.addEventListener('input', () => { state[key] = Number(input.value); change(); });
    label.append(text, input);
    box.append(label);
  };
  const dots = (text, entries, chosen, pick) => {
    const row = document.createElement('label');
    const set = Object.assign(document.createElement('div'), { className: 'dyes' });
    for (const [label, colour] of entries) {
      const button = Object.assign(document.createElement('button'), { type: 'button', title: label });
      button.setAttribute('aria-label', label);
      button.style.background = colour;
      button.setAttribute('aria-pressed', label === chosen);
      button.addEventListener('click', () => { pick(label); refresh(); buildPanel(); });
      set.append(button);
    }
    row.append(text, set);
    box.append(row);
  };
  slider('Sun', 'sun', -3.14, 3.14, () => setSun(state.sun));
  if (name) {
    if (name === 'hide') dots('Breed', Object.entries(BREEDS).map(([k, v]) => [k, v.color]), state.breed, (v) => { state.breed = v; });
    else if (dyesFor(name)) dots('Color', dyesFor(name).map((c) => [c, c]), state.dye, (v) => { state.dye = v; });
    if (GROUPS.Wood.includes(name) || GROUPS['Roof, wall and stone'].includes(name)) {
      slider('Moss', 'moss', 0, 1, refresh);
      slider('Damp', 'damp', 0, 1, refresh);
    }
  }
  for (const button of document.querySelectorAll('#list button')) button.setAttribute('aria-pressed', (button.dataset.surface || null) === name);
}

function buildList() {
  const list = document.querySelector('#list');
  const button = (name, className) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className });
    b.dataset.surface = name ?? '';
    b.addEventListener('click', () => { location.hash = name ?? 'yard'; });
    return b;
  };
  const all = button(null, 'yard');
  all.textContent = 'Everything together';
  list.append(all);
  for (const [group, names] of Object.entries(GROUPS)) {
    const heading = Object.assign(document.createElement('h2'), { textContent: group });
    const grid = Object.assign(document.createElement('div'), { className: 'group' });
    for (const name of names) {
      const b = button(name, 'swatch');
      const picture = document.createElement('span');
      picture.style.backgroundImage = `url(assets/surface/${name}.color.webp)`;
      b.append(picture, Object.assign(document.createElement('b'), { textContent: title(name) }));
      grid.append(b);
    }
    list.append(heading, grid);
  }
}

function draw() {
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  controls.update();
  renderer.render(scene, camera);
}

setSun(state.sun);
await library.load(surfaceNames);
yard = buildYard(library);
scene.add(yard);
buildList();
const query = new URLSearchParams(location.search);
const fromAddress = () => {
  const name = location.hash.slice(1);
  return surfaceNames.includes(name) ? name : null;
};
show(fromAddress());
addEventListener('hashchange', () => show(fromAddress()));
status.textContent = '';
globalThis.samples = { state, show, refresh, setSun, draw, camera, controls, renderer };
if (!query.has('manual')) renderer.setAnimationLoop(draw);
