// Builds the website from Sunset-Live-v4.html, which stays one self-contained file (it still works opened from disk).
// For the website, the 10 built-in backgrounds embedded in it are written out as separate, cacheable files,
// so the page itself is ~60 KB instead of 3 MB, and a service worker keeps page + backgrounds for offline use.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const hash = data => createHash('sha256').update(data).digest('hex').slice(0, 10)
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist/bg', { recursive: true })

const files = []
const html = readFileSync('Sunset-Live-v4.html', 'utf8').replace(/\.sc(\d+)\{background-image:url\(data:image\/webp;base64,([A-Za-z0-9+/=]+)\)\}/g, (_, n, b64) => {
  const bytes = Buffer.from(b64, 'base64'), name = `bg/sc${n}-${hash(bytes)}.webp`
  writeFileSync('dist/' + name, bytes)
  files.push(name)
  return `.sc${n}{background-image:url(${name})}`
})
if (files.length !== 10) throw Error(`expected 10 built-in backgrounds, found ${files.length}`)
writeFileSync('dist/index.html', html)

const sw = readFileSync('scripts/sw.js', 'utf8')
  .replace('__VERSION__', hash(html + files.join()))
  .replace('__FILES__', JSON.stringify(files))
writeFileSync('dist/sw.js', sw)
console.log(`dist/index.html ready (${Math.round(html.length / 1024)} KB, ${files.length} backgrounds, service worker ${hash(html + files.join())})`)
