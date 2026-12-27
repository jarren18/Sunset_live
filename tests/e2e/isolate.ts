import type { BrowserContext } from '@playwright/test'

// Tests against a deployed site (E2E_BASE_URL) never use that site's own song list. Each run gets a throwaway library,
// a copy of the site's songs, and the test browsers are told that it is the one everyone shares.
// Only staging can create one (ALLOW_TEST_LIBRARIES in wrangler.jsonc), so the tests refuse to run against the live site.

// Playwright's globalSetup: makes the library once per run.
export default async function setup() {
  const base = process.env.E2E_BASE_URL?.replace(/\/$/, '')
  if (!base) return
  const post = async (path: string, body: unknown, key?: string): Promise<any> => {
    const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) })
    if (!r.ok) throw Error(`${path} answered ${r.status}: this site has no test libraries (only staging does), so the browser tests don't run against it`)
    return r.json()
  }
  const site = await post('/api/site', {})
  const rows = site.id ? (await post('/api/sync', { lib: site.id, cursor: '0:', changes: [] }, site.key)).rows.filter((s: any) => !s.deleted) : []
  const songs = rows.map(({ version, deleted, uid, ...s }: any) => ({ ...s, on: true, uid: crypto.randomUUID() }))
  const lib = await post('/api/libraries', { name: '自动测试', songs })
  if (!lib.id || lib.id === site.id) throw Error('no separate test library')
  process.env.E2E_LIBRARY = JSON.stringify({ id: lib.id, key: lib.key })
}

export const testLibrary = (): { id: string; key: string } | null => JSON.parse(process.env.E2E_LIBRARY || 'null')

// Call before the first page of a new browser context loads.
export async function isolate(ctx: BrowserContext) {
  const lib = testLibrary()
  if (lib) await ctx.route('**/api/site', r => r.fulfill({ json: lib }))
}
