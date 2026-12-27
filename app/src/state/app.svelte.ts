// The control page's shared state, one reactive store (Svelte 5 runes). The components (ui/) show it; the actions
// (control/) change it.
// Values in the store are reactive proxies. Anything leaving the page (sync worker, IndexedDB, BroadcastChannel) goes
// through plain() first, since proxies cannot be copied into another thread or a database.

import { flushSync } from 'svelte'
import { splitPages } from '../shared/lyrics'

type Page = ReturnType<typeof splitPages>[number]
export type View = { type: string; [k: string]: any }

export const app = $state({
  db: {} as Record<string, any>, // the library: songs, played, theme, ratio, size, motion, fx, title and name (the texts of 主背景) …
  tab: 0, // 现场 互动 曲库 画面 设置
  view: { type: 'home' } as View, // what is on the LED now
  live: null as Record<string, any> | null, // the song on the LED (a copy taken at GO)
  idx: 0, // its current lyric page
  prep: 1 as number | undefined, // the song ready in 预备歌曲
  loaded: false, // the library has been read from this device (or the built-in list)
  storage: '读取中', // 本机已保存 …
  cloudText: '', // 云端已同步 …
  led: false, // an LED window is connected
  blur: true, // 玻璃模糊 (设置): the blur behind the panels, on this device
  message: '', // the toast at the bottom
  search: '', // the song list's search box
  scenes: [] as string[], // background names: the 10 built-in ones, then the ones users added
  userSc: [] as { id: string; name: string; dark: boolean }[], // the backgrounds users added
  pair: [] as number[], // 二选一: the two songs last shown
  filter: -1, // 曲库: the category shown, -1 = all
  editing: null as string | null, // permanent id of the song open in the editor (null = a new song)
  redraws: 0, // goes up when the open tab is to start afresh (redraw)
  trash: null as { error?: number; songs?: any[]; images?: any[] } | null, // 最近删除, null until it has been read
})

export const TABS = ['现场', '互动', '曲库', '画面', '设置']

// A song's lyric pages, worked out once per version of its lyrics.
const pageMemo = new WeakMap<object, { k: string; v: Page[] }>()
export function pages(s: Record<string, any> | null | undefined): Page[] {
  if (!s) return []
  const k = s.lyrics + '\u0000' + s.lines + '\u0000' + s.manual, m = pageMemo.get(s)
  if (m?.k === k) return m.v
  const v = splitPages(s as any)
  pageMemo.set(s, { k, v })
  return v
}

// Shows a short message at the bottom for 2.4 s.
let messageT: ReturnType<typeof setTimeout> | undefined
export function toast(t: string) {
  app.message = t
  clearTimeout(messageT)
  messageT = setTimeout(() => { app.message = '' }, 2400)
}

// Starts the open tab afresh (except 现场, which only updates): fields and selects go back to the saved values and
// 最近删除 closes. The page is up to date when this returns, so the caller can scroll to a card straight away.
export function redraw() {
  app.trash = null
  app.redraws++
  flushSync()
}

export const plain = <T>(v: T): T => $state.snapshot(v) as T
