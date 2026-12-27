// @ts-nocheck — ported device simulation; typed checks live in tests/unit and tests/worker
// The real sync engine (app/src/sync/engine.ts) as several simulated devices against a local `wrangler dev`.
// Each device mirrors what the page does with the engine's messages (applyRemote), minus the DOM.
import { afterAll, beforeAll, test } from 'vitest'
import assert from 'node:assert/strict'
import { spawn, execSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncEngine, type EngineDeps } from '../../app/src/sync/engine'
import { songHash } from '../../app/src/shared/songHash'

const PORT = 8799, API = `http://127.0.0.1:${PORT}`
const state = mkdtempSync(join(tmpdir(), 'sunset-d1-'))
let dev: ChildProcess

beforeAll(async () => {
  execSync(`npx wrangler d1 migrations apply DB --local --persist-to "${state}"`, { stdio: 'ignore' })
  // wrangler stops when its stdin closes, so it gets a pipe that stays open
  dev = spawn(`npx wrangler dev --port ${PORT} --ip 127.0.0.1 --persist-to "${state}" --show-interactive-dev-session=false`, { shell: true, detached: process.platform !== 'win32', stdio: ['pipe', 'ignore', 'ignore'] })
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(API + '/api/health')).ok) return } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  throw Error('wrangler dev did not start')
})
afterAll(() => {
  sockets.forEach(ws => ws.close())
  if (process.platform === 'win32') execSync(`taskkill /pid ${dev.pid} /T /F`, { stdio: 'ignore' })
  else process.kill(-dev.pid!) // whole process group: shell + wrangler + workerd
  try { rmSync(state, { recursive: true, force: true }) } catch {}
})

const base = { artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, on: true, ask: true, draw: true, manual: false }
// A stand-in WebP file: the server checks only the signature and size.
const webp = (fill: number, n = 2000) => { const b = new Uint8Array(n).fill(fill); b.set([...'RIFF'].map(c => c.charCodeAt(0))); b.set([...'WEBP'].map(c => c.charCodeAt(0)), 8); return b }

// Timers are unref'd and sockets tracked so the test process can exit. Without WebSocket, a device can only poll.
const sockets = new Set<WebSocket>()
class TrackedSocket extends WebSocket { constructor(...a: ConstructorParameters<typeof WebSocket>) { super(...a); sockets.add(this) } }
const unref = (t: any) => (t.unref?.(), t)
const liveDeps: EngineDeps = {
  setTimeout: (f, ms) => unref(setTimeout(f, ms)), clearTimeout: t => clearTimeout(t), setInterval: (f, ms) => unref(setInterval(f, ms)),
  WebSocket: TrackedSocket as any,
}
const pollingOnly: EngineDeps = { ...liveDeps, WebSocket: undefined }

// Counts the engines' /api/sync requests, per device.
let syncCalls = 0
const syncLog: { t: number; dev: string; n: number }[] = []
const realFetch = globalThis.fetch
globalThis.fetch = (async (url: any, opts: any) => {
  if (String(url).endsWith('/api/sync')) { syncCalls++; try { const b = JSON.parse(opts.body); syncLog.push({ t: Date.now(), dev: b.dev, n: b.changes?.length || 0 }) } catch {} }
  return realFetch(url, opts)
}) as typeof fetch

const FIELDS = ['name', 'cat', 'artist', 'key', 'bpm', 'lead', 'note', 'lyrics', 'lines', 'on', 'ask', 'draw', 'manual']

