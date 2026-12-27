// The 互动 tab: song requests by category, 二选一, 命运抽歌 and the games.
import { app, redraw, toast } from '../state/app.svelte'
import { CATS } from '../shared/fields'
import { song, songsOn } from './library'
import { paint, roll, rolling, stopRolling } from './screen'
import { pick, project, reveal, send } from './show'

const MODES = ['自由点歌', '心情点歌', '二选一', '命运抽歌', '猜歌挑战', '歌词接龙']
const random = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)]
const requests = () => songsOn().filter(s => s.ask)
const chosen = (id: string) => +(document.getElementById(id) as HTMLSelectElement).value

const tiles = (names: string[], title: string, foot: string) => project({ type: 'menu', items: names.map(name => ({ name })), title, foot })
export const menu = () => tiles(MODES, '今天，我们怎么玩？', '告诉带唱员你的选择')
export const mood = () => tiles(CATS, '现在是什么心情？', '选一个心情，告诉带唱员')

// The songs open for requests, eight at a time.
let category = -1, pageNo = 0
export function catalog(c = -1, k = 0) {
  const a = requests().filter(s => c < 0 || s.cat === c)
  if (!a.length) return toast('本分类没有开放歌曲')
  const n = Math.ceil(a.length / 8)
  category = c; pageNo = (k + n) % n
  project({ type: 'menu', title: (CATS[c] || '自由点歌') + '　' + (pageNo + 1) + ' / ' + n, items: a.slice(pageNo * 8, pageNo * 8 + 8), foot: '举手告诉带唱员歌名或编号' })
  redraw()
}
export const turn = (d: number) => catalog(category, pageNo + d)

export function vote(mix = false) {
  const a = requests()
  if (a.length < 2) return toast('至少开放两首点歌')
  if (mix) {
    const x = random(a.filter(s => s.draw)), y = random(a.filter(s => s.draw && s !== x))
    if (!x || !y) return toast('至少两首可随机点歌')
    app.pair = [x.id, y.id]
  } else app.pair = [chosen('A'), chosen('B')]
  if (app.pair[0] === app.pair[1]) return toast('请选择两首不同的歌')
  project({ type: 'vote', items: app.pair.map(song) })
  redraw()
}
export function winner(i: number) {
  if (app.view.type !== 'vote') return toast('先展示投票')
  const s = song(app.view.items[i].id)
  if (!s?.on || !s.ask) return toast('歌曲已禁用')
  pick(s.id); reveal()
}

// 命运抽歌 prefers songs not sung yet.
let spinning: number
export function spin() {
  const c = chosen('drawcat')
  let a = songsOn().filter(s => s.draw && (c < 0 || s.cat === c))
  if (!a.length) return toast('没有可抽取的歌曲')
  const fresh = a.filter(s => !app.db.played.includes(s.id))
  if (fresh.length) a = fresh
  project({ type: 'game', title: '命运抽歌', foot: '一起喊停！' })
  const tick = () => { const s = random(a); spinning = s.id; app.view.foot = s.name; paint() }
  tick()
  roll(tick)
}
export function stop() {
  if (!rolling()) return
  stopRolling()
  if (!song(spinning)?.on) return send('home')
  pick(spinning); reveal()
}
export const game = (i: number) => project({ type: 'game', title: MODES[i], foot: i === 4 ? '听前奏，猜歌名' : '下一句，换你唱！' })
