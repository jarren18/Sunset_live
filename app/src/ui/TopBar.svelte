<!-- The top bar: name, tabs, 转场, 停用动画, the save / cloud / LED status, and 打开 LED. Mounted into <header>. -->
<script lang="ts">
  import { app, legacy, TABS } from '../state/app.svelte'

  // Until the library has loaded, show 停用动画 as the page always has.
  const motion = $derived(app.db.version ? !!app.db.motion : true)
  const status = $derived(app.storage + ' · ' + (app.cloudText ? app.cloudText + ' · ' : '') + (app.led ? 'LED 已连接' : '仅预览'))

  function open(i: number) { app.tab = i; legacy('render') }
</script>

<strong>◒ 夕阳清唱</strong><em>SUNSET LIVE</em><nav id="nav">{#each TABS as t, i}<button class={app.tab === i ? 'active' : ''} onclick={() => open(i)}>{t}</button>{/each}</nav><span class="grow"></span><button onclick={() => legacy('config')}>转场</button><button id="fxkill" class={motion ? '' : 'warn'} onclick={() => legacy('offFx')}>{motion ? '停用动画' : '恢复动画'}</button><span id="link" class="muted">{status}</span><button class="hot" onclick={() => legacy('openLED')}>打开 LED ↗</button>
