// Opens the 转场 panel (#fxpanel, FxPanel.svelte), always starting from the saved settings.
import { mount, unmount, flushSync } from 'svelte'
import FxPanel from './FxPanel.svelte'

let panel: { preview(i: number): void } | null = null

export function config() {
  const d = document.getElementById('fxpanel') as HTMLDialogElement
  if (panel) unmount(panel)
  d.replaceChildren()
  panel = mount(FxPanel, { target: d, props: { close: () => d.close() } }) as any
  flushSync()
  d.showModal()
  panel!.preview(0) // after showModal: the frame needs its size to fit the text
}
