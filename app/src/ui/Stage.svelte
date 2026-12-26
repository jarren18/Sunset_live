<!-- LED 当前画面: the preview of what is on the LED, the background buttons and the screen buttons. Mounted at the top
     of <main>. The preview frame (#screen) is drawn by the page script (paint → drawFrame), the same code the LED
     page uses, so this component never touches what is inside it. -->
<script lang="ts">
  import { app, legacy } from '../state/app.svelte'
  import { num } from '../shared/format'

  const theme = $derived(app.db.theme ?? 0)
  function openScenes() { app.tab = 3; legacy('render') }
</script>

<article id="stagebox"><div class="row"><b class="grow">●　LED 当前画面</b><small id="status">{app.loaded ? app.view.type.toUpperCase() : ''}</small></div><div class="frame" id="screen"></div><div class="ctl"><div class="row grow"><button onclick={() => legacy('scene', theme - 1)} title="上一张 [">‹</button><button id="which" class="grow" onclick={openScenes}>{app.loaded ? num(theme + 1) + ' ' + (app.scenes[theme] || '') : ''}</button><button onclick={() => legacy('scene', theme + 1)} title="下一张 ]">›</button><button id="cycle" class={app.loaded && app.db.cycle ? 'active' : ''} onclick={() => legacy('cycle')}>{app.loaded ? (app.db.cycle ? '逐首轮换 ✓' : '手动换景') : ''}</button></div><div class="row"><button onclick={() => legacy('send', 'home')}>主背景 H</button><button onclick={() => legacy('send', 'blank')}>纯背景</button><button onclick={() => legacy('undo')}>撤回</button><button onclick={() => legacy('send', 'black')}>黑屏</button></div></div></article>
