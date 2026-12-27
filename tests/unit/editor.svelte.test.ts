import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushSync } from 'svelte'
import { app, plain } from '../../app/src/state/app.svelte'
import { edit, saveSong, cancelEdit } from '../../app/src/ui/editor'
import { config } from '../../app/src/ui/fxpanel'
import { presets } from '../../app/src/shared/frame'

// Recorded instead of run: saving, and drawing the try-out frame.
const called = vi.hoisted(() => [] as string[])
vi.mock('../../app/src/control/songs', () => ({ refresh: () => { called.push('refresh') } }))
vi.mock('../../app/src/control/cloud', () => ({ commit: () => { called.push('commit') } }))
vi.mock('../../app/src/control/screen', () => ({ drawFrame: () => {} }))
vi.mock('../../app/src/control/scenes', () => ({ slide: () => '' }))
vi.mock('../../app/src/control/library', () => ({ newUid: () => 'fresh' }))

const song = (id: number, name: string, more = {}) => ({ id, uid: 'uid-' + id, name, cat: 0, artist: '', key: '', bpm: '', lead: '', note: '', lyrics: 'a\nb\nc', lines: 2, manual: false, on: true, ask: true, draw: true, ...more })
const el = (id: string) => document.getElementById(id) as any
const type = (id: string, v: string) => { el(id).value = v; el(id).dispatchEvent(new Event('input', { bubbles: true })); flushSync() }
beforeEach(() => {
  called.length = 0
  document.body.innerHTML = '<dialog id="editor"></dialog><dialog id="fxpanel"></dialog>'
  Object.assign(app, { prep: 1, search: '稻', editing: null, scenes: ['一', '二'], db: { version: 1, seq: 3, theme: 0, ratio: 2, motion: true, songs: [song(1, '找自己'), song(2, '稻香')] } })
})

describe('song editor', () => {
  it('previews the pages while typing and saves only on 保存', () => {
    edit(2)
    expect([el('ename').value, el('npg').textContent, app.editing]).toEqual(['稻香', '分页预览 · 2 页', 'uid-2'])
    type('elyrics', '[Verse]\n一\n二\n\n[Chorus]\n三\n四\n五')
    expect(el('npg').textContent).toBe('分页预览 · 3 页')
    expect(app.db.songs[1].lyrics).toBe('a\nb\nc')
    type('ename', '  稻香 2 ')
    saveSong()
    expect([app.db.songs[1].name, app.db.songs[1].uid, app.db.songs.length, app.prep, app.search, el('editor').open]).toEqual(['稻香 2', 'uid-2', 2, 2, '', false])
    expect(called).toContain('refresh')
  })
  it('a name is required', () => {
    edit(1); type('ename', '   '); saveSong(); flushSync()
    expect([el('error').textContent, el('editor').open, app.db.songs[0].name]).toEqual(['请填写歌名', true, '找自己'])
  })
  it('复制 and ＋ 新增 add a song with its own number and id', () => {
    edit(2, true)
    expect([el('ename').value, document.querySelector('#editor h2')!.textContent]).toEqual(['稻香（副本）', '新增歌曲'])
    saveSong()
    edit(); type('ename', '新歌'); saveSong()
    expect(app.db.songs.slice(2).map((s: any) => [s.id, s.uid, s.name])).toEqual([[3, 'fresh', '稻香（副本）'], [4, 'fresh', '新歌']])
  })
  it('saves the right song after another device renumbered it, and as a new one if it was deleted', () => {
    edit(2); app.db.songs[1].id = 7; type('elyrics', '改'); saveSong()
    expect([app.db.songs[1].id, app.db.songs[1].lyrics, app.prep]).toEqual([7, '改', 7])
    edit(7); app.db.songs = [app.db.songs[0]]; saveSong()
    expect(app.db.songs.map((s: any) => s.uid)).toEqual(['uid-1', 'fresh'])
    expect(app.message).toBe('已保存 · 按 GO 载入最新版本')
  })
  it('取消 asks only when something was typed', () => {
    const ask = vi.fn(() => false); window.confirm = ask
    edit(1); cancelEdit()
    expect([ask.mock.calls.length, el('editor').open]).toEqual([0, false])
    edit(1); type('ename', '改'); cancelEdit()
    expect([ask.mock.calls.length, el('editor').open]).toEqual([1, true])
  })
})

describe('转场 panel', () => {
  const buttons = () => [...document.querySelectorAll('#fxpanel button')] as HTMLButtonElement[]
  const press = (t: string) => { buttons().find(b => b.textContent === t)!.click(); flushSync() }
  const active = () => document.querySelector('#fxpanel button.active')?.textContent
  it('starts from the saved settings; presets and edits are saved only with 应用并保存', () => {
    config()
    expect(active()).toBe('Acoustic')
    press('Cinematic')
    expect([active(), app.db.fx]).toEqual(['Cinematic', undefined])
    press('取消'); config()
    expect(active()).toBe('Acoustic')
    press('Festival')
    const ms = document.querySelectorAll('.fxrow input')[1] as HTMLInputElement
    ms.value = '9999'; ms.dispatchEvent(new Event('change', { bubbles: true })); flushSync()
    expect([ms.value, active()]).toEqual(['2000', undefined])
    press('应用并保存')
    expect(plain(app.db.fx)).toEqual(presets.Festival.map((x, i) => i === 1 ? [6, 2000, 0] : [...x, 0]))
    expect([called.includes('commit'), el('fxpanel').open]).toEqual([true, false])
  })
  it('Cut has no time or direction; another effect gets 300 ms', () => {
    config(); press('Minimal')
    const [effect, dir] = document.querySelectorAll('.fxrow select') as any, ms = document.querySelector('.fxrow input') as HTMLInputElement
    expect([dir.disabled, ms.disabled]).toEqual([true, true])
    effect.value = '4'; effect.dispatchEvent(new Event('change', { bubbles: true })); flushSync()
    expect([dir.disabled, ms.disabled, ms.value]).toEqual([false, false, '300'])
  })
})
