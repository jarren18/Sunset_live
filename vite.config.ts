import { defineConfig } from 'vite'

// The site is built from app/ into dist/, which the Worker serves as static assets.
// scripts/postbuild.mjs then writes dist/sw.js (the offline cache list) from the built files.
export default defineConfig({
  root: 'app',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0, // backgrounds stay separate, cacheable files
    target: 'es2022',
  },
  worker: { format: 'es' },
})
