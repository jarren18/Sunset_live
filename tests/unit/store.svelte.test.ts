import { describe, it, expect } from 'vitest'
import { flushSync } from 'svelte'
import { app, plain, redraw } from '../../app/src/state/app.svelte'

// The shared store: components react to every write, redraw() updates the page at once, and plain() gives copies that can go to the sync worker, IndexedDB and the LED.
describe('shared store', () => {
  it('a component sees every change, deep inside the library too', () => {
    app.db = { songs: [{ id: 1, name: '稻香', on: true }] }
    const seen: string[] = []
    const stop = $effect.root(() => { $effect(() => { seen.push(app.db.songs.map((s: any) => s.name + (s.on ? '' : '·off')).join(',')) }) })
    flushSync()
    app.db.songs[0].on = false
    flushSync()
    app.db.songs.push({ id: 2, name: '晴天', on: true })
    flushSync()
    app.db = { songs: [] }
    flushSync()
    stop()
    expect(seen).toEqual(['稻香', '稻香·off', '稻香·off,晴天', ''])
  })

  it('the same song is the same object each time, so per-song caches keep working', () => {
    app.db = { songs: [{ id: 1, name: '稻香' }] }
    expect(app.db.songs[0]).toBe(app.db.songs[0])
    expect(app.db.songs.find((s: any) => s.id === 1)).toBe(app.db.songs[0])
  })

  it('plain() copies can be sent to another thread or stored', () => {
    app.db = { songs: [{ id: 1, name: '稻香', lyrics: '第一行\n第二行' }], fx: [[1, 300, 0]] }
    expect(() => structuredClone(app.db)).toThrow()
    const copy = plain(app.db)
    expect(structuredClone(copy)).toEqual({ songs: [{ id: 1, name: '稻香', lyrics: '第一行\n第二行' }], fx: [[1, 300, 0]] })
  })

  it('redraw() closes 最近删除 and runs effects before it returns', () => {
    let runs = 0
    const stop = $effect.root(() => { $effect(() => { app.redraws; runs++ }) })
    flushSync()
    app.trash = { songs: [] }; redraw()
    expect([runs, app.trash]).toEqual([2, null])
    stop()
  })
})
