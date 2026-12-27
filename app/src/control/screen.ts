// Draws the preview (#screen) and sends the same frame to the LED. Drawing and transitions are shared with the LED
// page (shared/frame.ts). Also the running song spin (命运抽歌), and waiting until nothing on screen moves.
import { app } from '../state/app.svelte'
import { drawFrame as draw, finishAll, rules, type Fx, type FrameView } from '../shared/frame'
import { synced } from './firstSync'
import { ledFinish, ledFrame, ledImages } from './led'
import { allClasses, scClass, slide, userClass, userUrl } from './scenes'

const screen = () => document.getElementById('screen')

// Draws one frame into the preview, or into the 转场 panel's try-out (which decodes no backgrounds ahead).
export function drawFrame(el: HTMLElement | null, html: string, v: FrameView = app.view, theme: number = app.db.theme, custom: Fx | null = null) {
  draw(el, html, v, {
    cls: scClass(theme), ratio: app.db.ratio, motion: app.db.motion, rules: rules(app.db.fx), custom,
    warm: el && el.id !== 'tryframe' ? allClasses() : null, warmAfter: synced,
  })
}

export function paint() {
  const html = slide(app.view), el = screen()!, r = app.db.ratio
  el.style.aspectRatio = r === 2 ? '7/4' : r ? '2/1' : '16/9'
  el.style.setProperty('--ar', String(r === 2 ? 1.75 : r ? 2 : 16 / 9))
  drawFrame(el, html)
  ledFrame(html)
}

// Finishes every running transition at once, here and on the LED (停用动画).
export function finishMotion() { finishAll(screen()); ledFinish() }

// ---- The song spin: `tick` runs every 125 ms until it is stopped or something else goes on the LED.
let spin: ReturnType<typeof setInterval> | undefined
export const rolling = () => spin !== undefined
export function roll(tick: () => void) { spin = setInterval(tick, 125) }
export function stopRolling() { clearInterval(spin); spin = undefined }

// Runs fn once no transition or song spin is on screen, in idle time, so remote changes never disturb the LED.
export function still(fn: () => void) {
  const moving = screen()?.getAnimations({ subtree: true }).some(a => a.effect?.getTiming().iterations !== Infinity)
  if (moving || rolling()) { setTimeout(() => still(fn), 300); return }
  if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 1000 }); else setTimeout(fn)
}

// ---- Added pictures: their styles change only while nothing moves. Rules for deleted pictures stay, so a picture on
// the LED never blanks.
let cssDirty = false
export function gotImage(m: { id: string; blob: Blob }) {
  if (userUrl.has(m.id)) return
  const url = URL.createObjectURL(m.blob)
  userUrl.set(m.id, url)
  new Image().src = url
  if (cssDirty) return
  cssDirty = true
  still(() => {
    cssDirty = false
    document.getElementById('usersc')!.textContent = [...userUrl].map(([id, u]) => '.' + userClass(id) + '{background-image:url(' + u + ')}\n').join('')
    ledImages()
  })
}