// Mirrors applyRemote() in the page, minus the DOM.
function device(name: string, songs: any[], cloud: any = null, fileSongs: any[] = [], deps: EngineDeps = liveDeps) {
  const d = { name, db: { name: '营会', title: '', seq: Math.max(1, ...songs.map(s => s.id + 1)), songs: structuredClone(songs) }, status: '', cloud, copies: [], sync: null, images: [], blobs: new Map, imageErrors: [] }
  const nextNo = () => Math.max(d.db.seq, ...d.db.songs.map(x => x.id + 1))
  const move = (s, no) => { if (s.id === no) return; const c = d.db.songs.find(x => x !== s && x.id === no); if (c) move(c, nextNo()); s.id = no; d.db.seq = Math.max(d.db.seq, no + 1) }
  const eng = { postMessage: m => setTimeout(() => onmsg(m)) }
  syncEngine(eng, deps)
  const send = m => setTimeout(() => eng.onmessage({ data: structuredClone(m) }))
  const local = () => ({ name: d.db.name, title: d.db.title, songs: d.db.songs })
  function onmsg(m) {
    if (m.t === 'status') d.status = m.s
    if (m.t === 'cloud') d.cloud = m.cloud
    if (m.t === 'persist') d.sync = m.sync
    if (m.t === 'images') d.images = m.list
    if (m.t === 'image') d.blobs.set(m.id, m.blob)
    if (m.t === 'imageError') d.imageErrors.push(m.why)
    if (m.t !== 'apply') return
    const ok = []
    for (const o of m.ops) {
      if (o.name !== undefined) { if (d.db.name === o.expect) d.db.name = o.name; continue }
      if (o.title !== undefined) { if (d.db.title === o.expect) d.db.title = o.title; continue }
      const s = d.db.songs.find(x => x.uid === o.uid)
      if (o.renumber) { if (s) move(s, o.renumber); ok.push(o.uid); continue }
      if ((s ? songHash(s) : null) !== o.expect) continue
      if (o.rekey) { s.uid = 'rk-' + Math.random().toString(36).slice(2, 12); ok.push(o.uid); continue }
      const r = o.row, f = {}; for (const k of FIELDS) f[k] = r[k]
      if (o.adopt) s.uid = r.uid
      if (r.deleted) { if (s) d.db.songs = d.db.songs.filter(x => x !== s) }
      else if (s) { if (!o.mine) Object.assign(s, f); move(s, r.no) }
      else { const c = d.db.songs.find(x => x.id === r.no); if (c) move(c, nextNo()); d.db.songs.push({ ...base, ...f, id: r.no, uid: r.uid }) }
      if (o.copy) { const c = { ...base, ...o.copy, name: o.copy.name + '（副本）', uid: 'cp-' + Math.random().toString(36).slice(2, 12), id: nextNo() }; d.db.songs.push(c); d.copies.push(c.name) }
      ok.push(o.uid)
    }
    d.db.seq = Math.max(d.db.seq, m.seq || 0, nextNo())
    send({ t: 'applied', ok, local: local() })
  }
  d.start = () => send({ t: 'init', api: API, cloud: d.cloud, sync: d.sync, fileH: Object.fromEntries(fileSongs.map(s => [s.uid, songHash(s)])), local: local() })
  d.edit = fn => { fn(d.db); send({ t: 'local', local: local() }) }
  d.poke = () => send({ t: 'poke' })
  d.post = m => send(m)
  return d
}
const view = d => d.db.songs.map(s => `${s.id}|${s.name}|${s.lyrics}`).sort()
// Synced = every device idle, a fresh poll found nothing new, and all devices hold the same songs.
const settle = async (devs, ms = 30000) => {
  const t0 = Date.now()
  for (;;) {
    devs.forEach(d => d.poke())
    await new Promise(r => setTimeout(r, 1500))
    if (devs.every(d => d.status === 'ok') && devs.every(d => view(d).join() === view(devs[0]).join())) return
    if (Date.now() - t0 > ms) throw Error('not settled: ' + devs.map(d => d.name + '=' + d.status).join(' '))
  }
}

