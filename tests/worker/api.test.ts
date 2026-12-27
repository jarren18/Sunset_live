// The sync API, run inside the Workers runtime with a local D1, R2 bucket and Durable Objects.
import { env } from 'cloudflare:test'
import { exports } from 'cloudflare:workers'
import { describe, expect, test } from 'vitest'

const BASE = { artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, on: true, ask: true, draw: true, manual: false }
const song = (uid: string, no: number, name: string, extra = {}) => ({ ...BASE, uid, no, name, cat: 0, ...extra })
const call = (path: string, init: RequestInit) => exports.default.fetch(new Request('https://site.test' + path, init))
const post = async (path: string, body: unknown, key?: string) => {
  const r = await call(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) })
  return { status: r.status, body: await r.json() as any }
}
const library = async (name = 'test', songs: object[] = []) => (await post('/api/libraries', { name, songs })).body
// A stand-in WebP file: the server checks only the signature and size.
const webp = (fill: number, n = 2000) => {
  const b = new Uint8Array(n).fill(fill)
  b.set([...'RIFF'].map(c => c.charCodeAt(0)))
  b.set([...'WEBP'].map(c => c.charCodeAt(0)), 8)
  return b
}
const upload = async (lib: string, key: string, bytes: Uint8Array, type = 'image/webp', name = '海报') => {
  const r = await call(`/api/image/add?lib=${lib}&name=${encodeURIComponent(name)}&w=1920&h=1080&dark=1`, { method: 'POST', headers: { 'content-type': type, authorization: 'Bearer ' + key }, body: bytes })
  return { status: r.status, body: await r.json() as any }
}

test('health check reads the database', async () => {
  const r = await call('/api/health', {})
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ ok: true })
})

test('create, update, conflict, delete, renumber, reject, auth', async () => {
  const c = await post('/api/libraries', { name: '营会', songs: [song('uid-aaaa-1', 1, '稻香', { lyrics: '还记得你说家是唯一的城堡' }), song('uid-bbbb-2', 2, '晴天')] })
  expect(c.status).toBe(200)
  const { id: lib, key } = c.body
  expect(c.body.applied).toHaveLength(2)

  const up = await post('/api/sync', { lib, cursor: c.body.cursor, changes: [{ ...song('uid-aaaa-1', 1, '稻香', { lyrics: '新歌词' }), base: 1 }] }, key)
  expect(up.body.applied).toEqual([{ uid: 'uid-aaaa-1', version: 2, no: 1 }])

  const stale = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-aaaa-1', 1, '稻香', { lyrics: '旧设备' }), base: 1 }] }, key)
  expect(stale.body.applied).toHaveLength(0)
  expect(stale.body.conflicts[0].lyrics).toBe('新歌词')

  const clash = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-cccc-3', 2, '新歌'), base: 0 }] }, key)
  expect(clash.body.applied[0].no, 'number 2 is taken, so the new song gets 3').toBe(3)

  const del = await post('/api/sync', { lib, cursor: '0:', changes: [{ uid: 'uid-bbbb-2', base: 1, del: 1 }] }, key)
  expect(del.body.applied).toHaveLength(1)
  expect(del.body.rows.find((r: any) => r.uid === 'uid-bbbb-2').deleted).toBe(true)

  const reuse = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-dddd-4', 2, '补位'), base: 0 }] }, key)
  expect(reuse.body.applied[0].no, 'a deleted song frees its number').toBe(2)

  const big = await post('/api/sync', { lib, cursor: '0:', changes: [{ ...song('uid-eeee-5', 9, '太长', { lyrics: 'x'.repeat(50001) }), base: 0 }] }, key)
  expect(big.body.rejected).toEqual([{ uid: 'uid-eeee-5', reason: 'lyrics' }])

  expect((await post('/api/sync', { lib, cursor: '0:' }, 'wrong-key')).status).toBe(401)
  expect((await post('/api/sync', { lib: 'nope', cursor: '0:' }, key)).status).toBe(401)
})

test('the texts of the main background: each is changed on its own, and too long ones are ignored', async () => {
  const c = await library('营会')
  expect(c.lib).toMatchObject({ name: '营会', title: '' })
  const send = async (body: object) => (await post('/api/sync', { lib: c.id, cursor: '0:', ...body }, c.key)).body.lib
  const a = await send({ title: '星空音乐会' })
  expect(a).toMatchObject({ name: '营会', title: '星空音乐会', clock: c.lib.clock + 1 })
  expect(await send({ name: '第21届' }), 'a device with the old version sends no title').toMatchObject({ name: '第21届', title: '星空音乐会' })
  expect((await send({ title: '星空音乐会' })).clock, 'nothing changed: nothing written').toBe(a.clock + 1)
  expect(await send({ title: 'x'.repeat(201) })).toMatchObject({ title: '星空音乐会' })
  expect(await send({ title: '' }), 'back to the default').toMatchObject({ title: '' })
})

