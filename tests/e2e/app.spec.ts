import { test, expect, type Page } from '@playwright/test'
import { openApp, newDevice, run, tab, prepare, editSong, setLyrics, openLED } from './helpers'
import { isolate } from './isolate'

// The whole app in a real browser against a local Worker. Each test opens fresh devices (separate storage).
// The site library is shared by every test, so tests only check songs they change themselves.

const lyricsOf = (page: Page, no: number) => run(page, `app.db.songs.find(s=>s.id===${no})?.lyrics`)

test('a lyrics edit typed in the editor reaches another device in about a second', async ({ page, browser }) => {
  const errors = await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500) // live connections open
  const name = await run(page, 'app.db.songs.find(s=>s.id===app.prep).name')
  await page.locator('#ready').getByRole('button', { name: '编辑' }).click()
  await page.locator('#elyrics').fill('大家都看得到 ' + Date.now())
  const text = await page.locator('#elyrics').inputValue()
  const t0 = Date.now()
  await page.locator('#form button.hot').first().click()
  await expect.poll(() => run(other.page, `app.db.songs.find(s=>s.name===${JSON.stringify(name)}).lyrics`), { timeout: 5000 }).toBe(text)
  expect(Date.now() - t0).toBeLessThan(3000)
  expect([...errors, ...other.errors]).toEqual([])
  await other.ctx.close()
})

test('a remote edit made while the editor is open is applied after 取消', async ({ page, browser }) => {
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  await editSong(page, 3)
  const text = '远端改的 ' + Date.now()
  await setLyrics(other.page, 3, text)
  await page.waitForTimeout(2500)
  expect(await lyricsOf(page, 3), 'held while the editor is open').not.toBe(text)
  await page.locator('#editor').getByRole('button', { name: '取消' }).click()
  await expect.poll(() => lyricsOf(page, 3), { timeout: 8000 }).toBe(text)
  await other.ctx.close()
})

// A race no user can make on demand: another device renumbers the song while it is open in the editor.
test('saving in the editor after the song was renumbered saves the right song', async ({ page }) => {
  await openApp(page)
  const r = await run(page, `(()=>{const {song,edit,move,saveSong}=sunset,a=song(5),uid=a.uid,other=song(6).name,box=()=>document.getElementById('elyrics');edit(5);box().value='编辑中';box().dispatchEvent(new Event('input',{bubbles:true}));move(a,6);saveSong()
    return {no:app.db.songs.find(s=>s.uid===uid).id,lyrics:app.db.songs.find(s=>s.uid===uid).lyrics,otherOk:app.db.songs.find(s=>s.name===other).lyrics!=='编辑中',unique:new Set(app.db.songs.map(s=>s.uid)).size===app.db.songs.length}})()`)
  expect(r).toEqual({ no: 6, lyrics: '编辑中', otherOk: true, unique: true })
})

test('works offline after one visit: app, songs and backgrounds on the preview and the LED', async ({ page }) => {
  await openApp(page)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15000 }).toBe(true)
  await page.context().setOffline(true)
  await page.reload()
  expect(await run(page, 'app.db.songs.length')).toBeGreaterThan(30)
  const width = (p: Page) => p.evaluate(async () => {
    const pic = document.querySelector('.stage .picture')!, im = document.createElement('img')
    im.src = getComputedStyle(pic).backgroundImage.slice(5, -2)
    try { await im.decode(); return im.naturalWidth } catch { return 0 }
  })
  await page.waitForTimeout(1000)
  expect(await width(page)).toBeGreaterThan(1000)
  const led = await openLED(page)
  await led.waitForTimeout(1200)
  expect(await width(led)).toBeGreaterThan(1000)

  await setLyrics(page, 7, '断网时改的 ' + Date.now())
  await expect(page.locator('#link')).toContainText('离线', { timeout: 15000 })
  await page.context().setOffline(false)
  await run(page, "dispatchEvent(new Event('online'))")
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 70000 })
})

