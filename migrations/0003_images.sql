-- Background images users add in 画面. Shared by everyone in the library, like songs.
-- The files themselves are in R2 (key "<library id>/<image id>"); this table holds the list.
ALTER TABLE libraries ADD COLUMN img_rev INTEGER NOT NULL DEFAULT 0; -- +1 whenever the image list changes

CREATE TABLE images (
  library_id TEXT NOT NULL,
  id         TEXT NOT NULL,              -- SHA-256 of the file, so the same picture is stored once
  name       TEXT NOT NULL,
  mime       TEXT NOT NULL,              -- image/webp, image/jpeg or image/png
  bytes      INTEGER NOT NULL,
  w          INTEGER NOT NULL,
  h          INTEGER NOT NULL,
  dark       INTEGER NOT NULL DEFAULT 0, -- dark picture: lyrics get a lighter shade
  deleted    INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,                    -- deleted pictures can be restored for 30 days
  purged     INTEGER NOT NULL DEFAULT 0, -- 1 once the file is removed from R2 for good
  created_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, id)
);

-- Recently deleted songs (tombstones keep their content).
CREATE INDEX songs_trash ON songs (library_id, deleted, updated_at);
