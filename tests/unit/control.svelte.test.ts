import { describe, it, expect, vi, beforeEach } from 'vitest'
import { app, pages } from '../../app/src/state/app.svelte'
import { songHash } from '../../app/src/shared/songHash'

// What the page does behind its buttons (app/src/control), with a fake sync engine: the library on this device, the
// LED, the shortcuts, and changes from other devices.
const sync = vi.hoisted(() => ({ sent: [] as any[], from: null as null | ((m: any) => void) }))
vi.mock('../../app/src/sync/start', () => ({
  startSync: (init: any, on: (e: any) => void) => { sync.from = m => on({ data: m }); sync.sent.push(init); return { postMessage: (m: any) => sync.sent.push(m) } },
}))
const { load, move, newUid } = await import('../../app/src/control/library')
const { startCloud, commit } = await import('../../app/src/control/cloud')
const { go, lyric, project, scene, send, setText, toggle, undo } = await import('../../app/src/control/show')
const { catalog, spin, stop, vote, winner } = await import('../../app/src/control/games')
const { setUserScenes, scClass } = await import('../../app/src/control/scenes')
const { del, resetAll } = await import('../../app/src/control/songs')
const { startKeys } = await import('../../app/src/control/keys')
const { rolling } = await import('../../app/src/control/screen')

const song = (id: number, name: string, more = {}) => ({ id, uid: 'uid-0000' + id, name, cat: 0, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, manual: false, on: true, ask: true, draw: true, ...more })
const WORDS = '[Verse]\n一\n二\n三\n四\n[Chorus]\n五\n六\n[Bridge]\n七'
const library = () => ({ version: 1, seq: 4, played: [], theme: 0, cycle: false, ratio: 2, size: 10, motion: false, name: '营会', songs: [song(1, '找自己', { lyrics: WORDS }), song(2, '稻香'), song(3, '微笑', { draw: false })] })
const el = (id: string) => document.getElementById(id) as any
const names = () => app.db.songs.map((s: any) => s.id + s.name)
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms))

;(Element.prototype as any).getAnimations = () => []
HTMLElement.prototype.scrollIntoView = () => {}
document.body.innerHTML = '<div class="frame" id="screen"></div><section id="body"></section><dialog id="editor"></dialog><dialog id="fxpanel"></dialog><input id="search"><select id="drawcat"><option value="-1"></option></select><style id="usersc"></style>'
const pack = document.createElement('script')
pack.id = 'pack'; pack.type = 'application/json'; pack.textContent = JSON.stringify({ id: 'test', data: library() })
document.body.append(pack)
startKeys()
const press = (key: string, more: KeyboardEventInit = {}, at: Element = document.body) => at.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))

beforeEach(() => {
  el('editor').close(); el('fxpanel').close()
  Object.assign(app, { db: library(), loaded: true, tab: 0, prep: 1, editing: null, pair: [], filter: -1, message: '' })
  setUserScenes([])
  resetAll()
  sync.sent.length = 0
})

describe('library on this device', () => {
  it('a first visit starts from the built-in songs; later visits read the saved ones', async () => {
    localStorage.clear(); app.loaded = false
    await load()
    expect([app.storage, app.prep, app.loaded, names()]).toEqual(['内置曲库', 1, true, ['1找自己', '2稻香', '3微笑']])
    app.db.songs[1].name = '稻香 2'; commit()
    app.db = {}; app.loaded = false
    await load()
    expect([app.storage, app.db.songs[1].name]).toEqual(['已载入曲库', '稻香 2'])
  })
  it('a song given a number that is taken moves the other one to the next free number, everywhere', () => {
    Object.assign(app, { prep: 1, pair: [1, 2] }); app.db.played = [1]
    move(app.db.songs[0], 2)
    expect([names(), app.prep, app.pair, app.db.played, app.db.seq]).toEqual([['2找自己', '4稻香', '3微笑'], 2, [2, 4], [2], 5])
  })
  it('new ids are 32 hex digits', () => { expect(newUid()).toMatch(/^[0-9a-f]{32}$/) })
})

