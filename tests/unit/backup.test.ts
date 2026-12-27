import { it, expect } from 'vitest'
import { validBackup } from '../../app/src/shared/backup'
import { BASE_SONG } from '../../app/src/shared/fields'

const good = () => ({ version: 1, seq: 3, played: [2], theme: 1, ratio: 2, size: 10, name: '营会', songs: [1, 2].map(id => ({ ...BASE_SONG, id, name: '歌' + id, cat: 0 })) as any[] })
it('accepts a complete backup', () => expect(validBackup(good(), 10)).toBe(true))
it.each<[string, (d: any) => void]>([
  ['another version', d => { d.version = 2 }], ['no songs list', d => { delete d.songs }], ['a background that does not exist', d => { d.theme = 10 }],
  ['a title that is not text', d => { d.title = 5 }], ['a size out of range', d => { d.size = 30 }], ['two songs with one number', d => { d.songs[1].id = 1 }], ['a song without a name', d => { d.songs[0].name = ' ' }],
  ['a song missing its lyrics', d => { delete d.songs[0].lyrics }], ['an unknown category', d => { d.songs[0].cat = 6 }], ['a next number already used', d => { d.seq = 2 }],
  ['a played song that is not there', d => { d.played = [9] }], ['an empty song', d => { d.songs[0] = null }],
])('refuses %s', (_, change) => { const d = good(); change(d); expect(validBackup(d, 10)).toBe(false) })
it('refuses something that is not a library', () => { for (const x of [null, 5, [], {}]) expect(validBackup(x, 10)).toBe(false) })