// A first visit on a slow connection: the big downloads must not hold up the song library.
test('a new device syncs before the backgrounds and shared pictures have downloaded', async ({ page, browser }) => {
  await openApp(page)
  if (!await run(page, 'app.userSc.length')) { // at least one shared picture
    await run(page, `(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;c.getContext('2d').fillRect(0,0,320,180)
      const file=await new Promise(r=>c.toBlob(r,'image/png'));sunset.tell({t:'addImage',file,name:'慢速测试'})})()`)
    await expect.poll(() => run(page, 'app.userSc.length')).toBeGreaterThan(0)
    await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 15000 })
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await isolate(ctx)
  let release!: () => void
  const held = new Promise<void>(ok => { release = ok }), asked: { path: string; at: number }[] = []
  await ctx.route(/\/assets\/sc\d.*\.webp|\/api\/image\/get/, async route => {
    asked.push({ path: new URL(route.request().url()).pathname, at: Date.now() })
    await held
    await route.continue().catch(() => {})
  })
  const slow = await ctx.newPage()
  // The moment 云端已同步 first shows, noted in the page itself.
  await slow.addInitScript(() => {
    new MutationObserver(() => { const w = window as any; if (!w.syncedAt && document.getElementById('link')?.textContent?.includes('云端已同步')) w.syncedAt = Date.now() })
      .observe(document, { subtree: true, childList: true, characterData: true })
  })
  await slow.goto('/', { waitUntil: 'commit' })
  await expect(slow.locator('#link')).toContainText('云端已同步', { timeout: 30000 })
  const at = await run(slow, 'syncedAt')
  // Only the background on the preview was asked for before the sync finished, not all ten.
  expect(new Set(asked.filter(a => a.at < at && a.path.startsWith('/assets/')).map(a => a.path)).size).toBeLessThanOrEqual(1)
  expect(await run(slow, 'sunset.userUrl.size'), 'pictures still downloading').toBe(0)
  release()
  // Then everything still arrives: the shared pictures and the offline copy.
  await expect.poll(() => run(slow, 'app.userSc.length>0&&app.userSc.every(u=>sunset.userUrl.has(u.id))'), { timeout: 60000 }).toBe(true)
  await expect.poll(() => slow.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 60000 }).toBe(true)
  await ctx.close()
})

test('local-only changes (background, GO) send no sync requests', async ({ page }) => {
  await openApp(page)
  await page.waitForTimeout(2000)
  let calls = 0
  page.on('request', r => { if (r.url().endsWith('/api/sync')) calls++ })
  for (let i = 0; i < 6; i++) { await page.keyboard.press(']'); await page.waitForTimeout(300) }
  await page.getByRole('button', { name: 'GO　开始演唱' }).click()
  await page.waitForTimeout(1500)
  expect(calls).toBe(0)
})

test('a background picture added on one device shows on another and on its LED', async ({ page, browser }) => {
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  const before = await run(other.page, 'app.userSc.length')
  // A 4000×2250 photo-like JPEG made in the page, uploaded through the real file input.
  const jpg = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 2250
    const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 4000, 2250)
    g.addColorStop(0, '#f6c445'); g.addColorStop(1, '#2a6fdb'); x.fillStyle = g; x.fillRect(0, 0, 4000, 2250)
    for (let i = 0; i < 3000; i++) { x.fillStyle = `hsl(${(i * 37) % 360},70%,60%)`; x.fillRect((i * 997) % 4000, (i * 613) % 2250, 30, 30) }
    x.fillStyle = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); x.fillRect(0, 0, 200, 200) // unique per run: same pictures are stored once
    return c.toDataURL('image/jpeg', 0.95)
  })
  await tab(page, '画面')
  await page.locator('#imgfile').setInputFiles({ name: '营会海报.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg.split(',')[1], 'base64') })
  await expect.poll(() => run(other.page, 'app.userSc.length'), { timeout: 15000 }).toBe(before + 1)
  // The list arrives first, then the file (instant locally, about half a second from a deployed site).
  await expect.poll(() => run(other.page, 'sunset.userUrl.has(app.userSc.at(-1).id)'), { timeout: 15000 }).toBe(true)
  const info = await run(other.page, `(async()=>{const u=app.userSc.at(-1),b=await(await fetch(sunset.userUrl.get(u.id))).blob(),bm=await createImageBitmap(b);return {name:u.name,type:b.type,w:bm.width,small:b.size<600000}})()`)
  expect(info).toEqual({ name: '营会海报', type: 'image/webp', w: 1920, small: true })

  const led = await openLED(other.page)
  await tab(other.page, '画面')
  await other.page.locator('.gallery button').filter({ hasText: '营会海报' }).last().click()
  await expect.poll(() => led.evaluate(() => getComputedStyle([...document.querySelectorAll('#out .picture')].pop()!).backgroundImage.startsWith('url("blob:')), { timeout: 5000 }).toBe(true)
  await other.ctx.close()
})

