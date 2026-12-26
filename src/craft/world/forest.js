// Draws many trees cheaply: full models nearby, light models further out, painted-on-the-fly pictures far away.
import * as THREE from 'three';
import { patch } from './shared.js';
import { growAll, SPECIES } from './treeShapes.js';

const VIEWS = 8, CELL = 256;
const PRESET = { low: { near: 12, mid: 42, max: 900 }, medium: { near: 19, mid: 62, max: 1400 }, high: { near: 28, mid: 95, max: 1800 } };

// Trunk sway grows with height; the same offset is used by wood, leaves and shadows.
const SWAY = /* glsl */`
vec3 sway(vec3 w, vec3 root, float scale){
  float h = max(0.0, w.y - root.y);
  vec3 air = windAt(root.xz, uWind, uTravel);
  float phase = uTime * 1.15 + root.x * 0.35 + root.z * 0.21;
  float k = h * h * 0.00125 / (0.6 + scale * 0.4);
  vec2 push = air.xy * (0.30 + 0.16 * sin(phase)) + vec2(-air.y, air.x) * 0.10 * sin(phase * 0.63 + 1.0);
  return vec3(w.x + push.x * k, w.y - dot(push, push) * k * 0.02, w.z + push.y * k);
}`;

const FADE = /* glsl */`
  float dn = ign(gl_FragCoord.xy);
  if (vFade > 1.5 ? dn < vFade - 2.0 : dn >= vFade) discard;`;

// aTree: x fade (0..1 arriving, 2..3 leaving), y hue, z picture row, w turn
const LEAF_VERTEX = /* glsl */`
  float ts = length(instanceMatrix[0].xyz); vec3 root = instanceMatrix[3].xyz;
  wPos = (instanceMatrix * vec4(position, 1.0)).xyz;
  vec3 camX = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camY = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float fl = uTime * (2.1 + aLeaf.y) + aLeaf.y * 40.0 + root.x;
  vec3 airL = windAt(root.xz + position.xz, uWind, uTravel); float str = length(airL.xy);
  float tw = sin(fl) * 0.030 * str; vec2 co = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * aCorner.xy;
  wPos += (camX * co.x + camY * co.y) * ts;
  wPos.y += (1.0 - aCorner.z) * aLeaf.z * sin(fl * 0.8 + position.y) * 0.018 * str * ts;
  wPos = sway(wPos, root, ts);
  wPos.xz += airL.xy * 0.010 * sin(fl * 1.3 + position.x * 2.0) * aCorner.z;
  wNrm = normalize(mat3(instanceMatrix) * normal);
  vFade = aTree.x; vLeafUv = uv;`;
const LEAF_VARS = 'attribute vec3 aCorner; attribute vec3 aLeaf; attribute vec4 aTree; varying vec2 vLeafUv; varying float vFade;';

function leafMaterial(shared, atlas, tints, key) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  return patch(m, shared, {
    key: 'leaves', shadowLift: 1.6, uniforms: { uLeaves: { value: atlas }, uTintA: { value: new THREE.Vector3(...tints[0]) }, uTintB: { value: new THREE.Vector3(...tints[1]) } },
    vertexPars: `${LEAF_VARS} varying vec3 vLeaf; ${SWAY}`,
    vertex: `${LEAF_VERTEX} vLeaf = vec3(aLeaf.x, aLeaf.y, aTree.y);`,
    pars: 'uniform sampler2D uLeaves; uniform vec3 uTintA; uniform vec3 uTintB; varying vec2 vLeafUv; varying float vFade; varying vec3 vLeaf;',
    color: /* glsl */`
      ${FADE}
      if (leafAlpha(uLeaves, vLeafUv, vec2(2048.0, 1024.0)) < 0.45) discard;
      vec3 leafTex = texture2D(uLeaves, vLeafUv).rgb;
      vec3 tint = mix(uTintA, uTintB, clamp(vLeaf.y * 0.45 + vLeaf.z * 0.75 - 0.1, 0.0, 1.0));
      diffuseColor.rgb = tint * leafTex * 1.75 * mix(vec3(0.62, 0.74, 0.80), vec3(1.0), vLeaf.x) * (0.45 + 0.55 * vLeaf.x);
      gThrough = 0.75 * vLeaf.x * vLeaf.x; gThroughTint = vec3(1.12, 1.12, 0.55); gWrap = 0.42;`,
  });
}

