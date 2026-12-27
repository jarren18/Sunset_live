import { esc, num } from './format'

// What is on the LED: the home screen, a song title, a lyrics page, a menu, a vote, a game, or black/blank.
export interface View {
  type: 'home' | 'end' | 'title' | 'reveal' | 'lyrics' | 'menu' | 'vote' | 'game' | 'black' | 'blank'
  s?: { name: string; artist?: string } | null
  text?: string
  items?: { id?: number; name: string }[]
  title?: string
  foot?: string
}

export interface SlideOptions {
  title?: string // the big text of the home screen (主背景); empty = DEFAULT_TITLE
  eventName: string // 活动名称, the small text under it
  size: number // lyric size, % of screen width
  dark: boolean // the background is dark: lyrics get a lighter shade
}

export const DEFAULT_TITLE = '夕阳清唱'

// The HTML for one LED frame: a shade layer over the background, then the content. Used by the preview and the LED.
export function renderSlide(v: View, o: SlideOptions): string {
  const { type: t, s, items = [], title = '', foot = '' } = v
  let html = '', shade = 'linear-gradient(90deg,#0c102bd6, #16162f90 55%,transparent 80%)'
  const hero = (name: string, extra = '', cl = '') =>
    '<div class="hero ' + cl + '"><div class="line"></div><h1 class="fit">' + esc(name) + '</h1>' + (extra ? '<div class="meta fit">' + esc(extra) + '</div>' : '') + '</div>'
  if (t === 'home') html = hero(o.title || DEFAULT_TITLE, o.eventName, 'home')
  if (t === 'end') html = hero('谢谢你一起唱')
  if (t === 'title' || t === 'reveal') html = hero(s!.name, s!.artist)
  if (t === 'lyrics') {
    shade = o.dark ? 'linear-gradient(#080e2111,#080e2177 35%,#080e2177 65%,#080e2111)' : 'linear-gradient(#080e2126,#080e21aa 32%,#080e21aa 68%,#080e2133)'
    html = '<div class="lyrics fit" style="--lyric-size:' + o.size + 'cqw">' + esc(v.text) + '</div>'
  }
  if (t === 'menu') {
    shade = '#0b1128d6'
    let [label, pagination] = title.split('　')
    if (label.includes('心情')) label = '心情点歌'
    if (label.includes('怎么玩')) label = '互动'
    html = '<div class="program"><div class="heading">' + esc(label) + '<span>' + esc(pagination === '1 / 1' ? '' : pagination) + '</span></div><div class="songs">' +
      items.map((x, i) => '<div class="entry"><b>' + num(x.id ?? i + 1) + '</b><div class="fit">' + esc(x.name) + '</div></div>').join('') + '</div></div>'
  }
  if (t === 'vote') {
    shade = '#0c122dc4'
    html = '<div class="ballot">' + items.map((x, i) => '<div class="candidate"><b>' + (i ? 'B' : 'A') + '</b><div class="fit">' + esc(x.name) + '</div></div>').join('') + '</div>'
  }
  if (t === 'game') {
    shade = '#10112dbb'
    html = '<div class="headline fit">' + esc(title === '命运抽歌' ? foot : title === '猜歌挑战' ? '猜歌名' : title) + '</div>'
  }
  if (t === 'black') shade = 'black'
  if (t === 'blank') shade = 'transparent'
  return '<div class="shade" style="background:' + shade + '"></div><div class="slide">' + html + '</div>'
}
