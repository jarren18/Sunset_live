<!-- The 曲库 tab: every song with its on/off switch, 编辑, 复制 and 删除, and the recently deleted songs. -->
<script lang="ts">
  import { app, pages, redraw } from '../state/app.svelte'
  import { del, switchOn } from '../control/songs'
  import { edit } from './editor'
  import { CATS } from '../shared/fields'
  import { num } from '../shared/format'
  import Trash from './Trash.svelte'

  const all = $derived<any[]>(app.db.songs ?? [])
  const shown = $derived(all.filter(s => app.filter < 0 || app.filter === s.cat))
  const info = (s: any) => CATS[s.cat] + ' · ' + (pages(s).length ? pages(s).length + ' 页' : '歌词待补') + (s.ask ? ' · 点歌' : '') + (s.draw ? ' · 抽歌' : '')
  function choose(v: string) { app.filter = +v; redraw() }
</script>

<article><div class="row"><h2 class="grow">曲库 · {all.length} 首</h2><button class="hot" onclick={() => edit()}>＋ 新增</button><select value={String(app.filter)} onchange={e => choose(e.currentTarget.value)}><option value="-1">全部分类</option>{#each CATS as c, i}<option value={String(i)}>{c}</option>{/each}</select></div><p class="muted">已有歌词 {all.filter(s => pages(s).length).length} 首　·　禁用后不参与本场选歌</p>{#each shown as s}<hr><div class="row"><span class="grow">{num(s.id)}　{s.name}<br><small>{info(s)}</small></span><button class={s.on ? 'active' : ''} onclick={() => switchOn(s.id)}>{s.on ? '已启用' : '已禁用'}</button><button onclick={() => edit(s.id)}>编辑</button><button onclick={() => edit(s.id, true)}>复制</button><button class="red" onclick={() => del(s.id)}>删除</button></div>{/each}<hr><Trash kind="songs" title="最近删除 · 30 天内可恢复" /></article>