function leafDepthMaterial(shared, atlas) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  return patch(m, shared, {
    key: 'leaves-depth', depth: true, uniforms: { uLeaves: { value: atlas } }, vertexPars: `${LEAF_VARS} ${SWAY}`, vertex: LEAF_VERTEX,
    pars: 'uniform sampler2D uLeaves; varying vec2 vLeafUv; varying float vFade;', color: 'if (leafAlpha(uLeaves, vLeafUv, vec2(2048.0, 1024.0)) < 0.45) discard;',
  });
}

const WOOD_VERTEX = /* glsl */`
  float ts = length(instanceMatrix[0].xyz); vec3 root = instanceMatrix[3].xyz;
  wPos = sway((instanceMatrix * vec4(position, 1.0)).xyz, root, ts);
  wNrm = normalize(mat3(instanceMatrix) * normal);`;

function woodMaterial(shared, bark) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  return patch(m, shared, {
    key: `wood-${bark}`, foliage: false,
    vertexPars: `attribute vec4 aTree; varying vec2 vBark; varying float vFade; varying float vUp; ${SWAY}`,
    vertex: `${WOOD_VERTEX} vBark = uv; vFade = aTree.x; vUp = position.y;`,
    pars: 'varying vec2 vBark; varying float vFade; varying float vUp;',
    color: /* glsl */`
      ${FADE}
      vec2 b = vBark; vec3 col; float ridge;
      ${{
    0: 'ridge = texture2D(uNoise, b * vec2(0.36, 0.075)).b * 0.6 + texture2D(uNoise, b * vec2(0.11, 0.05)).g * 0.5; col = mix(vec3(0.048,0.032,0.020), vec3(0.215,0.155,0.098), smoothstep(0.32, 0.74, ridge));',
    1: `ridge = texture2D(uNoise, b * vec2(0.05, 0.42)).b; float scar = smoothstep(0.60, 0.70, ridge) * smoothstep(0.42, 0.60, texture2D(uNoise, b * vec2(0.09, 0.06)).g);
         col = mix(vec3(0.60,0.55,0.47), vec3(0.80,0.765,0.69), texture2D(uNoise, b * vec2(0.03, 0.2)).g); col = mix(col, vec3(0.055,0.045,0.038), max(scar, smoothstep(1.5, 0.0, vUp + ridge) * 0.85));`,
    2: 'ridge = texture2D(uNoise, b * vec2(0.2, 0.09)).b; col = mix(vec3(0.075,0.058,0.042), vec3(0.225,0.185,0.140), ridge);',
    3: `ridge = texture2D(uNoise, b * vec2(0.17, 0.07)).a; col = mix(vec3(0.10,0.050,0.028), vec3(0.30,0.165,0.092), smoothstep(0.2, 0.6, ridge));
         col = mix(col, mix(vec3(0.38,0.145,0.045), vec3(0.62,0.29,0.105), texture2D(uNoise, b * vec2(0.08, 0.13)).g), smoothstep(3.0, 7.5, vUp));`,
    4: 'ridge = texture2D(uNoise, b * vec2(0.2, 0.12)).a; col = mix(vec3(0.045,0.030,0.022), vec3(0.165,0.108,0.074), smoothstep(0.15, 0.6, ridge));',
  }[bark]}
      float moss = smoothstep(0.50, 0.72, texture2D(uNoise, b * vec2(0.07, 0.05) + 0.3).g + 0.30 * smoothstep(2.4, 0.0, vUp)) * ${bark === 1 ? '0.25' : '0.75'};
      col = mix(col, vec3(0.085, 0.125, 0.022), moss * smoothstep(4.5, 0.5, vUp));
      diffuseColor.rgb = col * mix(0.55, 1.0, smoothstep(0.0, 0.9, vUp)) * mix(1.0, 0.62, smoothstep(3.0, 9.0, vUp));`,
    normal: 'normal = normalize(normal + vec3(dFdx(ridge), dFdy(ridge), 0.0) * -0.9 * smoothstep(40.0, 8.0, length(vViewPosition)));',
  });
}
function woodDepthMaterial(shared) {
  return patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), shared, { key: 'wood-depth', depth: true, vertexPars: SWAY, vertex: WOOD_VERTEX, color: '' });
}