test('pull paginates and a bulk delete takes a snapshot', async () => {
  const songs = Array.from({ length: 100 }, (_, i) => song(`bulk-${String(i).padStart(4, '0')}`, i + 1, '歌' + i))
  const c = await library('bulk', songs)
  const more = Array.from({ length: 30 }, (_, i) => ({ ...song(`bulk-x${String(i).padStart(4, '0')}`, 101 + i, '加' + i), base: 0 }))
  await post('/api/sync', { lib: c.id, cursor: c.cursor, changes: more }, c.key)
  let cursor = '0:'
  const rows: any[] = []
  for (;;) {
    const { body } = await post('/api/sync', { lib: c.id, cursor }, c.key)
    rows.push(...body.rows); cursor = body.cursor
    if (!body.more) break
  }
  expect(new Set(rows.map(r => r.uid)).size).toBe(130)

  const dels = songs.slice(0, 12).map(s => ({ uid: s.uid, base: 1, del: 1 }))
  expect((await post('/api/sync', { lib: c.id, cursor, changes: dels }, c.key)).body.applied).toHaveLength(12)
  const snap = await env.DB.prepare('SELECT json_array_length(data) AS n FROM snapshots WHERE library_id = ?').bind(c.id).all()
  expect(snap.results).toEqual([{ n: 130 }])
})

test('the site library is created once and shared', async () => {
  expect((await post('/api/site', {})).body).toEqual({ id: null })
  const a = await post('/api/site', { create: 1, name: '营会', songs: [song('site-aaa-01', 1, '稻香')] })
  expect(a.body.applied).toHaveLength(1)
  const b = await post('/api/site', { create: 1, name: '别的', songs: [song('site-bbb-02', 1, '晴天')] })
  expect(b.body, 'a second device joins instead of creating').toEqual({ id: a.body.id, key: a.body.key })
  expect((await post('/api/site', {})).body).toEqual({ id: a.body.id, key: a.body.key })
})

test('test-only library creation is off unless enabled', async () => {
  const { default: worker } = await import('../../worker/index.js')
  const req = new Request('https://site.test/api/libraries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"x"}' })
  const r = await worker.fetch(req, { ...env, ALLOW_TEST_LIBRARIES: undefined }, { waitUntil() {}, passThroughOnException() {} } as any)
  expect(r.status).toBe(404)
})

describe('background pictures (files in R2)', () => {
  test('add, dedupe, list, download, reject, delete', async () => {
    const c = await library('img')
    const a = await upload(c.id, c.key, webp(7))
    expect(a.status).toBe(200)
    expect(a.body.id).toMatch(/^[0-9a-f]{64}$/)
    expect(await env.IMAGES.head(`${c.id}/${a.body.id}`), 'file is in R2').not.toBeNull()
    expect((await upload(c.id, c.key, webp(7), 'image/webp', '同一张')).body.id, 'same picture is stored once').toBe(a.body.id)
    let list = await post('/api/images', { lib: c.id }, c.key)
    expect(list.body.images.map((i: any) => [i.name, i.dark, i.w])).toEqual([['海报', 1, 1920]])
    const got = await call('/api/image/get', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key }, body: JSON.stringify({ lib: c.id, id: a.body.id }) })
    expect(got.headers.get('content-type')).toBe('image/webp')
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(webp(7))

    expect((await upload(c.id, c.key, new TextEncoder().encode('<svg onload=alert(1)>'), 'image/svg+xml')).status).toBe(415)
    expect((await upload(c.id, c.key, webp(1), 'image/png')).status, 'signature must match the type').toBe(415)
    expect((await upload(c.id, c.key, webp(2, 1_400_001))).status).toBe(413)
    expect((await upload(c.id, 'wrong-key', webp(3))).status).toBe(401)

    const sync = await post('/api/sync', { lib: c.id, cursor: '0:' }, c.key)
    expect(sync.body.lib.img_rev).toBe(list.body.rev)
    await post('/api/image/delete', { lib: c.id, id: a.body.id }, c.key)
    list = await post('/api/images', { lib: c.id }, c.key)
    expect(list.body.images).toHaveLength(0)
    expect(list.body.rev).toBeGreaterThan(sync.body.lib.img_rev)
    expect((await post('/api/image/get', { lib: c.id, id: a.body.id }, c.key)).status).toBe(404)
    expect(await env.IMAGES.head(`${c.id}/${a.body.id}`), 'the file is kept for restoring').not.toBeNull()
  })

  test('files of pictures deleted more than 30 days ago are removed for good', async () => {
    const c = await library('purge')
    const old = await upload(c.id, c.key, webp(11)), recent = await upload(c.id, c.key, webp(12))
    await post('/api/image/delete', { lib: c.id, id: old.body.id }, c.key)
    await env.DB.prepare('UPDATE images SET deleted_at = ? WHERE id = ?').bind(Date.now() - 31 * 24 * 3600 * 1000, old.body.id).run()
    await post('/api/image/delete', { lib: c.id, id: recent.body.id }, c.key) // any delete runs the clean-up
    expect(await env.IMAGES.head(`${c.id}/${old.body.id}`)).toBeNull()
    expect(await env.IMAGES.head(`${c.id}/${recent.body.id}`)).not.toBeNull()
    expect((await post('/api/deleted', { lib: c.id }, c.key)).body.images.map((i: any) => i.id)).toEqual([recent.body.id])
  })
})