test('two devices: share by file, edit lyrics, conflicts keep both, delete vs edit', async () => {
  const seed = [1, 2, 3].map(i => ({ ...base, id: i, uid: 'seed-000' + i, name: '歌' + i, cat: 0 }))
  const A = device('A', seed)
  A.start()
  await settle([A])
  assert.ok(A.cloud?.lib, 'A created a library')

  // A edits lyrics before B joins; B opens the older saved file.
  A.edit(db => { db.songs[0].lyrics = '第一句\n第二句' })
  await settle([A])
  const B = device('B', seed, A.cloud, seed)
  B.start()
  await settle([A, B])
  assert.deepEqual(view(B), view(A), 'B adopted the newer lyrics from the cloud')

  // Concurrent edits of the same song: both versions survive.
  A.edit(db => { db.songs.find(s => s.uid === 'seed-0002').lyrics = 'A 的版本' })
  B.edit(db => { db.songs.find(s => s.uid === 'seed-0002').lyrics = 'B 的版本' })
  await settle([A, B]); await settle([A, B])
  const lyrics = view(A).join('\n')
  assert.match(lyrics, /A 的版本/)
  assert.match(lyrics, /B 的版本/)
  assert.match(lyrics, /（副本）/)
  assert.deepEqual(view(B), view(A))

  // Both add a new song offline with the same number: one gets renumbered, numbers stay unique.
  A.edit(db => db.songs.push({ ...base, id: db.seq++, uid: 'new-a-0001', name: 'A 新歌', cat: 0 }))
  B.edit(db => db.songs.push({ ...base, id: db.seq++, uid: 'new-b-0001', name: 'B 新歌', cat: 0 }))
  await settle([A, B]); await settle([A, B])
  assert.deepEqual(view(B), view(A))
  const ids = A.db.songs.map(s => s.id)
  assert.equal(new Set(ids).size, ids.length, 'song numbers are unique')

  // A deletes a song while B edits it: the edit wins, the song comes back under its own name.
  A.edit(db => { db.songs = db.songs.filter(s => s.uid !== 'seed-0003') })
  B.edit(db => { db.songs.find(s => s.uid === 'seed-0003').lyrics = '保留我' })
  await settle([A, B]); await settle([A, B])
  assert.deepEqual(view(B), view(A))
  assert.ok(A.db.songs.some(s => s.name === '歌3' && s.lyrics === '保留我'))

  // The texts of the main background: A changes the big one while B changes the small one, and both reach both.
  A.edit(db => { db.title = '星空音乐会' })
  B.edit(db => { db.name = '第21届' })
  await settle([A, B])
  for (const d of [A, B]) assert.deepEqual([d.db.title, d.db.name], ['星空音乐会', '第21届'])
  // A device that last synced with a version from before the title existed takes it, instead of clearing it.
  const { title: _, ...sync } = structuredClone(B.sync) as any
  const O = device('O', B.db.songs, B.cloud)
  O.db.name = '第21届'; O.sync = sync; O.start()
  await settle([A, O])
  assert.deepEqual([O.db.title, A.db.title], ['星空音乐会', '星空音乐会'])
})

test('devices opening the site fresh all join the one shared library without duplicates', async () => {
  // The library from the previous test is the site library. C, D and E start from the same built-in songs, with their own ids.
  const own = (prefix, list) => list.map((x, i) => ({ ...base, cat: 0, id: i + 1, uid: `${prefix}-own-${i}`, ...x }))
  const origin = [{ name: '歌1' }, { name: '歌2' }, { name: '歌3' }]
  const C = device('C', [...own('c', origin), { ...base, cat: 0, id: 4, uid: 'c-own-new', name: 'C 自己的歌', lyrics: '只有 C 有' }], null, own('c', origin))
  const D = device('D', own('d', [{ name: '歌1' }, { name: '歌2' }, { name: '歌3', lyrics: 'D 改的' }]), null, own('d', origin))
  const E = device('E', own('e', [{ name: 'A 新歌', lyrics: 'E 的歌词' }]), null, own('e', [{ name: 'A 新歌' }]))
  const A = device('A', [], null)
  for (const d of [A, C, D, E]) d.start()
  await settle([A, C, D, E], 60000); await settle([A, C, D, E], 60000)

  const lib = A.cloud.lib
  for (const d of [C, D, E]) assert.equal(d.cloud.lib, lib, d.name + ' joined the site library')
  const names = A.db.songs.map(s => s.name)
  for (const n of ['歌1', '歌2', '歌3', 'A 新歌']) assert.equal(names.filter(x => x === n).length, 1, n + ' appears once')
  assert.ok(A.db.songs.some(s => s.name === 'C 自己的歌' && s.lyrics === '只有 C 有'), 'a song saved only on C reaches everyone')
  assert.ok(A.db.songs.some(s => s.name === '歌1' && s.lyrics === '第一句\n第二句'), 'untouched songs take the library version')
  assert.ok(A.db.songs.some(s => s.name === '歌3（副本）' && s.lyrics === 'D 改的'), 'edited on both sides: the local edit is kept as a copy')
  assert.ok(A.db.songs.some(s => s.name === 'A 新歌' && s.lyrics === 'E 的歌词'), 'edited only on this device: the edit wins')
  assert.ok(!names.includes('A 新歌（副本）'))
  const ids = A.db.songs.map(s => s.id)
  assert.equal(new Set(ids).size, ids.length, 'song numbers are unique')

  // A save on one device shows up on the others by polling alone, within 15 seconds.
  const t0 = Date.now()
  C.edit(db => { db.songs.find(s => s.name === '歌2').lyrics = '十五秒内' })
  while (!(A.db.songs.some(s => s.lyrics === '十五秒内') && E.db.songs.some(s => s.lyrics === '十五秒内'))) {
    assert.ok(Date.now() - t0 < 15000, 'other devices updated within 15 s')
    await new Promise(r => setTimeout(r, 200))
  }
})

