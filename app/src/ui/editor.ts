// Opens, saves and closes the song editor (#editor, Editor.svelte). The buttons and Ctrl+S (control/keys.ts) call these.
// app.editing is the permanent id of the song being edited: changes to it from other devices wait until the editor
// closes, and saving finds the song again even if its number has changed meanwhile.
import { mount, unmount, flushSync } from 'svelte'
import { app, plain, toast } from '../state/app.svelte'
import { newUid } from '../control/library'
import { refresh } from '../control/songs'
import { BASE_SONG } from '../shared/fields'
import { num } from '../shared/format'
import Editor from './Editor.svelte'

type Form = { draft(): Record<string, any>; dirty(): boolean; fail(t: string): void }
let form: (Form & Record<string, any>) | null = null
const dialog = () => document.getElementById('editor') as HTMLDialogElement

export function edit(id?: number, copy = false) {
  const found = app.db.songs.find((s: any) => s.id === Number(id))
  const s: Record<string, any> = { ...BASE_SONG, cat: 0, name: '', ...(found ? plain(found) : {}) }
  app.editing = copy ? null : s.uid ?? null
  if (copy) s.name += '（副本）'
  const d = dialog()
  if (form) unmount(form)
  d.replaceChildren()
  form = mount(Editor, { target: d, props: { source: s, title: app.editing ? '编辑 ' + num(s.id) : '新增歌曲', onsave: saveSong, oncancel: cancelEdit } }) as any
  flushSync()
  d.oncancel = e => { e.preventDefault(); cancelEdit() } // Esc
  d.showModal()
  if (!id) document.getElementById('ename')!.focus()
}

export function cancelEdit() {
  if (!form?.dirty() || confirm('放弃未保存的修改？')) dialog().close()
}

export function saveSong() {
  flushSync()
  const s = form!.draft()
  if (!s.name) { form!.fail('请填写歌名'); return }
  const t = app.editing && app.db.songs.find((x: any) => x.uid === app.editing)
  if (t) { Object.assign(t, s, { id: t.id, uid: t.uid }); s.id = t.id }
  else {
    s.id = app.db.seq++
    s.uid = newUid()
    app.db.songs.push(s)
    if (app.editing) toast('原歌曲已被其他设备删除，已另存为新歌')
  }
  if (s.on) app.prep = s.id
  app.search = ''
  dialog().close()
  refresh()
  toast('已保存 · 按 GO 载入最新版本')
}
