// After `vite build`: writes dist/sw.js with the list of every built file, so the service worker can keep them
// all for offline use. The version changes whenever any file changes, which makes devices pick up the update.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

const walk = dir => readdirSync(dir).flatMap(f => statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)])
const files = walk('dist').filter(f => !f.endsWith('sw.js') && !f.endsWith('index.html') && !f.endsWith('led.html')).map(f => relative('dist', f).replaceAll('\\', '/')).sort()
const hash = createHash('sha256')
for (const f of ['index.html', 'led.html', ...files]) hash.update(f).update(readFileSync(join('dist', f)))
const version = hash.digest('hex').slice(0, 10)

writeFileSync('dist/sw.js', readFileSync('scripts/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)))
const kb = f => Math.round(statSync(join('dist', f)).size / 1024)
console.log(`dist ready: index.html ${kb('index.html')} KB, ${files.length} files, service worker ${version}`)
