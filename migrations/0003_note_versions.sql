CREATE TABLE IF NOT EXISTS note_versions (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  filename TEXT NOT NULL,
  extension TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_note_versions_note_created
  ON note_versions (note_id, created_at DESC);