test('deleted songs can be restored from 最近删除 and come back on every device', async ({ page, browser }) => {
  page.on('dialog', d => d.accept())
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  const name = await run(page, 'app.db.songs.find(s=>s.id===9).name')
  await tab(page, '曲库')
  await page.locator('#body .row').filter({ hasText: /^09　/ }).getByRole('button', { name: '删除' }).click()
  await expect.poll(() => run(other.page, 'app.db.songs.find(s=>s.id===9)?.name ?? null')).toBe(null)
  await page.locator('#body details summary').first().click()
  await page.locator('#trashsongs').getByRole('button', { name: '恢复' }).first().click()
  await expect.poll(() => run(other.page, `app.db.songs.some(s=>s.name===${JSON.stringify(name)})`), { timeout: 10000 }).toBe(true)
  await other.ctx.close()
})

test('every button works without page errors, and the shortcuts too', async ({ page }) => {
  page.on('dialog', d => d.dismiss()) // nothing is deleted or reset
  const errors = await openApp(page)
  await openLED(page)
  let clicks = 0
  for (let t = 0; t < 5; t++) {
    await page.locator('#nav button').nth(t).click()
    const n = await page.locator('main button, header button').count()
    for (let i = 0; i < n; i++) {
      // In the page, so a click that re-renders the list does not shift the next index; back to this tab first.
      const clicked = await run(page, `(()=>{if(app.tab!==${t})document.querySelectorAll('#nav button')[${t}].click();const b=document.querySelectorAll('main button, header button')[${i}]
        if(!b||b.disabled||/删除|开始新场次|导入|添加背景图|打开 LED/.test(b.textContent))return false;b.click();return true})()`)
      if (clicked) clicks++
      // Close dialogs and stop a song spin (喊停 does nothing when none is running).
      await run(page, "(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();[...document.querySelectorAll('button')].find(b=>b.textContent==='喊停 Space')?.click()})()")
    }
  }
  await tab(page, '现场')
  await prepare(page, 2)
  await page.getByRole('button', { name: 'GO　开始演唱' }).click()
  for (const k of [' ', 'ArrowRight', 'ArrowLeft', 'c', 'b', '2', 'l', 'l', 't', 'h', '[', ']']) await page.keyboard.press(k)
  await tab(page, '互动')
  for (const k of ['s', 'm', 'v', 'r', ' ', 'g', 'F8']) await page.keyboard.press(k)
  expect(clicks).toBeGreaterThan(60)
  expect(await run(page, 'app.view.type')).toBe('black')
  expect(errors).toEqual([])
})

// The song with the most lyric pages, readied and started with GO.
async function longestSong(page: Page) {
  const no = await run(page, 'app.db.songs.reduce((a,b)=>sunset.splitPages(b).length>sunset.splitPages(a).length?b:a).id')
  await prepare(page, no)
  await page.getByRole('button', { name: 'GO　开始演唱' }).click()
  return page.locator('#body .tile').count()
}

test('the lyric grid follows the current page: it and the next card stay in view, forwards and back', async ({ page }) => {
  await openApp(page)
  const n = await longestSong(page)
  expect(n).toBeGreaterThan(20)
  const inView = (i: number) => page.evaluate(i => {
    const r = document.getElementById('body')!.getBoundingClientRect(), c = document.querySelectorAll('.tile'), bar = document.getElementById('bar')!.getBoundingClientRect()
    const a = c[i].getBoundingClientRect(), b = (c[i + 1] || c[i]).getBoundingClientRect()
    return a.top >= bar.bottom && b.bottom <= r.bottom
  }, i)
  const scrollTop = () => page.evaluate(() => document.getElementById('body')!.scrollTop)
  // Space from the song title goes to page 1, then on; ← goes back.
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Space')
    await expect.poll(() => run(page, 'app.idx')).toBe(i)
    await expect.poll(() => inView(i), { timeout: 3000 }).toBe(true)
  }
  expect(await scrollTop()).toBeGreaterThan(0)
  for (let i = n - 2; i >= 0; i--) {
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => run(page, 'app.idx')).toBe(i)
    await expect.poll(() => inView(i), { timeout: 3000 }).toBe(true)
  }
  await expect.poll(scrollTop, { timeout: 3000 }).toBe(0)
})

