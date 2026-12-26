import { describe, it, expect } from 'vitest'
import { flushSync } from 'svelte'
import { app, bridge, plain } from '../../app/src/state/app.svelte'

// The shared store: the old page script writes it through bare global names, Svelte components react to those writes,
// and plain() gives copies that can go to the sync worker, IndexedDB and the LED.
describe('shared store', () => {
  const w = {} as any
  bridge(w)

  it('global names read and write the store', () => {
    w.db = { songs: [{ id: 1, name: '稻香', on: true }] }
    w.tab = 2
    expect(app.tab).toBe(2)
    expect(app.db.songs[0].name).toBe('稻香')
    app.prep = 7
    expect(w.prep).toBe(7)
  })

  it('a component sees changes the old script makes, deep inside the library too', () => {
    const seen: string[] = []
    const stop = $effect.root(() => { $effect(() => { seen.push(app.db.songs.map((s: any) => s.name + (s.on ? '' : '·off')).join(',')) }) })
    flushSync()
    w.db.songs[0].on = false
    flushSync()
    w.db.songs.push({ id: 2, name: '晴天', on: true })
    flushSync()
    w.db = { songs: [] }
    flushSync()
    stop()
    expect(seen).toEqual(['稻香', '稻香·off', '稻香·off,晴天', ''])
  })

  it('the same song is the same object each time, so per-song caches keep working', () => {
    w.db = { songs: [{ id: 1, name: '稻香' }] }
    expect(app.db.songs[0]).toBe(w.db.songs[0])
    expect(app.db.songs.find((s: any) => s.id === 1)).toBe(app.db.songs[0])
  })

  it('plain() copies can be sent to another thread or stored', () => {
    w.db = { songs: [{ id: 1, name: '稻香', lyrics: '第一行\n第二行' }], fx: [[1, 300, 0]] }
    expect(() => structuredClone(app.db)).toThrow()
    const copy = plain(app.db)
    expect(structuredClone(copy)).toEqual({ songs: [{ id: 1, name: '稻香', lyrics: '第一行\n第二行' }], fx: [[1, 300, 0]] })
  })
})
