import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import { app, pages } from '../../app/src/state/app.svelte'
import LiveTab from '../../app/src/ui/LiveTab.svelte'

// What the buttons call, recorded instead of run.
const { calls, stub } = vi.hoisted(() => {
  const calls: unknown[][] = []
  return { calls, stub: (...names: string[]) => Object.fromEntries(names.map(n => [n, (...a: unknown[]) => { calls.push([n, ...a]) }])) }
})
vi.mock('../../app/src/control/show', () => stub('send', 'toggle', 'lyric', 'demo'))
vi.mock('../../app/src/ui/editor', () => stub('edit'))

// The 现场 tab: the live song's lyric cards follow the store (the current page, the next one, what is on the LED),
// and its buttons call the page.
describe('现场 tab', () => {
  let box: HTMLElement, c: ReturnType<typeof mount>
  const song = (id: number, name: string, more = {}) => ({ id, name, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, manual: false, on: true, ...more })
  const live = song(5, '夏天的风', { artist: '某歌手', key: 'G', lyrics: '[Verse]\n第一行\n第二行\n第三行\n第四行\n[Chorus]\n副歌一\n副歌二' })
  beforeEach(() => {
    calls.length = 0
    Object.assign(app, { tab: 0, prep: 2, live: null, idx: -1, view: { type: 'home' }, db: { version: 1, songs: [song(1, '找自己'), song(2, '稻香', { lyrics: 'a\nb' })] } })
    box = document.createElement('section'); document.body.append(box)
    c = mount(LiveTab, { target: box }); flushSync()
  })
  afterEach(() => { unmount(c); box.remove() })
  const q = (s: string) => box.querySelector(s) as HTMLElement
  const tiles = () => [...box.querySelectorAll('.tile')].map(t => t.className)
  const names = () => [...box.querySelectorAll('button')].map(b => b.textContent)

  it('before the first GO: how to start, and how many songs still need lyrics', () => {
    expect(q('h2').textContent).toBe('先预备，再上屏')
    expect(q('p.muted').textContent).toBe('1 首歌曲还没有歌词。点击「编辑」粘贴歌词，或在曲库新增自己的歌。')
    expect(names()).toEqual(['结束画面', '试投歌词', '编辑预备歌曲', '打开互动台'])
    app.db.songs[0].lyrics = '有了'; flushSync()
    expect(q('p.muted').textContent).toBe('全部 2 首歌曲都已有歌词。')
  })

  it('after GO: the song, its buttons and one card per lyric page, text exactly as typed', () => {
    app.live = { ...live }; app.view = { type: 'title' }; flushSync()
    expect([q('h2').textContent, q('p.muted').textContent]).toEqual(['夏天的风', '某歌手 · G'])
    expect(names().slice(0, 5)).toEqual(['结束画面', '歌名 T', '隐藏 / 恢复 L', '← 上页', '下一页 →'])
    expect(q('#cursorPage').textContent).toBe('0 / 3')
    const pg = pages(app.live)
    expect([...box.querySelectorAll('.tile')].map(t => t.textContent)).toEqual(pg.map((p, i) => '0' + (i + 1) + '　' + p.label + p.text))
    expect(tiles()).toEqual(['tile next', 'tile ', 'tile '])
  })

  it('the current card and the next one follow the page on the LED', () => {
    app.live = { ...live }; app.idx = 1; app.view = { type: 'lyrics' }; flushSync()
    expect([tiles(), q('#cursorPage').textContent]).toEqual([['tile ', 'tile active', 'tile next'], '2 / 3'])
    app.view = { type: 'blank' }; flushSync() // 隐藏: nothing is active, the next card stays marked
    expect(tiles()).toEqual(['tile ', 'tile ', 'tile next'])
    app.idx = 2; app.view = { type: 'lyrics' }; flushSync()
    expect(tiles()).toEqual(['tile ', 'tile ', 'tile active'])
  })

  it('buttons call the page', () => {
    app.live = { ...live }; app.idx = 1; flushSync()
    for (const b of box.querySelectorAll('button')) (b as HTMLElement).click()
    expect(calls).toEqual([['send', 'end'], ['send', 'title'], ['toggle'], ['lyric', 0], ['lyric', 2], ['lyric', 0], ['lyric', 1], ['lyric', 2]])
  })

  it('a song without lyrics asks for them', () => {
    app.live = song(9, '新歌'); flushSync()
    expect(q('p.warn').textContent).toBe('这首歌还没有歌词。补好后重新按 GO 载入。')
    ;[...box.querySelectorAll('button')].find(b => b.textContent === '补歌词')!.click()
    expect(calls).toEqual([['edit', 9]])
  })

  it('打开互动台 opens the 互动 tab', () => {
    ;[...box.querySelectorAll('button')].find(b => b.textContent === '打开互动台')!.click()
    expect([app.tab, calls]).toEqual([1, []])
  })
})
