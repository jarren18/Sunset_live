// Backgrounds: the ten built-in ones, then the ones users add (shared through the cloud). A background's CSS class is
// tied to the picture, not to its position in the list. Also slide(), the HTML of one LED frame.
import { app } from '../state/app.svelte'
import { renderSlide, type View } from '../shared/slide'
import { save } from './library'

export const BUILTIN = ['河畔落日', '雨林萤火', '橙浪夏日', '雨夜霓虹', '水墨远山', '风筝花田', '流光舞台', '像素营火', '海岸列车', '极光星湖']
const B = BUILTIN.length, DARK = [1, 3, 6, 7, 9]

export const userUrl = new Map<string, string>() // added picture id → object URL, once its file is on this device
export const userClass = (id: string) => 'su' + id.slice(0, 16)

export function scClass(t: number) {
  if (t < B) return 'sc' + t
  const u = app.userSc[t - B]
  return u ? userClass(u.id) : 'sc0'
}
export const allClasses = () => app.scenes.map((_, i) => scClass(i))
const darkScene = (t: number) => t < B ? DARK.includes(t) : !!app.userSc[t - B]?.dark

// Remembers which added picture is chosen, so it stays chosen when the list changes.
export function pin() { app.db.img = app.db.theme >= B ? app.userSc[app.db.theme - B]?.id || null : null }

export function setUserScenes(list: typeof app.userSc) {
  const id = app.db.theme >= B ? app.db.img || app.userSc[app.db.theme - B]?.id : null
  app.userSc = list
  app.scenes = [...BUILTIN, ...list.map(x => x.name)]
  if (id) {
    const i = list.findIndex(x => x.id === id), t = i < 0 ? 0 : B + i
    if (t !== app.db.theme) { app.db.theme = t; pin(); save() }
  } else if (app.db.theme >= app.scenes.length) { app.db.theme = 0; save() }
}

export const slide = (v: any) => renderSlide(v as View, { title: app.db.title, eventName: app.db.name, size: app.db.size, dark: darkScene(app.db.theme) })
