<!-- The short message at the bottom (已保存 …). Mounted into #toast, which hides itself when empty. -->
<script lang="ts">
  import { app } from '../state/app.svelte'
</script>

{#if app.message}{app.message}{/if}
