import { defineConfig } from 'vite';

// Relative base, so the built page works from any folder or static host.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
