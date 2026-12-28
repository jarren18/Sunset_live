// 导出 JSON and 导入 JSON (设置 tab).
import { app, toast } from '../state/app.svelte'
import { addDior } from '../control/library'
import { resetAll } from '../control/songs'
import { validBackup } from '../shared/backup'

export function exportBackup() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(app.db, null, 2)], { type: 'application/json' }))
  a.download = 'SST-Sunset-' + Date.now() + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 6000)
}

export async function importBackup(input: HTMLInputElement) {
  try {
    const data = JSON.parse(await input.files![0].text())
    if (!validBackup(data, app.scenes.length)) throw Error()
    if (confirm('用备份中的 ' + data.songs.length + ' 首歌替换当前曲库和场次？请先导出原曲库。')) {
      if (data.cycle === undefined) { data.ratio = 2; data.theme = 0; data.cycle = false } // a file from before 逐首轮换
      if (data.songs.length === 32 && confirm('导入后补上这六首大颖歌曲？同名歌曲会保留原资料。')) addDior(data)
      data.title ??= app.db.title ?? '' // a file from before the title could be edited: keep the current one
      app.db = data
      resetAll()
      toast('导入完成')
    }
  } catch { alert('无法读取，请使用本系统导出的完整 JSON。') }
  input.value = ''
}
