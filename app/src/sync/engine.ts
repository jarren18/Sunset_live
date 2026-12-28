// Cloud sync for the song library and background pictures. Runs in a Web Worker (sync/worker.ts), so network,
// JSON parsing and diffing never run on the thread that drives the LED. The page talks to it with messages:
//   page → engine: init, local, visible, poke, applied, addImage, delImage, trash, restoreSong, restoreImage
//   engine → page: status, cloud, persist, apply, images, image, imageError, trash, restored
//
// Sync rules (see DEPLOY.md "Conflicts"): every device keeps a full local copy; `shadow` is what the server had
// when this device last saw each song, so diff() finds local edits. Edits vs edits keep both (a 副本 copy),
// edit vs delete keeps the edit, and joining the site library matches songs by content, then by name.
import { SONG_FIELDS } from '../shared/fields'
import { songHash } from '../shared/songHash'

// Timers, sockets and storage are passed in so tests can run the engine in Node.
export interface EngineDeps {
  setTimeout: (f: () => void, ms: number) => any
  clearTimeout: (t: any) => void
  setInterval: (f: () => void, ms: number) => any
  WebSocket?: typeof WebSocket
  indexedDB?: IDBFactory
}

export interface Port {
  postMessage(m: any): void
  onmessage: ((e: { data: any }) => void) | null
}

type Obj = Record<string, any>
interface Shadow { v: number; no: number; h: string | null; d: 0 | 1 }
// The texts of the main background: the big one (empty = the default) and the small one (活动名称). `textS` is what the
// server had, as `shadow` is for songs. A device that last synced before the title existed knew it as empty.
const TEXTS = ['name', 'title'] as const
type Texts = Record<(typeof TEXTS)[number], string>

interface Img { id: string; name: string; w: number; h: number; dark: number }

const POLL = 10000 // check interval while the live connection is down
const SAFE = 1800000 // check interval while it is up (safety net)
const PING = 45000 // keep-alive on the live connection
const BATCH = 50 // songs per request
const BYTES = 500000 // request size budget
const MAXPX = 1920 // pictures are resized to this longest side
const MAXIMG = 1400000 // and compressed to at most this many bytes

const globalDeps = (): EngineDeps => ({
  setTimeout: (f, ms) => globalThis.setTimeout(f, ms),
  clearTimeout: t => globalThis.clearTimeout(t),
  setInterval: (f, ms) => globalThis.setInterval(f, ms),
  WebSocket: globalThis.WebSocket,
  indexedDB: globalThis.indexedDB,
})