test('layout: LED preview fixed top-left with the songs scrolling under it, tabs 70% on the right; one column on phones', async ({ page }) => {
  await openApp(page)
  const box = async () => page.evaluate(() => ({
    side: document.querySelector('aside')!.getBoundingClientRect().toJSON(), stage: document.getElementById('stagebox')!.getBoundingClientRect().toJSON(),
    body: document.getElementById('body')!.getBoundingClientRect().toJSON(),
    hscroll: document.documentElement.scrollWidth > innerWidth, pageScroll: document.documentElement.scrollHeight > innerHeight,
  }))
  let b: any = await box()
  expect(b.stage.x).toBeLessThan(b.body.x)
  expect(b.side.x).toBe(b.stage.x)
  expect(b.side.y).toBeGreaterThan(b.stage.y)
  expect(b.stage.width / (b.stage.width + b.body.width)).toBeCloseTo(0.3, 1)
  expect(b.side.bottom).toBeLessThanOrEqual(900)
  expect([b.hscroll, b.pageScroll]).toEqual([false, false])
  // The bar is on the right on every tab, one row, level with the preview, 结束画面 at its right end; the songs start
  // right under the preview.
  const bar = () => page.evaluate(() => {
    const r = document.getElementById('bar')!.getBoundingClientRect(), k = [...document.querySelectorAll('#bar button')].map(x => x.getBoundingClientRect())
    return { x: r.x, y: r.y, bottom: r.bottom, rows: new Set(k.map(x => Math.round(x.y))).size, gap: Math.round(r.right - k.at(-1)!.right) }
  })
  for (const t of ['现场', '互动', '曲库', '画面', '设置']) {
    await tab(page, t)
    const k = await bar()
    expect(k, t).toMatchObject({ x: b.body.x, y: b.stage.y, rows: 1, gap: 17 })
    expect(await page.locator('#body article').first().evaluate(e => e.getBoundingClientRect().y) - k.bottom).toBeCloseTo(16, 0)
  }
  await tab(page, '现场')
  expect(b.side.y - (await page.locator('#screen').evaluate(e => e.getBoundingClientRect().bottom))).toBeLessThan(45)
  // Scrolling the song list or the tab content leaves the preview where it is.
  // An earlier test may have switched songs off (shared data): list them all on this device, without saving.
  await run(page, 'app.db.songs.forEach(s=>s.on=true)')
  await page.locator('#search').fill('0')
  await page.locator('#search').fill('')
  await expect.poll(() => page.evaluate(() => document.querySelector('aside')!.scrollHeight > document.querySelector('aside')!.clientHeight)).toBe(true)
  await page.mouse.move(b.side.x + 50, b.side.y + 150)
  await page.mouse.wheel(0, 600)
  await tab(page, '曲库')
  await page.mouse.move(b.body.x + 300, b.body.y + 200)
  await page.mouse.wheel(0, 800)
  await page.waitForTimeout(300)
  // Real glass: the content is now behind the bar and the songs behind 预备歌曲, both of which blur it and stay in place.
  expect(await page.evaluate(() => ['bar', 'picker'].map(id => {
    const e = document.getElementById(id)!, r = e.getBoundingClientRect(), in_ = document.elementsFromPoint(r.x + 60, r.bottom - 6).some(x => id === 'bar' ? x.closest('#body') : x.closest('#pool'))
    return [getComputedStyle(e).backdropFilter.startsWith('blur'), in_]
  }))).toEqual([[true, true], [true, true]])
  expect(await page.locator('#search').evaluate(e => e.getBoundingClientRect().y > document.querySelector('aside')!.getBoundingClientRect().y)).toBe(true)
  const after = await page.evaluate(() => ({ stage: document.getElementById('stagebox')!.getBoundingClientRect().y, side: document.querySelector('aside')!.scrollTop, body: document.getElementById('body')!.scrollTop, bar: document.getElementById('bar')!.getBoundingClientRect().y }))
  expect([after.stage, after.bar]).toEqual([b.stage.y, b.stage.y])
  expect(after.side).toBeGreaterThan(0)
  expect(after.body).toBeGreaterThan(0)
  // Both lists are layers of their own; without that, scrolling them under the glass slows the LED down.
  expect(await page.evaluate(() => ['#body', 'aside'].map(q => getComputedStyle(document.querySelector(q)!).willChange))).toEqual(['transform', 'transform'])
  // When the bar needs two rows, the content starts lower.
  await page.setViewportSize({ width: 920, height: 800 })
  await page.locator('#body').evaluate(e => { e.scrollTop = 0 })
  await expect.poll(async () => Math.round(await page.locator('#body article').first().evaluate(e => e.getBoundingClientRect().y) - (await bar()).bottom)).toBe(16)
  await page.setViewportSize({ width: 390, height: 844 })
  b = await box()
  const k = (await bar()).y
  expect([b.stage.y < k, k < b.side.y, b.side.y < b.body.y, b.hscroll]).toEqual([true, true, true, false])
})

