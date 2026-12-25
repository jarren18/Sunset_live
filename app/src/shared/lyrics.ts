export interface Page {
  text: string
  label: string // section name from [Verse] / 【副歌】, '' before the first one
  part: number // section count so far (1-9 jump keys)
}

// Splits lyrics into LED pages: a blank line always starts a new page; [Section] / 【段落】 lines start a new section
// and are not shown; otherwise a page holds `lines` lines unless `manual` (split only on blank lines).
export function splitPages(s: { lyrics: string; lines: number; manual: boolean }): Page[] {
  const out: Page[] = []
  let buf: string[] = [], label = '', part = 0
  const flush = () => {
    if (buf.length) out.push({ text: buf.join('\n'), label, part })
    buf = []
  }
  for (let line of s.lyrics.split(/\r?\n/)) {
    line = line.trim()
    const hit = line.match(/^(?:\[(.+?)\]|【(.+?)】)$/)
    if (hit) {
      flush()
      label = hit[1] || hit[2]
      part++
    } else if (!line) flush()
    else {
      buf.push(line)
      if (!s.manual && buf.length >= s.lines) flush()
    }
  }
  flush()
  return out
}
