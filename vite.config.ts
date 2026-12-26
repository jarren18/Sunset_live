import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { resolve } from 'node:path'

// The site is built from app/ into dist/, which the Worker serves as static assets.
// Two pages: the control page (index.html) and the LED page (led.html, served at /led).
// scripts/postbuild.mjs then writes dist/sw.js (the offline cache list) from the built files.
export default defineConfig({
  root: 'app',
  plugins: [svelte()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    assetsInlineLimit: 0, // backgrounds stay separate, cacheable files
    target: 'es2022',
    rollupOptions: { input: { main: resolve(__dirname, 'app/index.html'), led: resolve(__dirname, 'app/led.html') } },
  },
  worker: { format: 'es' },
})
