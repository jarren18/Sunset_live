import { test, expect, type Page } from '@playwright/test'
import { openApp, newDevice, run } from './helpers'

// The whole app in a real browser against a local Worker. Each test opens fresh devices (separate storage).
// The site library is shared by every test, so tests only check songs they change themselves.

test('a lyrics edit typed in the editor reaches another device in about a second', async ({ page, browser }) => {
  const errors = await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500) // live connections open
  const name = await run(page, 'song(prep).name')
  await page.getByRole('button', { name: '编辑' }).first().click()
  await page.locator('#elyrics').fill('大家都看得到 ' + Date.now())
  const text = await page.locator('#elyrics').inputValue()
  const t0 = Date.now()
  await page.locator('#form button.hot').first().click()
  await expect.poll(() => run(other.page, `db.songs.find(s=>s.name===${JSON.stringify(name)}).lyrics`), { timeout: 5000 }).toBe(text)
  expect(Date.now() - t0).toBeLessThan(3000)
  expect([...errors, ...other.errors]).toEqual([])
  await other.ctx.close()
})

test('a remote edit made while the editor is open is applied after 取消', async ({ page, browser }) => {
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  await run(page, 'edit(3)')
  const text = '远端改的 ' + Date.now()
  await run(other.page, `(song(3).lyrics=${JSON.stringify(text)},commit())`)
  await page.waitForTimeout(2500)
  expect(await run(page, 'song(3).lyrics'), 'held while the editor is open').not.toBe(text)
  await run(page, '(dirty=false,cancelEdit())')
  await expect.poll(() => run(page, 'song(3).lyrics'), { timeout: 8000 }).toBe(text)
  await other.ctx.close()
})

test('saving in the editor after the song was renumbered saves the right song', async ({ page }) => {
  await openApp(page)
  const r = await run(page, `(()=>{const a=song(5),uid=a.uid,other=song(6).name;edit(5);$('elyrics').value='编辑中';move(a,6);saveSong()
    return {no:db.songs.find(s=>s.uid===uid).id,lyrics:db.songs.find(s=>s.uid===uid).lyrics,otherOk:db.songs.find(s=>s.name===other).lyrics!=='编辑中',unique:new Set(db.songs.map(s=>s.uid)).size===db.songs.length}})()`)
  expect(r).toEqual({ no: 6, lyrics: '编辑中', otherOk: true, unique: true })
})

test('works offline after one visit: app, songs and backgrounds on the preview and the LED', async ({ page, context }) => {
  await openApp(page)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15000 }).toBe(true)
  await context.setOffline(true)
  await page.reload()
  expect(await run(page, 'db.songs.length')).toBeGreaterThan(30)
  const width = (p: Page) => p.evaluate(async () => {
    const pic = document.querySelector('.stage .picture')!, im = document.createElement('img')
    im.src = getComputedStyle(pic).backgroundImage.slice(5, -2)
    try { await im.decode(); return im.naturalWidth } catch { return 0 }
  })
  await page.waitForTimeout(1000)
  expect(await width(page)).toBeGreaterThan(1000)
  const [led] = await Promise.all([context.waitForEvent('page'), run(page, 'openLED()')])
  await led.waitForURL(/\/led/)
  await led.waitForTimeout(1200)
  expect(await width(led)).toBeGreaterThan(1000)

  const text = '断网时改的 ' + Date.now()
  await run(page, `(song(7).lyrics=${JSON.stringify(text)},commit())`)
  await expect(page.locator('#link')).toContainText('离线', { timeout: 15000 })
  await context.setOffline(false)
  await run(page, "dispatchEvent(new Event('online'))")
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 70000 })
})

test('local-only changes (background, GO) send no sync requests', async ({ page }) => {
  await openApp(page)
  await page.waitForTimeout(2000)
  let calls = 0
  page.on('request', r => { if (r.url().endsWith('/api/sync')) calls++ })
  for (let i = 0; i < 6; i++) { await page.keyboard.press(']'); await page.waitForTimeout(300) }
  await run(page, 'go()')
  await page.waitForTimeout(1500)
  expect(calls).toBe(0)
})

