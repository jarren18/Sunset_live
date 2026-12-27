// Keyboard shortcuts (listed in 现场 and 设置). F8 blacks out the LED whatever is open.
import { app } from '../state/app.svelte'
import { saveSong } from '../ui/editor'
import { catalog, game, mood, spin, stop, turn, vote } from './games'
import { rolling } from './screen'
import { jump, lyric, scene, send, toggle } from './show'

const open = (id: string) => (document.getElementById(id) as HTMLDialogElement).open
const LYRIC_KEYS = [' ', 'arrowleft', 'arrowright', 'c', 'b', 'l', 't']

const LIVE: Record<string, () => void> = {
  h: () => send('home'),
  l: toggle,
  t: () => { if (app.live) send('title') },
  arrowright: () => lyric(app.idx + 1),
  arrowleft: () => lyric(app.idx - 1),
  ' ': () => lyric(app.idx + 1),
  c: () => jump(/^(chorus|副歌)/i),
  b: () => jump(/^(bridge|桥段|过桥)/i),
}
const INTERACT: Record<string, () => void> = { s: () => catalog(), m: mood, v: () => vote(true), r: spin, g: () => game(4) }

function onKey(e: KeyboardEvent) {
  if (e.key === 'F8' && app.loaded) { e.preventDefault(); send('black'); return }
  if (!app.loaded || open('fxpanel') || e.isComposing || e.repeat) return
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, at = e.target as HTMLElement
  if (open('editor')) { if (mod && k === 's') { e.preventDefault(); saveSong() } return }
  if (mod && k === 'f') { e.preventDefault(); const s = document.getElementById('search') as HTMLInputElement; s.focus(); s.select(); return }
  if (mod || e.altKey) return
  if (at.matches('input,textarea,select')) { if (k === 'escape') at.blur(); return }
  if (k === '[' || k === ']') { scene(app.db.theme + (k === '[' ? -1 : 1)); return }

  const { type, items } = app.view, song = ['lyrics', 'title', 'blank'].includes(type)
  if (LYRIC_KEYS.includes(k)) {
    if (rolling()) { if (k === ' ') { e.preventDefault(); stop(); return } }
    else if (type === 'menu') { // a page of songs turns; nothing else on a menu reacts to the lyric keys
      e.preventDefault()
      if (items?.[0]?.id && [' ', 'arrowleft', 'arrowright'].includes(k)) turn(k === 'arrowleft' ? -1 : 1)
      return
    } else if (!song) { if (k === ' ') e.preventDefault(); return }
  }
  const fn = /^[1-9]$/.test(k) && app.tab === 0 && song ? () => jump(+k) : app.tab === 1 && INTERACT[k] || LIVE[k]
  if (fn) { e.preventDefault(); fn() }
}

export const startKeys = () => document.addEventListener('keydown', onKey)