test('live: a save reaches other devices in about a second, and idle devices make no requests', async () => {
  const P = device('P', []), Q = device('Q', []), R = device('R', [], null, [], pollingOnly)
  for (const d of [P, Q, R]) d.start()
  await settle([P, Q, R], 60000)
  await new Promise(r => setTimeout(r, 2000)) // sockets open

  // Idle: with the live connection open, nobody polls (R, without one, keeps polling every 10 s).
  const before = syncCalls
  await new Promise(r => setTimeout(r, 12000))
  assert.ok(syncCalls - before <= 2, `idle requests in 12 s: ${syncCalls - before} (only R's polls expected)`)

  const t0 = Date.now()
  P.edit(db => { db.songs.find(s => s.name === '歌1').lyrics = '马上看到' })
  const has = d => d.db.songs.some(s => s.lyrics === '马上看到')
  while (!has(Q)) {
    assert.ok(Date.now() - t0 < 3000, 'Q got the edit within 3 s')
    await new Promise(r => setTimeout(r, 50))
  }
  const live = Date.now() - t0
  while (!has(R)) {
    assert.ok(Date.now() - t0 < 15000, 'R, polling only, got the edit within 15 s')
    await new Promise(r => setTimeout(r, 200))
  }
  console.log(`# live delivery ${live} ms, polling-only delivery ${Date.now() - t0} ms`)
})

test('images: a background added on one device reaches the others, and so does deleting it', async () => {
  const X = device('X', []), Y = device('Y', [])
  for (const d of [X, Y]) d.start()
  await settle([X, Y], 60000)
  await new Promise(r => setTimeout(r, 1500)) // live sockets open

  const t0 = Date.now()
  X.post({ t: 'addImage', name: '舞台背景.jpg', blob: new Blob([webp(9, 5000)], { type: 'image/webp' }), w: 1920, h: 1080, dark: true })
  while (!Y.blobs.size) {
    assert.ok(Date.now() - t0 < 5000, 'Y got the picture within 5 s')
    await new Promise(r => setTimeout(r, 50))
  }
  console.log(`# image delivery ${Date.now() - t0} ms`)
  assert.deepEqual(Y.images.map(i => [i.name, i.dark]), [['舞台背景', true]])
  assert.deepEqual(new Uint8Array(await [...Y.blobs.values()][0].arrayBuffer()), webp(9, 5000))
  await settle([X, Y])

  Y.post({ t: 'delImage', id: Y.images[0].id })
  const t1 = Date.now()
  while (X.images.length) {
    assert.ok(Date.now() - t1 < 5000, 'the delete reached X within 5 s')
    await new Promise(r => setTimeout(r, 50))
  }
  assert.deepEqual(X.imageErrors, [])
})

test('changes that are not shared (GO, background, transitions) send no sync request', async () => {
  const Z = device('Z', [])
  Z.start()
  await settle([Z], 60000)
  await new Promise(r => setTimeout(r, 1500))
  const t0 = Date.now()
  for (let i = 0; i < 5; i++) { Z.edit(db => { db.theme = i; db.played = [1] }); await new Promise(r => setTimeout(r, 300)) }
  await new Promise(r => setTimeout(r, 1500))
  const t1 = Date.now()
  Z.edit(db => { db.songs[0].note = '只改备注' })
  await new Promise(r => setTimeout(r, 1500))
  const z = syncLog.find(c => c.t >= t1 && c.n > 0)?.dev
  assert.ok(z, 'a song change is sent')
  assert.equal(syncLog.filter(c => c.dev === z && c.t >= t0 && c.t < t1).length, 0, 'no requests for local-only changes')
})