test('a background picture added on one device shows on another and on its LED', async ({ page, browser, context }) => {
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  const before = await run(other.page, 'userSc.length')
  // A 4000×2250 photo-like JPEG made in the page, uploaded through the real file input.
  const jpg = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 2250
    const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 4000, 2250)
    g.addColorStop(0, '#f6c445'); g.addColorStop(1, '#2a6fdb'); x.fillStyle = g; x.fillRect(0, 0, 4000, 2250)
    for (let i = 0; i < 3000; i++) { x.fillStyle = `hsl(${(i * 37) % 360},70%,60%)`; x.fillRect((i * 997) % 4000, (i * 613) % 2250, 30, 30) }
    x.fillStyle = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); x.fillRect(0, 0, 200, 200) // unique per run: same pictures are stored once
    return c.toDataURL('image/jpeg', 0.95)
  })
  await run(page, 'tab=3;render()')
  await page.locator('#imgfile').setInputFiles({ name: '营会海报.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg.split(',')[1], 'base64') })
  await expect.poll(() => run(other.page, 'userSc.length'), { timeout: 15000 }).toBe(before + 1)
  // The list arrives first, then the file (instant locally, about half a second from a deployed site).
  await expect.poll(() => run(other.page, 'userUrl.has(userSc[userSc.length-1].id)'), { timeout: 15000 }).toBe(true)
  const info = await run(other.page, `(async()=>{const u=userSc[userSc.length-1],b=await(await fetch(userUrl.get(u.id))).blob(),bm=await createImageBitmap(b);return {name:u.name,type:b.type,w:bm.width,small:b.size<600000}})()`)
  expect(info).toEqual({ name: '营会海报', type: 'image/webp', w: 1920, small: true })

  const [led] = await Promise.all([other.ctx.waitForEvent('page'), run(other.page, 'openLED()')])
  await led.waitForURL(/\/led/)
  await run(other.page, 'scene(scenes.length-1)')
  await expect.poll(() => led.evaluate(() => getComputedStyle([...document.querySelectorAll('#out .picture')].pop()!).backgroundImage.startsWith('url("blob:')), { timeout: 5000 }).toBe(true)
  await other.ctx.close()
})

test('deleted songs can be restored from 最近删除 and come back on every device', async ({ page, browser }) => {
  page.on('dialog', d => d.accept())
  await openApp(page)
  const other = await newDevice(browser)
  await page.waitForTimeout(1500)
  const name = await run(page, 'song(9).name')
  await run(page, 'tab=2;render();del(9)')
  await expect.poll(() => run(other.page, 'song(9)?.name ?? null')).toBe(null)
  await page.locator('#body details summary').first().click()
  await page.locator('#trashsongs').getByRole('button', { name: '恢复' }).first().click()
  await expect.poll(() => run(other.page, `db.songs.some(s=>s.name===${JSON.stringify(name)})`), { timeout: 10000 }).toBe(true)
  await other.ctx.close()
})

test('every button works without page errors, and the shortcuts too', async ({ page, context }) => {
  page.on('dialog', d => d.dismiss()) // nothing is deleted or reset
  const errors = await openApp(page)
  await Promise.all([context.waitForEvent('page'), run(page, 'openLED()')])
  let clicks = 0
  for (let t = 0; t < 5; t++) {
    await run(page, `tab=${t};render()`)
    const n = await page.locator('main button, header button').count()
    for (let i = 0; i < n; i++) {
      const clicked = await run(page, `(()=>{if(tab!==${t}){tab=${t};render()}const b=document.querySelectorAll('main button, header button')[${i}]
        if(!b||b.disabled||/删除|开始新场次|导入|添加背景图|打开 LED/.test(b.textContent))return false;b.click();return true})()`)
      if (clicked) clicks++
      await run(page, "(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();if(rolling)stop()})()")
    }
  }
  await run(page, 'tab=0;render();pick(2);go()')
  for (const k of [' ', 'ArrowRight', 'ArrowLeft', 'c', 'b', '2', 'l', 'l', 't', 'h', '[', ']']) await page.keyboard.press(k)
  await run(page, 'tab=1;render()')
  for (const k of ['s', 'm', 'v', 'r', ' ', 'g', 'F8']) await page.keyboard.press(k)
  expect(clicks).toBeGreaterThan(60)
  expect(await run(page, 'view.type')).toBe('black')
  expect(errors).toEqual([])
})

