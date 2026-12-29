import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Regression test: a stored profile on main whose summary/progress still
// reference a catalog that was later renamed/split/removed (Osaru's profile
// after the catalog splits) must not fail Validate data for the whole repo,
// and must not need deleting. Demo profiles are curated content and stay
// strict; schema/number checks still apply to stored profiles.
const root = new URL('..', import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), 'progression-validate-'));
const pid = '00000000-0000-4000-8000-000000000002';
const profilePath = join(work, 'data', 'profiles', `${pid}.json`);

function writeProfile(overrides = {}) {
  writeFileSync(profilePath, JSON.stringify({
    schemaVersion: 1,
    consent: true,
    profileId: pid,
    profile: { name: 'Stored Legacy', city: 'Kent', region: 'WA, USA' },
    progress: ['legacy-combined-catalog/movies-tv/some-entry'],
    summary: [{ universe: 'legacy-combined-catalog', done: 1, total: 10, pct: 10 }],
    submittedAt: '2026-12-25T00:00:00.000Z',
    updatedAt: '2026-12-25T00:00:00.000Z',
    ...overrides,
  }) + '\n');
}
function validate() {
  return spawnSync('python3', ['tools/validate.py'], { cwd: work, encoding: 'utf8' });
}

try {
  cpSync(join(root, 'data'), join(work, 'data'), { recursive: true });
  cpSync(join(root, 'tools'), join(work, 'tools'), { recursive: true });

  // Stored profile with legacy/unknown catalog references: valid.
  writeProfile();
  let r = validate();
  assert.equal(r.status, 0, `stored legacy profile should validate:\n${r.stdout}${r.stderr}`);

  // Same references in a demo profile: still invalid (curated content).
  writeProfile({ demo: true });
  r = validate();
  assert.equal(r.status, 1, 'demo profile with unknown catalog should fail');
  assert.match(r.stdout, /summary universe must be a known catalog/);
  assert.match(r.stdout, /unknown progress key/);

  // Stored profile tolerance is not a blanket pass: bad numbers still fail.
  writeProfile({ summary: [{ universe: 'legacy-combined-catalog', done: 11, total: 10, pct: 110 }] });
  r = validate();
  assert.equal(r.status, 1, 'stored profile with invalid summary numbers should fail');
  assert.match(r.stdout, /invalid summary numbers/);

  // Malformed universe (not catalog-id text) still fails for stored profiles.
  writeProfile({ summary: [{ universe: null, done: 0, total: 0, pct: 0 }] });
  r = validate();
  assert.equal(r.status, 1, 'stored profile with malformed universe should fail');
  assert.match(r.stdout, /summary universe must be a catalog id/);

  console.log('validate profile tests OK');
} finally {
  rmSync(work, { recursive: true, force: true });
}