describe('on the LED', () => {
  it('GO shows the title, then the lyrics; 隐藏 / 恢复, the end, and 撤回', () => {
    app.tab = 3
    go()
    expect([app.view.type, app.live!.name, app.idx, app.tab, app.db.played]).toEqual(['title', '找自己', -1, 0, [1]])
    lyric(0); expect([app.view.text, app.idx]).toEqual(['一\n二', 0])
    lyric(1); toggle(); expect(app.view.type).toBe('blank')
    toggle(); expect([app.view.type, app.idx]).toEqual(['lyrics', 1])
    lyric(9); expect([app.idx, app.message]).toEqual([1, '已到首尾'])
    send('black'); undo(); expect([app.view.type, app.idx]).toEqual(['lyrics', 1])
    expect(el('screen').querySelector('.front').textContent).toBe('三\n四')
  })
  it('the main background texts show at once on it, and never replace what else is on the LED', () => {
    const front = () => [...el('screen').querySelectorAll('.front h1, .front .meta')].map((e: any) => e.textContent)
    expect(front()).toEqual(['夕阳清唱', '营会'])
    setText('title', '星空音乐会'); setText('name', '第21届'); expect(front()).toEqual(['星空音乐会', '第21届'])
    go(); lyric(0); setText('title', '晚会'); expect(el('screen').querySelector('.front').textContent).toBe('一\n二')
    send('home'); expect(front()).toEqual(['晚会', '第21届'])
    setText('title', '  '); expect([app.db.title, front()[0]]).toEqual(['', '夕阳清唱'])
    setText('title', 'x'.repeat(300)); expect(app.db.title).toHaveLength(200)
  })
  it('editing or deleting the song later does not change what is live', () => {
    vi.stubGlobal('confirm', () => true)
    go(); app.db.songs[0].name = '改了'
    expect(app.live!.name).toBe('找自己')
    del(1)
    expect([app.live!.name, app.prep, app.db.played, names()]).toEqual(['找自己', 2, [], ['2稻香', '3微笑']])
    vi.unstubAllGlobals()
  })
  it('逐首轮换 changes the background only at GO on another song', () => {
    app.db.cycle = true
    go(); go(); expect(app.db.theme).toBe(0)
    app.prep = 2; go(); expect(app.db.theme).toBe(1)
    scene(-1); expect(app.db.theme).toBe(9)
  })
  it('an added background stays chosen when the list changes, and the first one is used when it is deleted', () => {
    const pic = (c: string) => ({ id: c.repeat(64), name: c, dark: false })
    setUserScenes([pic('a'), pic('b')]); scene(11)
    expect(scClass(app.db.theme)).toBe('su' + 'b'.repeat(16))
    setUserScenes([pic('b')]); expect([app.db.theme, app.scenes.length]).toEqual([10, 11])
    setUserScenes([]); expect(app.db.theme).toBe(0)
  })
})

describe('互动', () => {
  it('song pages, 二选一 and the winner', () => {
    catalog(); expect([app.view.title, app.view.items.length]).toEqual(['自由点歌　1 / 1', 3])
    catalog(4); expect(app.message).toBe('本分类没有开放歌曲')
    winner(0); expect(app.message).toBe('先展示投票')
    vote(true); expect([...app.pair].sort()).toEqual([1, 2]) // 微笑 is not open for random draws
    const [a] = app.pair
    winner(0); expect([app.view.type, app.prep]).toEqual(['reveal', a])
  })
  it('命运抽歌 rolls through songs not sung yet, and stops on one of them', async () => {
    app.db.played = [1]
    spin(); expect([rolling(), app.view.foot]).toEqual([true, '稻香'])
    press(' '); expect([rolling(), app.view.type, app.prep]).toEqual([false, 'reveal', 2])
    spin(); send('home'); expect(rolling()).toBe(false)
    stop(); expect(app.view.type).toBe('home')
  })
})

describe('shortcuts', () => {
  it('lyric keys work on a song and do nothing on the home screen', () => {
    go(); send('home')
    for (const k of [' ', 'ArrowRight', 'c', 'l', 't']) press(k)
    expect(app.view.type).toBe('home')
    go()
    press(' '); press('ArrowRight'); expect(app.idx).toBe(1)
    press('ArrowLeft'); expect(app.idx).toBe(0)
    press('c'); expect(app.view.text).toBe('五\n六')
    press('b'); expect(app.view.text).toBe('七')
    press('1'); expect(app.idx).toBe(0)
    press('9'); expect(app.message).toBe('没有对应段落')
    press('l'); press('t'); press('h'); expect(app.view.type).toBe('home')
    press(']'); expect(app.db.theme).toBe(1)
  })
  it('互动 keys only on that tab; on a page of songs the arrows turn pages', () => {
    press('s'); expect(app.view.type).toBe('home')
    app.tab = 1
    app.db.songs = Array.from({ length: 10 }, (_, i) => song(i + 1, 's' + i))
    press('s'); press(' '); expect(app.view.title).toBe('自由点歌　2 / 2')
    press('ArrowLeft'); expect(app.view.title).toBe('自由点歌　1 / 2')
    press('m'); press(' '); expect(app.view.title).toBe('现在是什么心情？')
    press('g'); expect(app.view.title).toBe('猜歌挑战')
  })
  it('typing, dialogs and held keys never reach the LED, except F8', () => {
    go(); lyric(0)
    press('h', {}, el('search')); press('h', { repeat: true }); press('h', { ctrlKey: true })
    el('editor').show(); press('h'); el('editor').close()
    el('fxpanel').show(); press('h')
    expect(app.view.type).toBe('lyrics')
    press('F8'); expect(app.view.type).toBe('black')
  })
})

