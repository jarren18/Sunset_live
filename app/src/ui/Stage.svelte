<!-- LED 当前画面: the preview of what is on the LED. Mounted at the top of <main>. The preview frame (#screen) is drawn by
     control/screen.ts (paint), with the same code the LED page uses, so this component never touches what is inside it.
     The buttons that used to be under it are in Bar.svelte. -->
<script lang="ts">
  import { app } from '../state/app.svelte'

  // What is on the LED, in words.
  const NAMES: Record<string, string> = { home: '主背景', title: '歌名', lyrics: '歌词', reveal: '揭晓', menu: '点歌单', vote: '二选一', game: '互动游戏', end: '结束画面', blank: '纯背景', black: '黑屏' }
</script>

<article id="stagebox"><div class="row"><b class="grow">LED 当前画面</b><small id="status">{app.loaded ? NAMES[app.view.type] ?? app.view.type : ''}</small></div><div class="frame" id="screen"></div></article>
