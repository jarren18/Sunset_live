// Content hash of a song's shared fields (cyrb53-style, 2 × 32 bits), used to tell edited songs from untouched ones.
// The output must never change: every device stores these hashes, and a different hash would make every song look edited.
export function songHash(s: Record<string, any>): string {
  const t = JSON.stringify([
    String(s.name ?? ''), +s.cat || 0, String(s.artist ?? ''), String(s.key ?? ''), String(s.bpm ?? ''), String(s.lead ?? ''),
    String(s.note ?? ''), String(s.lyrics ?? ''), +s.lines || 2, !!s.on, !!s.ask, !!s.draw, !!s.manual,
  ])
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (b >>> 0).toString(36) + '.' + (a >>> 0).toString(36)
}
