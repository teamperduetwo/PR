import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp';
await MeshoptDecoder.ready; const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(`out/${process.argv[2]}.glb`);
for (const t of d.getRoot().listTextures()) await sharp(t.getImage()).jpeg().toFile(`shots/tex_${t.getName()}.jpg`);
