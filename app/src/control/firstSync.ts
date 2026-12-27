// Resolves when the first sync has finished or failed (main.ts also resolves it after 30 s at most). The big
// downloads, all the backgrounds for the preview and for offline use, wait for it, so on a slow connection they don't
// hold up the song library.
let done!: () => void
export const synced = new Promise<void>(ok => { done = ok })
export const settle = () => done()
