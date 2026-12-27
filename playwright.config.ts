import { defineConfig } from '@playwright/test'

// Browser tests against a local Worker (scripts/e2e-server.mjs). Locally they use the installed Edge;
// in CI, Playwright's Chromium. Screenshot tests (@visual) compare against Windows baselines, so CI skips them.
// E2E_BASE_URL runs them against a deployed site instead (staging only), on a throwaway copy of its song list.
const port = process.env.E2E_PORT || '8788'
const remote = process.env.E2E_BASE_URL
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/isolate.ts', // a deployed site: a throwaway song library for this run
  timeout: remote ? 300_000 : 90_000, // a deployed site: several fresh browsers per test over a real connection
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: remote || `http://127.0.0.1:${port}`,
    channel: process.env.CI ? undefined : 'msedge',
    viewport: { width: 1440, height: 900 },
  },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.005, animations: 'disabled' } },
  snapshotPathTemplate: '{testDir}/{testFileName}-snapshots/{arg}-{platform}{ext}',
  // Screenshots first, on fresh data: the other tests edit the shared song list.
  projects: [
    { name: 'visual', testMatch: /visual\.spec\.ts/ },
    { name: 'app', testMatch: /app\.spec\.ts/, dependencies: ['visual'] },
  ],
  webServer: remote ? undefined : {
    command: 'npm run build && node scripts/e2e-server.mjs',
    url: `http://127.0.0.1:${port}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: { E2E_PORT: port },
  },
})