test('LED page: draws what the control page sends, keeps its frame through reloads, and reports its heartbeat', async ({ page, context }) => {
  await openApp(page)
  await longestSong(page)
  const led = await openLED(page)
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  const flat = (t: string) => t.replace(/\s/g, '')
  const ledText = async () => flat(await led.evaluate(() => document.querySelector('#out .front')?.textContent || ''))
  await page.locator('#body .tile').nth(2).click()
  const page3 = flat(await page.locator('#body .tile').nth(2).evaluate(t => { const c = t.cloneNode(true) as HTMLElement; c.querySelector('small')?.remove(); return c.textContent || '' }))
  await expect.poll(ledText).toBe(page3)

  // The LED runs on its own thread: a control page busy for 700 ms does not make it skip frames.
  // Measured once the LED has all its backgrounds: a window that has just opened may pause while it loads them.
  await expect.poll(() => led.evaluate(() => new Set(performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/sc\d+-/.test(n))).size), { timeout: 30000 }).toBe(10)
  await led.waitForTimeout(500)
  await led.evaluate(() => { const w = window as any; w.gaps = []; let t = performance.now(); const f = (n: number) => { w.gaps.push(n - t); t = n; requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await led.waitForTimeout(300)
  await page.evaluate(() => { const end = performance.now() + 700; while (performance.now() < end) {} })
  await led.waitForTimeout(300)
  expect(await led.evaluate(() => Math.max(...(window as any).gaps))).toBeLessThan(100)

  // The control page reloads (or crashes): the LED keeps the frame, then reconnects and follows again.
  await page.reload()
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 30000 })
  expect(await ledText()).not.toBe('')
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  const pagesBefore = context.pages().length
  await page.getByRole('button', { name: '打开 LED ↗' }).click() // the LED answers the heartbeat: no second window
  await page.waitForTimeout(300)
  expect(context.pages().length).toBe(pagesBefore)
  await prepare(page, 4)
  await page.getByRole('button', { name: 'GO　开始演唱' }).click()
  const title = flat(await run(page, 'app.db.songs.find(s=>s.id===4).name'))
  await expect.poll(ledText).toContain(title)

  // The LED page reloads: the last frame is back at once, before the control page answers.
  await led.reload()
  expect(await ledText()).toContain(title)

  // Another control tab does not drive this LED.
  const other = await context.newPage()
  await openApp(other)
  await prepare(other, 5)
  await other.getByRole('button', { name: 'GO　开始演唱' }).click()
  await page.waitForTimeout(500)
  expect(await ledText()).toContain(title)
  await other.close()

  // The LED closes: the status changes within a few seconds.
  await led.close()
  await expect(page.locator('#link')).toContainText('仅预览', { timeout: 5000 })
})

// A picture that exists only in the control page's memory (as in a private window) cannot be made through the UI.
test('LED page: user pictures it cannot read from this device are sent by the control page', async ({ page }) => {
  await openApp(page)
  const led = await openLED(page)
  await led.waitForTimeout(500)
  await run(page, `(async()=>{const c=document.createElement('canvas');c.width=64;c.height=36;c.getContext('2d').fillRect(0,0,64,36)
    const b=await new Promise(r=>c.toBlob(r,'image/png')),id='f'.repeat(64)
    sunset.gotImage({id,blob:b});sunset.setUserScenes([...app.userSc,{id,name:'内存图',dark:true}]);sunset.scene(app.scenes.length-1)})()`)
  await expect.poll(() => led.evaluate(() => getComputedStyle([...document.querySelectorAll('#out .picture')].pop()!).backgroundImage.startsWith('url("blob:')), { timeout: 5000 }).toBe(true)
})

