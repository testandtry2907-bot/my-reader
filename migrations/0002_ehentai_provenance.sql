-- Record source attribution and intended private-library visibility.
-- Attribution/private access are provenance controls, not a grant of copyright permission.
ALTER TABLE eh_galleries ADD COLUMN source_attribution TEXT NOT NULL DEFAULT 'E-Hentai';
ALTER TABLE eh_galleries ADD COLUMN access_scope TEXT NOT NULL DEFAULT 'private'
  CHECK (access_scope IN ('private','shared'));
