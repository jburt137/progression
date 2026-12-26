#!/usr/bin/env node
/* Converts existing progression-private-data/users/*.json into idempotent
   SQL INSERT statements for Cloudflare D1 (migrations/0003_groups_v2.sql).
   Usage:
     node tools/migrate_private_data_to_sql.mjs ../progression-private-data > import.sql
     npx wrangler d1 execute progression-dev --remote --file=import.sql
*/
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || '../progression-private-data';
const usersDir = join(dir, 'users');
if (!existsSync(usersDir)) {
  console.error('Users directory not found:', usersDir);
  process.exit(1);
}

function sqlStr(v) {
  if (v == null) return 'NULL';
  return "'" + String(v).replace(/'/g, "''") + "'";
}

const files = readdirSync(usersDir).filter(f => f.endsWith('.json')).sort();
console.log('-- Generated from ' + usersDir + ' (' + files.length + ' user files)');
for (const file of files) {
  const accountId = file.replace(/\.json$/, '');
  const raw = JSON.parse(readFileSync(join(usersDir, file), 'utf8'));
  const profile = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
  const prefs = raw.prefs && typeof raw.prefs === 'object' ? { ...raw.prefs } : {};
  const scope = ['private', 'groups', 'community'].includes(prefs.shareScope)
    ? prefs.shareScope
    : (profile.storeInfo ? 'community' : 'private');
  prefs.shareScope = scope;
  const now = raw.updatedAt || new Date().toISOString();
  console.log(
    `INSERT OR IGNORE INTO accounts (account_id, profile_id, display_name, city, region, share_scope, progress_json, meta_json, prefs_json, custom_lists_json, reset_at, created_at, updated_at) VALUES (` +
    [
      sqlStr(accountId),
      sqlStr(raw.profileId || null),
      sqlStr(String(profile.name || '').slice(0, 40)),
      sqlStr(String(profile.city || '').slice(0, 60)),
      sqlStr(String(profile.region || '').slice(0, 60)),
      sqlStr(scope),
      sqlStr(JSON.stringify(raw.progress || {})),
      sqlStr(JSON.stringify(raw.meta || {})),
      sqlStr(JSON.stringify(prefs)),
      sqlStr(JSON.stringify(Array.isArray(raw.customLists) ? raw.customLists : [])),
      sqlStr(raw.resetAt || null),
      sqlStr(now),
      sqlStr(now)
    ].join(', ') + ');'
  );
}
