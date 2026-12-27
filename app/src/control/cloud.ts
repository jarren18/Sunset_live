// Cloud sync: songs are saved to the shared database, with a copy on this device for offline use. The engine runs in
// a Web Worker (sync/engine.ts); this is the page's side: sending local changes and applying remote ones.
import { app, plain, redraw, toast } from '../state/app.svelte'
import { BASE_SONG, SONG_FIELDS } from '../shared/fields'
import { songHash } from '../shared/songHash'
import { startSync, type SyncHandle } from '../sync/start'
import { settle } from './firstSync'
import { move, newUid, nextNo, pack, readSync, save, saveSync, song, songsOn, stamp } from './library'
import { setUserScenes } from './scenes'
import { gotImage, paint, still } from './screen'

let sync: SyncHandle | null = null
export let cloud: { lib: string; key: string } | null = null
const local = () => ({ name: app.db.name, title: app.db.title ?? '', songs: plain(app.db.songs) })
export const syncing = () => !!sync
export const tell = (m: Record<string, unknown>) => sync?.postMessage(m)

// Saves the library here and sends what changed to the cloud. Every change made on this device ends with this.
let pushT: ReturnType<typeof setTimeout> | undefined
export function commit() {
  stamp()
  app.db.time = Date.now()
  save()
  if (!sync) return
  clearTimeout(pushT)
  pushT = setTimeout(() => tell({ t: 'local', local: local() }), 300)
}

export async function startCloud() {
  document.getElementById('editor')!.addEventListener('close', () => { if (held.length) { const ops = held; held = []; applyRemote({ ops, late: true }) } })
  const stored = await readSync()
  if (!/^https?:$/.test(location.protocol)) return
  cloud = stored?.cloud || null
  sync = startSync({ t: 'init', api: location.origin, cloud, sync: stored, fileH: origin(), local: local() }, e => onSync(e.data))
  document.addEventListener('visibilitychange', () => tell({ t: 'visible', v: !document.hidden }))
  for (const ev of ['focus', 'online']) addEventListener(ev, () => tell({ t: 'poke' }))
}

// Hash of each song as it came in the built-in list, so joining can tell songs edited on this device from untouched ones.
function origin() {
  const from: any[] = pack().data.songs, out: Record<string, string> = {}
  const byUid = new Map(from.filter(s => s.uid).map(s => [s.uid, s])), byId = new Map(from.map(s => [s.id, s]))
  for (const s of app.db.songs) { const o = byUid.get(s.uid) || byId.get(s.id); if (o) out[s.uid] = songHash(o) }
  return out
}

const STATUS: Record<string, (n: number) => string> = {
  ok: () => '云端已同步', busy: () => '云端同步中', offline: n => n ? '离线 · ' + n + ' 项待同步' : '云端离线', auth: () => '云端密钥无效',
}
function onSync(m: any) {
  if (m.t === 'status') {
    if (m.s !== 'busy') settle()
    app.cloudText = STATUS[m.s](m.n) + (m.bad ? ' · ' + m.bad + ' 首未同步' : '')
  }
  if (m.t === 'cloud') { cloud = m.cloud; saveSync({ cloud, cursor: '0:', shadow: {}, name: null, join: true }) }
  if (m.t === 'persist') saveSync(m.sync)
  if (m.t === 'apply') applyRemote(m)
  if (m.t === 'images') setUserScenes(m.list)
  if (m.t === 'image') gotImage(m)
  if (m.t === 'imageError') toast('《' + m.name + '》' + (m.why || '无法添加'))
  if (m.t === 'trash') app.trash = m
  if (m.t === 'restored') { toast(m.error || '已恢复，所有设备会同步更新'); if (!m.error) setTimeout(loadTrash, 1200) }
}

// ---- 最近删除
export function loadTrash() { if (sync) tell({ t: 'trash' }); else app.trash = { error: 1 } }
export const restoreSong = (uid: string) => tell({ t: 'restoreSong', uid })
export const restoreImage = (id: string) => tell({ t: 'restoreImage', id })

// Changes from other devices wait until no transition or song spin is running, then apply in idle time. The LED
// is not repainted, except for new texts while the main background is on it. Remote edits to the song open in the editor wait in `held` and apply when the editor closes.
// If the song was saved in the meantime, the server reports a conflict and both versions are kept.
let held: any[] = []
function applyRemote(m: { ops: any[]; seq?: number; late?: boolean }) {
  still(() => {
    const { db } = app, ok: string[] = [], copies: string[] = []
    let texts = false
    for (const o of m.ops) {
      const text = o.name !== undefined ? 'name' : o.title !== undefined ? 'title' : null
      if (text) { if ((db[text] ?? '') === o.expect) { db[text] = o[text]; texts = true } continue }
      const s = db.songs.find((x: any) => x.uid === o.uid)
      if (o.renumber) { if (s) move(s, o.renumber); ok.push(o.uid); continue }
      if ((s ? songHash(s) : null) !== o.expect) continue
      if (s && (document.getElementById('editor') as HTMLDialogElement).open && app.editing === s.uid) { held.push(o); continue }
      if (o.rekey) { s.uid = newUid(); ok.push(o.uid); continue }
      const r = o.row, f: Record<string, unknown> = {}
      for (const k of SONG_FIELDS) f[k] = r[k]
      if (o.adopt) s.uid = r.uid
      if (r.deleted) {
        if (s) { db.songs = db.songs.filter((x: any) => x !== s); db.played = db.played.filter((x: number) => x !== s.id) }
      } else if (s) {
        if (!o.mine) Object.assign(s, f)
        move(s, r.no)
      } else {
        const c = db.songs.find((x: any) => x.id === r.no)
        if (c) move(c, nextNo())
        db.songs.push({ ...BASE_SONG, ...f, id: r.no, uid: r.uid })
      }
      if (o.copy) {
        const c = { ...BASE_SONG, ...o.copy, name: o.copy.name + '（副本）', uid: newUid(), id: nextNo() }
        db.songs.push(c); copies.push(c.name)
      }
      ok.push(o.uid)
    }
    db.seq = Math.max(db.seq, m.seq || 0, nextNo())
    db.time = Date.now()
    save()
    if (!song(app.prep)?.on) app.prep = songsOn()[0]?.id
    if (app.tab === 2 || app.tab === 1 && !document.activeElement?.matches('select')) redraw()
    if (texts && app.view.type === 'home') paint()
    if (copies.length) toast('同步冲突，已另存《' + copies.join('》《') + '》')
    tell({ t: 'applied', ok, local: local(), rows: m.late ? m.ops.filter(o => o.row && ok.includes(o.uid)).map(o => o.row) : undefined })
  })
}
