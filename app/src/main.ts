// Entry point of the control page. It loads the styles, sets up the shared store (state/app.svelte.ts), gives the
// page script (legacy/app.js) the shared modules through window.Sunset, mounts the Svelte parts, then starts that
// script. The page script stays a classic script for now because its inline onclick handlers rely on its global
// functions and variables; Phase 3 replaces it with Svelte components, one area at a time.
import './styles.css'
import legacyUrl from './legacy/app.js?url'
import { BASE_SONG, CATS, SONG_FIELDS } from './shared/fields'
import { songHash } from './shared/songHash'
import { splitPages } from './shared/lyrics'
import { renderSlide } from './shared/slide'
import { esc, num } from './shared/format'
import { drawFrame, finishAll, rules } from './shared/frame'
import { startSync } from './sync/start'
import { mount } from 'svelte'
import { app, bridge, plain, toast, pages } from './state/app.svelte'
import TopBar from './ui/TopBar.svelte'
import Toast from './ui/Toast.svelte'
import Songs from './ui/Songs.svelte'
import Stage from './ui/Stage.svelte'
import { showTab } from './ui/body'
import { edit, saveSong, cancelEdit } from './ui/editor'
import { config } from './ui/fxpanel'

// Resolves when the first sync has finished or failed (or after 30 s at most). The big downloads, all the backgrounds
// for the preview and for offline use, wait for it, so on a slow connection they don't hold up the song library.
let settle!: () => void
const synced = new Promise<void>(ok => { settle = ok })
setTimeout(settle, 30000)
const startSyncFirst: typeof startSync = (init, onmessage) => startSync(init, e => {
  if (e.data.t === 'status' && e.data.s !== 'busy') settle()
  onmessage(e)
})

bridge(window)
Object.assign(window, {
  SONG_FIELDS,
  songHash,
  app, // the store, also for the browser tests
  edit, saveSong, cancelEdit, config,
  Sunset: { BASE_SONG, CATS, splitPages, pages, renderSlide, esc, num, plain, toast, showTab, startSync: startSyncFirst, synced, drawFrame, finishAll, rules },
})

// The parts already in Svelte. They follow the store, so they are correct before and after the page script starts.
mount(TopBar, { target: document.querySelector('header')! })
mount(Toast, { target: document.getElementById('toast')! })
mount(Songs, { target: document.querySelector('aside')! })
mount(Stage, { target: document.querySelector('main')!, anchor: document.querySelector('aside')! })

const page = document.createElement('script')
page.src = legacyUrl
document.body.append(page)

// Keeps the page and backgrounds on the device so the site also opens without internet (scripts/sw.js).
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !import.meta.env.DEV) {
  synced.then(() => navigator.serviceWorker.register('/sw.js')).catch(() => {})
}
