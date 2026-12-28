// Sunset Live sync API. Static app files are served by the assets binding; only /api/* reaches this code.
// All writes for one request run in a single D1 batch (one transaction).
// Live updates: each open device keeps a WebSocket to its library's LibraryHub. After a write, the hub tells the
// other devices the new clock, and only then do they pull. Idle devices make no requests and read nothing.
import { DurableObject } from 'cloudflare:workers'

const TEXT = { name: 200, artist: 200, key: 40, bpm: 40, lead: 200, note: 2000, lyrics: 50000 }
const COLUMN = { key: 'music_key', on: 'enabled' }
const FLAGS = ['on', 'ask', 'draw', 'manual']
const FIELDS = ['name', 'cat', 'artist', 'key', 'bpm', 'lead', 'note', 'lyrics', 'lines', ...FLAGS]
const UID = /^[A-Za-z0-9-]{8,64}$/
const MAX_CHANGES = 100
const PULL_LIMIT = 100
const KEEP_SNAPSHOTS = 20
const MAX_IMAGE_BYTES = 1_400_000 // matches the client's compression target
const MAX_IMAGES = 100
const KEEP_DELETED = 30 * 24 * 3600 * 1000 // deleted songs and backgrounds can be restored for 30 days
const IMAGE_TYPES = { 'image/webp': [0x52, 0x49, 0x46, 0x46], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] }

const cors = {
  'Access-Control-Allow-Origin': '*', // saved HTML copies run from file:// (origin "null"); auth is a bearer key, not cookies
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization',
  'Access-Control-Max-Age': '86400',
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
class HttpError extends Error { constructor(status, code) { super(code); this.status = status } }

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    try {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        await env.DB.prepare('SELECT 1').first()
        return json({ ok: true })
      }
      if (url.pathname === '/api/live') return await live(env, req, url)
      if (req.method !== 'POST') throw new HttpError(405, 'method')
      if (+req.headers.get('content-length') > 2_000_000) throw new HttpError(413, 'too_large')
      if (url.pathname === '/api/image/add') {
        const lib = await authorize(env, req, url.searchParams.get('lib'))
        const result = await addImage(env, lib, url.searchParams, new Uint8Array(await req.arrayBuffer()), req.headers.get('content-type'))
        ctx.waitUntil(notify(env, lib.id, result.clock, url.searchParams.get('dev')))
        return json(result)
      }
      const body = await req.json().catch(() => { throw new HttpError(400, 'bad_json') })
      if (url.pathname === '/api/site') return json(await siteLibrary(env, body))
      // Separate libraries are only for the automated tests; the app uses the one site library.
      if (url.pathname === '/api/libraries' && env.ALLOW_TEST_LIBRARIES === '1') return json(await createLibrary(env, body))
      if (url.pathname === '/api/deleted') return json(await deleted(env, await authorize(env, req, body.lib)))
      if (url.pathname === '/api/song/restore' || url.pathname === '/api/image/restore') {
        const lib = await authorize(env, req, body.lib)
        const result = url.pathname === '/api/song/restore' ? await restoreSong(env, lib, body.uid) : await restoreImage(env, lib, body.id)
        ctx.waitUntil(notify(env, lib.id, result.clock, body.dev))
        return json(result)
      }
      if (url.pathname === '/api/sync') {
        const lib = await authorize(env, req, body.lib)
        const result = await sync(env, lib, body)
        if (result.lib.clock !== lib.clock) ctx.waitUntil(notify(env, lib.id, result.lib.clock, body.dev))
        return json(result)
      }
      if (url.pathname === '/api/images') return json(await listImages(env, await authorize(env, req, body.lib)))
      if (url.pathname === '/api/image/get') return await getImage(env, await authorize(env, req, body.lib), body.id)
      if (url.pathname === '/api/image/delete') {
        const lib = await authorize(env, req, body.lib)
        const result = await deleteImage(env, lib, body.id)
        ctx.waitUntil(notify(env, lib.id, result.clock, body.dev))
        return json(result)
      }
      throw new HttpError(404, 'not_found')
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status)
      console.error(e)
      // D1 daily-limit and transient errors: the client keeps its outbox and retries later.
      return json({ error: 'unavailable' }, 503)
    }
  },
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function authorize(env, req, id) {
  const key = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  if (typeof id !== 'string' || !key) throw new HttpError(401, 'unauthorized')
  const lib = await env.DB.prepare('SELECT id, key_hash, name, title, seq, clock FROM libraries WHERE id = ?').bind(id).first()
  const given = new TextEncoder().encode(await sha256(key))
  const want = new TextEncoder().encode(lib?.key_hash || '0'.repeat(64))
  if (!crypto.subtle.timingSafeEqual(given, want) || !lib) throw new HttpError(401, 'unauthorized')
  return lib
}

