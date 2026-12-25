// Runs the Worker + D1 locally (wrangler dev), then exercises the API and the in-page sync engine
// (extracted from Sunset-Live-v4.html) as two separate devices.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 8799, API = `http://127.0.0.1:${PORT}`
const state = mkdtempSync(join(tmpdir(), 'sunset-d1-'))
let dev
const DB_ID = /"database_id":\s*"([^"]+)"/.exec(readFileSync('wrangler.jsonc', 'utf8'))[1]

before(async () => {
  execSync(`npx wrangler d1 migrations apply DB --local --persist-to "${state}"`, { stdio: 'ignore', shell: true })
  dev = spawn(`npx wrangler dev --port ${PORT} --ip 127.0.0.1 --persist-to "${state}" --show-interactive-dev-session=false`, { shell: true, detached: process.platform !== 'win32', stdio: ['pipe', 'ignore', 'ignore'] }) // wrangler stops when stdin closes
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(API + '/api/health')).ok) return } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  throw Error('wrangler dev did not start')
})
after(() => {
  if (process.platform === 'win32') execSync(`taskkill /pid ${dev.pid} /T /F`, { stdio: 'ignore' })
  else process.kill(-dev.pid) // whole process group: shell + wrangler + workerd
  try { rmSync(state, { recursive: true, force: true }) } catch {}
})

const base = { artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, on: true, ask: true, draw: true, manual: false }
const song = (uid, no, name, extra = {}) => ({ ...base, uid, no, name, cat: 0, ...extra })
const post = (path, body, key) => fetch(API + path, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body),
}).then(async r => ({ status: r.status, body: await r.json() }))

test('serves the app and health check', async () => {
  const page = await fetch(API + '/')
  assert.equal(page.status, 200)
  assert.match(await page.text(), /夕阳清唱/)
  assert.deepEqual(await (await fetch(API + '/api/health')).json(), { ok: true })
})

test('create, update, conflict, delete, renumber, reject, auth', async () => {
  const c = await post('/api/libraries', { name: '营会', songs: [song('uid-aaaa-1', 1, '稻香', { lyrics: '还记得你说家是唯一的城堡' }), song('uid-bbbb-2', 2, '晴天')] })
  assert.equal(c.status, 200)
  const { id: lib, key } = c.body
  assert.equal(c.body.applied.length, 2)

  const up = await post('/api/sync', { lib, cursor: c.body.cursor, changes: [{ ...song('uid-aaaa-1', 1, '稻香', { lyrics: '新歌词' }), base: 1 }] }, key)
  assert.deepEqual(up.body.applied, [{ uid: 'uid-aaaa-1', version: 2, no: 1 }])

  const stale = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-aaaa-1', 1, '稻香', { lyrics: '旧设备' }), base: 1 }] }, key)
  assert.equal(stale.body.applied.length, 0)
  assert.equal(stale.body.conflicts[0].lyrics, '新歌词')

  const clash = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-cccc-3', 2, '新歌'), base: 0 }] }, key)
  assert.equal(clash.body.applied[0].no, 3, 'number 2 is taken, so the new song gets 3')

  const del = await post('/api/sync', { lib, cursor: '0:', changes: [{ uid: 'uid-bbbb-2', base: 1, del: 1 }] }, key)
  assert.equal(del.body.applied.length, 1)
  assert.ok(del.body.rows.find(r => r.uid === 'uid-bbbb-2').deleted)

  const reuse = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-dddd-4', 2, '补位'), base: 0 }] }, key)
  assert.equal(reuse.body.applied[0].no, 2, 'a deleted song frees its number')

  const big = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-eeee-5', 9, '太长', { lyrics: 'x'.repeat(50001) }), base: 0 }] }, key)
  assert.deepEqual(big.body.rejected, [{ uid: 'uid-eeee-5', reason: 'lyrics' }])

  assert.equal((await post('/api/sync', { lib, cursor: '0:' }, 'wrong-key')).status, 401)
  assert.equal((await post('/api/sync', { lib: 'nope', cursor: '0:' }, key)).status, 401)
})

