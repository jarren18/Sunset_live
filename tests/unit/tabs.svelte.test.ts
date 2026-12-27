import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { flushSync } from 'svelte'
import { app } from '../../app/src/state/app.svelte'
import { showTab } from '../../app/src/ui/body'

// The 互动, 曲库, 画面 and 设置 tabs: they show the store, call the page, and start fresh when the page redraws them.
const calls: unknown[][] = []
const song = (id: number, name: string, more = {}) => ({ id, uid: 'uid-' + id, name, cat: 0, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, manual: false, on: true, ask: true, draw: true, ...more })
const q = (s: string) => document.querySelector('#body ' + s) as any
const button = (t: string) => [...document.querySelectorAll('#body button')].find(b => b.textContent === t) as HTMLButtonElement
beforeEach(() => {
  document.body.innerHTML = '<section id="body"></section>'
  calls.length = 0
  for (const f of ['catalog', 'turn', 'vote', 'winner', 'spin', 'stop', 'game', 'lyric', 'edit', 'switchOn', 'del', 'loadTrash', 'restoreSong', 'restoreImage', 'scene', 'removeImage', 'reset']) (window as any)[f] = (...a: unknown[]) => calls.push([f, ...a])
  ;(window as any).body = () => showTab(app.tab)
  Object.assign(app, { loaded: true, idx: -1, prep: 1, pair: [], filter: -1, trash: null, scenes: ['河畔落日', '雨林萤火', '海报'], userSc: [{ id: 'ab'.repeat(32), name: '海报', dark: false }],
    db: { version: 1, theme: 1, ratio: 2, size: 10, name: '营会', played: [1], songs: [song(1, '找自己'), song(2, '稻香', { cat: 1, lyrics: 'a\nb\nc' }), song(3, '微笑', { ask: false }), song(4, '阿呆', { on: false })] } })
})
afterEach(() => showTab(0))
const open = (t: number) => { app.tab = t; showTab(t) }

describe('互动', () => {
  it('offers the songs open for requests and shows the last pair', () => {
    open(1)
    expect([...q('#A').options].map((o: any) => o.textContent)).toEqual(['01 找自己', '02 稻香'])
    expect([q('#A').value, q('#B').value]).toEqual(['1', '2'])
    app.pair = [2, 1]; showTab(1)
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
