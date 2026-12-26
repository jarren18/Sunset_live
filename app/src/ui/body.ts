// The tab content (#body). 现场 is a Svelte component that stays mounted while the tab is open and updates by itself;
// the other tabs are still drawn by the page script (body() in legacy/app.js) until they move too.
import { mount, unmount, flushSync } from 'svelte'
import LiveTab from './LiveTab.svelte'

let shown: ReturnType<typeof mount> | null = null

// Shows 现场 in #body (on = true) or takes it away so the page script can draw another tab there.
// The DOM is up to date when this returns, so the caller can scroll to a card straight away.
export function liveTab(on: boolean) {
  const el = document.getElementById('body')!
  if (on && !shown) { el.replaceChildren(); shown = mount(LiveTab, { target: el }) }
  if (!on && shown) { unmount(shown); shown = null }
  flushSync()
}
