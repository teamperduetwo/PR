import { SurfaceLibrary, surfaceInfo, surfaceNames } from './library.js';

export { SurfaceLibrary, surfaceInfo, surfaceNames };

/**
 * Surface team: textures, materials, shaders.
 *
 * Any mesh whose material is named `surface:<name>`, such as `surface:timber-beam`, gets the painted
 * surface of that name. Options for SurfaceLibrary.material go in the material's userData.surface
 * (in a GLB: the material's extras). The material's own color stays as the dye.
 */
export async function apply({ scene, assets }) {
  const wanted = new Map(); // material to replace -> surface name
  const meshes = [];
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    let found = false;
    for (const material of [mesh.material].flat()) {
      const name = surfaceOf(material);
      if (!name) continue;
      wanted.set(material, name);
      found = true;
    }
    if (found) meshes.push(mesh);
  });
  if (!wanted.size) return undefined;

  const library = new SurfaceLibrary(assets);
  await library.load(new Set(wanted.values()));
  const painted = new Map();
  for (const [material, name] of wanted) {
    painted.set(material, library.material(name, {
      color: `#${material.color.getHexString()}`,
      side: material.side,
      vertexColors: material.vertexColors,
      ...material.userData.surface,
    }));
  }
  const swap = (material) => painted.get(material) ?? material;
  for (const mesh of meshes) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  for (const material of painted.keys()) material.dispose();
  return { dispose: () => library.dispose() };
}

function surfaceOf(material) {
  if (material.userData.surfaceUniforms) return null; // already painted
  const [prefix, name] = material.name.split(':');
  return prefix === 'surface' && surfaceNames.includes(name) ? name : null;
}
