import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import { app, toast } from '../../app/src/state/app.svelte'
import TopBar from '../../app/src/ui/TopBar.svelte'
import Toast from '../../app/src/ui/Toast.svelte'

// What the buttons call, recorded instead of run.
const { calls, stub } = vi.hoisted(() => {
  const calls: unknown[][] = []
  return { calls, stub: (...names: string[]) => Object.fromEntries(names.map(n => [n, (...a: unknown[]) => { calls.push([n, ...a]) }])) }
})
vi.mock('../../app/src/control/show', () => stub('offFx'))
vi.mock('../../app/src/control/led', () => stub('openLED'))
vi.mock('../../app/src/ui/fxpanel', () => stub('config'))

// The top bar and the toast follow the store: whatever an action or another device changes shows by itself.
describe('top bar', () => {
  let header: HTMLElement, bar: ReturnType<typeof mount>
  beforeEach(() => {
    calls.length = 0
    Object.assign(app, { db: { version: 1, motion: true }, tab: 0, storage: '本机已保存', cloudText: '', led: false })
    header = document.createElement('header'); document.body.append(header)
    bar = mount(TopBar, { target: header }); flushSync()
  })
  afterEach(() => { unmount(bar); header.remove() })
  const q = (s: string) => header.querySelector(s) as HTMLElement

  it('has the same buttons in the same order', () => {
    expect([...header.children].map(e => e.tagName + ':' + e.textContent)).toEqual([
      'STRONG:◒ 夕阳清唱', 'EM:SUNSET LIVE', 'NAV:现场互动曲库画面设置', 'SPAN:', 'BUTTON:转场', 'BUTTON:停用动画', 'SPAN:本机已保存 · 仅预览', 'BUTTON:打开 LED ↗',
    ])
    expect(q('#nav button').className).toBe('active')
  })

  it('a tab click opens the tab, and a tab opened elsewhere is shown as active', () => {
    const n = app.redraws
    ;(header.querySelectorAll('#nav button')[2] as HTMLElement).click(); flushSync()
    expect([app.tab, app.redraws]).toEqual([2, n + 1])
    expect(q('#nav .active').textContent).toBe('曲库')
    app.tab = 3; flushSync()
    expect(q('#nav .active').textContent).toBe('画面')
  })

  it('status: save, cloud and LED', () => {
    app.cloudText = '云端已同步'; app.led = true; flushSync()
    expect(q('#link').textContent).toBe('本机已保存 · 云端已同步 · LED 已连接')
    app.cloudText = '离线 · 2 项待同步'; app.led = false; flushSync()
    expect(q('#link').textContent).toBe('本机已保存 · 离线 · 2 项待同步 · 仅预览')
  })

  it('停用动画 / 恢复动画 follows the setting, and the buttons call the page', () => {
    app.db.motion = false; flushSync()
    expect([q('#fxkill').textContent, q('#fxkill').className]).toEqual(['恢复动画', 'warn'])
    for (const b of header.querySelectorAll(':scope > button')) (b as HTMLElement).click()
    expect(calls).toEqual([['config'], ['offFx'], ['openLED']])
  })

  it('shows 停用动画 before the library has loaded', () => {
    app.db = {}; flushSync()
    expect(q('#fxkill').textContent).toBe('停用动画')
  })
})

describe('toast', () => {
  it('shows a message for 2.4 s, and a new one restarts the time', () => {
    vi.useFakeTimers()
    const box = document.createElement('div'), t = mount(Toast, { target: box })
    // #toast:empty hides it: Svelte leaves only a comment and zero-length text, which do not count for :empty.
    const empty = () => box.children.length === 0 && [...box.childNodes].every(n => n.nodeType === 8 || n.textContent === '')
    flushSync()
    expect(empty()).toBe(true)
    toast('已保存'); flushSync()
    expect(box.textContent).toBe('已保存')
    vi.advanceTimersByTime(2000); toast('转场已保存'); vi.advanceTimersByTime(2000); flushSync()
    expect(box.textContent).toBe('转场已保存')
    vi.advanceTimersByTime(500); flushSync()
    expect(empty()).toBe(true)
    unmount(t); vi.useRealTimers()
  })
})
