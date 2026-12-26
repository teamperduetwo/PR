// Every tree of the valley, from the one beside you to the woods on the hills, with the village's own models and paint.
// Close trees are full models, further ones are lighter models, and distant ones are pictures of the same trees
// taken from sixteen sides, lit again as they stand. Neighbouring steps dissolve into each other.
import * as THREE from 'three';
import { material, treeMat } from '../../pieces/village/valley/shading.js';
import { makeSpecies } from '../../pieces/village/valley/flora.js';
import { trees } from '../../pieces/village/valley/world.js';

const REACH = { low: [18, 90], medium: [48, 160], high: [80, 230] }; // metres: full model, then lighter model
const SLACK = 0.06; // a tree changes step this share of the distance late, so it never flickers between two
const DISSOLVE_TIME = 0.6; // seconds
const JUMP = 12; // metres; a camera that moves further than this in one picture starts a new shot
const LAST = 1010; // metres; beyond this, woods are painted on the foothills
const VIEWS = 8, TILTS = [0, 0.62], CELL = 192; // sides around the tree, and how far the camera looks down
const PICTURED = [3, 3, 1, 1]; // painted variants of oak, spruce, birch and bush
const TAU = Math.PI * 2;

const DISSOLVE = `float grid = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
  if(vFade < 1. && grid > vFade || vFade > 2. && grid < vFade-2.) discard;`;

/** The village's tree paint, able to dissolve. */
function dissolving(leaf, kind) {
  const m = treeMat(leaf, { kind });
  m.vertexShader = m.vertexShader.replace('void main(){', 'varying float vFade;\nvoid main(){ vFade = iVar.z;');
  m.fragmentShader = m.fragmentShader.replace('void main(){', `varying float vFade;\nvoid main(){ ${DISSOLVE}`);
  return m;
}

