// Local site for the browser tests: a fresh database on every run, served on E2E_PORT (default 8788).
// Wrangler stops when its stdin closes, so it gets a pipe that stays open for as long as this process lives.
import { spawn, execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

const port = process.env.E2E_PORT || '8788', state = '.wrangler/e2e'
rmSync(state, { recursive: true, force: true })
execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${state}`, { stdio: 'ignore', shell: true })
const dev = spawn(`npx wrangler dev --port ${port} --ip 127.0.0.1 --persist-to ${state} --show-interactive-dev-session=false`, {
  shell: true, stdio: ['pipe', 'inherit', 'inherit'],
})
const stop = () => { try { dev.kill() } catch {} process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
dev.on('exit', code => process.exit(code ?? 0))
