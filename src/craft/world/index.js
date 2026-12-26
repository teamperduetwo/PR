import { MeshDepthMaterial, RGBADepthPacking } from 'three';
import { createNature } from './nature.js';
import { landFromVillage } from './villageLand.js';
import * as layout from '../../pieces/village/valley/world.js';

/** Which of the village's own meshes the shared landscape replaces, told apart by what they carry. */
function sceneryOf(mesh) {
  const a = mesh.geometry.attributes;
  if (a.far) return mesh.frustumCulled ? 'ground' : null; // the far ring, with its snowy peaks, stays
  if (a.iR) return 'grass';
  if (a.tone && a.iPos) return 'trees';
  if (a.iC) return 'flowers';
  return mesh.geometry.type === 'PlaneGeometry' ? 'water' : null;
}

/** Lets the village's own meshes throw shadows on the new landscape. */
function castShadows(village) {
  for (const mesh of village.children) {
    if (!mesh.isMesh || sceneryOf(mesh)) continue;
    const a = mesh.geometry.attributes;
    if (a.gi) mesh.castShadow = true;
    if (!a.tone) continue;
    // The old rowan: cut its shadow out along the painted leaves.
    mesh.castShadow = true;
    const depth = mesh.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: 2 });
    depth.onBeforeCompile = (s) => {
      s.uniforms.uLeaf = mesh.material.uniforms.uLeaf;
      s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec4 tone; varying vec3 vCut;\nvoid main() { vCut = vec3(uv, tone.b);');
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D uLeaf; varying vec3 vCut;\nvoid main() { if (vCut.x >= 0.0 && vCut.z < 0.5 && texture2D(uLeaf, vCut.xy).a < 0.4) discard;');
    };
  }
}

/** World team: terrain, foliage, water. */
export async function apply({ scene, camera, focus, env, renderer, quality, breathe, pieces }) {
  const { world, dragon } = pieces;
  if (world?.object.name !== 'village' || world.keepsScenery) return undefined; // it brings its own land
  env.fogDensity = 0.0012; // until the Light team's shared haze arrives, close to the valley's own
  const nature = await createNature({ land: { ...landFromVillage(layout), horizon: false }, env, renderer, quality, breathe });
  scene.add(nature.object);
  const hide = () => { for (const m of world.object.children) if (m.isMesh && sceneryOf(m)) m.visible = false; };
  castShadows(world.object);
  const pushers = [{ position: focus, radius: 0.75 }];
  if (dragon) pushers.push({ position: dragon.object.position, radius: 1.7 });
  pushers.push({ position: camera.position, radius: 1.5 }); // keeps tall wheat out of the lens
  const update = (dt) => { hide(); nature.setPushers(pushers); nature.update(dt, camera); };
  update(0);
  return { update, dispose() { scene.remove(nature.object); nature.dispose(); } };
}
