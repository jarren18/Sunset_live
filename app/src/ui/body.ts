// The tab content (#body). 现场 stays mounted while it is open and updates by itself. The other tabs also follow the
// store, but start fresh whenever the page redraws them (body() in legacy/app.js), as they always have: fields and
// selects go back to the saved values and 最近删除 closes.
import { mount, unmount, flushSync, type Component } from 'svelte'
import { app } from '../state/app.svelte'
import LiveTab from './LiveTab.svelte'
import InteractTab from './InteractTab.svelte'
import LibraryTab from './LibraryTab.svelte'
import ScreenTab from './ScreenTab.svelte'
import SettingsTab from './SettingsTab.svelte'

const TAB: Component[] = [LiveTab, InteractTab, LibraryTab, ScreenTab, SettingsTab]
let shown: { tab: number; c: ReturnType<typeof mount> } | null = null

// The DOM is up to date when this returns, so the caller can scroll to a card straight away.
export function showTab(tab: number) {
  if (!shown || shown.tab !== tab || tab !== 0) {
    if (shown) unmount(shown.c)
    app.trash = null
    const el = document.getElementById('body')!
    el.replaceChildren()
    shown = { tab, c: mount(TAB[tab], { target: el }) }
  }
  flushSync()
}
