// The control page's shared state, one reactive store (Svelte 5 runes) that the Svelte components and the old page
// script (legacy/app.js) both use while Phase 3 moves the page over one area at a time. The old script keeps its bare
// names (db, tab, view …): they are accessors on window that read and write this store.
// Values in the store are reactive proxies. Anything leaving the page (sync worker, IndexedDB, BroadcastChannel) goes
// through plain() first, since proxies cannot be copied into another thread or a database.

import { splitPages } from '../shared/lyrics'

type Page = ReturnType<typeof splitPages>[number]
export type View = { type: string; [k: string]: any }

export const app = $state({
  db: {} as Record<string, any>, // the library: songs, played, theme, ratio, size, motion, fx, name …
  tab: 0, // 现场 互动 曲库 画面 设置
  view: { type: 'home' } as View, // what is on the LED now
  live: null as Record<string, any> | null, // the song on the LED (a copy taken at GO)
  idx: 0, // its current lyric page
  prep: 1 as number | undefined, // the song ready in 预备歌曲
  loaded: false, // the library has been read from this device (or the built-in list)
  storage: '读取中', // 本机已保存 …
  cloudText: '', // 云端已同步 …
  led: false, // an LED window is connected
  message: '', // the toast at the bottom
  search: '', // the song list's search box
  scenes: [] as string[], // background names: the 10 built-in ones, then the ones users added
  userSc: [] as { id: string; name: string; dark: boolean }[], // the backgrounds users added
  pair: [] as number[], // 二选一: the two songs last shown
  filter: -1, // 曲库: the category shown, -1 = all
  editing: null as string | null, // permanent id of the song open in the editor (null = a new song)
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

// Calls a function of the old page script (render, config …) until that part moves to Svelte too.
export const legacy = (name: string, ...args: unknown[]) => (window as any)[name]?.(...args)

export const plain = <T>(v: T): T => $state.snapshot(v) as T

// The old script's names for the store's values.
export function bridge(w: Window) {
  for (const k of Object.keys(app) as (keyof typeof app)[]) {
    Object.defineProperty(w, k, { get: () => app[k], set: v => { (app as any)[k] = v }, configurable: true })
  }
}
