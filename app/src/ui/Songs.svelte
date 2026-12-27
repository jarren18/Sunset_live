<!-- The left column under the preview: 预备歌曲 (the song ready to go on the LED) and the list of songs switched on.
     Mounted into <aside>; empty until the library has loaded. Choosing a song never changes the LED; GO, 揭晓, and
     Enter on the chosen song (the same as GO) do. -->
<script lang="ts">
  import { app, pages } from '../state/app.svelte'
  import { go, pick, reveal } from '../control/show'
  import { edit } from './editor'
  import { num } from '../shared/format'

  const ready = $derived(app.db.songs?.find((s: any) => s.id === app.prep))
  const pool = $derived.by(() => {
    const term = app.search.trim().toLowerCase()
    return (app.db.songs ?? []).filter((s: any) => s.on && (num(s.id) + s.name + s.artist).toLowerCase().includes(term))
  })

  // Click a song, then Enter: the same as GO. On a song that is not the ready one, Enter only chooses it, as a click does.
  // The song then lets go of the keyboard, so another Enter during the song cannot start it again.
  function enter(e: KeyboardEvent & { currentTarget: HTMLElement }, id: number) {
    if (e.key !== 'Enter' || app.prep !== id) return
    e.preventDefault()
    if (e.repeat) return
    e.currentTarget.blur()
    go()
  }
</script>

<article><div class="row"><h3 class="grow">预备歌曲</h3><small>选歌不改变投影</small></div><div id="ready">{#if !app.loaded}{:else if ready}<h3>{num(ready.id)}　{ready.name}</h3><p class="muted">{[ready.key, ready.bpm && ready.bpm + ' BPM', ready.lead, ready.note].filter(Boolean).join(' · ')}</p><div class="row"><button class="hot" onclick={() => go()}>GO　开始演唱</button><button class="" onclick={() => reveal()}>揭晓</button><button class="" onclick={() => edit(app.prep)}>编辑</button></div>{:else}选择下方歌曲{/if}</div><hr><div class="row"><input class="grow" id="search" placeholder="编号 / 歌名 / 歌手" bind:value={app.search}><button onclick={() => edit()}>＋ 加歌</button></div><div id="pool" class="list">{#if app.loaded}{#each pool as s}<button class={'song ' + (app.prep === s.id ? 'active' : '')} onclick={() => pick(s.id)} onkeydown={e => enter(e, s.id)}><b>{num(s.id)}</b><span class="grow">{s.name}</span><small>{(app.db.played.includes(s.id) ? '已唱 · ' : '') + (pages(s).length || '待补')}</small></button>{:else}没有可用歌曲{/each}{/if}</div></article>
