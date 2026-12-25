import { syncEngine, type Port } from './engine'

export interface SyncHandle { postMessage(m: unknown): void }

// Starts the sync engine in a Web Worker and sends it `init`. If the worker can't start, the engine runs in the
// page instead (same messages, just on the main thread).
export function startSync(init: unknown, onmessage: (e: { data: any }) => void): SyncHandle {
  let target: SyncHandle
  const inPage = () => {
    const eng: Port = { postMessage: m => setTimeout(() => onmessage({ data: m })), onmessage: null }
    syncEngine(eng)
    target = { postMessage: m => setTimeout(() => eng.onmessage!({ data: structuredClone(m) })) }
  }
  try {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = onmessage
    w.onerror = () => { w.terminate(); inPage(); target.postMessage(init) }
    target = w
  } catch { inPage() }
  target!.postMessage(init)
  return { postMessage: m => target.postMessage(m) }
}
