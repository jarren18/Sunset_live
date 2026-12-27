// Changes to the library made in 曲库 and 设置: switching songs on and off, deleting, and starting a new session.
import { app, redraw } from '../state/app.svelte'
import { commit } from './cloud'
import { song, songsOn } from './library'
import { rolling } from './screen'
import { forgetUndo, send } from './show'

// After the list of songs has changed: something valid stays ready, and the change is saved.
export function refresh() {
  if (rolling()) send('home')
  if (!song(app.prep)?.on) app.prep = songsOn()[0]?.id
  app.pair = []
  commit(); redraw()
}
export function switchOn(id: number) { const s = song(id); s.on = !s.on; refresh() }
export function del(id: number) {
  if (!confirm('删除《' + song(id).name + '》和歌词？30 天内可在曲库「最近删除」恢复。')) return
  app.db.songs = app.db.songs.filter((s: any) => s.id !== id)
  app.db.played = app.db.played.filter((x: number) => x !== id)
  refresh()
}
export function resetAll() {
  Object.assign(app, { live: null, idx: -1, prep: songsOn()[0]?.id, tab: 0, filter: -1, search: '' })
  send('home')
  forgetUndo()
  refresh()
}
export function reset() { if (confirm('开始新场次并清空已唱记录？')) { app.db.played = []; resetAll() } }
