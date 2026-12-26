-- Additive migration on top of 0001_init.sql and 0002_user_data.sql.
-- Safe to run on an existing progression-dev D1 database without dropping tables.
-- Apply to dev:
--   npx wrangler d1 execute progression-dev --remote --file=migrations/0003_groups_v2.sql

PRAGMA foreign_keys = ON;

-- 1. Extend existing groups table with join_mode, invite_code, and updated_at.
ALTER TABLE groups ADD COLUMN join_mode TEXT NOT NULL DEFAULT 'invite';
ALTER TABLE groups ADD COLUMN invite_code TEXT NOT NULL DEFAULT '';
ALTER TABLE groups ADD COLUMN updated_at TEXT;

UPDATE groups
SET invite_code = lower(hex(randomblob(12)))
WHERE invite_code IS NULL OR invite_code = '';

UPDATE groups
SET updated_at = COALESCE(created_at, CURRENT_TIMESTAMP)
WHERE updated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_groups_owner_user ON groups(owner_user_id);

-- 2. Normalized per-account table for private sync + live group member joins.
CREATE TABLE IF NOT EXISTS accounts (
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
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_accounts_profile_id ON accounts(profile_id);

-- Backfill any existing rows from legacy user_data table (0002_user_data.sql).
INSERT OR IGNORE INTO accounts (
  account_id, profile_id, display_name, city, region, share_scope,
  progress_json, meta_json, prefs_json, custom_lists_json, reset_at, created_at, updated_at
)
SELECT
  user_id,
  NULLIF(json_extract(data, '$.profileId'), ''),
  COALESCE(json_extract(data, '$.profile.name'), ''),
  COALESCE(json_extract(data, '$.profile.city'), ''),
  COALESCE(json_extract(data, '$.profile.region'), ''),
  CASE
    WHEN json_extract(data, '$.prefs.shareScope') IN ('private', 'groups', 'community')
      THEN json_extract(data, '$.prefs.shareScope')
    WHEN json_extract(data, '$.profile.storeInfo') = 1
      THEN 'community'
    ELSE 'private'
  END,
  COALESCE(json_extract(data, '$.progress'), '{}'),
  COALESCE(json_extract(data, '$.meta'), '{}'),
  COALESCE(json_extract(data, '$.prefs'), '{}'),
  COALESCE(json_extract(data, '$.customLists'), '[]'),
  json_extract(data, '$.resetAt'),
  COALESCE(updated_at, CURRENT_TIMESTAMP),
  COALESCE(updated_at, CURRENT_TIMESTAMP)
FROM user_data
WHERE json_valid(data);

-- 3. Account-keyed group memberships & join requests (fixes profile_id split-identity bug).
CREATE TABLE IF NOT EXISTS group_memberships (
  group_id   TEXT NOT NULL,
  account_id TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, account_id),
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_group_memberships_account ON group_memberships(account_id);

CREATE TABLE IF NOT EXISTS group_join_requests (
  group_id     TEXT NOT NULL,
  account_id   TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, account_id),
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_group_join_requests_account ON group_join_requests(account_id);

-- Backfill owners, existing members, and non-member pending requests from 0001_init.sql tables.
INSERT OR IGNORE INTO group_memberships (group_id, account_id, role, joined_at)
SELECT id, owner_user_id, 'owner', COALESCE(created_at, CURRENT_TIMESTAMP)
FROM groups
WHERE owner_user_id IS NOT NULL AND owner_user_id != '';

INSERT OR IGNORE INTO group_memberships (group_id, account_id, role, joined_at)
SELECT group_id, user_id, 'member', CURRENT_TIMESTAMP
FROM group_members
WHERE user_id IS NOT NULL AND user_id != '';

INSERT OR IGNORE INTO group_join_requests (group_id, account_id, display_name, created_at)
SELECT r.group_id, r.user_id, COALESCE(r.name, ''), COALESCE(r.created_at, CURRENT_TIMESTAMP)
FROM join_requests r
WHERE r.user_id IS NOT NULL AND r.user_id != ''
  AND NOT EXISTS (
    SELECT 1 FROM group_memberships gm
    WHERE gm.group_id = r.group_id AND gm.account_id = r.user_id
  );
