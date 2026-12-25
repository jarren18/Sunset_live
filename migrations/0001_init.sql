-- One library = one shared song list (曲库). Access is by a secret key carried in the saved HTML file.
CREATE TABLE libraries (
  id         TEXT PRIMARY KEY,
  key_hash   TEXT NOT NULL,              -- SHA-256 of the library key; the key itself is never stored
  name       TEXT NOT NULL DEFAULT '',   -- 活动名称
  seq        INTEGER NOT NULL DEFAULT 1, -- next free song number (编号)
  clock      INTEGER NOT NULL DEFAULT 0, -- bumps once per write request; pull cursor
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- One row per song, lyrics included. Deleted songs stay as tombstones so deletes sync.
CREATE TABLE songs (
  library_id TEXT NOT NULL REFERENCES libraries(id),
  uid        TEXT NOT NULL,              -- stable id; the visible number can change, this cannot
  no         INTEGER NOT NULL,           -- 编号 shown in the UI
  name       TEXT NOT NULL,
  cat        INTEGER NOT NULL,
  artist     TEXT NOT NULL DEFAULT '',
  music_key  TEXT NOT NULL DEFAULT '',
  bpm        TEXT NOT NULL DEFAULT '',
  lead       TEXT NOT NULL DEFAULT '',
  note       TEXT NOT NULL DEFAULT '',
  lyrics     TEXT NOT NULL DEFAULT '',
  lines      INTEGER NOT NULL DEFAULT 2,
  enabled    INTEGER NOT NULL DEFAULT 1,
  ask        INTEGER NOT NULL DEFAULT 1,
  draw       INTEGER NOT NULL DEFAULT 1,
  manual     INTEGER NOT NULL DEFAULT 0,
  version    INTEGER NOT NULL,           -- +1 per write; a stale base version is a conflict
  clock      INTEGER NOT NULL,
  deleted    INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, uid)
);
CREATE UNIQUE INDEX songs_no   ON songs (library_id, no) WHERE deleted = 0;
CREATE INDEX        songs_pull ON songs (library_id, clock, uid);

-- Automatic copy of the whole library before any bulk delete (e.g. 导入 JSON).
CREATE TABLE snapshots (
  library_id TEXT NOT NULL,
  clock      INTEGER NOT NULL,
  data       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX snapshots_lib ON snapshots (library_id, clock);
