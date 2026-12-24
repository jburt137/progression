import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Regression test: a backend profile commit (data/profiles/<id>.json on
// main) must not make data.js stale. Only demo profiles are bundled;
// stored profiles are served live by /api/profiles. Before this, CI's
// bundle-freshness check failed on every consented profile sync.
const root = new URL('..', import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), 'progression-bundle-'));
try {
  cpSync(join(root, 'data'), join(work, 'data'), { recursive: true });
  cpSync(join(root, 'tools'), join(work, 'tools'), { recursive: true });
  cpSync(join(root, 'data.js'), join(work, 'data.js'));
  const before = readFileSync(join(work, 'data.js'), 'utf8');

  writeFileSync(
    join(work, 'data', 'profiles', '00000000-0000-4000-8000-000000000001.json'),
    JSON.stringify({
      consent: true,
      profileId: '00000000-0000-4000-8000-000000000001',
      profile: { name: 'Stored Test Person', city: 'Kent', region: 'WA', country: 'USA' },
      progress: ['marvel/movies-tv/iron-man'],
      summary: { done: 1, total: 768, pct: 0.1 },
    }) + '\n',
  );

  const out = execFileSync('python3', ['tools/build_bundle.py'], { cwd: work, encoding: 'utf8' });
  const after = readFileSync(join(work, 'data.js'), 'utf8');
  assert.equal(after, before, 'adding a stored profile must not change data.js');
  assert.ok(!after.includes('Stored Test Person'), 'stored profiles stay out of the bundle');
  assert.ok(after.includes('Demo Bookwyrm'), 'demo profiles remain the bundled fallback');
  assert.match(out, /demo profiles bundled/);
  console.log('bundle profile tests OK');
} finally {
  rmSync(work, { recursive: true, force: true });
}
