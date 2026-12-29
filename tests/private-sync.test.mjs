// Display-name persistence in /api/private: a blank name/city/region pushed
// by a stale or freshly-reset client must not erase the stored value; only
// an explicit profile save (allowBlankProfile) or reset (allowEmpty) clears.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const src = fs.readFileSync(new URL('../functions/api/private.js', import.meta.url), 'utf8');
assert.match(src, /const allowBlank = body\.allowEmpty \|\| body\.allowBlankProfile \? 1 : 0;/);
assert.match(src, /display_name = CASE WHEN \? = 1 OR excluded\.display_name <> '' THEN excluded\.display_name ELSE accounts\.display_name END/);

// Run the exact upsert SQL shipped in private.js against in-memory SQLite.
const m = src.match(/INSERT INTO accounts[\s\S]*?updated_at = excluded\.updated_at`/);
assert.ok(m, 'accounts upsert SQL present');
const sql = m[0].slice(0, -1);
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE accounts (
  account_id TEXT PRIMARY KEY, profile_id TEXT, display_name TEXT, city TEXT,
  region TEXT, share_scope TEXT, progress_json TEXT, meta_json TEXT,
  prefs_json TEXT, custom_lists_json TEXT, reset_at TEXT,
  created_at TEXT, updated_at TEXT)`);
const upsert = db.prepare(sql);
function push(name, city, region, allowBlank) {
  upsert.run('acct-1', 'prof-1', name, city, region, 'groups', '{"a":1}', '{}', '{}', '[]',
    null, '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z', allowBlank, allowBlank, allowBlank);
}
const row = () => db.prepare('SELECT display_name, city, region FROM accounts WHERE account_id=?').get('acct-1');

push('Fiznurbs42', 'Kent', 'WA, USA', 0);
assert.deepEqual({ ...row() }, { display_name: 'Fiznurbs42', city: 'Kent', region: 'WA, USA' });
// Accidental blank push (fresh client / account-switch reset): name survives.
push('', '', '', 0);
assert.deepEqual({ ...row() }, { display_name: 'Fiznurbs42', city: 'Kent', region: 'WA, USA' },
  'blank push must not erase stored display name');
// Non-empty push updates normally.
push('Fiznurbs42', 'Kent', 'WA', 0);
assert.equal(row().region, 'WA');
// Explicit clear (Save Profile Updates / reset) does clear.
push('', '', '', 1);
assert.deepEqual({ ...row() }, { display_name: '', city: '', region: '' });
console.log('private sync display-name guard tests OK');
