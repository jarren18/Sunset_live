// The app stays one self-contained HTML file so 保存 HTML keeps producing offline copies.
import { mkdirSync, copyFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
copyFileSync('Sunset-Live-v4.html', 'dist/index.html')
console.log('dist/index.html ready')
