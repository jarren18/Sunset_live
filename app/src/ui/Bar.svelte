<!-- The bar above the tab content: the background buttons and the screen buttons, on every tab. Mounted at the top of
     #right. It stays in place while the tab content (#body) scrolls. On phones it sits between the preview and the songs. -->
<script lang="ts">
  import { app, redraw } from '../state/app.svelte'
  import { cycle, scene, send, undo } from '../control/show'
  import { num } from '../shared/format'

  const theme = $derived(app.db.theme ?? 0)
  function openScenes() { app.tab = 3; redraw() }
</script>

<article id="bar" class="row"><button onclick={() => scene(theme - 1)} title="上一张 [">‹</button><button id="which" onclick={openScenes}>{app.loaded ? num(theme + 1) : ''}</button><button onclick={() => scene(theme + 1)} title="下一张 ]">›</button><button id="cycle" class={app.loaded && app.db.cycle ? 'active' : ''} onclick={() => cycle()}>{app.loaded ? (app.db.cycle ? '逐首轮换 ✓' : '手动换景') : ''}</button><button onclick={() => send('home')}>主背景 H</button><button onclick={() => send('blank')}>纯背景</button><button onclick={() => undo()}>撤回</button><button onclick={() => send('black')}>黑屏</button><button id="end" onclick={() => send('end')}>结束画面</button></article>
