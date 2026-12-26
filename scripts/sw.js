// Service worker: keeps the pages and the built-in backgrounds on the device, so the site opens without internet.
// The pages (control page at /, LED page at /led) are fetched fresh while online (so new versions arrive) and falls back to the stored copy offline.
// Sync requests (/api/*) are never stored; the app's own offline queue handles them.
// scripts/build.mjs fills in the version and the background file list.
const CACHE = 'sunset-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './led', ...FILES])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('sunset-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/led') {
    e.respondWith(page(req, url.pathname === '/led' ? './led' : './'))
    return
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)))
})

// Online: the latest page, also stored for next time. Offline, or no answer within 4 s: the stored page.
async function page(req, key) {
  const cache = await caches.open(CACHE), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000)
  try {
    const res = await fetch(req, { signal: ctl.signal })
    if (res.ok && !res.redirected) await cache.put(key, res.clone())
    return res
  } catch {
    return (await cache.match(key)) || Response.error()
  } finally {
    clearTimeout(timer)
  }
}
