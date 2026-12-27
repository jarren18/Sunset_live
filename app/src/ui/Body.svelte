<!-- The content of the open tab. Mounted into #body; empty until the library has loaded. 现场 stays mounted while it is
     open and updates by itself. The other tabs also follow the store, but start afresh at each redraw(). -->
<script lang="ts">
  import type { Component } from 'svelte'
  import { app } from '../state/app.svelte'
  import LiveTab from './LiveTab.svelte'
  import InteractTab from './InteractTab.svelte'
  import LibraryTab from './LibraryTab.svelte'
  import ScreenTab from './ScreenTab.svelte'
  import SettingsTab from './SettingsTab.svelte'

  const TABS: Component[] = [LiveTab, InteractTab, LibraryTab, ScreenTab, SettingsTab]
  const Tab = $derived(TABS[app.tab])
</script>

{#if !app.loaded}{:else if app.tab === 0}<LiveTab />{:else}{#key app.redraws}<Tab />{/key}{/if}
