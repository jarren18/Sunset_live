<!-- The 设置 tab: a new session, the JSON backup, 玻璃模糊, and the checklist before a show. -->
<script lang="ts">
  import { app } from '../state/app.svelte'
  import { setBlur } from '../control/look'
  import { reset } from '../control/songs'
  import { exportBackup, importBackup } from './backup'

  let file: HTMLInputElement
</script>

<article><h2>场次与备份</h2><p>已唱 {app.db.played?.length ?? 0} 首。新场次只清除演唱记录及当前画面，保留曲库与启用状态。</p><div class="row"><button onclick={() => reset()}>开始新场次</button><button class="hot" onclick={exportBackup}>导出 JSON</button><button onclick={() => file.click()}>导入 JSON</button><input id="file" hidden type="file" accept=".json" bind:this={file} onchange={e => importBackup(e.currentTarget)}></div><p class="muted">曲库自动保存到云端，所有设备共用同一份；这台设备也留有一份，断网时照常使用，联网后自动补传。需要另存时可导出 JSON。</p></article><article><h3>界面</h3><label><input type="checkbox" id="blur" checked={app.blur} onchange={e => setBlur(e.currentTarget.checked)}> 玻璃模糊效果</label><p class="muted">只影响这台设备的控制台，不影响 LED。操作不顺畅时可以关闭。</p></article><article><h3>开场前检查</h3><ol><li>用 Chrome 或 Edge 打开 {location.origin}。这台电脑打开过一次后，断网也能打开。显示器设为扩展桌面。</li><li>确认顶部显示「云端已同步」。显示「离线」时照常演出，联网后自动补传。</li><li>打开 LED，将弹窗拖至大屏，双击全屏。控制台留在电脑上。</li><li>检查画幅、字号与最后一排视距。曲库中禁用今天无法演唱的歌。</li><li>带唱员确认歌名后才按 GO。演唱中可选下一首，或回到互动台。</li><li>控制台需保持焦点。Cmd / Ctrl + F 搜索，编辑时 Cmd / Ctrl + S 保存。</li></ol><p>互动台快捷键　S 歌单　M 心情　V 投票　R 抽歌　G 猜歌　空格停止抽歌</p></article>