test('top bar: 停用动画 switches back and forth, and toast messages show, then hide', async ({ page }) => {
  await openApp(page)
  const fx = page.locator('#fxkill'), toast = page.locator('#toast')
  await expect(toast).toBeHidden()
  await expect(fx).toHaveText('停用动画')
  await fx.click()
  await expect(fx).toHaveText('恢复动画')
  await expect(fx).toHaveClass('warn')
  expect(await run(page, 'app.db.motion')).toBe(false)
  await fx.click()
  await expect(fx).toHaveText('停用动画')
  await expect(fx).not.toHaveClass('warn')
  await openLED(page)
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  await page.getByRole('button', { name: '打开 LED ↗' }).click()
  await expect(toast).toHaveText('LED 窗口已打开')
  await expect(toast).toBeVisible()
  await expect(toast).toBeHidden({ timeout: 4000 })
})

test('the tab icon is served for the control page and the LED page, also offline', async ({ page }) => {
  await openApp(page)
  for (const p of [page, await openLED(page)]) {
    const href = await p.locator('link[rel=icon]').getAttribute('href')
    const r = await p.request.get(href!)
    expect([href, r.status(), r.headers()['content-type']]).toEqual(['/favicon.svg', 200, 'image/svg+xml'])
  }
  await expect.poll(() => page.evaluate(async () => !!(await caches.match('/favicon.svg'))), { timeout: 15000 }).toBe(true)
})

test('the bar above the tab content: backgrounds, 逐首轮换, 主背景, 纯背景, 黑屏, 结束画面 and 撤回 reach the LED', async ({ page }) => {
  await openApp(page)
  const led = await openLED(page)
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  const onLED = () => led.evaluate(() => { const f = (window as any).ledFrame(); return f && f.v.type + ' ' + f.o.cls })
  const btn = (name: string) => page.locator('#bar').getByRole('button', { name, exact: true })
  const which = page.locator('#which')
  const theme = () => run(page, 'app.db.theme')

  const t0 = await theme()
  await btn('›').click()
  await expect.poll(theme).not.toBe(t0)
  const t1 = await theme()
  await expect(which).toHaveText(String(t1 + 1).padStart(2, '0'))
  await btn('主背景 H').click()
  await expect.poll(onLED).toBe('home sc' + t1)
  await expect(page.locator('#status')).toHaveText('主背景')
  await btn('‹').click()
  await expect.poll(theme).toBe(t0)
  await expect.poll(onLED).toBe('home sc' + t0)

  await btn('黑屏').click()
  await expect.poll(onLED).toBe('black sc' + t0)
  await expect(page.locator('#status')).toHaveText('黑屏')
  await btn('纯背景').click()
  await expect.poll(onLED).toBe('blank sc' + t0)
  await btn('撤回').click()
  await expect.poll(onLED).toBe('black sc' + t0)
  await btn('结束画面').click()
  await expect.poll(onLED).toBe('end sc' + t0)

  const cycle = page.locator('#cycle'), was = await cycle.textContent()
  await cycle.click()
  await expect(cycle).not.toHaveText(was!)
  await expect(cycle).toHaveClass(was === '手动换景' ? 'active' : '')
  await cycle.click()
  await expect(cycle).toHaveText(was!)

  await which.click()
  await expect(page.locator('#nav .active')).toHaveText('画面')
})