function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function seed(env, lib, key, body) {
  const songs = Array.isArray(body.songs) ? body.songs.slice(0, MAX_CHANGES) : []
  return sync(env, lib, { cursor: '0:', title: body.title, changes: songs.map(s => ({ ...s, base: 0 })) }).then(result => ({ ...result, id: lib.id, key }))
}

async function createLibrary(env, body) {
  const key = newKey(), now = Date.now()
  const lib = { id: crypto.randomUUID(), name: cleanName(body.name) ?? '', seq: 1, clock: 0 }
  await env.DB.prepare('INSERT INTO libraries (id, key_hash, name, seq, clock, created_at, updated_at) VALUES (?, ?, ?, 1, 0, ?, ?)')
    .bind(lib.id, await sha256(key), lib.name, now, now).run()
  return seed(env, lib, key, body)
}

// The library every device on this site shares. {} returns it ({ id: null } if none yet);
// { create: 1, name, songs } creates it from the first device's songs, or returns the existing one if another device won the race.
async function siteLibrary(env, body) {
  const find = () => env.DB.prepare('SELECT library_id AS id, key FROM site WHERE id = 1').first()
  const found = await find()
  if (found || !body.create) return found || { id: null }
  const key = newKey(), now = Date.now()
  const lib = { id: crypto.randomUUID(), name: cleanName(body.name) ?? '', seq: 1, clock: 0 }
  const [claimed] = await env.DB.batch([
    env.DB.prepare('INSERT INTO site (id, library_id, key) VALUES (1, ?, ?) ON CONFLICT DO NOTHING').bind(lib.id, key),
    env.DB.prepare(`INSERT INTO libraries (id, key_hash, name, seq, clock, created_at, updated_at)
      SELECT ?1, ?2, ?3, 1, 0, ?4, ?4 WHERE EXISTS (SELECT 1 FROM site WHERE id = 1 AND library_id = ?1)`).bind(lib.id, await sha256(key), lib.name, now),
  ])
  if (!claimed.meta.changes) return find()
  return seed(env, lib, key, body)
}

function cleanName(name) {
  return typeof name === 'string' && name.length <= TEXT.name ? name : undefined
}

// Returns a validated change, or a string explaining why it was rejected.
function validate(c) {
  if (!c || typeof c.uid !== 'string' || !UID.test(c.uid)) return 'uid'
  if (!Number.isSafeInteger(c.base) || c.base < 0) return 'base'
  if (c.del) return c.base > 0 ? { uid: c.uid, base: c.base, del: 1 } : 'base'
  const out = { uid: c.uid, base: c.base, no: Number.isSafeInteger(c.no) && c.no > 0 && c.no < 1e6 ? c.no : 0 }
  for (const k in TEXT) {
    if (typeof c[k] !== 'string' || c[k].length > TEXT[k]) return k
    out[COLUMN[k] || k] = c[k]
  }
  if (!out.name.trim()) return 'name'
  if (!Number.isInteger(c.cat) || c.cat < 0 || c.cat > 5) return 'cat'
  if (![2, 3, 4].includes(c.lines)) return 'lines'
  out.cat = c.cat
  out.lines = c.lines
  for (const k of FLAGS) {
    if (typeof c[k] !== 'boolean') return k
    out[COLUMN[k] || k] = c[k] ? 1 : 0
  }
  return out
}

function parseCursor(cursor) {
  const m = /^(\d{1,15}):([A-Za-z0-9-]{0,64})$/.exec(typeof cursor === 'string' ? cursor : '')
  return m ? [+m[1], m[2]] : [0, '']
}