export function syncEngine(self: Port, deps: EngineDeps = globalDeps()): void {
  const { setTimeout, clearTimeout, setInterval } = deps
  const WS = deps.WebSocket

  let api = '', cloud: { lib: string; key: string } | null = null, cursor = '0:', shadow: Record<string, Shadow> = {}
  let textS: Texts | null = null, fileH: Record<string, string> = {}, checked = false, pending = false
  let local: { name: string; title: string; songs: Obj[] } | null = null, visible = true, busy = false, again = false
  let timer: any = 0, notBefore = 0, fails = 0, dead = false, waiting: { ops: Obj[]; more: boolean } | null = null
  let bad: Record<string, string> = {}
  let ws: WebSocket | null = null, live = false, liveFails = 0, liveT: any = 0, lastPong = 0, lastPing = 0, lastPull = 0
  const dev = Math.random().toString(36).slice(2, 12)
  let imgs: { rev: number; list: Img[]; up: Img[]; del: string[] } = { rev: -1, list: [], up: [], del: [] }
  let imgWant = -1, imgBusy = false, imgAgain = false, imgT: any = 0, imgFails = 0
  const mem = new Map<string, Blob>()
  let idbP: Promise<IDBDatabase | null> | null = null

  const pick = (s: Obj) => { const o: Obj = {}; for (const k of SONG_FIELDS) o[k] = s[k]; return o }
  const keep = (r: Obj) => { shadow[r.uid] = { v: r.version, no: r.no, h: r.deleted ? null : songHash(r), d: r.deleted ? 1 : 0 } }
  const backoff = (n: number) => Math.min(60000, 1000 * 2 ** n) * (0.75 + Math.random() / 2)

  // Local changes not yet on the server: deletes first, then inserts and updates.
  function diff(): Obj[] {
    const out: Obj[] = [], seen = new Set(local!.songs.map(s => s.uid))
    for (const uid in shadow) if (!shadow[uid].d && !seen.has(uid)) out.push({ uid, base: shadow[uid].v, del: 1 })
    for (const s of local!.songs) {
      seen.add(s.uid)
      const h = songHash(s), o = shadow[s.uid]
      if (bad[s.uid] === h) continue
      if (!o || o.d || o.h !== h) out.push({ uid: s.uid, base: o ? o.v : 0, no: s.id, h, ...pick(s) })
    }
    return out
  }

  const localOf = (l: any) => ({ ...l, title: l.title ?? '' })
  const texts = (o: any): Texts => ({ name: o.name, title: o.title ?? '' })
  const edited = () => TEXTS.filter(k => local![k] !== textS?.[k])

  // Pictures still downloading don't count as busy: the songs are already synced, and pictures appear as they arrive.
  // Uploads and deletes waiting to be sent do count (in n), and a failed download shows as offline until it is retried.
  function status() {
    const n = (local && cloud ? diff().length + edited().length : 0) + imgs.up.length + imgs.del.length
    self.postMessage({ t: 'status', s: dead ? 'auth' : fails || imgFails ? 'offline' : busy || n || !cloud ? 'busy' : 'ok', n, bad: Object.keys(bad).length })
  }

  function schedule(ms = 0) {
    if (!api || !local || dead) return
    clearTimeout(timer)
    timer = setTimeout(run, Math.max(ms, notBefore - Date.now()))
  }

  // body is JSON, or a Blob for picture uploads; blob=true returns the response as a Blob.
  async function call(path: string, body: any, blob = false): Promise<any> {
    const raw = typeof Blob === 'function' && body instanceof Blob, ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), raw || blob ? 60000 : 15000)
    try {
      const r = await fetch(api + path, {
        method: 'POST', signal: ctl.signal,
        headers: { 'content-type': raw ? body.type : 'application/json', ...(cloud ? { authorization: 'Bearer ' + cloud.key } : {}) },
        body: raw ? body : JSON.stringify(body),
      })
      if (r.status === 401) { dead = true; hang(); throw Error('auth') }
      if (!r.ok) throw Object.assign(Error('http ' + r.status), { status: r.status })
      return blob ? await r.blob() : await r.json()
    } finally { clearTimeout(t) }
  }

  async function run() {
    if (busy) { again = true; return }
    if (waiting || !local || dead) return
    busy = true; again = false; status()
    try {
      const L = new Map(local.songs.map(s => [s.uid, s])), ops: Obj[] = []
      let sent: Obj[] = [], r: any
      // Everyone using this site shares one library. Once per session, check which one it is; the first device ever creates it.
      if (!checked) {
        let x = await call('/api/site', {})
        if (!x.id) {
          sent = local.songs.slice(0, BATCH).map(s => ({ uid: s.uid, base: 0, no: s.id, h: songHash(s), ...pick(s) }))
          x = await call('/api/site', { create: 1, name: local.name, title: local.title, songs: sent.map(({ h, ...c }) => c) })
        }
        checked = true
        if (x.id !== cloud?.lib) {
          cloud = { lib: x.id, key: x.key }; shadow = {}; cursor = '0:'; textS = null; pending = true; hang()
          imgs = { rev: -1, list: imgs.list.filter(i => imgs.up.some(u => u.id === i.id)), up: imgs.up, del: [] }
          self.postMessage({ t: 'cloud', cloud })
        }
        if (x.applied) { r = x; textS = texts(local); pending = false } else sent = []
      }
      connect()
      if (!r) {
        let size = 0
        if (!pending) for (const c of diff()) {
          const n = c.del ? 80 : JSON.stringify(c).length
          if (sent.length >= BATCH || size + n > BYTES) break
          sent.push(c); size += n
        }
        const text = pending ? {} : Object.fromEntries(edited().map(k => [k, local![k]]))
        r = await call('/api/sync', { lib: cloud!.lib, cursor, ...text, dev, changes: sent.map(({ h, ...c }) => c) })
        if (Object.keys(text).length) textS = { ...textS ?? texts(r.lib), ...Object.fromEntries(Object.keys(text).map(k => [k, texts(r.lib)[k as keyof Texts]])) }
      }
      const mine = new Map(sent.map(c => [c.uid, c])), done = new Set<string>()
      for (const a of r.applied) {
        const c = mine.get(a.uid)!
        done.add(a.uid)
        shadow[a.uid] = { v: a.version, no: a.no, h: c.del ? null : c.h, d: c.del ? 1 : 0 }
        if (!c.del && a.no !== c.no) ops.push({ uid: a.uid, renumber: a.no })
      }
      for (const x of r.rejected) if (mine.has(x.uid)) { done.add(x.uid); bad[x.uid] = mine.get(x.uid)!.h }
      for (const row of r.conflicts) {
        done.add(row.uid)
        const s = L.get(row.uid), h = s ? songHash(s) : null
        if (h === (row.deleted ? null : songHash(row))) keep(row)
        else if (s && row.deleted) ops.push({ uid: row.uid, expect: h, row, rekey: 1 })
        else ops.push({ uid: row.uid, expect: h, row, copy: s && !mine.get(row.uid)?.del ? pick(s) : null })
      }
      // Joining: songs this device had before (with its own ids) are matched to the library's songs, so nothing is duplicated.
      // Same content: take the library's id. Same name: the library's version wins, unless only this device changed it;
      // if both changed it, this device's version is kept as a copy. A song the library deleted is dropped if it was never edited here.
      const claim = new Map<string, Obj>()
      if (pending) {
        const fresh = r.rows.filter((x: Obj) => !L.has(x.uid) && !shadow[x.uid]), free = local.songs.filter(x => !shadow[x.uid]), used = new Set<Obj>()
        const nm = (x: Obj) => String(x.name ?? '').toLowerCase().replace(/\s/g, '')
        for (const pass of [0, 1, 2]) for (const row of fresh) {
          if (claim.has(row.uid) || (pass < 2) === !!row.deleted) continue
          const s = free.find(x => !used.has(x) && (pass ? nm(x) === nm(row) : songHash(x) === songHash(row)))
          if (!s) continue
          const h = songHash(s), plain = fileH[s.uid] === h
          if (pass === 2) {
            if (plain) { used.add(s); claim.set(row.uid, { uid: s.uid, expect: h, row, adopt: 1 }) }
            continue
          }
          used.add(s)
          claim.set(row.uid, { uid: s.uid, expect: h, row, adopt: 1, ...(pass && !plain ? (songHash(row) === fileH[s.uid] ? { mine: 1 } : { copy: pick(s) }) : {}) })
        }
      }
      for (const row of r.rows) {
        if (done.has(row.uid) || shadow[row.uid]?.v >= row.version) continue
        if (claim.has(row.uid)) { ops.push(claim.get(row.uid)!); continue }
        const s = L.get(row.uid), o = shadow[row.uid], h = s ? songHash(s) : null
        if (h === (row.deleted ? null : songHash(row))) { keep(row); continue }
        if (!s) {
          if (o && !o.d) continue
          if (row.deleted) keep(row); else ops.push({ uid: row.uid, expect: null, row })
          continue
        }
        const clean = o ? !o.d && h === o.h : fileH[row.uid] === undefined || fileH[row.uid] === h
        if (clean) ops.push({ uid: row.uid, expect: h, row })
        else if (!o) ops.push(row.deleted ? { uid: row.uid, expect: h, row, rekey: 1 } : { uid: row.uid, expect: h, row, copy: pick(s) })
      }
      const now = texts(r.lib)
      for (const k of TEXTS) if (now[k] !== textS?.[k] && (!textS || local[k] === textS[k]) && now[k] !== local[k]) ops.push({ [k]: now[k], expect: local[k] })
      textS = now
      cursor = r.cursor; fails = 0; notBefore = 0; lastPull = Date.now()
      if (!r.more) pending = false
      const more = r.more || (!pending && diff().length > 0) || again
      if ((r.lib.img_rev != null && r.lib.img_rev !== imgs.rev) || imgs.up.length || imgs.del.length) { imgWant = r.lib.img_rev ?? imgWant; imgSchedule(0) }
      if (ops.length) { waiting = { ops, more }; self.postMessage({ t: 'apply', ops, seq: r.lib.seq }) }
      else { persist(); if (more) schedule(0) }
    } catch {
      if (!dead) { fails++; notBefore = Date.now() + backoff(fails); schedule(0) }
    } finally { busy = false; status() }
  }

  // Live updates: one WebSocket to the library's hub. It only says "the library changed"; then this device pulls.
  // While it is open, the 10 s polling stops (a pull every 30 min stays as a safety net). If it drops, polling resumes and it reconnects.
  function connect() {
    clearTimeout(liveT)
    if (ws || !cloud || !checked || dead || typeof WS !== 'function') return
    const lib = cloud.lib
    let s: WebSocket
    try { s = new WS(api.replace(/^http/, 'ws') + '/api/live?lib=' + encodeURIComponent(lib) + '&dev=' + dev) } catch { return }
    ws = s
    s.onopen = () => { if (ws !== s) return; live = true; liveFails = 0; lastPong = Date.now(); schedule(0) }
    s.onmessage = e => {
      if (ws !== s) return
      lastPong = Date.now()
      if (e.data === 'pong') return
      let m: any
      try { m = JSON.parse(e.data) } catch { return }
      if (+m.clock > +cursor.split(':')[0]) schedule(0)
    }
    s.onclose = () => {
      if (ws !== s) return
      ws = null; live = false
      if (!dead && cloud?.lib === lib) liveT = setTimeout(connect, Math.min(30000, 1000 * 2 ** liveFails++) * (0.75 + Math.random() / 2))
    }
  }
  function hang() { clearTimeout(liveT); const s = ws; ws = null; live = false; if (s) try { s.close() } catch {} }

  // ---- Background pictures. Resizing and compression run here, off the thread that drives the LED.
  // Files are kept in IndexedDB (SunsetImages), so shows work offline; the list and the files sync like songs.
  function idb() {
    return idbP || (idbP = new Promise(ok => {
      try {
        if (!deps.indexedDB) return ok(null)
        const r = deps.indexedDB.open('SunsetImages', 1)
        r.onupgradeneeded = () => r.result.createObjectStore('img')
        r.onsuccess = () => ok(r.result)
        r.onerror = () => ok(null)
      } catch { ok(null) }
    }))
  }
  async function getImg(id: string): Promise<Blob | null> {
    if (mem.has(id)) return mem.get(id)!
    const d = await idb()
    return d ? new Promise(ok => {
      try {
        const r = d.transaction('img').objectStore('img').get(id)
        r.onsuccess = () => ok(r.result || null)
        r.onerror = () => ok(null)
      } catch { ok(null) }
    }) : null
  }
  async function putImg(id: string, b: Blob) {
    const d = await idb()
    if (!d) { mem.set(id, b); return }
    try { d.transaction('img', 'readwrite').objectStore('img').put(b, id) } catch { mem.set(id, b) }
  }
  const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
  const postList = () => self.postMessage({ t: 'images', list: imgs.list.map(i => ({ id: i.id, name: i.name, dark: !!i.dark })) })

  async function prepare(file: Blob) {
    const bmp = await createImageBitmap(file), k = Math.min(1, MAXPX / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k))
    const c = new OffscreenCanvas(w, h)
    c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    // Average brightness from a 16×16 thumbnail decides the lyrics shade.
    const t = new OffscreenCanvas(16, 16).getContext('2d')!
    t.drawImage(c, 0, 0, 16, 16)
    const p = t.getImageData(0, 0, 16, 16).data
    let l = 0
    for (let i = 0; i < p.length; i += 4) l += 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]
    let blob!: Blob
    for (const q of [0.86, 0.78, 0.68, 0.55]) {
      blob = await c.convertToBlob({ type: 'image/webp', quality: q })
      if (blob.type !== 'image/webp') blob = await c.convertToBlob({ type: 'image/jpeg', quality: q }) // browsers that can't make WebP
      if (blob.size <= MAXIMG) break
    }
    if (blob.size > MAXIMG) throw Error('图片压缩后仍然太大')
    return { blob, w, h, dark: l / 256 / 255 < 0.4 }
  }

  async function addImage(m: Obj) {
    try {
      const p = m.file ? await prepare(m.file) : m, id = hex(await crypto.subtle.digest('SHA-256', await p.blob.arrayBuffer()))
      const name = String(m.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').trim().slice(0, 60) || '图片'
      const item = { id, name, w: p.w, h: p.h, dark: p.dark ? 1 : 0 }
      await putImg(id, p.blob)
      self.postMessage({ t: 'image', id, blob: p.blob })
      imgs.del = imgs.del.filter(x => x !== id)
      if (!imgs.list.some(x => x.id === id)) imgs.list.push(item)
      if (!imgs.up.some(x => x.id === id)) imgs.up.push(item)
      postList(); persist(); status(); imgSchedule(0)
    } catch (e: any) { self.postMessage({ t: 'imageError', name: m.name, why: e.message }) }
  }

  function dropImage(id: string) {
    if (imgs.up.some(x => x.id === id)) imgs.up = imgs.up.filter(x => x.id !== id)
    else if (!imgs.del.includes(id)) imgs.del.push(id)
    imgs.list = imgs.list.filter(x => x.id !== id)
    postList(); persist(); status(); imgSchedule(0)
  }

  function imgSchedule(ms: number) { clearTimeout(imgT); imgT = setTimeout(imgRun, ms) }

  async function imgRun() {
    if (imgBusy) { imgAgain = true; return }
    if (!cloud || !checked || dead || pending) return
    imgBusy = true; imgAgain = false; status()
    try {
      const lib = cloud.lib
      let changed = false
      for (const u of [...imgs.up]) {
        const b = await getImg(u.id)
        if (b) try {
          await call('/api/image/add?' + new URLSearchParams({ lib, name: u.name, w: String(u.w), h: String(u.h), dark: String(u.dark), dev }), b)
        } catch (e: any) {
          if (![400, 409, 413, 415].includes(e.status)) throw e
          self.postMessage({ t: 'imageError', name: u.name, why: e.status === 409 ? '背景图已达上限（100 张）' : '图片无法上传' })
          imgs.list = imgs.list.filter(x => x.id !== u.id)
        }
        imgs.up = imgs.up.filter(x => x !== u); changed = true; persist()
      }
      for (const id of [...imgs.del]) {
        await call('/api/image/delete', { lib, id, dev })
        imgs.del = imgs.del.filter(x => x !== id); changed = true; persist()
      }
      if (changed || imgWant !== imgs.rev) {
        const x = await call('/api/images', { lib })
        if (cloud?.lib !== lib) return
        imgs.rev = x.rev; imgWant = x.rev
        imgs.list = x.images.filter((i: Img) => !imgs.del.includes(i.id)).concat(imgs.up.filter(u => !x.images.some((i: Img) => i.id === u.id)))
        postList(); persist()
      }
      for (const i of imgs.list) {
        if (await getImg(i.id)) continue
        let b: Blob
        try { b = await call('/api/image/get', { lib, id: i.id }, true) } catch (e: any) { if (e.status === 404) continue; throw e }
        await putImg(i.id, b)
        self.postMessage({ t: 'image', id: i.id, blob: b })
      }
      imgFails = 0
    } catch {
      if (!dead) { imgFails++; imgSchedule(backoff(imgFails)) }
    } finally { imgBusy = false; status(); if (imgAgain) imgSchedule(0) }
  }

  async function showImages() {
    postList()
    for (const i of imgs.list) { const b = await getImg(i.id); if (b) self.postMessage({ t: 'image', id: i.id, blob: b }) }
  }

  // Recently deleted (kept 30 days on the server). These need a connection; the page shows a message otherwise.
  async function trash() {
    try {
      if (!cloud || !checked) throw 0
      const x = await call('/api/deleted', { lib: cloud.lib })
      self.postMessage({ t: 'trash', songs: x.songs, images: x.images })
    } catch { self.postMessage({ t: 'trash', error: 1 }) }
  }
  async function restore(kind: 'song' | 'image', key: Obj) {
    try {
      if (!cloud || !checked) throw 0
      await call('/api/' + kind + '/restore', { lib: cloud.lib, dev, ...key })
      if (kind === 'image') { imgWant = -2; imgSchedule(0) } else schedule(0)
      self.postMessage({ t: 'restored' })
    } catch (e: any) {
      self.postMessage({ t: 'restored', error: e?.status === 409 ? '背景图已达上限（100 张）' : e?.status === 404 ? '已无法恢复' : '恢复需要联网' })
    }
  }

  function persist() { self.postMessage({ t: 'persist', sync: { cloud, cursor, shadow, ...textS ?? { name: null }, join: pending, imgs } }) }

  self.onmessage = e => {
    const m = e.data
    if (m.t === 'init') {
      api = m.api.replace(/\/$/, ''); cloud = m.cloud; fileH = m.fileH || {}; local = localOf(m.local)
      if (m.sync && m.sync.cloud?.lib === cloud?.lib) {
        cursor = m.sync.cursor || '0:'; shadow = m.sync.shadow || {}; textS = m.sync.name == null ? null : texts(m.sync)
        if (m.sync.imgs) imgs = m.sync.imgs
      }
      pending = !!m.sync?.join || (!!cloud && !Object.keys(shadow).length && !textS)
      showImages(); schedule(0)
    }
    if (m.t === 'addImage') addImage(m)
    if (m.t === 'delImage') dropImage(m.id)
    if (m.t === 'trash') trash()
    if (m.t === 'restoreSong') restore('song', { uid: m.uid })
    if (m.t === 'restoreImage') restore('image', { id: m.id })
    if (m.t === 'local') {
      local = localOf(m.local)
      for (const uid in bad) if (!local!.songs.some(s => s.uid === uid && songHash(s) === bad[uid])) delete bad[uid]
      status()
      if (!cloud || diff().length || edited().length) schedule(200) // nothing shared changed: no request
    }
    if (m.t === 'visible') { visible = m.v; if (visible) { schedule(0); connect() } }
    if (m.t === 'poke') { if (dead && m.retry) dead = false; schedule(0); connect() }
    if (m.t === 'applied') {
      const ok = new Set(m.ok)
      for (const r of m.rows || []) keep(r)
      for (const o of waiting?.ops || []) if (o.row && ok.has(o.uid)) keep(o.row); else if (o.renumber && shadow[o.uid]) shadow[o.uid].no = o.renumber
      local = localOf(m.local)
      const more = waiting?.more
      waiting = null; persist(); status()
      if (more || again || diff().length || edited().length) schedule(0) // also what was edited here while the changes waited
    }
  }

  setInterval(() => {
    const now = Date.now()
    if (live) {
      if (now - lastPong > 2 * PING + POLL) { hang(); connect() }
      else if (now - lastPing >= PING) { lastPing = now; try { ws!.send('ping') } catch {} }
    }
    if (visible && !busy && !waiting && (!live || now - lastPull > SAFE)) schedule(0)
  }, POLL)
}