test('曲库 filter, a song added in the editor, 转场 and a JSON backup work through the page', async ({ page }) => {
  page.on('dialog', d => d.accept())
  const errors = await openApp(page)
  await tab(page, '曲库')
  const all = await page.locator('#body article > .row .grow small').count()
  await page.locator('#body select').selectOption({ label: '有点 Emo' })
  const some = await run(page, 'app.db.songs.filter(s=>s.cat===3).length')
  await expect(page.locator('#body article > .row .grow small')).toHaveCount(some)
  expect(some).toBeLessThan(all)

  const name = '新歌 ' + Date.now()
  await page.getByRole('button', { name: '＋ 新增' }).click()
  await expect(page.locator('#ename')).toBeFocused()
  await page.locator('#ename').fill(name)
  await page.locator('#elyrics').fill('[Verse]\n一\n二\n三')
  await expect(page.locator('#npg')).toHaveText('分页预览 · 2 页')
  await page.keyboard.press('Control+s')
  await expect(page.locator('#editor')).toBeHidden()
  await expect(page.locator('#ready h3')).toContainText(name)

  // Enter in a text field saves (it used to press 取消); in the lyrics it is a new line.
  await page.locator('#body select').selectOption({ label: '全部分类' })
  const no = await run(page, 'app.prep')
  await editSong(page, no)
  await page.locator('#elyrics').press('Enter')
  await expect(page.locator('#editor')).toBeVisible()
  await page.locator('#eartist').fill('回车歌手')
  await page.locator('#eartist').press('Enter')
  await expect(page.locator('#editor')).toBeHidden()
  await expect(page.locator('#toast')).toContainText('已保存')
  expect(await run(page, `app.db.songs.find(s=>s.id===${no}).artist`)).toBe('回车歌手')

  await page.getByRole('button', { name: '转场', exact: true }).click()
  await page.getByRole('button', { name: 'Minimal' }).click()
  await expect(page.locator('#tryframe .stage .slide').first()).toBeAttached()
  await page.getByRole('button', { name: '应用并保存' }).click()
  await expect(page.locator('#fxpanel')).toBeHidden()
  expect(await run(page, 'sunset.plain(app.db.fx)[1]')).toEqual([1, 200, 0])

  await tab(page, '设置')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 JSON' }).click()])
  const path = await file.path()
  await run(page, 'app.db.size=7')
  await page.locator('#file').setInputFiles(path)
  await expect(page.locator('#toast')).toHaveText('导入完成')
  expect(await run(page, `[app.tab,app.db.size!==7,app.db.songs.some(s=>s.name===${JSON.stringify(name)})]`)).toEqual([0, true, true])
  expect(errors).toEqual([])
})

test('a song clicked in the list starts with Enter, the same as GO', async ({ page }) => {
  await openApp(page)
  await prepare(page, 2)
  expect(await run(page, 'app.view.type')).toBe('home') // choosing a song leaves the LED alone
  const song = (no: number) => page.locator('#pool button').filter({ has: page.locator('b', { hasText: new RegExp('^0' + no + '$') }) })
  const now = () => run(page, '[app.view.type,app.live?.id,app.idx,app.tab,app.db.played.includes(app.live?.id)]')
  await tab(page, '曲库')
  await song(2).click()
  await page.keyboard.press('Enter')
  expect(await now()).toEqual(['title', 2, -1, 0, true])
  await page.keyboard.press('Space')
  await page.keyboard.press('Enter') // during the song: nothing restarts
  expect(await now()).toEqual(['lyrics', 2, 0, 0, true])
  // Another song, moved to with the keyboard: the first Enter chooses it, the second starts it.
  await run(page, 'app.db.songs.find(s=>s.id===3).on=true')
  await song(3).focus()
  await page.keyboard.press('Enter')
  expect([await run(page, 'app.prep'), await run(page, 'app.live.id')]).toEqual([3, 2])
  await page.keyboard.press('Enter')
  expect(await now()).toEqual(['title', 3, -1, 0, true])
})

