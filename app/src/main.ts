// Entry point of the control page. It loads the styles, gives the page script (legacy/app.js) the shared modules
// through window.Sunset, then starts that script. The page script stays a classic script for now because its
// inline onclick handlers rely on its global functions and variables; Phase 3 replaces it with Svelte components.
import './styles.css'
import legacyUrl from './legacy/app.js?url'
import { BASE_SONG, SONG_FIELDS } from './shared/fields'
import { songHash } from './shared/songHash'
import { splitPages } from './shared/lyrics'
import { renderSlide } from './shared/slide'
import { esc, num } from './shared/format'
import { drawFrame, finishAll, fit, rules, effects, roles, presets } from './shared/frame'
import { startSync } from './sync/start'

Object.assign(window, {
  SONG_FIELDS,
  songHash,
  Sunset: { BASE_SONG, splitPages, renderSlide, esc, num, startSync, drawFrame, finishAll, fit, rules, effects, roles, presets },
})

const page = document.createElement('script')
page.src = legacyUrl
document.body.append(page)

// Keeps the page and backgrounds on the device so the site also opens without internet (scripts/sw.js).
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !import.meta.env.DEV) {
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}
