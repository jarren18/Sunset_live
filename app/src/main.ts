// Entry point of the control page: the styles, the components, then the library, the LED link, the shortcuts and the
// cloud. Shared state is in state/, what the buttons do in control/, the components in ui/.
import './styles.css'
import './theme.css'
import { mount } from 'svelte'
import { app, plain, redraw } from './state/app.svelte'
import { splitPages } from './shared/lyrics'
import { settle, synced } from './control/firstSync'
import { load, move, pack, song } from './control/library'
import { BUILTIN, setUserScenes, userUrl } from './control/scenes'
import { gotImage, paint } from './control/screen'
import { openLED, startLed } from './control/led'
import { cloud, startCloud, tell } from './control/cloud'
import { demo, project, scene, send } from './control/show'
import { startKeys } from './control/keys'
import { startLook } from './control/look'
import { cancelEdit, edit, saveSong } from './ui/editor'
import { config } from './ui/fxpanel'
import TopBar from './ui/TopBar.svelte'
import Toast from './ui/Toast.svelte'
import Songs from './ui/Songs.svelte'
import Stage from './ui/Stage.svelte'
import Bar from './ui/Bar.svelte'
import Body from './ui/Body.svelte'

app.db = pack().data
app.scenes = [...BUILTIN]
startLook()

// They follow the store, so they are correct before and after the library has loaded.
mount(TopBar, { target: document.querySelector('header')! })
mount(Toast, { target: document.getElementById('toast')! })
mount(Songs, { target: document.querySelector('aside')! })
mount(Stage, { target: document.querySelector('main')!, anchor: document.querySelector('aside')! })
mount(Bar, { target: document.getElementById('right')!, anchor: document.getElementById('body')! })
mount(Body, { target: document.getElementById('body')! })

async function start() {
  setTimeout(settle, 30000)
  startLed()
  startKeys()
  addEventListener('resize', () => { if (app.loaded) paint() })
  await load()
  paint(); redraw()
  await startCloud()
}
start()

// Keeps the page and backgrounds on the device so the site also opens without internet (scripts/sw.js).
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !import.meta.env.DEV) {
  synced.then(() => navigator.serviceWorker.register('/sw.js')).catch(() => {})
}

// For the browser tests only: the store, and what they need to set up situations a user cannot make on demand.
Object.assign(window, {
  app,
  sunset: {
    plain, splitPages, song, move, edit, saveSong, cancelEdit, config, project, send, scene, demo, redraw, openLED,
    userUrl, gotImage, setUserScenes, tell, library: () => cloud?.lib,
  },
})
