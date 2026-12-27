// 玻璃模糊 (设置): the blur behind the panels, on or off. Kept on this device only: how much blur is comfortable
// depends on the computer, not on the show. The LED never uses it.
import { app } from '../state/app.svelte'

const KEY = 'sunset.look.blur'

function show(on: boolean) {
  app.blur = on
  document.documentElement.classList.toggle('noblur', !on)
}
export function setBlur(on: boolean) {
  show(on)
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch {}
}
export function startLook() {
  let v: string | null = null
  try { v = localStorage.getItem(KEY) } catch {}
  show(v !== '0')
}
