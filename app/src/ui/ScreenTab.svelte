<!-- The 画面 tab: the texts of the main background, LED shape, backgrounds (built in and added by users) and lyric size.
     A background changes the LED at once, a text one second after typing stops (or with Enter, or on leaving the
     field); the shape and size only with 应用到 LED, which reads the fields by id (applyStyle). -->
<script lang="ts">
  import { onDestroy } from 'svelte'
  import { app, plain } from '../state/app.svelte'
  import { addImages, applyStyle, demo, removeImage, scene, setText } from '../control/show'
  import { config } from './fxpanel'
  import { num } from '../shared/format'
  import { DEFAULT_TITLE } from '../shared/slide'
  import Trash from './Trash.svelte'

  const at = plain({ ratio: app.db.ratio }) // the field's value when the tab opens
  let size = $state(app.db.size)
  const builtin = $derived(app.scenes.length - app.userSc.length)
  const added = (i: number) => app.userSc[i - builtin]
  const cls = (i: number) => added(i) ? 'su' + added(i).id.slice(0, 16) : 'sc' + i
  let file: HTMLInputElement

  // The text fields. Nothing is sent while a Chinese input method is still composing. A change from another device
  // shows in the field unless it is being typed in.
  type Text = 'title' | 'name'
  const saved = (k: Text): string => k === 'title' ? app.db.title || DEFAULT_TITLE : app.db.name
  let typing: { k: Text; el: HTMLInputElement; t: ReturnType<typeof setTimeout> } | null = null
  function apply() {
    if (!typing) return
    const { k, el, t } = typing
    clearTimeout(t); typing = null
    setText(k, el.value)
  }
  function typed(k: Text, el: HTMLInputElement, composing = false) {
    clearTimeout(typing?.t)
    typing = { k, el, t: setTimeout(() => { if (!composing) apply() }, 1000) }
  }
  function left(k: Text, el: HTMLInputElement) { apply(); el.value = saved(k) }
  const follow = (k: Text) => (el: HTMLInputElement) => { const v = saved(k); if (document.activeElement !== el) el.value = v }
  onDestroy(apply)
</script>

{#snippet text(k: Text, id: string, label: string)}<label>{label}<input {id} maxlength="200" {@attach follow(k)} oninput={e => typed(k, e.currentTarget, (e as unknown as InputEvent).isComposing)} oncompositionend={e => typed(k, e.currentTarget)} onkeydown={e => { if (e.key === 'Enter' && !e.isComposing) apply() }} onblur={e => left(k, e.currentTarget)}></label>{/snippet}

<article class="stack"><h2>LED 画面</h2><div class="fields">{@render text('title', 'hometitle', '主背景大字')}{@render text('name', 'event', '主背景小字 · 活动名称')}<label>画幅<select id="ratio">{#each ['16:9', '2:1', '7:4'] as r, i}<option value={i} selected={i === at.ratio}>{r}</option>{/each}</select></label><label>歌词字号 · 屏宽的 {size}%（长句自动缩小）<input type="range" id="size" min="3" max="22" step="0.5" bind:value={size}></label></div><small>大字与小字停止输入 1 秒后自动保存并显示在 LED 主背景上，大字留空则恢复「{DEFAULT_TITLE}」。画幅与字号按「应用到 LED」生效。</small><b>背景 · 点击即切换</b><small>方括号 [ ] 切换背景。逐首轮换只在不同歌曲按 GO 时换景，翻词不会换景。</small><div class="gallery">{#each app.scenes as name, i}<button class={i === app.db.theme ? 'active' : ''} onclick={() => scene(i)}><i class={cls(i)}></i>{num(i + 1)}　{name}{#if added(i)}<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions --><span class="x" title="删除这张背景图" onclick={e => { e.stopPropagation(); removeImage(added(i).id) }}>✕</span>{/if}</button>{/each}<button onclick={() => file.click()}><i class="add">＋</i>添加背景图</button><input id="imgfile" hidden type="file" accept="image/*" multiple bind:this={file} onchange={e => addImages(e.currentTarget)}></div><Trash kind="pics" title="最近删除的背景 · 30 天内可恢复" /><div class="row"><span class="grow"></span><button onclick={() => demo()}>试投歌词</button><button onclick={() => config()}>转场设置</button><button class="hot" onclick={() => applyStyle()}>应用到 LED</button></div></article>