/** Photographs every tree model from eight sides into two pictures: colour and normals. */
function bakePictures(renderer, models, atlas) {
  const target = () => {
    const t = new THREE.WebGLRenderTarget(VIEWS * CELL, models.length * CELL, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    t.texture.anisotropy = 2; return t;
  };
  const colour = target(), normals = target(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera();
  const material = (leafy) => new THREE.ShaderMaterial({
    side: leafy ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { uLeaves: { value: atlas }, uNormals: { value: 0 }, uBark: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */`
      ${leafy ? 'attribute vec3 aCorner; attribute vec3 aLeaf;' : ''} varying vec2 vU; varying vec3 vN; varying vec3 vL;
      void main(){ vU = uv; vN = normal; vL = ${leafy ? 'aLeaf' : 'vec3(position.y, 0.0, 0.0)'};
        vec4 v = viewMatrix * vec4(position, 1.0); ${leafy ? 'v.xy += aCorner.xy;' : ''} gl_Position = projectionMatrix * v; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uLeaves; uniform float uNormals; uniform vec3 uBark; varying vec2 vU; varying vec3 vN; varying vec3 vL;
      void main(){
        ${leafy ? 'if (texture2D(uLeaves, vU).a < 0.4) discard; vec3 c = texture2D(uLeaves, vU).rgb * mix(vec3(0.62, 0.74, 0.80), vec3(1.0), vL.x) * (0.45 + 0.55 * vL.x);' : 'vec3 c = uBark * mix(1.0, 0.6, smoothstep(3.0, 9.0, vL.x));'}
        // Leaves store shade in every channel and are tinted later; wood is marked by low alpha.
        gl_FragColor = uNormals > 0.5 ? vec4(normalize(vN) * 0.5 + 0.5, 1.0) : vec4(sqrt(c), ${leafy ? '1.0' : '0.8'});
      }`,
  });
  const leafMat = material(true), woodMat = material(false);
  const BARK = [[0.13, 0.095, 0.06], [0.66, 0.62, 0.55], [0.15, 0.12, 0.09], [0.40, 0.19, 0.075], [0.10, 0.068, 0.046]];
  const keep = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.autoUpdate };
  renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
  models.forEach((m, row) => {
    const S = Math.max(m.height, m.extent * 2) * 1.05; m.frame = S;
    const leaves = new THREE.Mesh(m.levels[0].leaves, leafMat), wood = new THREE.Mesh(m.levels[0].wood, woodMat);
    leaves.frustumCulled = wood.frustumCulled = false; scene.add(leaves, wood);
    woodMat.uniforms.uBark.value.set(...BARK[m.sp.bark]);
    cam.left = -S / 2; cam.right = S / 2; cam.top = S / 2; cam.bottom = -S / 2; cam.near = 0.1; cam.far = S * 4; cam.updateProjectionMatrix();
    for (const [pass, t] of [colour, normals].entries()) {
      leafMat.uniforms.uNormals.value = woodMat.uniforms.uNormals.value = pass;
      for (let v = 0; v < VIEWS; v++) {
        const a = v / VIEWS * Math.PI * 2;
        cam.position.set(Math.sin(a) * S * 2, S / 2, Math.cos(a) * S * 2); cam.lookAt(0, S / 2, 0);
        t.viewport.set(v * CELL, row * CELL, CELL, CELL); t.scissor.copy(t.viewport); t.scissorTest = true;
        renderer.setRenderTarget(t); if (v === 0 && row === 0) { t.scissorTest = false; renderer.setRenderTarget(t); renderer.clear(); t.scissorTest = true; renderer.setRenderTarget(t); }
        renderer.render(scene, cam);
      }
    }
    scene.remove(leaves, wood);
  });
  renderer.setRenderTarget(keep.target); renderer.autoClear = keep.auto; renderer.setClearColor(keep.colour, keep.alpha); renderer.shadowMap.autoUpdate = keep.shadow;
  leafMat.dispose(); woodMat.dispose();
  return { colour, normals };
}

function pictureMaterial(shared, pictures, models) {
  const tints = models.map((m) => m.sp.tints), rows = models.length;
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  return patch(m, shared, {
    key: `pictures-${rows}`,
    uniforms: { uPicC: { value: pictures.colour.texture }, uPicN: { value: pictures.normals.texture }, uTA: { value: tints.map((t) => new THREE.Vector3(...t[0])) }, uTB: { value: tints.map((t) => new THREE.Vector3(...t[1])) } },
    vertexPars: `attribute vec4 aTree; uniform vec3 uTA[${rows}]; uniform vec3 uTB[${rows}]; varying vec4 vP; varying vec3 vTint; varying vec2 vTurn; varying float vFade; ${SWAY}`,
    vertex: /* glsl */`
      vec3 root = instanceMatrix[3].xyz; float ts = instanceMatrix[0][0];
      vec2 to = normalize(cameraPosition.xz - root.xz); vec3 side = vec3(to.y, 0.0, -to.x);
      wPos = sway(root + side * position.x * ts + vec3(0.0, position.y * ts, 0.0), root, 1.0);
      float seen = (atan(to.x, to.y) - aTree.w) / 6.2831853 * ${VIEWS}.0;
      float pick = floor(seen + 0.5 + (fract(aTree.y * 91.0) - 0.5) * 0.5); pick = mod(pick, ${VIEWS}.0);
      vP = vec4((pick + position.x + 0.5) / ${VIEWS}.0, (aTree.z + clamp(position.y, 0.012, 0.985)) / ${rows}.0, position.y, 0.0);
      int row = int(aTree.z + 0.5); vTint = mix(uTA[row], uTB[row], clamp(aTree.y * 0.75 + 0.12, 0.0, 1.0));
      vTurn = vec2(sin(aTree.w), cos(aTree.w)); vFade = aTree.x; wNrm = vec3(0.0, 1.0, 0.0);`,
    pars: 'uniform sampler2D uPicC; uniform sampler2D uPicN; varying vec4 vP; varying vec3 vTint; varying vec2 vTurn; varying float vFade;',
    color: /* glsl */`
      ${FADE}
      vec4 pic = texture2D(uPicC, vP.xy);
      if (leafAlpha(uPicC, vP.xy, vec2(${VIEWS * CELL}.0, ${rows * CELL}.0)) < 0.42) discard;
      vec3 pc = pic.rgb / max(pic.a, 0.05); pc *= pc;
      float shadeV = clamp(dot(pc, vec3(0.6)), 0.0, 1.0);
      bool isWood = pic.a > 0.74 && pic.a < 0.86 && pc.r > pc.g * 1.02;
      diffuseColor.rgb = isWood ? pc * 0.64 : pc * vTint * 1.75;
      gThrough = isWood ? 0.0 : 0.5 * smoothstep(0.15, 0.6, shadeV); gThroughTint = vec3(1.12, 1.12, 0.55); gWrap = 0.42;`,
    normal: /* glsl */`
      vec3 pn = texture2D(uPicN, vP.xy).rgb * 2.0 - 1.0;
      pn = vec3(pn.x * vTurn.y + pn.z * vTurn.x, pn.y, -pn.x * vTurn.x + pn.z * vTurn.y);
      normal = normalize(mat3(viewMatrix) * normalize(pn + vec3(0.0, 0.05, 0.0)));`,
  });
}

/** plants: [{ species, x, y, z, scale, turn, hue }] */
export function createForest({ plants, shared, renderer, atlas, quality }) {
  const q = PRESET[quality], models = growAll(), group = new THREE.Group(); group.name = 'forest';
  const bySpecies = {}; models.forEach((m, i) => (bySpecies[m.species] ||= []).push(i));
  const list = plants.map((p, i) => { const own = bySpecies[p.species]; return { ...p, model: own[i % own.length] }; });
  const leafDepth = leafDepthMaterial(shared, atlas), woodDepth = woodDepthMaterial(shared), woods = {}, sets = [];

  const instanced = (geometry, material, count, depth, cast) => {
    const g = geometry.clone(), tree = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aTree', tree);
    const mesh = new THREE.InstancedMesh(g, material, count); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.count = 0;
    if (depth) mesh.customDepthMaterial = depth;
    group.add(mesh); return mesh;
  };
  const counts = models.map((_, i) => list.filter((p) => p.model === i).length);
  models.forEach((m, i) => {
    const wood = woods[m.sp.bark] ||= woodMaterial(shared, m.sp.bark), leaf = m.leafMat = i && models[i - 1].species === m.species ? models[i - 1].leafMat : leafMaterial(shared, atlas, m.sp.tints);
    sets.push(m.levels.map((l, level) => {
      const n = Math.max(1, Math.min(counts[i], level ? 400 : 90));
      const a = instanced(l.leaves, leaf, n, leafDepth, true), b = instanced(l.wood, wood, n, woodDepth, true);
      a.name = `${m.species}-leaves-${level}`; b.name = `${m.species}-wood-${level}`;
      return { parts: [a, b], n: 0, cap: n };
    }));
  });
  const pictures = bakePictures(renderer, models, atlas);
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const far = { parts: [instanced(quad, pictureMaterial(shared, pictures, models), list.length + 1, null, false)], n: 0, cap: list.length + 1 };
  far.parts[0].name = 'tree-pictures';

  for (const p of list) {
    const m = models[p.model], c = Math.cos(p.turn) * p.scale, s = Math.sin(p.turn) * p.scale;
    p.radius = m.frame * 0.72 * p.scale; p.mid = p.y + m.frame * 0.5 * p.scale; p.reach = m.sp.shrub ? 0.55 : 1;
    p.m = [c, 0, -s, 0, 0, p.scale, 0, 0, s, 0, c, 0, p.x, p.y, p.z, 1];
    const f = m.frame * p.scale; p.f = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, f, 0, p.x, p.y, p.z, 1];
  }
  const put = (set, p, matrix, fade) => {
    if (set.n >= set.cap) return false;
    const i = set.n++;
    for (const mesh of set.parts) { mesh.instanceMatrix.array.set(matrix, i * 16); const t = mesh.geometry.attributes.aTree.array, k = i * 4; t[k] = fade; t[k + 1] = p.hue; t[k + 2] = p.model; t[k + 3] = p.turn; }
    return true;
  };
  const sphere = new THREE.Sphere();
  return {
    object: group, models, list, pictures,
    cull(camera, frustum) {
      for (const s of sets) for (const l of s) l.n = 0; far.n = 0;
      const e = camera.position;
      for (const p of list) {
        const d = Math.hypot(p.x - e.x, p.mid - e.y, p.z - e.z), A = q.near * p.reach, B = q.mid * p.reach;
        if (d > q.max) continue;
        sphere.center.set(p.x, p.mid, p.z); sphere.radius = p.radius;
        // Trees just out of view still throw shadows into it.
        if (!frustum.intersectsSphere(sphere) && d > 34) continue;
        const band = 0.07, set = sets[p.model];
        const f1 = Math.min(1, Math.max(0, (d - A) / (A * band))), f2 = Math.min(1, Math.max(0, (d - B) / (B * band)));
        let shown = f1 >= 1 || put(set[0], p, p.m, f1 > 0 ? 2 + f1 : 1);
        if ((f1 > 0 || !shown) && f2 < 1) shown = put(set[1], p, p.m, f2 > 0 ? 2 + f2 : shown && f1 < 1 ? f1 : 1) || shown;
        if (f2 > 0 || !shown) put(far, p, p.f, shown && f2 < 1 ? f2 : 1);
      }
      for (const s of [...sets.flat(), far]) for (const mesh of s.parts) {
        mesh.count = s.n; mesh.visible = s.n > 0; if (!s.n) continue;
        for (const a of [mesh.instanceMatrix, mesh.geometry.attributes.aTree]) { a.clearUpdateRanges(); a.addUpdateRange(0, s.n * a.itemSize); a.needsUpdate = true; }
      }
    },
    dispose() { group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); o.dispose?.(); } }); leafDepth.dispose(); woodDepth.dispose(); pictures.colour.dispose(); pictures.normals.dispose(); },
  };
}
export { SPECIES };
