import { describe, expect, test } from 'vitest'
import legacy from './fixtures/legacy.json'
import { songHash } from '../../app/src/shared/songHash'
import { splitPages } from '../../app/src/shared/lyrics'
import { renderSlide, type View } from '../../app/src/shared/slide'
import { esc, num } from '../../app/src/shared/format'
import { SONG_FIELDS, BASE_SONG } from '../../app/src/shared/fields'

// fixtures/legacy.json holds what the code produced before it moved into these modules (Sunset-Live-v4.html).

describe('songHash', () => {
  test('gives exactly the same hashes as before (every device has these stored)', () => {
    expect(legacy.songs.map(s => songHash(s))).toEqual(legacy.hashes)
  })
  test('changes when any shared field changes, and only then', () => {
    const s = { ...BASE_SONG, name: '稻香', cat: 0 }
    const h = songHash(s)
    for (const k of SONG_FIELDS) {
      const v = (s as any)[k]
      const other = typeof v === 'boolean' ? !v : typeof v === 'number' ? (k === 'lines' ? 3 : v + 1) : v + 'x'
      expect(songHash({ ...s, [k]: other }), k).not.toBe(h)
    }
    expect(songHash({ ...s, id: 99, uid: 'whatever' })).toBe(h)
  })
})

describe('splitPages', () => {
  test('matches the previous page splitting', () => {
    expect(legacy.songs.filter(s => s.lyrics !== undefined).map(s => splitPages(s as any))).toEqual(legacy.pages)
  })
  test('blank lines split, [Section] lines label and are hidden, manual mode ignores the line count', () => {
    const lyrics = '[Verse]\n一\n二\n三\n\n四\n[Chorus]\n五'
    expect(splitPages({ lyrics, lines: 2, manual: false }).map(p => [p.label, p.part, p.text])).toEqual([
      ['Verse', 1, '一\n二'], ['Verse', 1, '三'], ['Verse', 1, '四'], ['Chorus', 2, '五'],
    ])
    expect(splitPages({ lyrics, lines: 2, manual: true }).map(p => p.text)).toEqual(['一\n二\n三', '四', '五'])
    expect(splitPages({ lyrics: '', lines: 2, manual: false })).toEqual([])
  })
})

describe('renderSlide', () => {
  test('produces the same LED markup as before for every slide type', () => {
    for (const { options, html } of legacy.slides) expect(legacy.views.map(v => renderSlide(v as View, options))).toEqual(html)
  })
  test('the home screen shows the title and the event name, 夕阳清唱 by default', () => {
    const home = (title?: string) => renderSlide({ type: 'home' }, { title, eventName: '营会', size: 10, dark: false })
    expect(home()).toContain('<h1 class="fit">夕阳清唱</h1><div class="meta fit">营会</div>')
    expect(home('')).toBe(home())
    expect(home('星空 <b>')).toContain('<h1 class="fit">星空 &lt;b&gt;</h1>')
  })
  test('escapes song names and event names', () => {
    const html = renderSlide({ type: 'title', s: { name: '<img src=x onerror=alert(1)>' } }, { eventName: '', size: 10, dark: false })
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img')
  })
})

test('esc and num', () => {
  expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
  expect(esc(null)).toBe('')
  expect([num(1), num(12), num(123)]).toEqual(['01', '12', '123'])
})

describe('transition rules', () => {
  test('saved settings are checked and clamped; missing or broken ones fall back to the Acoustic preset', async () => {
    const { rules, presets, roles } = await import('../../app/src/shared/frame')
    expect(rules(undefined)).toEqual(presets.Acoustic.map(x => [...x, 0]))
    const r = rules([[2, 5000, 1], [9, 100, 0], [3, -5, 7], 'x'])
    expect(r).toHaveLength(roles.length)
    expect(r[0]).toEqual([2, 2000, 1]) // longest is 2 s
    expect(r[1]).toEqual([...presets.Acoustic[1], 0]) // no effect 9
    expect(r[2]).toEqual([3, 0, 0]) // no negative time, unknown direction → 0
    expect(r[3]).toEqual([...presets.Acoustic[3], 0])
  })
})