test('the lyric grid follows the current page: it and the next card stay in view, forwards and back', async ({ page }) => {
  await openApp(page)
  await run(page, 'db.songs.forEach(s=>s.on=true);let s=db.songs.reduce((a,b)=>pages(b).length>pages(a).length?b:a);pick(s.id);go()')
  const n = await run(page, 'pages(live).length')
  expect(n).toBeGreaterThan(20)
  const inView = (i: number) => run(page, `(()=>{const r=$('body').getBoundingClientRect(),c=document.querySelectorAll('.tile'),a=c[${i}].getBoundingClientRect(),b=(c[${i}+1]||c[${i}]).getBoundingClientRect();return a.top>=r.top&&b.bottom<=r.bottom})()`)
  // Space from the song title goes to page 1, then on; ← goes back.
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Space')
    await expect.poll(() => run(page, 'idx')).toBe(i)
    await expect.poll(() => inView(i), { timeout: 3000 }).toBe(true)
  }
  expect(await run(page, "$('body').scrollTop")).toBeGreaterThan(0)
  for (let i = n - 2; i >= 0; i--) {
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => run(page, 'idx')).toBe(i)
    await expect.poll(() => inView(i), { timeout: 3000 }).toBe(true)
  }
  await expect.poll(() => run(page, "$('body').scrollTop"), { timeout: 3000 }).toBe(0)
})

test('layout: LED preview fixed top-left with the songs scrolling under it, tabs 70% on the right; one column on phones', async ({ page }) => {
  await openApp(page)
  const box = async () => run(page, `({side:document.querySelector('aside').getBoundingClientRect().toJSON(),stage:$('stagebox').getBoundingClientRect().toJSON(),body:$('body').getBoundingClientRect().toJSON(),hscroll:document.documentElement.scrollWidth>innerWidth,pageScroll:document.documentElement.scrollHeight>innerHeight})`)
  let b: any = await box()
  expect(b.stage.x).toBeLessThan(b.body.x)
  expect(b.side.x).toBe(b.stage.x)
  expect(b.side.y).toBeGreaterThan(b.stage.y)
  expect(b.stage.width / (b.stage.width + b.body.width)).toBeCloseTo(0.3, 1)
  expect(b.side.bottom).toBeLessThanOrEqual(900)
  expect([b.hscroll, b.pageScroll]).toEqual([false, false])
  // Scrolling the song list or the tab content leaves the preview where it is.
  // The button test before this one may have switched every song off (shared data): list them all here, without saving.
  await run(page, 'db.songs.forEach(s=>s.on=true);list()')
  await expect.poll(() => run(page, "document.querySelector('aside').scrollHeight > document.querySelector('aside').clientHeight")).toBe(true)
  await page.mouse.move(b.side.x + 50, b.side.y + 150)
  await page.mouse.wheel(0, 600)
  await run(page, "tab=2;render()")
  await page.mouse.move(b.body.x + 300, b.body.y + 200)
  await page.mouse.wheel(0, 800)
  await page.waitForTimeout(300)
  const after: any = await run(page, `({stage:$('stagebox').getBoundingClientRect().y,side:document.querySelector('aside').scrollTop,body:$('body').scrollTop})`)
  expect(after.stage).toBe(b.stage.y)
  expect(after.side).toBeGreaterThan(0)
  expect(after.body).toBeGreaterThan(0)
  await page.setViewportSize({ width: 390, height: 844 })
  b = await box()
  expect([b.stage.y < b.side.y, b.side.y < b.body.y, b.hscroll]).toEqual([true, true, false])
})

