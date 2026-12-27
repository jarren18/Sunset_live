<!-- The top bar: name, tabs, 转场, 停用动画, the save / cloud / LED status, and 打开 LED. Mounted into <header>. -->
<script lang="ts">
  import { app, redraw, TABS } from '../state/app.svelte'
  import { openLED } from '../control/led'
  import { offFx } from '../control/show'
  import { config } from './fxpanel'

  // Until the library has loaded, show 停用动画 as the page always has.
  const motion = $derived(app.db.version ? !!app.db.motion : true)
  const status = $derived(app.storage + ' · ' + (app.cloudText ? app.cloudText + ' · ' : '') + (app.led ? 'LED 已连接' : '仅预览'))

  function open(i: number) { app.tab = i; redraw() }
</script>

<strong><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="none" stroke="#ffbf87" stroke-width="2" /><path d="M1.5 12a10.5 10.5 0 0 0 21 0z" fill="#ffbf87" /></svg>夕阳清唱</strong><nav id="nav">{#each TABS as t, i}<button class={app.tab === i ? 'active' : ''} onclick={() => open(i)}>{t}</button>{/each}</nav><span class="grow"></span><button onclick={() => config()}>转场</button><button id="fxkill" class={motion ? '' : 'warn'} onclick={() => offFx()}>{motion ? '停用动画' : '恢复动画'}</button><span id="link" class={app.cloudText === '云端已同步' ? 'muted ok' : 'muted'}>{status}</span><button class="hot" onclick={() => openLED()}>打开 LED ↗</button>
