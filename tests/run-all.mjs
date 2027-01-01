// Progression development test suite — run everything with one command:
//   npm test            (or: node tests/run-all.mjs)
//   npm run test:quick  (node tests only, skips python validate/bundle check)
//
// Covers: every tests/*.test.mjs, index.html inline-script syntax,
// data validation (tools/validate.py), and data.js bundle freshness.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const quick = process.argv.includes('--quick');
const results = [];

function run(name, cmd, args) {
  const started = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
  const ok = r.status === 0;
  results.push({ name, ok, ms: Date.now() - started });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${Date.now() - started}ms)`);
  if (!ok) {
    if (r.stdout) console.log(r.stdout.trim());
    if (r.stderr) console.error(r.stderr.trim());
  }
  return ok;
}

// 1. All node test files, alphabetical.
const tests = readdirSync(join(root, 'tests'))
  .filter(f => f.endsWith('.test.mjs')).sort();
for (const t of tests) run(t, process.execPath, [join('tests', t)]);

// 2. Inline script syntax in index.html + extracted src/ scripts.
const html = readFileSync(join(root, 'index.html'), 'utf8');
for (const m of html.matchAll(/<script src="(src\/[^"]+)"><\/script>/g)) {
  run(`${m[1]} syntax`, process.execPath, ['--check', m[1]]);
}
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const tmp = join(mkdtempSync(join(tmpdir(), 'progression-')), 'inline.js');
writeFileSync(tmp, scripts.join('\n;\n'));
run('index.html inline script syntax', process.execPath, ['--check', tmp]);

if (!quick) {
  // 3. Data validation.
  run('tools/validate.py', 'python3', [join('tools', 'validate.py')]);
  // 4. Bundle freshness: rebuild data.js in memory of the tool and diff via git.
  run('tools/build_bundle.py', 'python3', [join('tools', 'build_bundle.py')]);
  run('data.js bundle is fresh', 'git', ['diff', '--exit-code', '--', 'data.js']);
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed` +
  (failed.length ? ` — FAILED: ${failed.map(f => f.name).join(', ')}` : ''));
process.exit(failed.length ? 1 : 0);
