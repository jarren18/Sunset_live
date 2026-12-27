<!-- LED 当前画面: the preview of what is on the LED. Mounted at the top of <main>. The preview frame (#screen) is drawn by
     control/screen.ts (paint), with the same code the LED page uses, so this component never touches what is inside it.
     The buttons that used to be under it are in Bar.svelte. -->
<script lang="ts">
  import { app } from '../state/app.svelte'
</script>

<article id="stagebox"><div class="row"><b class="grow">●　LED 当前画面</b><small id="status">{app.loaded ? app.view.type.toUpperCase() : ''}</small></div><div class="frame" id="screen"></div></article>
