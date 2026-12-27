import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import { app, redraw } from '../../app/src/state/app.svelte'
import Body from '../../app/src/ui/Body.svelte'

// What the buttons call, recorded instead of run.
const { calls, stub } = vi.hoisted(() => {
  const calls: unknown[][] = []
  return { calls, stub: (...names: string[]) => Object.fromEntries(names.map(n => [n, (...a: unknown[]) => { calls.push([n, ...a]) }])) }
})
vi.mock('../../app/src/control/games', () => stub('menu', 'mood', 'catalog', 'turn', 'vote', 'winner', 'spin', 'stop', 'game'))
vi.mock('../../app/src/control/show', () => stub('lyric', 'reveal', 'send', 'toggle', 'demo', 'scene', 'removeImage', 'addImages', 'applyStyle', 'setText'))
vi.mock('../../app/src/control/songs', () => stub('switchOn', 'del', 'reset', 'resetAll'))
vi.mock('../../app/src/control/cloud', () => stub('loadTrash', 'restoreSong', 'restoreImage'))
vi.mock('../../app/src/control/library', () => stub('addDior'))
vi.mock('../../app/src/ui/editor', () => stub('edit'))
vi.mock('../../app/src/ui/fxpanel', () => stub('config'))

// The 互动, 曲库, 画面 and 设置 tabs: they show the store, call the page, and start fresh at each redraw().
const song = (id: number, name: string, more = {}) => ({ id, uid: 'uid-' + id, name, cat: 0, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, manual: false, on: true, ask: true, draw: true, ...more })
const q = (s: string) => document.querySelector('#body ' + s) as any
const button = (t: string) => [...document.querySelectorAll('#body button')].find(b => b.textContent === t) as HTMLButtonElement
let c: ReturnType<typeof mount>
beforeEach(() => {
  document.body.innerHTML = '<section id="body"></section>'
  calls.length = 0
  Object.assign(app, { loaded: true, idx: -1, prep: 1, pair: [], filter: -1, trash: null, scenes: ['河畔落日', '雨林萤火', '海报'], userSc: [{ id: 'ab'.repeat(32), name: '海报', dark: false }],
    db: { version: 1, theme: 1, ratio: 2, size: 10, name: '营会', played: [1], songs: [song(1, '找自己'), song(2, '稻香', { cat: 1, lyrics: 'a\nb\nc' }), song(3, '微笑', { ask: false }), song(4, '阿呆', { on: false })] } })
  c = mount(Body, { target: document.getElementById('body')! })
})
afterEach(() => { unmount(c) })
const open = (t: number) => { app.tab = t; redraw() }

describe('互动', () => {
  it('offers the songs open for requests and shows the last pair', () => {
    open(1)
    expect([...q('#A').options].map((o: any) => o.textContent)).toEqual(['01 找自己', '02 稻香'])
    expect([q('#A').value, q('#B').value]).toEqual(['1', '2'])
    app.pair = [2, 1]; redraw()
    expect([q('#A').value, q('#B').value]).toEqual(['2', '1'])
  })
  it('buttons call the page', () => {
    open(1)
    for (const t of ['上一页', '下一页', '一起嗨', '随机组合 V', 'B 胜出', '滚动 R', '喊停 Space', '歌词接龙', '恢复当前歌词']) button(t).click()
    expect(calls).toEqual([['turn', -1], ['turn', 1], ['catalog', 1], ['vote', true], ['winner', 1], ['spin'], ['stop'], ['game', 5], ['lyric', 0]])
  })
})

describe('曲库', () => {
  const rows = () => [...document.querySelectorAll('#body article > .row .grow small')].map(e => e.parentElement!.textContent)
  it('lists every song and follows the store', () => {
    open(2)
    expect(rows()).toEqual(['01　找自己轻松一下 · 歌词待补 · 点歌 · 抽歌', '02　稻香一起嗨 · 2 页 · 点歌 · 抽歌', '03　微笑轻松一下 · 歌词待补 · 抽歌', '04　阿呆轻松一下 · 歌词待补 · 点歌 · 抽歌'])
    expect(button('已禁用').className).toBe('')
    app.db.songs[3].on = true; flushSync()
    expect(button('已禁用')).toBe(undefined)
  })
  it('the category filter shows only that category, and stays when the tab is redrawn', () => {
    open(2)
    const s = q('select'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); flushSync()
    expect(rows()).toHaveLength(1)
    expect([app.filter, q('select').value]).toEqual([1, '1'])
  })
  it('最近删除: reading, offline, empty, and songs to restore', () => {
    open(2)
    const text = () => q('#trashsongs').textContent
    expect(text()).toBe('读取中…')
    app.trash = { error: 1 }; flushSync(); expect(text()).toBe('需要联网才能查看最近删除。')
    app.trash = { songs: [], images: [] }; flushSync(); expect(text()).toBe('没有最近删除的内容。')
    app.trash = { songs: [{ uid: 'u9', no: 9, name: '<b>旧歌</b>', deleted_at: 0, lyrics: 'a', lines: 2, manual: false }], images: [] }; flushSync()
    expect(text()).toContain('09　<b>旧歌</b>'); expect(text()).toContain('1 页歌词')
    button('恢复').click()
    expect(calls).toEqual([['restoreSong', 'u9']])
  })
})

