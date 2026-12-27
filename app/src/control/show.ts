// What goes on the LED: GO, lyrics, title, black and home screens, 撤回, backgrounds and screen settings.
import { app, pages, redraw, toast, type View } from '../state/app.svelte'
import { BASE_SONG } from '../shared/fields'
import { commit, syncing, tell } from './cloud'
import { song } from './library'
import { DEFAULT_TITLE } from '../shared/slide'
import { pin } from './scenes'
import { finishMotion, paint, stopRolling } from './screen'

// ---- Putting something on the LED. `prev` is what 撤回 goes back to.
let prev: Pick<typeof app, 'view' | 'live' | 'idx'> | null = null
const now = () => ({ view: app.view, live: app.live, idx: app.idx })
export const forgetUndo = () => { prev = null }

export function project(v: View) { stopRolling(); prev = now(); app.view = v; paint() }
export function send(type: string) { project({ type, s: app.live }); if (app.tab === 0) redraw() }
export function undo() {
  if (!prev) return
  stopRolling()
  const p = prev
  prev = now()
  Object.assign(app, p)
  paint(); redraw()
}

// ---- The song
export function pick(id: number) { app.prep = id; if (app.tab === 1) redraw() }
export function reveal() { const s = song(app.prep); if (s) project({ type: 'reveal', s: { ...s } }) }
export function go() {
  const s = song(app.prep), { db } = app
  if (!s?.on) return
  if (db.cycle && app.live && app.live.id !== s.id) { db.theme = (db.theme + 1) % app.scenes.length; pin() }
  project({ type: 'title', s: { ...s } })
  app.live = { ...s }; app.idx = -1
  if (!db.played.includes(app.prep)) db.played.push(app.prep)
  commit()
  app.tab = 0; redraw()
}
export function lyric(i: number) {
  const pg = pages(app.live)
  if (!pg[i]) return toast(pg.length ? '已到首尾' : '请先选歌并补充歌词')
  project({ type: 'lyrics', text: pg[i].text, s: app.live })
  app.idx = i; app.tab = 0
  redraw()
  follow(i)
}
// To the first page of a part: by its number (1–9) or by its name (副歌, 桥段).
export function jump(x: number | RegExp) {
  const i = pages(app.live).findIndex(a => typeof x === 'number' ? a.part === x : x.test(a.label))
  if (i < 0) return toast('没有对应段落')
  lyric(i)
}
export function toggle() { if (!app.live) return; if (app.view.type === 'lyrics') send('blank'); else lyric(Math.max(0, app.idx)) }
export function demo() {
  const s = { ...BASE_SONG, id: 0, name: '歌词试投', lyrics: '[Verse]\n夕阳落在窗边\n我们轻轻唱一遍\n[Chorus]\n今天和你一起唱过的这一首歌\n明天还记得吗' }
  project({ type: 'title', s })
  app.live = s; app.idx = -1
  lyric(0)
}

// Keeps the current lyric card and the next one in view, scrolling the tab content smoothly only when they get near its edge.
function follow(i: number) {
  const c = document.querySelectorAll('.tile'), a = c[i]
  if (!a) return
  const n = c[i + 1] || a, box = document.getElementById('body')!
  if (box.scrollHeight <= box.clientHeight) { a.scrollIntoView({ block: 'nearest' }); return } // phones: the page scrolls, not the tab content
  const r = box.getBoundingClientRect(), m = 24, start = r.top + parseFloat(getComputedStyle(box).paddingTop) // below the bar
  const top = a.getBoundingClientRect().top, bot = n.getBoundingClientRect().bottom
  const d = i === 0 ? -box.scrollTop // page 1: back to the top, with the song name and buttons
    : bot > r.bottom - m ? Math.min(bot - r.bottom + m, top - start - m) : top < start + m ? top - start - m : 0
  if (d) box.scrollBy({ top: d, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

// ---- Backgrounds and screen settings
export function scene(i: number) { const n = app.scenes.length; app.db.theme = (i % n + n) % n; pin(); commit(); paint() }
export function cycle() { app.db.cycle = !app.db.cycle; commit() }
export function offFx() { app.db.motion = !app.db.motion; commit(); if (!app.db.motion) finishMotion() }
// The texts of the main background: the big title (empty = the default) and the small 活动名称. Saved for every device,
// and on the LED at once if the main background is showing.
export function setText(k: 'title' | 'name', text: string) {
  let v = text.slice(0, 200) // the server's limit
  if (k === 'title' && (!v.trim() || v === DEFAULT_TITLE)) v = ''
  if ((app.db[k] ?? '') === v) return
  app.db[k] = v
  commit()
  if (app.view.type === 'home') paint()
}
// 应用到 LED in 画面: the shape and the lyric size.
export function applyStyle() {
  const v = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value
  Object.assign(app.db, { ratio: +v('ratio'), size: Math.max(3, Math.min(22, +v('size') || 10)) })
  pin(); commit(); paint()
}
export function addImages(input: HTMLInputElement) {
  const files = [...input.files!].filter(f => /^image\//.test(f.type))
  input.value = ''
  if (!syncing()) return toast('需要连接云端才能添加背景图')
  for (const f of files) {
    if (f.size > 40e6) { toast('《' + f.name + '》太大'); continue }
    tell({ t: 'addImage', file: f, name: f.name })
  }
  if (files.length) toast('正在压缩并上传背景图…')
}
export function removeImage(id: string) {
  if (syncing() && confirm('删除这张背景图？所有设备都会删除，30 天内可在「最近删除的背景」恢复。')) tell({ t: 'delImage', id })
}
