-- Additive migration on top of 0001_init.sql, 0002_user_data.sql, and 0003_groups_v2.sql.
-- Adds privacy-safe sign-in & session metadata (timestamps, dates, session length,
-- coarse device/browser, and Cloudflare rough location: city/region/country/timezone).
-- Never stores raw IP addresses (only a keyed HMAC-SHA256 hash using the IP_HASH_SALT secret)
-- or raw User-Agent strings; never exposed in any API response.
-- Apply to dev:
--   npx wrangler d1 execute progression-dev --remote --file=migrations/0004_auth_metadata.sql

PRAGMA foreign_keys = ON;

-- 1. Account-level sign-in summary columns on accounts.
ALTER TABLE accounts ADD COLUMN provider TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN first_sign_in_at TEXT;
ALTER TABLE accounts ADD COLUMN first_sign_in_date TEXT;
ALTER TABLE accounts ADD COLUMN last_sign_in_at TEXT;
ALTER TABLE accounts ADD COLUMN last_sign_in_date TEXT;
ALTER TABLE accounts ADD COLUMN last_seen_at TEXT;
ALTER TABLE accounts ADD COLUMN sign_in_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN total_session_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN last_session_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN last_device_type TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE accounts ADD COLUMN last_client TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN last_ip_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN last_city TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN last_region TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN last_country TEXT NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN last_timezone TEXT NOT NULL DEFAULT '';

-- 2. Per-session history table for tracking sign-in timestamps, session length, and rough location.
CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id       TEXT PRIMARY KEY,
  account_id       TEXT NOT NULL,
  provider         TEXT NOT NULL DEFAULT '',
  started_at       TEXT NOT NULL,
  started_date     TEXT NOT NULL,
  last_seen_at     TEXT NOT NULL,
  ended_at         TEXT,
  end_reason       TEXT NOT NULL DEFAULT 'active',
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  device_type      TEXT NOT NULL DEFAULT 'unknown',
  client_hint      TEXT NOT NULL DEFAULT '',
  ip_hash          TEXT NOT NULL DEFAULT '',
  city             TEXT NOT NULL DEFAULT '',
  region           TEXT NOT NULL DEFAULT '',
  country          TEXT NOT NULL DEFAULT '',
  timezone         TEXT NOT NULL DEFAULT '',
  app_version      TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_account ON auth_sessions(account_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_started_date ON auth_sessions(started_date);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_ip_hash ON auth_sessions(ip_hash);