test('main background texts typed in 画面 reach this LED and another device\'s LED within 5 seconds', async ({ page, browser }) => {
  const errors = await openApp(page)
  const other = await newDevice(browser)
  const led = await openLED(page), far = await openLED(other.page)
  await page.waitForTimeout(1500) // live connections open
  const shown = (p: Page) => p.evaluate(() => [...document.querySelectorAll('#out .front h1, #out .front .meta')].map(e => e.textContent))
  const title = '星空音乐会 ' + Date.now(), name = '第21届 <营会> ' + Date.now()
  await tab(page, '画面')
  await tab(other.page, '画面')
  await page.locator('#hometitle').fill(title)
  let t0 = Date.now()
  await expect.poll(() => shown(led).then(x => x[0]), { timeout: 5000, intervals: [50] }).toBe(title)
  const here = Date.now() - t0
  await expect.poll(() => shown(far).then(x => x[0]), { timeout: 5000 - here, intervals: [50] }).toBe(title)
  console.log(`title on this LED after ${here} ms, on the other device's LED after ${Date.now() - t0} ms`)
  await expect(other.page.locator('#hometitle')).toHaveValue(title)
  await page.locator('#event').fill(name)
  t0 = Date.now()
  await expect.poll(() => shown(far), { timeout: 5000, intervals: [50] }).toEqual([title, name])
  await expect.poll(() => shown(led)).toEqual([title, name])

  // During a song the texts wait for the main background; emptying the title brings the default back.
  await prepare(page, 2)
  await page.getByRole('button', { name: 'GO　开始演唱' }).click()
  await page.keyboard.press('Space')
  const words = await led.evaluate(() => document.querySelector('#out .front')?.textContent)
  await tab(page, '画面')
  await page.locator('#hometitle').fill('')
  await page.waitForTimeout(1500)
  expect(await led.evaluate(() => document.querySelector('#out .front')?.textContent)).toBe(words)
  await page.locator('#hometitle').blur()
  await expect(page.locator('#hometitle')).toHaveValue('夕阳清唱')
  await page.keyboard.press('h')
  await expect.poll(() => shown(led)).toEqual(['夕阳清唱', name])
  await expect.poll(() => shown(far)).toEqual(['夕阳清唱', name])
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 15000 })
  await page.reload()
  await tab(page, '画面')
  await expect(page.locator('#event')).toHaveValue(name)
  expect([...errors, ...other.errors]).toEqual([])
  await other.ctx.close()
})

test('预备歌曲 is one row, with the search right under it; the search finds every song and never triggers shortcuts', async ({ page }) => {
  const errors = await openApp(page)
  await run(page, 'app.db.songs.forEach(s=>s.on=true)') // on this device only
  await prepare(page, 2)
  for (const width of [1920, 1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 })
    const m = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect(), row = document.querySelector('#ready')!, all = [...row.children].map(box)
      return { height: box(row).height, middles: new Set(all.map(r => Math.round(r.y + r.height / 2))).size, name: all[0].width, over: all.at(-1)!.right - box(row).right, below: box(document.querySelector('#search')!).y - box(row).bottom }
    })
    expect(m.height, `one row at ${width}`).toBeLessThan(45)
    expect(m.middles).toBeLessThanOrEqual(1)
    expect(m.over).toBeLessThanOrEqual(1)
    expect(m.name).toBeGreaterThan(100)
    expect(m.below).toBeLessThan(12)
    expect(await page.evaluate(() => new Set([...document.querySelectorAll('#nav button')].map(b => b.getBoundingClientRect().y)).size), `tabs in one row at ${width}`).toBe(1)
  }
  await page.setViewportSize({ width: 1440, height: 900 })

  const songs: { id: number; name: string; artist: string }[] = await run(page, 'app.db.songs.map(({id,name,artist})=>({id,name,artist}))')
  const found = () => page.locator('#pool button b').allTextContents()
  for (const s of songs) {
    const no = String(s.id).padStart(2, '0')
    for (const t of [no, s.name, no + ' ' + s.name, s.name.replace(/\s/g, '') + ' ' + s.artist]) {
      await page.locator('#search').fill(t)
      expect(await found(), t).toContain(no)
    }
  }
  const before = await run(page, 'app.view.type+app.db.theme+app.tab')
  await page.locator('#search').fill('')
  await page.locator('#search').pressSequentially('h t l c b 1 [ ] ')
  expect(await run(page, 'app.view.type+app.db.theme+app.tab')).toBe(before)
  await expect(page.locator('#pool')).toHaveText('没有可用歌曲')
  await page.locator('#search').fill('')
  await expect(page.locator('#pool button')).toHaveCount(songs.length)
  expect(errors).toEqual([])
})

test('the control page is plain #25342A behind its panels, and the LED page has none of the look', async ({ page }) => {
  const errors = await openApp(page)
  const led = await openLED(page)
  const look = (p: Page) => p.evaluate(() => { const b = getComputedStyle(document.body); return [b.backgroundColor, b.backgroundImage, getComputedStyle(document.body, '::before').content] })
  expect(await look(page)).toEqual(['rgb(37, 52, 42)', 'none', 'none'])
  expect(await look(led)).toEqual(['rgb(16, 21, 28)', 'none', 'none'])
  expect(errors).toEqual([])
})