export function toSong(r) {
  const s = { uid: r.uid, no: r.no, version: r.version, deleted: !!r.deleted }
  for (const k of FIELDS) s[k] = r[COLUMN[k] || k]
  for (const k of FLAGS) s[k] = !!s[k]
  return s
}

const SONG_COLS = 'name, cat, artist, music_key, bpm, lead, note, lyrics, lines, enabled, ask, draw, manual'
const fromJson = SONG_COLS.split(', ').map(c => `json_extract(value, '$.${c}')`).join(', ')

async function sync(env, lib, body) {
  const changes = Array.isArray(body.changes) ? body.changes : []
  if (changes.length > MAX_CHANGES) throw new HttpError(413, 'too_many_changes')
  const rejected = [], valid = [], seen = new Set()
  for (const c of changes) {
    const v = validate(c)
    if (typeof v === 'string' || seen.has(v.uid)) rejected.push({ uid: c?.uid, reason: typeof v === 'string' ? v : 'duplicate' })
    else { valid.push(v); seen.add(v.uid) }
  }
  const name = cleanName(body.name), title = cleanName(body.title)
  let clock = null
  const applied = [], conflicts = []

  if (valid.length || (name !== undefined && name !== lib.name) || (title !== undefined && title !== (lib.title ?? ''))) {
    for (let attempt = 0; ; attempt++) {
      try { clock = await write(env, lib, valid, name, title, attempt === 0); break }
      catch (e) {
        // A concurrent request took a song number between our read and our write: recompute and retry.
        if (attempt < 3 && /UNIQUE/i.test(String(e?.message || e))) continue
        throw e
      }
    }
    if (valid.length) {
      const { results } = await env.DB.prepare('SELECT * FROM songs WHERE library_id = ? AND uid IN (SELECT value FROM json_each(?))')
        .bind(lib.id, JSON.stringify(valid.map(c => c.uid))).all()
      const rows = new Map(results.map(r => [r.uid, r]))
      for (const c of valid) {
        const r = rows.get(c.uid)
        if (r && r.clock === clock) applied.push({ uid: r.uid, version: r.version, no: r.no })
        else if (r) conflicts.push(toSong(r))
        else rejected.push({ uid: c.uid, reason: 'missing' }) // delete or update of a song the server never had
      }
    }
  }

  const [pc, pu] = parseCursor(body.cursor)
  const { results: pulled } = await env.DB.prepare(
    'SELECT * FROM songs WHERE library_id = ?1 AND (clock > ?2 OR (clock = ?2 AND uid > ?3)) ORDER BY clock, uid LIMIT ?4'
  ).bind(lib.id, pc, pu, PULL_LIMIT).all()
  const info = await env.DB.prepare('SELECT name, title, seq, clock, img_rev FROM libraries WHERE id = ?').bind(lib.id).first()
  const last = pulled[pulled.length - 1]
  return {
    cursor: last ? `${last.clock}:${last.uid}` : `${pc}:${pu}`,
    more: pulled.length === PULL_LIMIT,
    lib: info,
    applied, conflicts, rejected,
    rows: pulled.map(toSong),
  }
}