function instanced(source, count) {
  const g = new THREE.InstancedBufferGeometry(); g.index = source.index;
  for (const name in source.attributes) g.setAttribute(name, source.attributes[name]);
  for (const name of ['iPos', 'iVar']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0; return g;
}

/** Photographs each model from every side: body colour in one picture, slope and hollows in the other. */
function takePictures(renderer, leaf, models) {
  const width = VIEWS * CELL, height = models.length * TILTS.length * CELL;
  const sheet = () => { const t = new THREE.WebGLRenderTarget(width, height, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 2; return t; };
  const sheets = [sheet(), sheet()], scene = new THREE.Scene(), eye = new THREE.OrthographicCamera();
  const state = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
  for (const s of sheets) { renderer.setRenderTarget(s); renderer.clear(); }
  const paints = {};
  const paint = (kind, pass) => paints[`${kind}-${pass}`] ??= (() => {
    // The village's paint up to the point where light is added.
    const m = treeMat(leaf, { kind }), unlit = m.fragmentShader.split('if(uClay>.5) a=')[0];
    m.fragmentShader = `${unlit} ${pass ? 'gl_FragColor = vec4(N*.5+.5, vT.g);' : 'gl_FragColor = vec4(sqrt(a), 1.);'}\n#endif\n}`;
    m.uniforms = { ...m.uniforms, uWind: { value: 0 } }; m.alphaToCoverage = false; return m;
  })();
  models.forEach((model, i) => {
    const g = instanced(model.geometry, 1); g.attributes.iPos.array.set([0, 0, 0, 1]); g.attributes.iVar.array.set([0, 0.5, 1, 0]); g.instanceCount = 1;
    const mesh = new THREE.Mesh(g); mesh.frustumCulled = false; scene.add(mesh);
    const S = model.frame, half = S / 2; Object.assign(eye, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: S * 4 }); eye.updateProjectionMatrix();
    sheets.forEach((target, pass) => {
      mesh.material = paint(model.kind, pass);
      TILTS.forEach((tilt, t) => {
        for (let v = 0; v < VIEWS; v++) {
          const a = v / VIEWS * TAU, flat = Math.cos(tilt) * S * 2;
          eye.position.set(Math.sin(a) * flat, half + Math.sin(tilt) * S * 2, Math.cos(a) * flat); eye.lookAt(0, half, 0);
          target.viewport.set(v * CELL, (i * TILTS.length + t) * CELL, CELL, CELL); renderer.setRenderTarget(target); renderer.render(scene, eye);
        }
      });
    });
    scene.remove(mesh); g.dispose();
  });
  for (const s of sheets) s.viewport.set(0, 0, width, height);
  Object.values(paints).forEach((m) => m.dispose());
  renderer.setRenderTarget(state.target); renderer.autoClear = state.auto; renderer.setClearColor(state.colour, state.alpha);
  return sheets;
}

const pictureMaterial = ([colour, slope], rows) => material({
  side: THREE.DoubleSide, a2c: true, uniforms: { uColour: { value: colour.texture }, uSlope: { value: slope.texture } },
  // iPos: root and size of the picture; iVar: turn, hue, dissolve, model.
  vs: /* glsl */`
attribute vec4 iPos, iVar; varying vec2 vU; varying vec3 vP, vTone; varying vec2 vTurn; varying float vFade, vS;
void main(){
  float S = iPos.w; vec3 mid = iPos.xyz+vec3(0.,S*.5,0.), to = normalize(cameraPosition-mid);
  vec3 side = normalize(vec3(to.z,0.,-to.x)+vec3(1e-5,0.,0.)), up = cross(to, side);
  vP = mid + (side*position.x + up*position.y)*S;
  float pick = fract(iVar.y*37.)-.5, view = mod(floor((atan(to.x,to.z)-iVar.x)/6.2831853*${VIEWS}.+.5+pick*.35), ${VIEWS}.);
  float tilt = step(${(TILTS[1] / 2).toFixed(3)}, asin(clamp(to.y,-1.,1.))+pick*.12);
  vU = (vec2(view, iVar.w*${TILTS.length}.+tilt) + clamp(position.xy+.5, .006, .994)) / vec2(${VIEWS}., ${rows}.);
  vTurn = vec2(sin(iVar.x), cos(iVar.x)); vFade = iVar.z; vTone = mix(vec3(.76,.93,.90), vec3(1.26,1.07,1.08), iVar.y);
  vS = sunMapFast(mid+uSun*S*.42); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.);
}`,
  fs: /* glsl */`
uniform sampler2D uColour, uSlope; varying vec2 vU; varying vec3 vP, vTone; varying vec2 vTurn; varying float vFade, vS;
void main(){ ${DISSOLVE}
  vec2 dx = dFdx(vU), dy = dFdy(vU), cells = vec2(${VIEWS}., ${rows}.); float lod = max(0., log2(max(length(dx*cells), length(dy*cells))*${CELL}.));
  // Small, distant pictures are blurred ones. Stay half a blurred pixel inside, or the next picture's trunk shows above the crown.
  vec2 cell = floor(vU*cells); float inset = min(.5, .5*exp2(ceil(lod))/${CELL}.); vec2 uv = (cell+clamp(vU*cells-cell, inset, 1.-inset))/cells;
  vec4 t = textureGrad(uColour, uv, dx, dy);
  float cover = t.a*(1.+lod*.16); cover = (cover-.45)/max(fwidth(cover),.0001)+.5; if(cover < .05) discard;
  vec3 a = t.rgb/max(t.a,.05); a *= a*vTone; vec4 n = textureGrad(uSlope, uv, dx, dy)/max(t.a,.05); float occ = sat(n.a);
  vec3 N = n.xyz*2.-1.; N = normalize(vec3(N.x*vTurn.y+N.z*vTurn.x, N.y, -N.x*vTurn.x+N.z*vTurn.y)+vec3(0.,.02,0.)); vec3 V = normalize(vP-cameraPosition);
  if(uClay>.5) a = vec3(.52,.49,.45);
  // The same light as on the full models.
  float sh = vS*cloudShade(vP)*mix(.25,1.,occ); vec3 gi = skyFill(N)*mix(vec3(.16,.20,.30),vec3(1.05),occ);
  vec3 c = lightIt(a, N, V, gi, sh, .42, .35); float th = pow(sat(dot(V,uSun)*.5+.5),2.5);
  c += a*vec3(1.25,1.05,.45)*SUN*.55*th*sat(.55-dot(N,uSun)*.45)*sh*smoothstep(.25,.9,occ)*.85;
  gl_FragColor = vec4(haze(c,vP), sat(cover));
}`,
});

/** `groundAt(x, z, y)` may move the far trees' feet to a changed land. */
export function createWoods({ renderer, leaf, quality, groundAt }) {
  const [near, mid] = REACH[quality] ?? REACH.medium, species = makeSpecies(), plan = trees(), object = new THREE.Group(); object.name = 'woods';
  const models = [], row = [];
  species.near.forEach((variants, kind) => variants.slice(0, PICTURED[kind]).forEach((g, v) => {
    const geometry = g.geometry(); geometry.computeBoundingBox(); const { min, max } = geometry.boundingBox;
    (row[kind] ??= [])[v] = models.length;
    models.push({ kind, geometry, frame: 1.06 * Math.max(max.y, 2 * Math.max(-min.x, max.x, -min.z, max.z)) });
  }));
  const sheets = takePictures(renderer, leaf, models), paints = [0, 1, 2, 3].map((k) => dissolving(leaf, k));

  const list = [...plan.near, ...plan.far.filter((t) => Math.hypot(t.x, t.z) < LAST).map((t, i) => ({ ...t, v: i % 3, y: groundAt(t.x, t.z, t.y) }))].map((t) => {
    const model = row[t.k][t.v % PICTURED[t.k]], size = models[model].frame * t.s;
    return { ...t, model, size, middle: t.y + size * 0.45 };
  });
  const layer = (geometry, paint, count, order = 0) => {
    const mesh = new THREE.Mesh(instanced(geometry, count), paint); mesh.frustumCulled = false; mesh.renderOrder = order; object.add(mesh);
    return { mesh, room: count, used: 0 };
  };
  const steps = [0, 1, 2, 3].map((k) => [0, 1, 2].map((v) => {
    const count = plan.near.filter((t) => t.k === k && t.v === v).length + (k < 2 ? 60 : 0), full = layer(species.near[k][v].geometry(), paints[k], count);
    return [full, species.mid[k] ? layer(species.mid[k][v].geometry(), paints[k], count) : full];
  }));
  const card = new THREE.BufferGeometry(); card.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); card.setIndex([0, 1, 2, 0, 2, 3]);
  const pictures = layer(card, pictureMaterial(sheets, models.length * TILTS.length), list.length), layers = [...new Set(steps.flat(2)), pictures];

  const add = (l, t, size, fade, last) => {
    if (l.used >= l.room) return;
    const i = l.used++ * 4, { iPos, iVar } = l.mesh.geometry.attributes;
    iPos.array[i] = t.x; iPos.array[i + 1] = t.y; iPos.array[i + 2] = t.z; iPos.array[i + 3] = size;
    iVar.array[i] = t.r; iVar.array[i + 1] = t.t; iVar.array[i + 2] = fade; iVar.array[i + 3] = last;
  };
  const layerOf = (t, step) => step === 2 ? pictures : steps[t.k][t.v][step];
  const draw = (t, step, fade) => add(layerOf(t, step), t, step === 2 ? t.size : t.s, fade, t.model);
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), was = new THREE.Vector3(Infinity, 0, 0); let clock = 0;
  return {
    object,
    /** Chooses how to draw each tree for this camera. A tree that changes step dissolves over a moment, then stands still. */
    update(camera, time) {
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const e = camera.position, cut = !(was.distanceTo(e) < JUMP), dt = Math.max(0, time - clock) / DISSOLVE_TIME;
      was.copy(e); clock = time; for (const l of layers) l.used = 0;
      for (const t of list) {
        ball.center.set(t.x, t.middle, t.z); ball.radius = t.size * 0.75;
        const d = ball.center.distanceTo(e), late = 1 + SLACK * (t.step === undefined ? 0 : 1);
        let step = t.step ?? 0;
        if (step === 0 && d > near * late) step = 1;
        if (step === 1 && d > mid * late) step = 2;
        if (step === 2 && d < mid / late) step = 1;
        if (step === 1 && d < near / late) step = 0;
        const seen = frustum.intersectsSphere(ball);
        if (step !== t.step) { t.from = t.step; t.step = step; t.blend = 0; }
        t.blend = cut || !seen || t.from === undefined ? 1 : Math.min(1, t.blend + dt);
        if (!seen) continue;
        if (t.blend < 1 && layerOf(t, t.from) !== layerOf(t, step)) { draw(t, t.from, 2 + t.blend); draw(t, step, t.blend); } else draw(t, step, 1);
      }
      for (const { mesh, used } of layers) {
        mesh.geometry.instanceCount = used; mesh.visible = used > 0;
        if (used) for (const a of [mesh.geometry.attributes.iPos, mesh.geometry.attributes.iVar]) { a.clearUpdateRanges(); a.addUpdateRange(0, used * 4); a.needsUpdate = true; }
      }
    },
    dispose() {
      for (const { mesh } of layers) { mesh.geometry.dispose(); mesh.material.dispose(); }
      for (const m of models) m.geometry.dispose(); for (const s of sheets) s.dispose();
    },
  };
}
