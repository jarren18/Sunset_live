// The song library on this device: reading and saving it (IndexedDB, with a copy in localStorage), song ids and
// numbers. The library itself is app.db in the shared store. control/cloud.ts shares it with other devices.
import { app, plain } from '../state/app.svelte'
import { BASE_SONG } from '../shared/fields'

type Obj = Record<string, any>

// The built-in library, written into index.html.
let packed: { id: string; data: Obj } | null = null
export const pack = () => packed ??= JSON.parse(document.getElementById('pack')!.textContent!) as { id: string; data: Obj }
const key = () => 'sunset.share.' + pack().id

export const newUid = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), x => x.toString(16).padStart(8, '0')).join('')

// Gives every song a permanent id of its own. Returns whether any was missing or used twice.
export function stamp() {
  const seen = new Set<string>()
  let fresh = false
  for (const s of app.db.songs) {
    if (!s.uid || seen.has(s.uid)) { s.uid = newUid(); fresh = true }
    seen.add(s.uid)
  }
  return fresh
}

export const song = (id: unknown): any => app.db.songs.find((s: any) => s.id === +(id as number))
export const songsOn = (): any[] => app.db.songs.filter((s: any) => s.on)
export const nextNo = (): number => Math.max(app.db.seq, ...app.db.songs.map((x: any) => x.id + 1))

// Gives a song another number; a song that already has that number moves to the next free one.
export function move(s: any, no: number) {
  const old = s.id
  if (old === no) return
  const c = app.db.songs.find((x: any) => x !== s && x.id === no)
  if (c) move(c, nextNo())
  s.id = no
  app.db.played = app.db.played.map((x: number) => x === old ? no : x)
  if (app.prep === old) app.prep = no
  app.pair = app.pair.map(x => x === old ? no : x)
  if (app.live?.uid === s.uid) app.live!.id = no
  app.db.seq = Math.max(app.db.seq, no + 1)
}

// Adds the six 大颖 songs to a library that has only the first 32 (导入 JSON offers it).
export function addDior(d: Obj) {
  const extra = ['大人的快乐', '过了几天', '有天会再相见', '花期不同', 'Proud of Myself', '给我的 Crush']
  const norm = (x: string) => x.toLowerCase().replace(/\s/g, '')
  extra.forEach((name, i) => {
    if (!d.songs.some((s: any) => norm(s.name) === norm(name))) d.songs.push({ ...BASE_SONG, id: d.seq++, name, cat: [5, 3, 5, 4, 4, 2][i], artist: i === 1 ? 'DIOR 大颖 × 郭家玮' : 'DIOR 大颖' })
  })
  return d
}

// ---- Storage on this device

let store: IDBDatabase | null = null
const openStore = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('SunsetSST1', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('data') }
  r.onsuccess = () => ok(r.result)
  r.onerror = no
})
const read = (k: string) => new Promise<any>((ok, no) => {
  const r = store!.transaction('data').objectStore('data').get(k)
  r.onsuccess = () => ok(r.result)
  r.onerror = no
})

export function save() {
  if (!app.loaded) return
  try { localStorage.setItem(key(), JSON.stringify(app.db)); app.storage = '本机已保存' } catch { app.storage = '请导出备份' }
  if (store) try {
    const tx = store.transaction('data', 'readwrite')
    tx.objectStore('data').put(plain(app.db), key())
    tx.oncomplete = () => { app.storage = '本机已保存' }
    tx.onabort = () => { app.storage = '请导出备份' }
  } catch {}
}

// Reads the library: the newer of the two copies on this device, or the built-in one on a first visit.
export async function load() {
  let data: any
  try { store = await openStore(); data = await read(key()) } catch {}
  try { const copy = JSON.parse(localStorage.getItem(key())!); if (copy && (!data || copy.time >= data.time)) data = copy } catch {}
  app.db = data || pack().data
  const fresh = stamp()
  app.prep = songsOn()[0]?.id
  app.loaded = true
  if (fresh) save()
  app.storage = data ? '已载入曲库' : '内置曲库'
}

// What the sync engine needs to remember between visits, kept next to the library.
export async function readSync(): Promise<any> {
  let s: any = null
  try { s = await read(key() + '#sync') } catch {}
  if (!s) try { s = JSON.parse(localStorage.getItem(key() + '#sync')!) } catch {}
  return s
}
export function saveSync(s: unknown) {
  const k = key() + '#sync'
  try { localStorage.setItem(k, JSON.stringify(s)) } catch {}
  if (store) try { store.transaction('data', 'readwrite').objectStore('data').put(s, k) } catch {}
}
