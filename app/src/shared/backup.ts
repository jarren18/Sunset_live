// Checks a backup file (导出 JSON) before it replaces the library: every song complete, numbers unique, settings in range.
import { BASE_SONG, CATS } from './fields'

export function validBackup(d: any, sceneCount: number): boolean {
  if (d?.version !== 1 || !Array.isArray(d.songs) || !Array.isArray(d.played) || typeof d.name !== 'string') return false
  if (d.title !== undefined && typeof d.title !== 'string') return false // files from before the title could be edited have none
  if (!Number.isInteger(d.theme) || d.theme < 0 || d.theme >= sceneCount || ![0, 1, 2].includes(d.ratio)) return false
  if (typeof d.size !== 'number' || !(d.size >= 3 && d.size <= 22)) return false
  const seen = new Set<number>(), base = BASE_SONG as Record<string, unknown>
  for (const s of d.songs) {
    if (!s || !Number.isSafeInteger(s.id) || s.id <= 0 || seen.has(s.id)) return false
    if (!Number.isInteger(s.cat) || !CATS[s.cat] || typeof s.name !== 'string' || !s.name.trim() || ![2, 3, 4].includes(s.lines)) return false
    if (Object.keys(base).some(k => typeof s[k] !== typeof base[k])) return false
    seen.add(s.id)
  }
  return Number.isSafeInteger(d.seq) && d.seq > Math.max(0, ...seen) && d.played.every((x: number) => seen.has(x))
}
