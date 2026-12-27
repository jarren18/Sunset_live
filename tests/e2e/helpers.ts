import { expect, type Browser, type Page } from '@playwright/test'
import { isolate, testLibrary } from './isolate'

// A deployed site (E2E_BASE_URL) over a real connection: a fresh browser downloads the backgrounds and every picture
// before 云端已同步, which can take a minute on a slow line.
export const remote = !!process.env.E2E_BASE_URL

// Opens the app and waits until it has joined the cloud library. Returns the page errors seen from then on.
export async function openApp(page: Page) {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await isolate(page.context())
  await page.goto('/')
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: remote ? 90_000 : 30_000 })
  const lib = testLibrary() // on a deployed site: stop before touching anything if this is not the throwaway library
  if (lib) expect(await run(page, 'sunset.library()')).toBe(lib.id)
  return errors
}

// A second, separate device: its own storage and its own sync engine.
export async function newDevice(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errors = await openApp(page)
  return { ctx, page, errors }
}

// Runs code in the page's global scope. Tests read state from the shared store (`app`, state/app.svelte.ts) and do
// things through the page's buttons and keys; the few calls into page functions set up situations a user cannot
// make on demand (another device's edit, a race), and change as Phase 3 moves those areas.
export const run = (page: Page, code: string): Promise<any> => page.evaluate(c => {
  let f: Function
  try { f = new Function('return (' + c + ')') } catch { f = new Function(c) } // an expression, or statements
  return f()
}, code)

const num = (n: number) => String(n).padStart(2, '0')

// A tab in the top bar: 现场 互动 曲库 画面 设置.
export const tab = (page: Page, name: string) => page.locator('#nav button', { hasText: name }).click()

// Readies song `no` in 预备歌曲 the way a user does: find it in the song list (search box) and click it.
// The shared test library may have it switched off by an earlier test; then it is switched on on this device only.
export async function prepare(page: Page, no: number) {
  await run(page, `app.db.songs.find(s=>s.id===${no}).on=true`)
  const search = page.locator('#search')
  await search.fill(num(no))
  await page.locator('#pool button').filter({ has: page.locator('b', { hasText: new RegExp('^' + num(no) + '$') }) }).click()
  await search.fill('')
  await expect.poll(() => run(page, 'app.prep')).toBe(no)
}

// Opens the editor for song `no` from 曲库, where every song is listed.
export async function editSong(page: Page, no: number) {
  await tab(page, '曲库')
  await page.locator('#body .row').filter({ hasText: new RegExp('^' + num(no) + '　') }).getByRole('button', { name: '编辑' }).click()
  await expect(page.locator('#editor')).toBeVisible()
}

// Types new lyrics for song `no` in the editor and saves.
export async function setLyrics(page: Page, no: number, text: string) {
  await editSong(page, no)
  await page.locator('#elyrics').fill(text)
  await page.locator('#form button.hot').first().click()
  await expect(page.locator('#editor')).toBeHidden()
}

// Opens the LED window with the header button. Returns the LED page once it has loaded /led.
export async function openLED(page: Page) {
  const [led] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: '打开 LED ↗' }).click()])
  await led.waitForURL(/\/led\?c=/)
  return led
}
