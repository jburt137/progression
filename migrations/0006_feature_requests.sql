-- Additive migration on top of 0001-0005.
-- Stores per-user feature / flavor / recipe requests for 3/day throttling.
-- Apply to dev:
--   npx wrangler d1 execute progression-dev --remote --file=migrations/0006_feature_requests.sql

CREATE TABLE IF NOT EXISTS feature_requests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id  TEXT NOT NULL,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  issue_url   TEXT NOT NULL DEFAULT '',
  created_day TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feature_requests_user_day
  ON feature_requests(account_id, created_day);
