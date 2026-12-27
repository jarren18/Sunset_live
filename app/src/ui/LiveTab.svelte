<!-- The 现场 tab: the live song with its lyric pages as a grid of cards (current page active, next page marked), or,
     before the first GO, how to start. Shown in #body while 现场 is open (Body.svelte). Lyric cards keep their text
     exactly as typed (.tile is white-space: pre-wrap), so the markup inside a card has no extra whitespace. -->
<script lang="ts">
  import { app, pages, redraw } from '../state/app.svelte'
  import { demo, lyric, send, toggle } from '../control/show'
  import { edit } from './editor'
  import { num } from '../shared/format'

  const KEYS = [['空格 / →', '下一页'], ['←', '上一页'], ['C', '副歌'], ['B', '桥段'], ['1–9', '跳段'], ['L', '隐藏 / 恢复'], ['T', '歌名'], ['H', '主背景']]
  const details = $derived(app.live ? [app.live.artist, app.live.key, app.live.bpm, app.live.lead, app.live.note].filter(Boolean).join(' · ') : '')
  const pg = $derived(pages(app.live))
  const missing = $derived((app.db.songs ?? []).filter((s: any) => !pages(s).length).length)
  const tile = (i: number) => 'tile ' + (i === app.idx && app.view.type === 'lyrics' ? 'active' : i === app.idx + 1 ? 'next' : '')
  function interact() { app.tab = 1; redraw() }
</script>

<article>{#if app.live}<div class="row livehead"><div class="grow"><small class="badge">现场控制</small><h2>{app.live.name}</h2>{#if details}<p class="muted">{details}</p>{/if}</div><small id="cursorPage">{app.idx + 1} / {pg.length}</small><button class="" onclick={() => send('title')}>歌名 T</button><button class="" onclick={() => toggle()}>隐藏 / 恢复 L</button><button class="" onclick={() => lyric(app.idx - 1)}>← 上页</button><button class="hot" onclick={() => lyric(app.idx + 1)}>下一页 →</button></div><div class="grid pages">{#each pg as p, i}<button class={tile(i)} onclick={() => lyric(i)}><small>{num(i + 1)}　{p.label}</small>{p.text}</button>{/each}</div>{#if !pg.length}<p class="warn">这首歌还没有歌词。补好后重新按 GO 载入。</p><button class="" onclick={() => edit(app.live?.id)}>补歌词</button>{/if}{:else}<small class="badge">现场控制</small><h2>先预备，再上屏</h2><p>从左侧选择歌曲，按 GO 显示歌名。点击歌词卡片即可投放，按空格继续。</p><p class="muted">{missing ? missing + ' 首歌曲还没有歌词。点击「编辑」粘贴歌词，或在曲库新增自己的歌。' : '全部 ' + (app.db.songs ?? []).length + ' 首歌曲都已有歌词。'}</p><div class="row"><button class="" onclick={() => demo()}>试投歌词</button><button class="" onclick={() => edit(app.prep)}>编辑预备歌曲</button><button class="hot" onclick={interact}>打开互动台</button></div>{/if}</article><article class="keys"><h3>现场快捷键</h3>{#each KEYS as [k, what]}<span><kbd>{k}</kbd>{what}</span>{/each}<small>后台编辑不改变已上屏的版本。改好后重新选择歌曲并按 GO。若只剩一个屏幕，可在 LED 窗口与控制台间切换。</small></article>
