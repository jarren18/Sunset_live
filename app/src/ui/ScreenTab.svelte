<!-- The 画面 tab: event name, LED shape, backgrounds (built in and added by users) and lyric size. A background changes
     the LED at once; the name, shape and size only with 应用到 LED, which reads the fields by id (applyStyle). -->
<script lang="ts">
  import { app, plain } from '../state/app.svelte'
  import { addImages, applyStyle, demo, removeImage, scene } from '../control/show'
  import { config } from './fxpanel'
  import { num } from '../shared/format'
  import Trash from './Trash.svelte'

  const at = plain({ name: app.db.name, ratio: app.db.ratio, size: app.db.size }) // the fields' values when the tab opens
  const builtin = $derived(app.scenes.length - app.userSc.length)
  const added = (i: number) => app.userSc[i - builtin]
  const cls = (i: number) => added(i) ? 'su' + added(i).id.slice(0, 16) : 'sc' + i
  let file: HTMLInputElement
</script>

<article class="stack"><h2>LED 画面</h2><small>方括号 [ ] 切换背景。逐首轮换只在不同歌曲按 GO 时换景，翻词不会换景。</small><label>活动名称<input id="event" value={at.name}></label><label>画幅<select id="ratio">{#each ['16:9', '2:1', '7:4'] as r, i}<option value={i} selected={i === at.ratio}>{r}</option>{/each}</select></label><b>背景 · 点击即切换</b><div class="gallery">{#each app.scenes as name, i}<button class={i === app.db.theme ? 'active' : ''} onclick={() => scene(i)}><i class={cls(i)}></i>{num(i + 1)}　{name}{#if added(i)}<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions --><span class="x" title="删除这张背景图" onclick={e => { e.stopPropagation(); removeImage(added(i).id) }}>✕</span>{/if}</button>{/each}<button onclick={() => file.click()}><i class="add">＋</i>添加背景图</button><input id="imgfile" hidden type="file" accept="image/*" multiple bind:this={file} onchange={e => addImages(e.currentTarget)}></div><Trash kind="pics" title="最近删除的背景 · 30 天内可恢复" /><label>歌词字号 · 3–22（屏宽 %，长句自动缩小）<input type="number" id="size" min="3" max="22" step="0.5" value={at.size}></label><button onclick={() => config()}>转场设置</button><button class="hot" onclick={() => applyStyle()}>应用到 LED</button><button onclick={() => demo()}>试投歌词</button></article>
