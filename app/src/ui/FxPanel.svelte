<!-- The 转场 panel: effect, direction and milliseconds for each kind of change, with a try-out frame that never touches
     the LED. Nothing is saved until 应用并保存. ui/fxpanel.ts opens it in #fxpanel. -->
<script lang="ts">
  import { untrack } from 'svelte'
  import { app, plain, toast } from '../state/app.svelte'
  import { commit } from '../control/cloud'
  import { slide } from '../control/scenes'
  import { drawFrame } from '../control/screen'
  import { effects, roles, presets, rules, type Fx } from '../shared/frame'

  let { close }: { close: () => void } = $props()

  let fx = $state<Fx[]>(untrack(() => rules(plain(app.db.fx))))
  let enabled = $state(untrack(() => !!app.db.motion))
  let message = $state('点任一行的 ▶ 预览，不影响现场。')
  let frame: HTMLElement, trial = 0
  const chosen = $derived(Object.keys(presets).find(n => presets[n].every(([e, m], i) => fx[i][0] === e && fx[i][1] === m && !fx[i][2])))

  function preset(i: number) {
    fx = Object.values(presets)[i].map(x => [...x, 0] as Fx)
    enabled = true
    preview(0)
  }
  function effect(i: number, e: number) { fx[i][0] = e; if (!fx[i][1]) fx[i][1] = 300; preview(i) }
  function time(i: number, el: HTMLInputElement) { fx[i][1] = Math.max(0, Math.min(2000, +el.value)); el.value = String(fx[i][1]) }
  function save() {
    app.db.fx = plain(fx); app.db.motion = enabled
    commit(); close(); toast('转场已保存')
  }

  // Shows the "before" slide, then the "after" one with row i's transition.
  export function preview(i: number) {
    const t = ++trial, songs = plain(app.db.songs)
    let a: any = { type: 'home' }, b: any = { type: 'title', s: { name: '夏天的风' } }
    if (i === 0) { a = { type: 'lyrics', text: '试投歌词　第一句' }; b = { type: 'lyrics', text: '试投歌词　下一句' } }
    if (i === 2) b = a
    if (i === 3 || i === 4) { b = { type: 'menu', title: '自由点歌　2 / 4', items: songs.slice(8, 16) }; if (i === 4) a = { ...b, title: '自由点歌　1 / 4', items: songs.slice(0, 8) } }
    if (i === 5) b = { ...b, type: 'reveal' }
    if (i === 6) b = { type: 'end' }
    frame.style.aspectRatio = ['16/9', '2/1', '7/4'][app.db.ratio]
    frame.replaceChildren()
    drawFrame(frame, slide(a), a, app.db.theme, [0, 0, 0])
    message = '后台预览 · ' + roles[i] + ' · ' + effects[fx[i][0]]
    setTimeout(() => {
      if (t !== trial || !frame?.closest('dialog')?.open) return
      drawFrame(frame, slide(b), b, i === 2 ? (app.db.theme + 1) % app.scenes.length : app.db.theme, enabled ? plain(fx[i]) : [0, 0, 0])
    }, 290)
  }
</script>

<div class="row"><h2 class="grow">转场</h2><button onclick={close}>关闭</button></div><div class="row">{#each Object.keys(presets) as n, i}<button class={n === chosen ? 'active' : ''} onclick={() => preset(i)}>{n}</button>{/each}</div><div class="fxcols"><div id="fxrows">{#each fx as [e, m, d], i}<div class="fxrow"><b>{roles[i]}</b><select aria-label="效果" value={e} onchange={ev => effect(i, +ev.currentTarget.value)}>{#each effects as x, k}<option value={k}>{x}</option>{/each}</select><select aria-label="方向" disabled={![3, 4].includes(e)} value={d} onchange={ev => { fx[i][2] = +ev.currentTarget.value; preview(i) }}>{#each ['向左', '向右', '向上', '向下'] as x, k}<option value={k}>{x}</option>{/each}</select><input aria-label="毫秒" type="number" min="0" max="2000" step="10" disabled={!e} value={e ? m : 0} onchange={ev => time(i, ev.currentTarget)}><button onclick={() => preview(i)}>▶</button></div>{/each}</div><div><div class="frame" id="tryframe" bind:this={frame}></div><p class="muted" id="trymsg">{message}</p><label><input id="fxenabled" type="checkbox" bind:checked={enabled}> 启用转场</label><p>毫秒 · 数值越小越快</p><small>推移翻页会按前后方向反转。F8 立即黑屏。</small></div></div><hr><div class="row"><button onclick={() => preset(0)}>恢复默认</button><span class="grow"></span><button onclick={close}>取消</button><button class="hot" onclick={save}>应用并保存</button></div>