// Applies validated changes in one transaction and returns this request's clock value.
// freeDeleted: let new songs reuse numbers of songs deleted in this same request (JSON re-import keeps 编号).
// Retries pass false, in case one of those deletes turned out to be a conflict.
async function write(env, lib, changes, name, title, freeDeleted) {
  const db = env.DB, now = Date.now()
  const updates = changes.filter(c => c.base > 0 && !c.del)
  const deletes = changes.filter(c => c.del)
  let inserts = changes.filter(c => c.base === 0)

  if (inserts.length) {
    const { results: taken } = await db.prepare('SELECT uid FROM songs WHERE library_id = ? AND uid IN (SELECT value FROM json_each(?))')
      .bind(lib.id, JSON.stringify(inserts.map(c => c.uid))).all()
    const exists = new Set(taken.map(r => r.uid)) // reported back as conflicts
    inserts = inserts.filter(c => !exists.has(c.uid))
    const freed = new Set(freeDeleted ? deletes.map(c => c.uid) : [])
    const { results: alive } = await db.prepare('SELECT uid, no FROM songs WHERE library_id = ? AND deleted = 0').bind(lib.id).all()
    const nos = alive.filter(r => !freed.has(r.uid))
    const used = new Set(nos.map(r => r.no))
    let next = Math.max(lib.seq, ...nos.map(r => r.no + 1), 1)
    for (const c of inserts) {
      if (!c.no || used.has(c.no)) c.no = next
      used.add(c.no)
      next = Math.max(next, c.no + 1)
    }
  }

  const clockNow = '(SELECT clock FROM libraries WHERE id = ?1)'
  const stmts = [db.prepare('UPDATE libraries SET clock = clock + 1, updated_at = ?2, name = COALESCE(?3, name), title = COALESCE(?4, title) WHERE id = ?1 RETURNING clock')
    .bind(lib.id, now, name ?? null, title ?? null)]
  if (deletes.length >= 10) {
    const obj = SONG_COLS.split(', ').map(c => `'${c}', ${c}`).join(', ')
    stmts.push(db.prepare(`INSERT INTO snapshots (library_id, clock, data, created_at)
      SELECT ?1, ${clockNow}, json_group_array(json_object('uid', uid, 'no', no, ${obj})), ?2 FROM songs WHERE library_id = ?1 AND deleted = 0`).bind(lib.id, now))
    stmts.push(db.prepare(`DELETE FROM snapshots WHERE library_id = ?1 AND rowid NOT IN
      (SELECT rowid FROM snapshots WHERE library_id = ?1 ORDER BY clock DESC LIMIT ${KEEP_SNAPSHOTS})`).bind(lib.id))
  }
  if (updates.length) {
    const set = SONG_COLS.split(', ').map(c => `${c} = c.${c}`).join(', ')
    stmts.push(db.prepare(`UPDATE songs SET ${set}, version = songs.version + 1, clock = ${clockNow}, updated_at = ?2
      FROM (SELECT json_extract(value, '$.uid') AS uid, json_extract(value, '$.base') AS base, ${SONG_COLS.split(', ').map(c => `json_extract(value, '$.${c}') AS ${c}`).join(', ')} FROM json_each(?3)) AS c
      WHERE songs.library_id = ?1 AND songs.uid = c.uid AND songs.version = c.base AND songs.deleted = 0`)
      .bind(lib.id, now, JSON.stringify(updates)))
  }
  if (deletes.length) {
    stmts.push(db.prepare(`UPDATE songs SET deleted = 1, version = version + 1, clock = ${clockNow}, updated_at = ?2
      WHERE library_id = ?1 AND deleted = 0 AND EXISTS (SELECT 1 FROM json_each(?3) j
        WHERE json_extract(j.value, '$.uid') = songs.uid AND json_extract(j.value, '$.base') = songs.version)`)
      .bind(lib.id, now, JSON.stringify(deletes)))
  }
  if (inserts.length) {
    stmts.push(db.prepare(`INSERT INTO songs (library_id, uid, no, ${SONG_COLS}, version, clock, deleted, updated_at)
      SELECT ?1, json_extract(value, '$.uid'), json_extract(value, '$.no'), ${fromJson}, 1, ${clockNow}, 0, ?2 FROM json_each(?3) WHERE true
      ON CONFLICT (library_id, uid) DO NOTHING`).bind(lib.id, now, JSON.stringify(inserts)))
    stmts.push(db.prepare('UPDATE libraries SET seq = MAX(seq, (SELECT IFNULL(MAX(no), 0) + 1 FROM songs WHERE library_id = ?1)) WHERE id = ?1').bind(lib.id))
  }
  const results = await db.batch(stmts)
  return results[0].results[0].clock
}

// ---- Background images. The client resizes and compresses before upload; the server checks type and size only.

const HEX64 = /^[0-9a-f]{64}$/
const bump = (env, lib, now) => env.DB.prepare('UPDATE libraries SET img_rev = img_rev + 1, clock = clock + 1, updated_at = ?2 WHERE id = ?1 RETURNING clock, img_rev').bind(lib, now)

// Files live in R2 under "<library id>/<image id>", so the Worker never converts them (the free plan allows ~10 ms CPU per request).
const fileKey = (lib, id) => `${lib}/${id}`

