-- Additive migration on top of 0001-0004.
-- Creates help_tickets (if not already auto-created) and adds salted ip_hash
-- for privacy-safe rate limiting plus app_version and share_scope metadata.
-- Apply to dev:
--   npx wrangler d1 execute progression-dev --remote --file=migrations/0005_help_tickets.sql

CREATE TABLE IF NOT EXISTS help_tickets (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id   TEXT,
  display_name TEXT,
  email        TEXT,
  message      TEXT,
  created_at   TEXT
);

ALTER TABLE help_tickets ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE help_tickets ADD COLUMN app_version TEXT NOT NULL DEFAULT '';
ALTER TABLE help_tickets ADD COLUMN share_scope TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_help_tickets_rate ON help_tickets(ip_hash, created_at);
