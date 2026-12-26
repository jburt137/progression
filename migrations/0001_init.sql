CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT, name TEXT, picture TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, city TEXT, region TEXT, share_scope TEXT, progress TEXT, meta TEXT, summary TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'private', owner_user_id TEXT, owner_profile_id TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS group_members (group_id TEXT NOT NULL, profile_id TEXT NOT NULL, user_id TEXT, label TEXT, PRIMARY KEY(group_id, profile_id));
CREATE TABLE IF NOT EXISTS join_requests (group_id TEXT NOT NULL, user_id TEXT, profile_id TEXT, name TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(group_id, profile_id));
CREATE INDEX IF NOT EXISTS idx_groups_visibility ON groups(visibility);
CREATE INDEX IF NOT EXISTS idx_members_profile ON group_members(profile_id);
