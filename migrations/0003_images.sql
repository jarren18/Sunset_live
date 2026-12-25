-- Background images users add in 画面. Shared by everyone in the library, like songs.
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
  data       TEXT,                       -- base64 (≤ 1.4 MB file, under D1's 2 MB value limit); NULL once deleted
  deleted    INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (library_id, id)
);
