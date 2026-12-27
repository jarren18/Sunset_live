// Draws LED frames with their transitions. Used by the control page (preview, transition panel) and the LED page,
// so both look and move the same. Moved unchanged from the page script; its globals are now the FrameOptions.

export const effects = ['Cut', 'Fade', 'Crossfade', 'Slide', 'Push', 'Rise', 'Zoom']
export const roles = ['歌词翻页', '歌曲标题', '背景图片', '互动页面', '歌单翻页', '歌曲揭晓', '结束画面']
export const presets: Record<string, [number, number][]> = {
  Acoustic: [[5, 190], [5, 440], [2, 1050], [3, 360], [4, 350], [6, 430], [1, 750]],
  Festival: [[5, 160], [6, 340], [2, 650], [3, 310], [4, 320], [6, 370], [2, 570]],
  Cinematic: [[2, 260], [5, 620], [2, 1450], [2, 500], [3, 460], [6, 580], [2, 980]],
  Minimal: [[0, 0], [1, 200], [2, 380], [1, 180], [0, 0], [1, 210], [1, 320]],
}

// [effect, milliseconds, direction] for each of the 7 roles.
export type Fx = [number, number, number]

// The saved transition settings, checked, with the Acoustic preset filling any gaps.
export function rules(saved: unknown): Fx[] {
  const a = saved as any[] | undefined
  return roles.map((_, i) => {
    const x = a?.[i]
    return Array.isArray(x) && Number.isInteger(x[0]) && effects[x[0]] && Number.isFinite(x[1])
      ? [x[0], Math.min(2000, Math.max(0, x[1])), [0, 1, 2, 3].includes(x[2]) ? x[2] : 0]
      : [...presets.Acoustic[i], 0] as Fx
  })
}

// The part of a view that decides which transition is used.
export interface FrameView { type: string; title?: string }

export interface FrameOptions {
  cls: string // background picture class (sc0–sc9 built in, su… user pictures)
  ratio: number // 0 = 16:9, 1 = 2:1, 2 = 7:4
  motion: boolean // transitions on
  rules: Fx[] // from rules()
  custom?: Fx | null // the transition panel's try-out: this effect for everything
  warm?: string[] | null // background classes to decode ahead, so switching never stutters
  warmAfter?: Promise<void> // decoding ahead waits for this (the control page: until the first sync is done)
}

// Shrinks the text until it fits the screen.
export function fit(el: Element | null) {
  if (!el) return
  const stage = el.querySelector('.stage') as HTMLElement | null
  if (!stage || !stage.clientWidth) return
  for (const node of stage.querySelectorAll<HTMLElement>('.front .fit')) {
    node.style.fontSize = ''
    let f = parseFloat(node.ownerDocument.defaultView!.getComputedStyle(node).fontSize)
    while ((node.scrollWidth > node.clientWidth + 1 || node.offsetHeight > stage.clientHeight * .87) && f > 1) {
      f *= Math.min(.99, node.clientWidth / Math.max(1, node.scrollWidth), stage.clientHeight * .865 / Math.max(1, node.offsetHeight))
      node.style.fontSize = f + 'px'
    }
  }
}

function role(a: FrameView | undefined, b: FrameView) {
  if (b.type === 'end') return 6
  if (b.type === 'reveal') return 5
  if (b.type === 'menu' && a?.type === 'menu' && a.title!.split('　')[0] === b.title!.split('　')[0]) return 4
  if (['menu', 'game', 'vote'].includes(b.type)) return 3
  if (b.type === 'lyrics' || b.type === 'blank' && a?.type === 'lyrics') return 0
  return 1
}

function dissolve(parent: HTMLElement, kind: string, node: HTMLElement, config: number[], back = false) {
  const [mode, ms, d = 0] = config, old = parent.querySelector('.' + kind) as HTMLElement | null
  let start: Keyframe = { opacity: 1, transform: 'none' }
  if (old && old.getAnimations().length && kind !== 'land') {
    const css = old.ownerDocument.defaultView!.getComputedStyle(old)
    start = { opacity: parseFloat(css.opacity), transform: css.transform }
  }
  parent.querySelectorAll('.gone-' + kind).forEach(n => n.remove())
  if (old) { old.classList.replace(kind, 'gone-' + kind); old.getAnimations().forEach(a => a.cancel()) }
  node.classList.add(kind); parent.append(node)
  if (!old || !mode || !ms) { old?.remove(); return }
  let easing = 'cubic-bezier(.22,.72,.15,1)', enter: Keyframe = { opacity: 0 }, exit: Keyframe = { opacity: 0 }
  const full: Keyframe = { opacity: 1, transform: 'none' }
  if (mode === 3 || mode === 4) {
    const dist = (d % 2 ? 1 : -1) * (back ? -1 : 1) * (mode === 4 ? 100 : 8)
    const move = (x: number) => d < 2 ? 'translate3d(' + x + '%,0,0)' : 'translate3d(0,' + x + '%,0)'
    enter = { opacity: mode === 4 ? 1 : 0, transform: move(-dist) }
    exit = { opacity: mode === 4 ? 1 : 0, transform: move(mode === 4 ? dist : dist * .25) }
    easing = 'cubic-bezier(.26,.72,.18,1)'
  }
  if (mode === 5) { enter.transform = 'translate3d(0,1.65%,0)'; exit.transform = 'translate3d(0,-0.65%,0)' }
  if (mode === 6) { enter.transform = 'scale(.965)'; exit.transform = 'scale(1.012)' }
  if (mode === 2) easing = 'cubic-bezier(.37,0,.23,1)'
  const opt: KeyframeAnimationOptions = { duration: ms, easing, fill: 'both' }
  const incoming = node.animate(mode === 1 ? [{ opacity: 0, offset: 0 }, { opacity: 0, offset: .39 }, { opacity: 1 }] : [enter, full], opt)
  const outgoing = old.animate(mode === 1 ? [start, { opacity: 0, offset: .41 }, { opacity: 0 }] : mode === 2 && kind === 'land' ? [full, full] : [start, exit], opt)
  outgoing.onfinish = () => { old.remove(); outgoing.cancel() }
  incoming.onfinish = () => incoming.cancel()
}

