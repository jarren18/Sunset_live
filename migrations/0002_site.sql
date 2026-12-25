-- The one library everyone using this site shares. Its key is handed to every visitor of the site,
-- so it is stored as-is (the URL is the access control); key_hash in libraries still authorizes sync.
CREATE TABLE site (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  library_id TEXT NOT NULL,
  key        TEXT NOT NULL
);