test('recently deleted songs and pictures can be listed and restored', async () => {
  const c = await library('trash', [song('trash-aaa-01', 1, '留下', { lyrics: '第一句' }), song('trash-bbb-02', 2, '被删', { lyrics: '要恢复的歌词' })])
  const del = await post('/api/sync', { lib: c.id, cursor: c.cursor, changes: [{ uid: 'trash-bbb-02', base: 1, del: 1 }] }, c.key)
  await post('/api/sync', { lib: c.id, cursor: del.body.cursor, changes: [{ ...song('trash-ccc-03', 2, '新来的'), base: 0 }] }, c.key)
  const img = await upload(c.id, c.key, webp(5))
  await post('/api/image/delete', { lib: c.id, id: img.body.id }, c.key)

  const t = await post('/api/deleted', { lib: c.id }, c.key)
  expect(t.body.songs.map((s: any) => [s.uid, s.name, s.lyrics])).toEqual([['trash-bbb-02', '被删', '要恢复的歌词']])
  expect(t.body.images.map((i: any) => i.id)).toEqual([img.body.id])

  expect((await post('/api/song/restore', { lib: c.id, uid: 'trash-bbb-02' }, c.key)).status).toBe(200)
  expect((await post('/api/image/restore', { lib: c.id, id: img.body.id }, c.key)).status).toBe(200)
  expect((await post('/api/song/restore', { lib: c.id, uid: 'trash-bbb-02' }, c.key)).status, 'nothing left to restore').toBe(404)
  const back = (await post('/api/sync', { lib: c.id, cursor: '0:' }, c.key)).body.rows.find((r: any) => r.uid === 'trash-bbb-02')
  expect([back.deleted, back.lyrics, back.no], 'number 2 was taken meanwhile, so it comes back as 3').toEqual([false, '要恢复的歌词', 3])
  const got = await call('/api/image/get', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key }, body: JSON.stringify({ lib: c.id, id: img.body.id }) })
  expect(new Uint8Array(await got.arrayBuffer())).toEqual(webp(5))
})

test('live connection: a save notifies other devices, not the one that saved', async () => {
  const c = await library('live', [song('live-aaa-01', 1, '稻香')])
  const open = async (dev: string) => {
    const r = await call(`/api/live?lib=${c.id}&dev=${dev}`, { headers: { upgrade: 'websocket' } })
    expect(r.status).toBe(101)
    const ws = r.webSocket!
    ws.accept()
    const got: string[] = []
    ws.addEventListener('message', e => { got.push(String(e.data)) })
    return { ws, got }
  }
  const saver = await open('saver'), other = await open('other')
  await post('/api/sync', { lib: c.id, cursor: c.cursor, dev: 'saver', changes: [{ ...song('live-aaa-01', 1, '稻香', { lyrics: '新' }), base: 1 }] }, c.key)
  await new Promise(r => setTimeout(r, 200))
  expect(other.got.map(m => JSON.parse(m).clock)).toHaveLength(1)
  expect(saver.got).toEqual([])
  saver.ws.close(); other.ws.close()
  expect((await call('/api/live?lib=00000000-0000-0000-0000-000000000000', { headers: { upgrade: 'websocket' } })).status, 'unknown library').toBe(404)
})
