-- E-Hentai-only catalogue and authorized page-storage schema.
-- IMHentai tables and workflows are intentionally not modified.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS eh_galleries (
  gid TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  title TEXT NOT NULL,
  title_jpn TEXT,
  artist TEXT,
  uploader TEXT,
  category TEXT,
  posted_at INTEGER,
  page_count INTEGER,
  file_size_bytes INTEGER,
  rating REAL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_url TEXT NOT NULL,
  metadata_hash TEXT,
  content_version TEXT,
  permission_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (permission_status IN ('unverified','authorized','public_domain','licensed','denied')),
  permission_reference TEXT,
  sync_status TEXT NOT NULL DEFAULT 'metadata_only'
    CHECK (sync_status IN ('metadata_only','queued','downloading','complete','paused','failed')),
  first_seen_at INTEGER NOT NULL,
  last_checked_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_eh_galleries_posted
  ON eh_galleries(posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_eh_galleries_artist
  ON eh_galleries(artist);
CREATE INDEX IF NOT EXISTS idx_eh_galleries_permission
  ON eh_galleries(permission_status, sync_status);

CREATE TABLE IF NOT EXISTS eh_gallery_pages (
  gid TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  object_key TEXT,
  source_url TEXT,
  sha256 TEXT,
  byte_size INTEGER,
  mime_type TEXT,
  content_version TEXT,
  stored_at INTEGER,
  PRIMARY KEY (gid, page_number),
  FOREIGN KEY (gid) REFERENCES eh_galleries(gid) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS eh_sync_runs (
  run_id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL CHECK (status IN ('running','completed','partial','paused','failed')),
  cursor TEXT,
  discovered_count INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  page_files_stored INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT
);

CREATE TABLE IF NOT EXISTS eh_permission_records (
  permission_id TEXT PRIMARY KEY,
  gid TEXT NOT NULL,
  permission_type TEXT NOT NULL,
  rights_holder TEXT,
  scope_description TEXT NOT NULL,
  evidence_reference TEXT NOT NULL,
  verified_at INTEGER NOT NULL,
  expires_at INTEGER,
  FOREIGN KEY (gid) REFERENCES eh_galleries(gid) ON DELETE CASCADE
);