describe('画面', () => {
  it('backgrounds: names, pictures, the current one, and ✕ only on added pictures', () => {
    open(3)
    const g = [...document.querySelectorAll('#body .gallery button')] as HTMLElement[]
    expect(g.map(b => [b.textContent, b.querySelector('i')!.className, b.className])).toEqual([['01　河畔落日', 'sc0', ''], ['02　雨林萤火', 'sc1', 'active'], ['03　海报✕', 'su' + 'ab'.repeat(8), ''], ['＋添加背景图', 'add', '']])
    g[0].click(); (g[2].querySelector('.x') as HTMLElement).click()
    expect(calls).toEqual([['scene', 0], ['removeImage', 'ab'.repeat(32)]]) // ✕ does not also switch to the picture
  })
  it('the two texts are saved 1 s after typing stops, at once with Enter or on leaving, and never while composing', () => {
    vi.useFakeTimers()
    open(3)
    const t = q('#hometitle'), n = q('#event'), type = (el: any, v: string, isComposing = false) => { el.value = v; el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing })) }
    expect([t.value, n.value]).toEqual(['夕阳清唱', '营会'])
    type(t, '星'); vi.advanceTimersByTime(900); type(t, '星空'); vi.advanceTimersByTime(900)
    expect(calls).toEqual([])
    vi.advanceTimersByTime(100); expect(calls).toEqual([['setText', 'title', '星空']])
    calls.length = 0
    type(n, 'yinghui', true); vi.advanceTimersByTime(5000); expect(calls).toEqual([])
    n.value = '营会二'; n.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })); vi.advanceTimersByTime(1000)
    type(n, '营会三'); n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    type(t, '晚会'); redraw() // leaving the tab before the second is over
    vi.advanceTimersByTime(5000)
    expect(calls).toEqual([['setText', 'name', '营会二'], ['setText', 'name', '营会三'], ['setText', 'title', '晚会']])
    vi.useRealTimers()
  })
  it('a text changed on another device shows in the field, unless it is being typed in', () => {
    open(3)
    const t = q('#hometitle')
    app.db.title = '别处改的'; flushSync(); expect(t.value).toBe('别处改的')
    t.focus(); t.value = '正在输入'; app.db.title = '又改了'; flushSync(); expect(t.value).toBe('正在输入')
    t.blur(); expect(t.value).toBe('又改了')
  })
  it('fields not applied yet survive a change of background or pictures', () => {
    open(3)
    q('#event').value = '新名字'
    app.db.theme = 0; app.scenes = ['河畔落日', '雨林萤火']; app.userSc = []; flushSync()
    expect([q('#event').value, q('.gallery .active').textContent]).toEqual(['新名字', '01　河畔落日'])
  })
})

it('设置 counts the songs sung', () => {
  open(4)
  expect(q('p').textContent).toContain('已唱 1 首')
  button('开始新场次').click()
  expect(calls).toEqual([['reset']])
})

it('画面: the lyric size slider shows its value and is read by 应用到 LED', () => {
  open(3)
  const s = q('#size')
  expect([s.type, s.value, s.parentElement.textContent]).toEqual(['range', '10', '歌词字号 · 屏宽的 10%（长句自动缩小）'])
  s.value = '12.5'; s.dispatchEvent(new Event('input', { bubbles: true })); flushSync()
  expect(s.parentElement.textContent).toContain('12.5%')
  button('应用到 LED').click()
  expect([calls, q('#size').value]).toEqual([[['applyStyle']], '12.5'])
})

it('玻璃模糊 is on by default, and kept on this device only', async () => {
  const { startLook } = await import('../../app/src/control/look')
  const off = () => document.documentElement.classList.contains('noblur')
  localStorage.removeItem('sunset.look.blur'); startLook(); open(4)
  const box = q('#blur'), before = JSON.stringify(app.db)
  expect([box.checked, off()]).toEqual([true, false])
  box.click(); flushSync()
  expect([app.blur, off(), JSON.stringify(app.db), calls]).toEqual([false, true, before, []])
  app.blur = true; startLook()
  expect([app.blur, off()]).toEqual([false, true])
  box.click(); expect(off()).toBe(false)
})

it('nothing shows until the library has loaded; 现场 is not mounted again by a redraw', () => {
  app.loaded = false; open(0)
  expect(q('*')).toBe(null)
  app.loaded = true; open(0)
  const h = q('h3')
  redraw()
  expect([h.textContent, q('h3') === h]).toEqual(['现场快捷键', true])
})
