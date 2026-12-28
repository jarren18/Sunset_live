import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import { app } from '../../app/src/state/app.svelte'
import Songs from '../../app/src/ui/Songs.svelte'

// What the buttons call, recorded instead of run.
const { calls, stub } = vi.hoisted(() => {
  const calls: unknown[][] = []
  return { calls, stub: (...names: string[]) => Object.fromEntries(names.map(n => [n, (...a: unknown[]) => { calls.push([n, ...a]) }])) }
})
vi.mock('../../app/src/control/show', () => stub('go', 'reveal', 'pick'))
vi.mock('../../app/src/ui/editor', () => stub('edit'))

// 预备歌曲 and the song list follow the store: a song picked, a search typed, or a change from another device
// (applied to the store by control/cloud.ts) shows without anything redrawing it by hand.
describe('song list', () => {
  let aside: HTMLElement, c: ReturnType<typeof mount>
  const song = (id: number, name: string, more = {}) => ({ id, name, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, manual: false, on: true, ...more })
  beforeEach(() => {
    calls.length = 0
    Object.assign(app, {
      loaded: true, prep: 2, search: '',
      db: { version: 1, played: [3], songs: [song(1, '找自己'), song(2, '稻香', { key: 'C', bpm: '82', lead: '小明', lyrics: 'a\nb\nc\nd\ne' }), song(3, '微笑', { artist: '某歌手' }), song(4, '夏天的风', { on: false })] },
    })
    aside = document.createElement('aside'); document.body.append(aside)
    c = mount(Songs, { target: aside }); flushSync()
  })
  afterEach(() => { unmount(c); aside.remove() })
  const q = (s: string) => aside.querySelector(s) as HTMLElement
  const rows = () => [...aside.querySelectorAll('#pool button')].map(b => b.textContent + (b.classList.contains('active') ? ' *' : ''))

  it('shows the ready song and the songs switched on, as before', () => {
    expect(q('#ready h3').textContent).toBe('02　稻香')
    expect(q('#ready h3').title).toBe('稻香\nC · 82 BPM · 小明')
    expect(aside.textContent).not.toContain('选歌不改变投影')
    expect([...aside.querySelectorAll('#ready button')].map(b => b.textContent)).toEqual(['GO　开始演唱', '揭晓', '编辑'])
    expect(rows()).toEqual(['01找自己待补', '02稻香3 *', '03微笑已唱 · 待补'])
    expect((q('#pool button') as HTMLElement).className).toBe('song ')
  })

  it('search matches number, name or artist', () => {
    app.search = '某歌'; flushSync()
    expect(rows()).toEqual(['03微笑已唱 · 待补'])
    app.search = '01'; flushSync()
    expect(rows()).toEqual(['01找自己待补'])
    app.search = 'zzz'; flushSync()
    expect(q('#pool').textContent).toBe('没有可用歌曲')
  })

  it('search takes several words, and ignores spaces in names, capitals and full-width characters', () => {
    app.db.songs[0].name = 'Proud of Myself'; app.db.songs[0].artist = '陶喆'
    const find = (t: string) => { app.search = t; flushSync(); return rows().map(r => r!.slice(0, 2)) }
    for (const t of ['01 Proud of Myself', 'proudofmyself', 'PROUD', 'myself 陶喆', '０１', '０１　proud', ' 陶喆 ']) expect(find(t), t).toEqual(['01'])
    expect(find('稻香 陶喆')).toEqual([])
    expect(find('  ')).toEqual(['01', '02', '03'])
  })

  it('typing in the search box filters straight away', () => {
    const box = q('#search') as HTMLInputElement
    box.value = '稻'; box.dispatchEvent(new Event('input')); flushSync()
    expect([app.search, rows()]).toEqual(['稻', ['02稻香3 *']])
  })

  it('buttons call the page: pick, GO, 揭晓, 编辑, ＋ 加歌', () => {
    ;(aside.querySelectorAll('#pool button')[0] as HTMLElement).click()
    for (const b of aside.querySelectorAll('#ready button')) (b as HTMLElement).click()
    ;[...aside.querySelectorAll('button')].find(b => b.textContent === '＋ 加歌')!.click()
    expect(calls).toEqual([['pick', 1], ['go'], ['reveal'], ['edit', 2], ['edit']])
  })

  it('Enter on the ready song is GO, once; on another song it does not start anything', () => {
    const [first, ready] = aside.querySelectorAll('#pool button') as any as HTMLElement[]
    const enter = (b: HTMLElement, more = {}) => { const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...more }); b.dispatchEvent(e); return e.defaultPrevented }
    expect([enter(first), calls]).toEqual([false, []]) // left to the browser: Enter clicks the button, which chooses the song
    ready.focus()
    expect([enter(ready, { repeat: true }), calls]).toEqual([true, []])
    expect([enter(ready), calls, document.activeElement === ready]).toEqual([true, [['go']], false])
  })

  it('changes from another device show by themselves', () => {
    const s = app.db.songs
    s[0].name = '找自己（新版）'; s[0].lyrics = '一\n二\n\n三'
    s[2].on = false
    s[3].on = true
    app.db.played.push(1)
    app.prep = 4
    flushSync()
    expect(rows()).toEqual(['01找自己（新版）已唱 · 2', '02稻香3', '04夏天的风待补 *'])
    expect(q('#ready h3').textContent).toBe('04　夏天的风')
    expect(q('#ready h3').title).toBe('夏天的风')
  })

  it('empty until the library has loaded; 选择下方歌曲 when no song is ready', () => {
    app.loaded = false; flushSync()
    expect([q('#ready').textContent, q('#pool').textContent]).toEqual(['', ''])
    app.loaded = true; app.prep = undefined; flushSync()
    expect(q('#ready').textContent).toBe('选择下方歌曲')
  })
})
