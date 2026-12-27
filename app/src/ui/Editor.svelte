<!-- The song editor's form, with a live preview of the lyric pages. ui/editor.ts opens it in #editor, on a copy of the
     song: nothing changes in the library until 保存歌曲 (or Enter in a text field, which presses the first submit button). -->
<script lang="ts">
  import { untrack } from 'svelte'
  import { pages } from '../state/app.svelte'
  import { CATS } from '../shared/fields'
  import { num } from '../shared/format'

  let { source, title, onsave, oncancel }: { source: Record<string, any>; title: string; onsave: () => void; oncancel: () => void } = $props()

  const TEXT = ['name', 'artist', 'key', 'bpm', 'lead', 'note', 'lyrics']
  const f = $state<Record<string, any>>(untrack(() => ({ ...source })))
  let error = $state(''), changed = false
  const result = $derived({ ...source, ...f, ...Object.fromEntries(TEXT.map(k => [k, String(f[k] ?? '').trim()])) } as Record<string, any>)
  const pg = $derived(pages(result))

  export const draft = () => $state.snapshot(result) as Record<string, any>
  export const dirty = () => changed
  export const fail = (t: string) => { error = t }
</script>

{#snippet field(k: string, label: string)}<label>{label}<input id={'e' + k} bind:value={f[k]}></label>{/snippet}
{#snippet check(k: string, label: string)}<label><input type="checkbox" id={'e' + k} bind:checked={f[k]}> {label}</label>{/snippet}

<form id="form" oninput={() => { changed = true }} onsubmit={e => { e.preventDefault(); onsave() }}><div class="row"><h2 class="grow">{title}</h2><button type="button" onclick={oncancel}>取消</button><button class="hot">保存歌曲</button></div><div class="grid">{@render field('name', '歌名 *')}<label>分类<select id="ecat" bind:value={f.cat}>{#each CATS as c, i}<option value={i}>{c}</option>{/each}</select></label>{@render field('artist', '歌手')}{@render field('key', 'Live Key')}{@render field('bpm', 'BPM')}{@render field('lead', '主唱')}{@render field('note', '后台备注')}</div><div class="row">{@render check('on', '启用')}{@render check('ask', '开放点歌')}{@render check('draw', '允许随机')}</div><hr><div class="duo"><div><div class="row"><b>歌词</b><select id="elines" bind:value={f.lines}>{#each [2, 3, 4] as n}<option value={n}>{n}</option>{/each}</select> 行 / 页 {@render check('manual', '只按空行分')}</div><textarea id="elyrics" rows="12" placeholder={'[Verse 1]\n第一行\n第二行\n\n[Chorus]\n副歌第一行'} bind:value={f.lyrics}></textarea><small>空行强制分页。用 [Verse]、[Chorus]、【副歌】 标段，标记不会投影。手动模式可增删空行拆分或合并页面。</small></div><div><b id="npg">分页预览 · {pg.length} 页</b><div id="pages">{#each pg as p, i}<p class="panel" style="white-space:pre-wrap;overflow-wrap:anywhere"><small>{num(i + 1)} {p.label}</small>{'\n' + p.text}</p>{/each}</div></div></div><p class="warn" id="error">{error}</p><button class="hot">保存歌曲</button></form>
