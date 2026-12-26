-- Progression SQLite / Cloudflare D1 initial schema
-- Apply to dev:  npx wrangler d1 execute progression-dev  --remote --file=migrations/0001_init.sql
-- Apply to prod: npx wrangler d1 execute progression-prod --remote --file=migrations/0001_init.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  account_id        TEXT PRIMARY KEY,
  profile_id        TEXT,
  display_name      TEXT NOT NULL DEFAULT '',
  city              TEXT NOT NULL DEFAULT '',
  region            TEXT NOT NULL DEFAULT '',
  share_scope       TEXT NOT NULL DEFAULT 'private' CHECK (share_scope IN ('private', 'groups', 'community')),
  progress_json     TEXT NOT NULL DEFAULT '{}',
  meta_json         TEXT NOT NULL DEFAULT '{}',
  prefs_json        TEXT NOT NULL DEFAULT '{}',
  custom_lists_json TEXT NOT NULL DEFAULT '[]',
  reset_at          TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_profile_id ON users(profile_id);

CREATE TABLE IF NOT EXISTS groups (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  visibility  TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
  join_mode   TEXT NOT NULL DEFAULT 'invite' CHECK (join_mode IN ('invite', 'approval')),
  owner_id    TEXT NOT NULL,
  invite_code TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_groups_visibility ON groups(visibility);
CREATE INDEX IF NOT EXISTS idx_groups_owner_id ON groups(owner_id);

CREATE TABLE IF NOT EXISTS group_members (
  group_id   TEXT NOT NULL,
  account_id TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at  TEXT NOT NULL,
  PRIMARY KEY (group_id, account_id),
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_group_members_account_id ON group_members(account_id);

CREATE TABLE IF NOT EXISTS group_requests (
  group_id     TEXT NOT NULL,
  account_id   TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL,
  PRIMARY KEY (group_id, account_id),
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_group_requests_account_id ON group_requests(account_id);