// Draws one frame (HTML from renderSlide) into a .frame element, with the transition its role calls for.
export function drawFrame(el: HTMLElement | null, html: string, v: FrameView, o: FrameOptions) {
  if (!el) return
  const doc = el.ownerDocument, x = el as any
  let stage = el.querySelector('.stage') as any
  if (o.warm && !x._preloaded) {
    x._preloaded = true
    const warm = o.warm
    let next = 0
    const step = () => {
      if (!el.isConnected || next >= warm.length) return
      const t = doc.createElement('i'); t.className = warm[next++]; el.append(t)
      const url = doc.defaultView!.getComputedStyle(t).backgroundImage.slice(5, -2); t.remove()
      const im = doc.createElement('img'); im.src = url
      im.decode().catch(() => {}).finally(() => setTimeout(step, 140))
    }
    const begin = () => { setTimeout(step, 400) }
    if (o.warmAfter) o.warmAfter.then(begin); else begin()
  }
  if (!stage || stage.dataset.ratio != o.ratio) {
    el.innerHTML = '<div class="stage" data-ratio="' + o.ratio + '" style="' + (o.ratio === 2 ? 'height:57.142857cqw;max-width:175cqh' : o.ratio ? 'height:50cqw;max-width:200cqh' : '') + '"></div>'
    stage = el.firstElementChild
  }
  const a = stage.lastView as FrameView | undefined, kind = role(a, v), cut: Fx = [0, 0, 0], opts = o.rules
  const instant = !a || v.type === 'black' || a.type === 'black' || v.type === 'game' && v.title === '命运抽歌' || (!o.custom && !o.motion)
  let fx: number[] = instant ? cut : o.custom || opts[kind]
  const bg = instant ? cut : o.custom || opts[2]
  if (v.type === 'black' || a?.type === 'black') { stage.replaceChildren(); stage.lastHTML = null; stage.lastBg = null }
  if (stage.lastBg !== o.cls) {
    const img = doc.createElement('div'); img.className = 'picture ' + o.cls
    dissolve(stage, 'land', img, bg); stage.lastBg = o.cls
  }
  if (stage.lastHTML !== html) {
    const box = doc.createElement('div'); box.innerHTML = html
    const shade = box.firstElementChild as HTMLElement, content = box.lastElementChild as HTMLElement
    if (stage.lastShade !== shade.style.background || !stage.querySelector('.dim')) {
      const ms = fx[0] ? Math.min(fx[1], 460) : 0
      dissolve(stage, 'dim', shade, [2, ms, 0]); stage.lastShade = shade.style.background
    }
    const back = kind === 4 && Number(v.title!.split('　')[1]?.split('/')[0]) < Number(a!.title!.split('　')[1]?.split('/')[0])
    if (stage.lastContent !== content.innerHTML || !stage.querySelector('.front')) {
      stage.lastContent = content.innerHTML
      if (stage.querySelector('.front')?.getAnimations().length && kind === 0) fx = [2, 85, 0]
      dissolve(stage, 'front', content, fx, back)
    }
    stage.lastHTML = html
  }
  stage.lastView = { type: v.type, title: v.title }
  fit(el)
}

// Finishes every running transition at once (停用动画).
export function finishAll(el: Element | null) {
  el?.getAnimations({ subtree: true }).forEach(a => { try { a.finish() } catch {} })
}

// Messages between the control page and the LED page, over BroadcastChannel('sunset-led').
// `from` / `c` is the control tab's id (kept across reloads); `run` changes on every load of the control page.
export const LED_CHANNEL = 'sunset-led'
export type LedMessage =
  | { t: 'frame'; from: string; run: string; seq: number; html: string; v: FrameView; o: FrameOptions } // control → LED
  | { t: 'images'; from: string; map: Record<string, string> } // control → LED: picture class → picture id
  | { t: 'finish'; from: string } // control → LED: 停用动画
  | { t: 'focus'; from: string } // control → LED: 打开 LED pressed while it is open: come to the front
  | { t: 'files'; from: string; files: Record<string, Blob> } // control → LED: pictures it could not read itself
  | { t: 'need'; c: string; id: string; ids: string[] } // LED → control: pictures missing from this device's database
  | { t: 'hello' | 'beat' | 'bye'; c: string; id: string } // LED → control: opened (send the current frame), every second, closing