test('pull paginates and bulk delete takes a snapshot', async () => {
  const songs = Array.from({ length: 100 }, (_, i) => song(`bulk-${String(i).padStart(4, '0')}`, i + 1, '歌' + i))
  const { body: c } = await post('/api/libraries', { name: 'bulk', songs })
  const more = Array.from({ length: 30 }, (_, i) => ({ ...song(`bulk-x${String(i).padStart(4, '0')}`, 101 + i, '加' + i), base: 0 }))
  await post('/api/sync', { lib: c.id, cursor: c.cursor, changes: more }, c.key)
  let cursor = '0:', rows = []
  for (;;) {
    const { body } = await post('/api/sync', { lib: c.id, cursor }, c.key)
    rows.push(...body.rows); cursor = body.cursor
    if (!body.more) break
  }
  assert.equal(rows.length, 130)
  assert.equal(new Set(rows.map(r => r.uid)).size, 130)

  const dels = songs.slice(0, 12).map(s => ({ uid: s.uid, base: 1, del: 1 }))
  const r = await post('/api/sync', { lib: c.id, cursor, changes: dels }, c.key)
  assert.equal(r.body.applied.length, 12)
  // Query through the running dev server (wrangler's local explorer) rather than reading the SQLite file from another process.
  const q = await fetch(API + `/cdn-cgi/local/explorer/api/d1/database/${DB_ID}/raw`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sql: `SELECT json_array_length(data) AS n FROM snapshots WHERE library_id = '${c.id}'` }),
  }).then(r => r.json())
  assert.deepEqual(q.result[0].results.rows, [[130]])
})

// ---- Two simulated devices running the real sync engine from the HTML ----

const html = readFileSync('Sunset-Live-v4.html', 'utf8')
const src = /<script id="syncsrc">([\s\S]*?)<\/script>/.exec(html)[1]
// The engine polls with setInterval; unref it so the test process can exit.
const { songHash, syncEngine } = new Function('setInterval', src + '\nreturn { songHash, syncEngine }')((f, ms) => setInterval(f, ms).unref())
const FIELDS = ['name', 'cat', 'artist', 'key', 'bpm', 'lead', 'note', 'lyrics', 'lines', 'on', 'ask', 'draw', 'manual']

// Mirrors applyRemote() in the page, minus the DOM.
function device(name, songs, cloud = null, fileSongs = []) {
  const d = { name, db: { name: '营会', seq: Math.max(1, ...songs.map(s => s.id + 1)), songs: structuredClone(songs) }, status: '', cloud, copies: [], sync: null }
  const nextNo = () => Math.max(d.db.seq, ...d.db.songs.map(x => x.id + 1))
  const move = (s, no) => { if (s.id === no) return; const c = d.db.songs.find(x => x !== s && x.id === no); if (c) move(c, nextNo()); s.id = no; d.db.seq = Math.max(d.db.seq, no + 1) }
  const eng = { postMessage: m => setTimeout(() => onmsg(m)) }
  syncEngine(eng)
  const send = m => setTimeout(() => eng.onmessage({ data: structuredClone(m) }))
  const local = () => ({ name: d.db.name, songs: d.db.songs })
  function onmsg(m) {
    if (m.t === 'status') d.status = m.s
    if (m.t === 'cloud') d.cloud = m.cloud
    if (m.t === 'persist') d.sync = m.sync
    if (m.t !== 'apply') return
    const ok = []
    for (const o of m.ops) {
      if (o.name !== undefined) { if (d.db.name === o.expect) d.db.name = o.name; continue }
      const s = d.db.songs.find(x => x.uid === o.uid)
      if (o.renumber) { if (s) move(s, o.renumber); ok.push(o.uid); continue }
      if ((s ? songHash(s) : null) !== o.expect) continue
      if (o.rekey) { s.uid = 'rk-' + Math.random().toString(36).slice(2, 12); ok.push(o.uid); continue }
      const r = o.row, f = {}; for (const k of FIELDS) f[k] = r[k]
      if (r.deleted) { if (s) d.db.songs = d.db.songs.filter(x => x !== s) }
      else if (s) { Object.assign(s, f); move(s, r.no) }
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
})
