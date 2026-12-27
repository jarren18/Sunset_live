<!-- The 互动 tab: song requests, 二选一, 命运抽歌 and the games. The buttons call the page script, which reads the
     selects by id (#A, #B, #drawcat). ui/body.ts mounts a fresh copy whenever the page redraws the tab, and the song
     options are taken once at that moment, so a change from another device never rewrites a select that is open. -->
<script lang="ts">
  import { app, legacy, plain } from '../state/app.svelte'
  import { CATS } from '../shared/fields'
  import { num } from '../shared/format'

  const open = plain(app.db.songs ?? []).filter((s: any) => s.on && s.ask)
  const pair = plain(app.pair)
  const first = pair[0] ?? open[0]?.id, second = pair[1] || open[1]?.id
</script>

{#snippet songs(val: number | undefined)}{#each open as s}<option value={s.id} selected={s.id === val}>{num(s.id)} {s.name}</option>{/each}{/snippet}

<article><div class="row"><h2 class="grow">带唱互动台</h2><button class="hot" onclick={() => legacy('menu')}>展示玩法大厅</button></div><small>由带唱员邀请营员回应。以下展示按钮直接切换大屏，揭晓后仍须按 GO。</small><hr><div class="row"><button onclick={() => legacy('catalog')}>自由点歌 S</button><button onclick={() => legacy('turn', -1)}>上一页</button><button onclick={() => legacy('turn', 1)}>下一页</button><button onclick={() => legacy('mood')}>心情首页 M</button></div><div class="grid">{#each CATS as c, i}<button onclick={() => legacy('catalog', i)}>{c}</button>{/each}</div><small>点上方分类展示歌单。听到营员选择后，在左侧预备并揭晓。</small></article><article><h3>二选一 · 举手表决</h3><div class="duo"><select id="A">{@render songs(first)}</select><select id="B">{@render songs(second)}</select></div><p class="row"><button onclick={() => legacy('vote')}>展示指定组合</button><button onclick={() => legacy('vote', true)}>随机组合 V</button><button class="active" onclick={() => legacy('winner', 0)}>A 胜出</button><button class="active" onclick={() => legacy('winner', 1)}>B 胜出</button></p></article><article><h3>命运抽歌</h3><div class="row"><select id="drawcat"><option value="-1">全部分类</option>{#each CATS as c, i}<option value={i}>{c}</option>{/each}</select><button onclick={() => legacy('spin')}>滚动 R</button><button class="hot" onclick={() => legacy('stop')}>喊停 Space</button></div><small>优先抽取未唱过的歌曲。全唱过后允许重复。</small><hr><div class="row"><button onclick={() => legacy('game', 4)}>猜歌挑战 G</button><button onclick={() => legacy('reveal')}>揭晓预备歌曲</button><button onclick={() => legacy('game', 5)}>歌词接龙</button><button onclick={() => legacy('lyric', Math.max(0, app.idx))}>恢复当前歌词</button></div></article>
