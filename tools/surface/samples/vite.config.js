import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// npx vite tools/surface/samples          look at the materials while working on them
// npx vite build tools/surface/samples    a stand-alone copy in .cache/surface-samples/
export default defineConfig({
  base: './',
  publicDir: here('../../../public'),
  build: { target: 'es2022', outDir: here('../../../.cache/surface-samples'), emptyOutDir: true, chunkSizeWarningLimit: 900 },
});
