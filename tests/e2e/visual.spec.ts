import { test, expect, type Page } from '@playwright/test'
import { openApp } from './helpers'

// Screenshots of every screen, compared with baselines taken before the move to the new project structure.
// The status text (#link) changes on its own, so it is masked.
test.describe('@visual same look', () => {
  test.skip(!!process.env.CI, 'baselines are Windows screenshots')

  const shot = async (page: Page, name: string) => {
    await page.evaluate(() => { (window as any).app.message = '' })
    await page.waitForTimeout(700)
    await expect(page).toHaveScreenshot(name + '.png', { fullPage: true, mask: [page.locator('#link')] })
  }

  test('tabs, slides, dialogs and the LED window', async ({ page, context }) => {
    const errors = await openApp(page)
    await page.waitForTimeout(1500)
    for (let t = 0; t < 5; t++) {
      await page.locator('#nav button').nth(t).click()
      await page.evaluate(() => scrollTo(0, 0))
      await shot(page, 'tab' + t)
    }
    await page.evaluate(() => new Function('app.tab=0;sunset.redraw();sunset.demo()')())
    await page.waitForTimeout(800)
    await shot(page, 'lyrics')
    await page.evaluate(() => new Function("sunset.project({type:'menu',title:'自由点歌　1 / 4',items:app.db.songs.slice(0,8)})")())
    await page.waitForTimeout(900)
    await shot(page, 'menu')
    await page.evaluate(() => new Function('sunset.edit(2)')())
    await shot(page, 'editor')
    await page.evaluate(() => new Function('sunset.cancelEdit()')())
    await page.evaluate(() => new Function('sunset.config()')())
    await page.waitForTimeout(900)
    await shot(page, 'fxpanel')
    await page.evaluate(() => new Function('document.getElementById("fxpanel").close();sunset.send("home")')())
    const [led] = await Promise.all([context.waitForEvent('page'), page.evaluate(() => new Function('sunset.openLED()')())])
    await led.setViewportSize({ width: 1120, height: 630 })
    await led.waitForTimeout(1500)
    await expect(led).toHaveScreenshot('led.png')
    expect(errors).toEqual([])
  })
})
