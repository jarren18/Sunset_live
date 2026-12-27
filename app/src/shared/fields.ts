// The song fields that are shared between devices. The server keeps its own copy of this list (worker/index.js).
export const SONG_FIELDS = ['name', 'cat', 'artist', 'key', 'bpm', 'lead', 'note', 'lyrics', 'lines', 'on', 'ask', 'draw', 'manual'] as const

export type SongField = (typeof SONG_FIELDS)[number]

export interface Song {
  id: number // 编号 shown in the UI (the server calls it `no`)
  uid: string // permanent id; the number can change, this cannot
  name: string
  cat: number
  artist: string
  key: string
  bpm: string
  lead: string
  note: string
  lyrics: string
  lines: number
  on: boolean
  ask: boolean
  draw: boolean
  manual: boolean
}

// Defaults for a new song (everything except id, uid, name and cat).
export const BASE_SONG = { artist: '', key: '', bpm: '', lead: '', note: '', lyrics: '', lines: 2, on: true, ask: true, draw: true, manual: false }

// Song categories (分类); a song's `cat` is the position in this list.
export const CATS = ['轻松一下', '一起嗨', '有点心动', '有点 Emo', '给我力量', '青春与回忆']
