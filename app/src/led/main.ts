// The LED page (/led). It runs in its own window and draws frames itself, so the control page's work never makes
// the LED stutter. The control page sends small messages over BroadcastChannel; this page answers with a heartbeat.
// It keeps the last frame on screen if the control page reloads or closes, and shows it again if this page reloads.
// Built-in backgrounds come from the offline cache; user pictures straight from this device's database.
import '../styles.css'
import { drawFrame, finishAll, fit, LED_CHANNEL, type LedMessage, type FrameOptions, type FrameView } from '../shared/frame'

const out = document.getElementById('out')!
// The control tab this LED belongs to (it keeps its id across reloads), as before: one LED window per control tab.
const owner = new URLSearchParams(location.search).get('c') || ''
const id = Math.random().toString(36).slice(2)
const keep = 'sunset.led.' + owner
const ch = new BroadcastChannel(LED_CHANNEL)
const post = (m: LedMessage) => { try { ch.postMessage(m) } catch {} }

type Frame = { html: string; v: FrameView; o: FrameOptions }
let frame: Frame | null = null, run = '', seq = -1, map: Record<string, string> = {}
const urls = new Map<string, string>() // picture id → object URL

function load<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(keep + k) || 'null') } catch { return null } }
function save(k: string, v: unknown) { try { localStorage.setItem(keep + k, JSON.stringify(v)) } catch {} }

function show(f: Frame) { frame = f; drawFrame(out, f.html, f.v, f.o) }

// ---- User pictures, read from IndexedDB (SunsetImages, written by the control page's sync engine).
let dbP: Promise<IDBDatabase | null> | null = null
function idb() {
  return dbP || (dbP = new Promise(ok => {
    try {
      const r = indexedDB.open('SunsetImages', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('img')
      r.onsuccess = () => ok(r.result)
      r.onerror = () => ok(null)
    } catch { ok(null) }
  }))
}
async function picture(pid: string): Promise<Blob | null> {
  const d = await idb()
  return d ? new Promise(ok => {
    try {
      const r = d.transaction('img').objectStore('img').get(pid)
      r.onsuccess = () => ok(r.result || null)
      r.onerror = () => ok(null)
    } catch { ok(null) }
  }) : null
}
let cssT: ReturnType<typeof setTimeout> | undefined
async function pictures(m: Record<string, string>) {
  map = m; save('#images', m)
  const missing: string[] = []
  for (const pid of Object.values(m)) if (!urls.has(pid)) {
    const b = await picture(pid)
    if (b) urls.set(pid, URL.createObjectURL(b)); else missing.push(pid)
  }
  css()
  if (missing.length) post({ t: 'need', c: owner, id, ids: missing }) // not saved yet, or a private window: the control page sends them
}
function files(f: Record<string, Blob>) {
  for (const [pid, b] of Object.entries(f)) if (!urls.has(pid) && b instanceof Blob) urls.set(pid, URL.createObjectURL(b))
  css()
}
// Rules for removed pictures stay, so a picture on screen never blanks. The style changes once no transition runs.
function css() {
  clearTimeout(cssT)
  if (out.getAnimations({ subtree: true }).some(a => a.effect?.getTiming().iterations !== Infinity)) { cssT = setTimeout(css, 200); return }
  let s = ''
  for (const [cls, pid] of Object.entries(map)) { const u = urls.get(pid); if (u) s += '.' + cls + '{background-image:url(' + u + ')}\n' }
  document.getElementById('usersc')!.textContent = s
}

ch.onmessage = e => {
  const m = e.data as LedMessage
  if (!('from' in m) || m.from !== owner) return
  if (m.t === 'frame') {
    if (m.run === run && m.seq <= seq) return // an older frame from the same control page
    run = m.run; seq = m.seq
    const f = { html: m.html, v: m.v, o: m.o }
    show(f); save('#frame', f)
  }
  if (m.t === 'images') pictures(m.map)
  if (m.t === 'finish') finishAll(out)
  if (m.t === 'files') files(m.files)
  if (m.t === 'focus') window.focus()
}

// The last frame and pictures first, then ask the control page for the current one.
const saved = load<Frame>('#frame'), savedMap = load<Record<string, string>>('#images')
if (savedMap) pictures(savedMap)
if (saved) show(saved)
post({ t: 'hello', c: owner, id })
setInterval(() => post({ t: 'beat', c: owner, id }), 1000)
addEventListener('pagehide', () => post({ t: 'bye', c: owner, id }))
addEventListener('resize', () => fit(out))
document.body.ondblclick = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen().catch(() => {})
}
Object.assign(window, { ledFrame: () => frame }) // for the browser tests
