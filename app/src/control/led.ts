// The control page's side of the LED window. The LED is its own page (/led), drawn in its own window from small
// messages over BroadcastChannel, so work on this page never makes it stutter. It answers with a heartbeat
// (「LED 已连接」), keeps the last frame if this page reloads, and asks for the current frame when it opens or reloads.
// One LED window per control tab.
import { app, toast } from '../state/app.svelte'
import { LED_CHANNEL, rules, type LedMessage } from '../shared/frame'
import { newUid } from './library'
import { allClasses, scClass, slide, userClass, userUrl } from './scenes'

// This tab's id, kept across reloads.
const owner = (() => {
  const k = 'sunset.ctl'
  try {
    let v = sessionStorage.getItem(k)
    if (!v) { v = newUid().slice(0, 12); sessionStorage.setItem(k, v) }
    return v
  } catch { return newUid().slice(0, 12) }
})()
const run = newUid().slice(0, 8)
let ch: BroadcastChannel | null = null, seq = 0, seen = 0, opened = 0

const on = () => Date.now() - seen < 3500
type Outgoing = Extract<LedMessage, { from: string }>
type Unsigned<T> = T extends unknown ? Omit<T, 'from'> : never
function post(m: Unsigned<Outgoing>) { try { ch?.postMessage({ ...m, from: owner }) } catch {} }

export function ledFrame(html = slide(app.view)) {
  const { db, view } = app
  post({ t: 'frame', run, seq: ++seq, html, v: { type: view.type, title: view.title }, o: { cls: scClass(db.theme), ratio: db.ratio, motion: db.motion, rules: rules(db.fx), warm: allClasses() } })
}
export const ledFinish = () => post({ t: 'finish' })
export const ledImages = () => post({ t: 'images', map: Object.fromEntries([...userUrl.keys()].map(id => [userClass(id), id])) })
async function ledFiles(ids: string[]) {
  const files: Record<string, Blob> = {}
  for (const id of ids) {
    const u = userUrl.get(id)
    if (u) try { files[id] = await (await fetch(u)).blob() } catch {}
  }
  if (Object.keys(files).length) post({ t: 'files', files })
}

// Starts listening to the LED window and watching its heartbeat.
export function startLed() {
  if ('BroadcastChannel' in window) {
    ch = new BroadcastChannel(LED_CHANNEL)
    ch.onmessage = e => {
      const m = e.data as LedMessage
      if (!m || !('c' in m) || m.c !== owner) return
      if (m.t === 'bye') { seen = 0; app.led = false; return }
      seen = Date.now()
      if (m.t === 'hello') { ledImages(); if (app.loaded) ledFrame() }
      if (m.t === 'need') ledFiles(m.ids)
      app.led = true
    }
  }
  setInterval(() => { if (seen && !on()) { seen = 0; app.led = false } }, 1000)
}

// Opened without a link back to this page (noopener), so the browser runs it on its own thread: a busy control page
// cannot make the LED stutter. Without that link, the heartbeat tells whether it opened and whether it is still open.
export function openLED() {
  if (on()) { post({ t: 'focus' }); return toast('LED 窗口已打开') }
  if (Date.now() - opened < 5000) return
  opened = Date.now()
  window.open('/led?c=' + encodeURIComponent(owner), '_blank', 'popup,noopener,width=1120,height=630')
  toast('将新窗口移到 LED，双击画面全屏')
  setTimeout(() => { if (!on()) toast('LED 窗口没有打开：请允许浏览器弹出窗口，再点击打开 LED') }, 5000)
}
