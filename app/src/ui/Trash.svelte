<!-- 最近删除: songs (曲库) or background pictures (画面) deleted in the last 30 days, asked from the cloud when opened. -->
<script lang="ts">
  import { app, pages } from '../state/app.svelte'
  import { loadTrash, restoreImage, restoreSong } from '../control/cloud'
  import { num } from '../shared/format'

  let { kind, title }: { kind: 'songs' | 'pics'; title: string } = $props()
  const when = (t: number) => new Date(t).toLocaleDateString()
  const items = $derived<any[]>((kind === 'songs' ? app.trash?.songs : app.trash?.images) ?? [])
  const lyricPages = (s: any) => pages(s).length ? ' · ' + pages(s).length + ' 页歌词' : ''
</script>

<details ontoggle={e => { if (e.currentTarget.open) loadTrash() }}><summary>{title}</summary><div id={'trash' + kind}>{#if !app.trash}<p class="muted">读取中…</p>{:else if app.trash.error}<p class="muted">需要联网才能查看最近删除。</p>{:else}{#each items as x}<div class="row"><span class="grow">{kind === 'songs' ? num(x.no) + '　' : ''}{x.name}<br><small>删除于 {when(x.deleted_at)}{kind === 'songs' ? lyricPages(x) : ''}</small></span><button onclick={() => kind === 'songs' ? restoreSong(x.uid) : restoreImage(x.id)}>恢复</button></div>{:else}<p class="muted">没有最近删除的内容。</p>{/each}{/if}</div></details>
