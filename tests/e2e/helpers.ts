import { expect, type Browser, type Page } from '@playwright/test'

// Opens the app and waits until it has joined the cloud library. Returns the page errors seen from then on.
export async function openApp(page: Page) {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('/')
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 30_000 })
  return errors
}

// A second, separate device: its own storage and its own sync engine.
export async function newDevice(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  const errors = await openApp(page)
  return { ctx, page, errors }
}

// Runs code in the page's global scope, like the page's own onclick handlers (its state is in script-level variables).
export const run = (page: Page, code: string): Promise<any> => page.evaluate(c => {
  let f: Function
  try { f = new Function('return (' + c + ')') } catch { f = new Function(c) } // an expression, or statements
  return f()
}, code)
