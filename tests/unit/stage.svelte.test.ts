import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, unmount, flushSync } from 'svelte'
import { app } from '../../app/src/state/app.svelte'
import Stage from '../../app/src/ui/Stage.svelte'
import Bar from '../../app/src/ui/Bar.svelte'

// What the buttons call, recorded instead of run.
const { calls, stub } = vi.hoisted(() => {
  const calls: unknown[][] = []
  return { calls, stub: (...names: string[]) => Object.fromEntries(names.map(n => [n, (...a: unknown[]) => { calls.push([n, ...a]) }])) }
})
vi.mock('../../app/src/control/show', () => stub('scene', 'cycle', 'send', 'undo'))

// LED 当前画面 and the bar above the tab content: the labels follow the store, the buttons call the page, and the preview frame is left to
// control/screen.ts (what it draws inside #screen stays when anything else changes).
describe('LED preview and its buttons', () => {
  let main: HTMLElement, c: ReturnType<typeof mount>, bar: ReturnType<typeof mount>
  beforeEach(() => {
    calls.length = 0
    Object.assign(app, { loaded: true, tab: 0, view: { type: 'home' }, scenes: ['河畔落日', '雨林萤火', '营会海报'], db: { version: 1, theme: 1, cycle: false } })
    main = document.createElement('main'); document.body.append(main)
    c = mount(Stage, { target: main }); bar = mount(Bar, { target: main }); flushSync()
  })
  afterEach(() => { unmount(c); unmount(bar); main.remove() })
  const q = (s: string) => main.querySelector(s) as HTMLElement
  const buttons = () => [...main.querySelectorAll('button')]

  it('has the same labels and buttons', () => {
    expect(q('#stagebox b').textContent).toBe('●　LED 当前画面')
    expect(buttons().map(b => b.textContent)).toEqual(['‹', '02', '›', '手动换景', '主背景 H', '纯背景', '撤回', '黑屏', '结束画面'])
    expect(main.querySelectorAll('#stagebox button')).toHaveLength(0)
    expect(q('#status').textContent).toBe('HOME')
    expect(q('#cycle').className).toBe('')
  })

  it('labels follow what is on the LED, the background and 逐首轮换', () => {
    app.view = { type: 'lyrics', text: '…' }; app.db.theme = 2; app.db.cycle = true; flushSync()
    expect([q('#status').textContent, q('#which').textContent, q('#cycle').textContent, q('#cycle').className]).toEqual(['LYRICS', '03', '逐首轮换 ✓', 'active'])
  })

  it('buttons call the page', () => {
    for (const b of buttons()) b.click()
    expect(calls).toEqual([['scene', 0], ['scene', 2], ['cycle'], ['send', 'home'], ['send', 'blank'], ['undo'], ['send', 'black'], ['send', 'end']])
    expect(app.tab).toBe(3) // the background number opens 画面
  })

  it('leaves the preview frame alone', () => {
    const drawn = document.createElement('div'); drawn.className = 'stage'; q('#screen').append(drawn)
    q('#screen').style.aspectRatio = '7/4'
    app.view = { type: 'title' }; app.db.theme = 0; app.db.cycle = true; flushSync()
    expect(q('#screen').firstElementChild).toBe(drawn)
    expect(q('#screen').style.aspectRatio).toBe('7 / 4')
  })

  it('empty labels until the library has loaded', () => {
    app.loaded = false; flushSync()
    expect([q('#status').textContent, q('#which').textContent, q('#cycle').textContent]).toEqual(['', '', ''])
  })
})