async function addImage(env, lib, q, bytes, type) {
  if (!bytes.length) throw new HttpError(400, 'empty')
  if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'too_large')
  const mime = (type || '').split(';')[0].trim()
  const magic = IMAGE_TYPES[mime]
  if (!magic || magic.some((b, i) => bytes[i] !== b) || mime === 'image/webp' && String.fromCharCode(...bytes.subarray(8, 12)) !== 'WEBP') throw new HttpError(415, 'not_an_image')
  const name = (q.get('name') || '').trim().slice(0, 60) || '图片'
  const w = +q.get('w') | 0, h = +q.get('h') | 0
  if (w < 1 || h < 1 || w > 8192 || h > 8192) throw new HttpError(400, 'size')
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('')
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM images WHERE library_id = ? AND deleted = 0 AND id != ?').bind(lib.id, id).first()
  if (n >= MAX_IMAGES) throw new HttpError(409, 'too_many_images')
  // The file goes in first, so a listed picture always has its file.
  await env.IMAGES.put(fileKey(lib.id, id), bytes, { httpMetadata: { contentType: mime } })
  const now = Date.now()
  const [, b] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO images (library_id, id, name, mime, bytes, w, h, dark, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
      ON CONFLICT (library_id, id) DO UPDATE SET name = CASE WHEN images.deleted THEN excluded.name ELSE images.name END,
        created_at = CASE WHEN images.deleted THEN excluded.created_at ELSE images.created_at END, deleted = 0, deleted_at = NULL, purged = 0`)
      .bind(lib.id, id, name, mime, bytes.length, w, h, q.get('dark') === '1' ? 1 : 0, now),
    bump(env, lib.id, now),
  ])
  return { id, ...b.results[0] }
}

async function listImages(env, lib) {
  const [{ results }, info] = await Promise.all([
    env.DB.prepare('SELECT id, name, mime, bytes, w, h, dark, created_at FROM images WHERE library_id = ? AND deleted = 0 ORDER BY created_at, id').bind(lib.id).all(),
    env.DB.prepare('SELECT img_rev FROM libraries WHERE id = ?').bind(lib.id).first(),
  ])
  return { rev: info.img_rev, images: results }
}

async function getImage(env, lib, id) {
  if (typeof id !== 'string' || !HEX64.test(id)) throw new HttpError(400, 'id')
  const row = await env.DB.prepare('SELECT mime FROM images WHERE library_id = ? AND id = ? AND deleted = 0').bind(lib.id, id).first()
  const file = row && await env.IMAGES.get(fileKey(lib.id, id))
  if (!file) throw new HttpError(404, 'not_found')
  // Streamed straight from R2. Content-addressed, so a copy never goes stale.
  return new Response(file.body, { headers: { ...cors, 'content-type': row.mime, 'cache-control': 'private, max-age=31536000, immutable' } })
}

async function deleteImage(env, lib, id) {
  if (typeof id !== 'string' || !HEX64.test(id)) throw new HttpError(400, 'id')
  const now = Date.now()
  const [, b] = await env.DB.batch([
    env.DB.prepare('UPDATE images SET deleted = 1, deleted_at = ?3 WHERE library_id = ?1 AND id = ?2 AND deleted = 0').bind(lib.id, id, now),
    bump(env, lib.id, now),
  ])
  await purge(env, lib.id, now)
  return b.results[0]
}

// Files of pictures deleted more than 30 days ago are removed from R2 for good.
async function purge(env, lib, now) {
  const { results } = await env.DB.prepare('SELECT id FROM images WHERE library_id = ? AND deleted = 1 AND purged = 0 AND deleted_at < ? LIMIT 100').bind(lib, now - KEEP_DELETED).all()
  if (!results.length) return
  await env.IMAGES.delete(results.map(r => fileKey(lib, r.id)))
  await env.DB.prepare('UPDATE images SET purged = 1 WHERE library_id = ? AND id IN (SELECT value FROM json_each(?))').bind(lib, JSON.stringify(results.map(r => r.id))).run()
}

// ---- Recently deleted (30 days). Song tombstones keep their content; deleted pictures keep their file.

async function deleted(env, lib) {
  const since = Date.now() - KEEP_DELETED
  const [songs, images] = await Promise.all([
    env.DB.prepare('SELECT * FROM songs WHERE library_id = ? AND deleted = 1 AND updated_at > ? ORDER BY updated_at DESC LIMIT 100').bind(lib.id, since).all(),
    env.DB.prepare('SELECT id, name, w, h, dark, deleted_at FROM images WHERE library_id = ? AND deleted = 1 AND purged = 0 AND deleted_at > ? ORDER BY deleted_at DESC').bind(lib.id, since).all(),
  ])
  return { songs: songs.results.map(r => ({ ...toSong(r), deleted_at: r.updated_at })), images: images.results }
}

// Brings a deleted song back under its old number, or the next free one if that number is taken now.
async function restoreSong(env, lib, uid) {
  if (typeof uid !== 'string' || !UID.test(uid)) throw new HttpError(400, 'uid')
  const now = Date.now()
  const [, b, c] = await env.DB.batch([
    env.DB.prepare('UPDATE libraries SET clock = clock + 1, updated_at = ?2 WHERE id = ?1').bind(lib.id, now),
    env.DB.prepare(`UPDATE songs SET deleted = 0, version = version + 1, updated_at = ?3, clock = (SELECT clock FROM libraries WHERE id = ?1),
        no = CASE WHEN EXISTS (SELECT 1 FROM songs s WHERE s.library_id = ?1 AND s.deleted = 0 AND s.no = songs.no)
          THEN (SELECT IFNULL(MAX(no), 0) + 1 FROM songs s WHERE s.library_id = ?1 AND s.deleted = 0) ELSE no END
      WHERE library_id = ?1 AND uid = ?2 AND deleted = 1`).bind(lib.id, uid, now),
    env.DB.prepare('UPDATE libraries SET seq = MAX(seq, (SELECT IFNULL(MAX(no), 0) + 1 FROM songs WHERE library_id = ?1)) WHERE id = ?1 RETURNING clock').bind(lib.id),
  ])
  if (!b.meta.changes) throw new HttpError(404, 'not_found')
  return c.results[0]
}

async function restoreImage(env, lib, id) {
  if (typeof id !== 'string' || !HEX64.test(id)) throw new HttpError(400, 'id')
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM images WHERE library_id = ? AND deleted = 0').bind(lib.id).first()
  if (n >= MAX_IMAGES) throw new HttpError(409, 'too_many_images')
  const now = Date.now()
  const [a, b] = await env.DB.batch([
    env.DB.prepare('UPDATE images SET deleted = 0, deleted_at = NULL WHERE library_id = ? AND id = ? AND deleted = 1 AND purged = 0').bind(lib.id, id),
    bump(env, lib.id, now),
  ])
  if (!a.meta.changes) throw new HttpError(404, 'not_found')
  return b.results[0]
}

// The socket carries no song data, only "the library is now at clock N", so it needs the library id but not its key
// (browsers cannot send headers on a WebSocket, and keys do not belong in URLs). One row read per connection.
async function live(env, req, url) {
  if (req.headers.get('upgrade') !== 'websocket') throw new HttpError(426, 'websocket')
  const lib = url.searchParams.get('lib') || ''
  if (!/^[0-9a-f-]{36}$/.test(lib) || !await env.DB.prepare('SELECT 1 FROM libraries WHERE id = ?').bind(lib).first()) throw new HttpError(404, 'not_found')
  return env.HUB.get(env.HUB.idFromName(lib)).fetch(req)
}

function notify(env, lib, clock, dev) {
  return env.HUB.get(env.HUB.idFromName(lib))
    .fetch('https://hub/notify', { method: 'POST', body: JSON.stringify({ clock, dev: typeof dev === 'string' ? dev : '' }) })
    .catch(e => console.error('notify', e)) // devices still catch up when they reconnect or poll
}

// One per library. Uses the hibernation API: while nobody edits, the object sleeps and costs nothing,
// and "ping" is answered by the runtime without waking it.
export class LibraryHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/notify') {
      const { clock, dev } = await req.json()
      const msg = JSON.stringify({ clock })
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.deserializeAttachment()?.dev === dev && dev) continue // the device that saved already has it
        try { ws.send(msg) } catch {}
      }
      return new Response(null, { status: 204 })
    }
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ dev: (url.searchParams.get('dev') || '').slice(0, 32) })
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage() {} // devices send nothing except auto-answered pings

  webSocketClose(ws) {
    try { ws.close(1000, 'closed') } catch {}
  }
}