test('LED page: draws what the control page sends, keeps its frame through reloads, and reports its heartbeat', async ({ page, context }) => {
  await openApp(page)
  await run(page, 'db.songs.forEach(s=>s.on=true);let s=db.songs.find(s=>pages(s).length>3);pick(s.id);go()')
  const [led] = await Promise.all([context.waitForEvent('page'), run(page, 'openLED()')])
  await led.waitForURL(/\/led\?c=/)
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  const ledText = () => led.evaluate(() => document.querySelector('#out .front')?.textContent || '')
  await run(page, 'lyric(2)')
  const page3 = await run(page, 'pages(live)[2].text.replace(/\\s/g,"")')
  await expect.poll(async () => (await ledText()).replace(/\s/g, '')).toBe(page3)

  // The LED runs on its own thread: a control page busy for 700 ms does not make it skip frames.
  await led.evaluate(() => { const w = window as any; w.gaps = []; let t = performance.now(); const f = (n: number) => { w.gaps.push(n - t); t = n; requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await led.waitForTimeout(300)
  await page.evaluate(() => { const end = performance.now() + 700; while (performance.now() < end) {} })
  await led.waitForTimeout(300)
  expect(await led.evaluate(() => Math.max(...(window as any).gaps))).toBeLessThan(100)

  // The control page reloads (or crashes): the LED keeps the frame, then reconnects and follows again.
  await page.reload()
  await expect(page.locator('#link')).toContainText('云端已同步', { timeout: 30000 })
  expect((await ledText()).replace(/\s/g, '')).not.toBe('')
  await expect(page.locator('#link')).toContainText('LED 已连接', { timeout: 5000 })
  const pagesBefore = context.pages().length
  await run(page, 'openLED()') // finds the same window by name; no second LED
  await page.waitForTimeout(300)
  expect(context.pages().length).toBe(pagesBefore)
  await run(page, "project({type:'title',s:{name:'重连之后'}})")
  await expect.poll(ledText).toContain('重连之后')

  // The LED page reloads: the last frame is back at once, before the control page answers.
  await led.reload()
  expect(await ledText()).toContain('重连之后')

  // Another control tab does not drive this LED.
  const other = await context.newPage()
  await openApp(other)
  await run(other, "project({type:'title',s:{name:'别的标签页'}})")
  await page.waitForTimeout(500)
  expect(await ledText()).toContain('重连之后')
  await other.close()

  // The LED closes: the status changes within a few seconds.
  await led.close()
  await expect(page.locator('#link')).toContainText('仅预览', { timeout: 5000 })
})

test('LED page: user pictures it cannot read from this device are sent by the control page', async ({ page, context }) => {
  await openApp(page)
  const [led] = await Promise.all([context.waitForEvent('page'), run(page, 'openLED()')])
  await led.waitForURL(/\/led/)
  await led.waitForTimeout(500)
  // A picture that exists only in the control page's memory (as in a private window), shown as the background.
  await run(page, `(async()=>{const c=document.createElement('canvas');c.width=64;c.height=36;c.getContext('2d').fillRect(0,0,64,36)
    const b=await new Promise(r=>c.toBlob(r,'image/png')),id='f'.repeat(64)
    gotImage({id,blob:b});setUserScenes([...userSc,{id,name:'内存图',dark:true}]);scene(scenes.length-1)})()`)
  await expect.poll(() => led.evaluate(() => getComputedStyle([...document.querySelectorAll('#out .picture')].pop()!).backgroundImage.startsWith('url("blob:')), { timeout: 5000 }).toBe(true)
})
