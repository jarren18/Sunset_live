import { test, expect, type Page } from '@playwright/test'
import { openApp } from './helpers'

// Screenshots of every screen, compared with baselines taken before the move to the new project structure.
// The status text (#link) changes on its own, so it is masked.
test.describe('@visual same look', () => {
  test.skip(!!process.env.CI, 'baselines are Windows screenshots')

  const shot = async (page: Page, name: string) => {
    await page.evaluate(() => { document.getElementById('toast')!.textContent = '' })
    await page.waitForTimeout(700)
    await expect(page).toHaveScreenshot(name + '.png', { fullPage: true, mask: [page.locator('#link')] })
  }

  test('tabs, slides, dialogs and the LED window', async ({ page, context }) => {
    const errors = await openApp(page)
    await page.waitForTimeout(1500)
    for (let t = 0; t < 5; t++) {
      // `tab` is a script-level variable, not a window property: set it the way the page's own buttons do.
      await page.evaluate(t => { new Function(`tab=${t};render();scrollTo(0,0)`)() }, t)
      await shot(page, 'tab' + t)
    }
    await page.evaluate(() => new Function('tab=0;render();demo()')())
    await page.waitForTimeout(800)
    await shot(page, 'lyrics')
    await page.evaluate(() => new Function("project({type:'menu',title:'自由点歌　1 / 4',items:db.songs.slice(0,8)})")())
    await page.waitForTimeout(900)
    await shot(page, 'menu')
    await page.evaluate(() => new Function('edit(2)')())
    await shot(page, 'editor')
    await page.evaluate(() => new Function('dirty=false;cancelEdit()')())
    await page.evaluate(() => new Function('config()')())
    await page.waitForTimeout(900)
    await shot(page, 'fxpanel')
    await page.evaluate(() => new Function('fxpanel.close();send("home")')())
    const [led] = await Promise.all([context.waitForEvent('page'), page.evaluate(() => new Function('openLED()')())])
    await led.setViewportSize({ width: 1120, height: 630 })
    await led.waitForTimeout(1500)
    await expect(led).toHaveScreenshot('led.png')
    expect(errors).toEqual([])
  })
})
