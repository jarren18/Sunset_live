import { defineConfig } from 'vitest/config'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// Four test projects:
//   unit   – pure modules from app/src/shared (Node)
//   store  – the shared Svelte store and, later, components (a browser-like page, so Svelte runs as in the browser)
//   worker – the API, run inside Cloudflare's runtime with a real local D1, R2 and Durable Objects
//   sync   – the real sync engine as several devices against a local `wrangler dev` (Node)
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], exclude: ['tests/unit/**/*.svelte.test.ts'], environment: 'node' } },
      { plugins: [svelte()], resolve: { conditions: ['browser'] }, test: { name: 'store', include: ['tests/unit/**/*.svelte.test.ts'], environment: 'happy-dom' } },
      {
        plugins: [cloudflareTest(async () => ({
          wrangler: { configPath: './wrangler.jsonc' },
          miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations'), ALLOW_TEST_LIBRARIES: '1' } },
        }))],
        test: { name: 'worker', include: ['tests/worker/**/*.test.ts'], setupFiles: ['tests/worker/setup.ts'] },
      },
      {
        test: {
          name: 'sync', include: ['tests/sync/**/*.test.ts'], environment: 'node',
          testTimeout: 120_000, hookTimeout: 180_000, fileParallelism: false,
        },
      },
    ],
  },
})
