-- Deleted backgrounds keep their file for 30 days so they can be restored (songs already keep their content as tombstones).
ALTER TABLE images ADD COLUMN deleted_at INTEGER;
CREATE INDEX songs_trash ON songs (library_id, deleted, updated_at);