describe('changes from other devices', () => {
  const row = (s: any, more = {}) => ({ ...s, no: s.id, version: 2, deleted: false, ...more })
  const apply = async (ops: any[], seq = 0) => { sync.from!({ t: 'apply', ops, seq }); await wait() }
  const hash = (i: number) => songHash(app.db.songs[i])
  const applied = () => sync.sent.filter(m => m.t === 'applied').at(-1)
  it('starts the engine with this device\'s songs', async () => {
    await startCloud()
    expect([sync.sent[0].t, sync.sent[0].local.songs.length, Object.keys(sync.sent[0].fileH).length]).toEqual(['init', 3, 3])
  })
  it('edits, deletes and new songs apply; the LED is not touched', async () => {
    go(); lyric(0)
    const s = app.db.songs, view = app.view
    await apply([{ uid: s[0].uid, expect: hash(0), row: row(s[0], { name: '远端改' }) }, { uid: s[1].uid, expect: hash(1), row: row(s[1], { deleted: true }) }, { uid: 'uid-new-1', expect: null, row: row(song(3, '新来的'), { uid: 'uid-new-1' }) }], 9)
    expect(names()).toEqual(['1远端改', '4微笑', '3新来的']) // number 3 belongs to the new song on the server
    expect([app.view === view, app.live!.name, app.db.seq]).toEqual([true, '找自己', 9])
    expect(applied().ok).toHaveLength(3)
  })
  it('an edit based on something this device has changed since is left for the next sync', async () => {
    const h = hash(0)
    app.db.songs[0].lyrics = '本机刚改'
    await apply([{ uid: app.db.songs[0].uid, expect: h, row: row(app.db.songs[0], { lyrics: '远端' }) }])
    expect([app.db.songs[0].lyrics, applied().ok]).toEqual(['本机刚改', []])
  })
  it('a conflict keeps both versions', async () => {
    const s = app.db.songs[0]
    await apply([{ uid: s.uid, expect: hash(0), row: row(s, { lyrics: '远端' }), copy: { ...song(1, '找自己'), lyrics: '本机' } }])
    expect(app.db.songs.map((x: any) => x.name + x.lyrics.slice(0, 2))).toEqual(['找自己远端', '稻香', '微笑', '找自己（副本）本机'])
    expect(app.message).toBe('同步冲突，已另存《找自己（副本）》')
  })
  it('the song open in the editor waits until the editor closes', async () => {
    const s = app.db.songs[1]
    app.editing = s.uid; el('editor').show()
    await apply([{ uid: s.uid, expect: hash(1), row: row(s, { name: '远端改' }) }])
    expect(app.db.songs[1].name).toBe('稻香')
    el('editor').close(); await wait()
    expect([app.db.songs[1].name, applied().rows.length]).toEqual(['远端改', 1])
  })
  it('a new title from another device shows on the main background, but not over lyrics', async () => {
    const text = () => el('screen').querySelector('.front').textContent
    await apply([{ title: '远端标题', expect: '' }]); expect(text()).toBe('远端标题营会')
    go(); lyric(0)
    await apply([{ title: '再改', expect: '远端标题' }, { name: '新活动', expect: '营会' }])
    expect([app.db.title, app.db.name, text()]).toEqual(['再改', '新活动', '一\n二'])
    await apply([{ title: '过时的', expect: '不是现在的' }]); expect(app.db.title).toBe('再改')
  })
  it('nothing applies while a song spin runs', async () => {
    spin()
    await apply([{ name: '新名字', expect: '营会' }])
    expect(app.db.name).toBe('营会')
    stop(); await wait(350)
    expect(app.db.name).toBe('新名字')
  })
  it('status text, pictures and 最近删除', () => {
    const text = (m: any) => { sync.from!({ t: 'status', n: 0, bad: 0, ...m }); return app.cloudText }
    expect([text({ s: 'ok' }), text({ s: 'busy' }), text({ s: 'offline' }), text({ s: 'offline', n: 2 }), text({ s: 'ok', bad: 1 })]).toEqual(['云端已同步', '云端同步中', '云端离线', '离线 · 2 项待同步', '云端已同步 · 1 首未同步'])
    sync.from!({ t: 'trash', songs: [], images: [] }); expect(app.trash).toMatchObject({ songs: [] })
  })
  it('several quick changes here are sent once', async () => {
    commit(); commit(); app.db.songs[0].name = '改'; commit()
    await wait(350)
    expect(sync.sent.filter(m => m.t === 'local').map(m => m.local.songs[0].name)).toEqual(['改'])
  })
})

it('a song without lyrics can be shown, with nothing to page through', () => {
  app.prep = 2; go()
  expect(pages(app.live)).toEqual([])
  project({ type: 'home' }); expect(app.view.type).toBe('home')
})
