import assert from 'node:assert/strict';
import { signSession } from '../functions/_auth.js';
import { onRequestPost as proposeItem } from '../functions/api/propose-item.js';
import { onRequestPost as proposeProgression } from '../functions/api/propose-progression.js';
import { onRequestPost as apiAddIssue } from '../functions/api/api-add-issue.js';

/* The proposal endpoints are gated: signed-in only, one shared
   3-per-day budget in the feature_requests D1 table (see
   tests/request-gate.test.mjs for the cross-endpoint budget).
   This fake D1 implements just the statements the gate and the
   feature-request log use. */
function makeFakeDb() {
  const rows = [];
  function stmt(sql, args) {
    return {
      async first() {
        if (sql.includes('SELECT COUNT(*)')) {
          const [a, d] = args;
          return { cnt: rows.filter(r => r.account_id === a && r.created_day === d).length };
        }
        return null;
      },
      async run() {
        if (sql.startsWith('CREATE')) return { success: true, meta: { changes: 0 } };
        if (sql.includes('INSERT INTO feature_requests') && sql.includes('SELECT')) {
          const [a, kind, title, day, ts, , , limit] = args;
          const cnt = rows.filter(r => r.account_id === a && r.created_day === day).length;
          if (cnt >= limit) return { success: true, meta: { changes: 0 } };
          rows.push({ id: rows.length + 1, account_id: a, kind, title, body: '', issue_url: '', created_day: day, created_at: ts });
          return { success: true, meta: { changes: 1 } };
        }
        if (sql.includes('INSERT INTO feature_requests')) {
          const [account_id, kind, title, body, issue_url, created_day, created_at] = args;
          rows.push({ id: rows.length + 1, account_id, kind, title, body, issue_url, created_day, created_at });
          return { success: true, meta: { changes: 1 } };
        }
        if (sql.includes('DELETE FROM feature_requests')) {
          const [a, kind, ts] = args;
          let best = -1;
          rows.forEach((r, i) => { if (r.account_id === a && r.kind === kind && r.created_at === ts) best = i; });
          if (best >= 0) rows.splice(best, 1);
          return { success: true, meta: { changes: best >= 0 ? 1 : 0 } };
        }
        if (sql.includes('UPDATE feature_requests')) {
          const [url, a, kind, ts] = args;
          let best = null;
          rows.forEach(r => { if (r.account_id === a && r.kind === kind && r.created_at === ts) best = r; });
          if (best) best.issue_url = url;
          return { success: true, meta: { changes: best ? 1 : 0 } };
        }
        return { success: true, meta: { changes: 0 } };
      }
    };
  }
  return {
    rows,
    prepare(sql) {
      return { bind(...args) { return stmt(sql, args); }, ...stmt(sql, []) };
    }
  };
}
const db = makeFakeDb();
const SECRET_ENV = { SESSION_SECRET: 'test-secret', DB: db };
const env = { GITHUB_TOKEN: 'test-token-not-real', ...SECRET_ENV };
const tokA = await signSession(env, { sub: 'proposal-user-a', exp: Math.floor(Date.now() / 1000) + 3600 });
const tokB = await signSession(env, { sub: 'proposal-user-b', exp: Math.floor(Date.now() / 1000) + 3600 });
function req(path, body, tok = tokA) {
  const headers = { 'content-type': 'application/json', origin: 'https://example.test' };
  if (tok) headers.cookie = `prog_session=${encodeURIComponent(tok)}`;
  return new Request('https://example.test' + path, {
    method: 'POST', headers, body: JSON.stringify(body)
  });
}
async function body(res) { return JSON.parse(await res.text()); }
function encoded(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n';
  return { sha: 'sha-' + Math.random().toString(36).slice(2), content: Buffer.from(text).toString('base64') };
}
const item = {
  catalogId: 'marvel', dimensionId: 'movies-tv', title: 'Example Movie',
  year: 2027, note: 'Announced example.', source: 'Official example'
};
const progression = {
  title: 'Shakespeare', category: 'Topic',
  description: 'Plays, poems, and adaptations.',
  dimensions: ['Plays', 'Poems'], starterItems: ['Hamlet'], why: 'A definable body of work.'
};

// Signed out: every proposal endpoint refuses with 401 before any
// GitHub call (signed-out API adds stay local, no approval issue).
globalThis.fetch = async () => { throw new Error('fetch should not run'); };
for (const call of [
  () => proposeItem({ request: req('/api/propose-item', item, null), env }),
  () => proposeProgression({ request: req('/api/propose-progression', {
    title: 'Shakespeare', category: 'Topic', description: 'Plays.',
    dimensions: ['Plays'], starterItems: [], why: ''
  }, null), env }),
  () => apiAddIssue({ request: req('/api/api-add-issue', {
    source: 'album', targetKind: 'new-list', targetName: 'X',
    items: [{ title: 'Y', year: 2000, type: 'album' }]
  }, null), env })
]) {
  const r = await call();
  assert.equal(r.status, 401, 'signed-out proposal rejected');
  assert.equal((await body(r)).code, 'sign_in_required');
}

// Not configured: signed in, but no GitHub token, no GitHub call.
globalThis.fetch = async () => { throw new Error('fetch should not run'); };
let res = await proposeItem({ request: req('/api/propose-item', item), env: SECRET_ENV });
assert.equal(res.status, 503);
assert.equal((await body(res)).code, 'backend_not_configured');

// Validation and forbidden fields happen before GitHub writes.
res = await proposeItem({ request: req('/api/propose-item', { ...item, title: '' }), env });
assert.equal(res.status, 400);
res = await proposeProgression({ request: req('/api/propose-progression', { ...progression, dimensions: [] }), env });
assert.equal(res.status, 400);
res = await proposeItem({ request: req('/api/propose-item', { ...item, email: 'a@example.com' }), env });
assert.equal(res.status, 400);

// Item addition: read catalog files, create branch, update dimension +
// manifest + data.js on that branch, then open a PR against main.
let calls = [];
const index = { universes: [{ id: 'marvel', manifest: 'data/marvel/universe.json' }] };
const manifest = {
  id: 'marvel', name: 'Marvel', domains: ['saga-progress'],
  dimensions: [{ id: 'movies-tv', name: 'Movies & TV', file: 'movies-tv.json', count: 1 }]
};
const dimension = {
  dimension: 'movies-tv', name: 'Movies & TV', description: 'Films.',
  entries: [{ id: 'iron-man', title: 'Iron Man', year: 2008, type: 'movie', order: 1 }]
};
const bundleText = '// GENERATED by tools/build_bundle.py from data/*.json — do not edit by hand.\n' +
  'window.UNIVERSE_DATA = ' + JSON.stringify({
    domains: [], profiles: [],
    universes: [{ id: 'marvel', name: 'Marvel', domains: ['saga-progress'], dimensions: [
      { id: 'movies-tv', name: 'Movies & TV', description: 'Films.', entries: dimension.entries }
    ] }]
  }) + ';\n';
globalThis.fetch = async (url, options = {}) => {
  const u = String(url);
  calls.push({ url: u, options });
  if (u.includes('/contents/data/index.json')) return Response.json(encoded(index));
  if (u.includes('/contents/data/marvel/universe.json') && !options.method) return Response.json(encoded(manifest));
  if (u.includes('/contents/data/marvel/movies-tv.json') && !options.method) return Response.json(encoded(dimension));
  if (u.includes('/contents/data.js') && !options.method) return Response.json(encoded(bundleText));
  if (u.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: 'main-sha' } });
  if (u.endsWith('/git/refs')) return Response.json({ ref: JSON.parse(options.body).ref }, { status: 201 });
  if (options.method === 'PUT') return Response.json({ content: { html_url: 'https://github.com/jburt137/progression/blob/branch/file' } });
  if (u.endsWith('/pulls')) {
    return Response.json({ number: 42, html_url: 'https://github.com/jburt137/progression/pull/42' }, { status: 201 });
  }
  return new Response('not found', { status: 404 });
};
res = await proposeItem({ request: req('/api/propose-item', item), env });
assert.equal(res.status, 201);
let out = await body(res);
assert.equal(out.kind, 'pull-request');
assert.equal(out.number, 42);
assert.equal(out.url, 'https://github.com/jburt137/progression/pull/42');
assert.match(out.branch, /^progression-proposal\/item-/);
const puts = calls.filter(c => c.options.method === 'PUT');
assert.equal(puts.length, 3);
assert.ok(puts.every(c => JSON.parse(c.options.body).branch === out.branch));
const dimensionPut = puts.find(c => c.url.includes('/contents/data/marvel/movies-tv.json'));
const updatedDimension = JSON.parse(Buffer.from(JSON.parse(dimensionPut.options.body).content, 'base64').toString('utf8'));
assert.equal(updatedDimension.entries.length, 2);
assert.deepEqual(updatedDimension.entries[1], {
  id: 'example-movie', title: 'Example Movie', year: 2027,
  type: 'movie', order: 2, notes: 'Announced example.'
});
const manifestPut = puts.find(c => c.url.includes('/contents/data/marvel/universe.json'));
const updatedManifest = JSON.parse(Buffer.from(JSON.parse(manifestPut.options.body).content, 'base64').toString('utf8'));
assert.equal(updatedManifest.dimensions[0].count, 2);
const bundlePut = puts.find(c => c.url.includes('/contents/data.js'));
assert.match(Buffer.from(JSON.parse(bundlePut.options.body).content, 'base64').toString('utf8'), /example-movie/);
const prCall = calls.find(c => c.url.endsWith('/pulls'));
const pr = JSON.parse(prCall.options.body);
assert.equal(pr.head, out.branch);
assert.equal(pr.base, 'main');
assert.match(pr.title, /Add item: Example Movie/);
assert.match(pr.body, /Moderator checklist/);
assert.match(pr.body, /Official example/);
assert.equal(prCall.options.headers.authorization, 'Bearer test-token-not-real');
assert.equal(calls.some(c => c.url.includes('data/proposals')), false);

// New progression: structured GitHub issue, with label retry fallback.
calls = [];
let issueAttempts = 0;
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  issueAttempts++;
  if (issueAttempts === 1) return Response.json({ message: 'Validation Failed' }, { status: 422 });
  return Response.json({ number: 7, html_url: 'https://github.com/jburt137/progression/issues/7' }, { status: 201 });
};
res = await proposeProgression({ request: req('/api/propose-progression', progression), env });
assert.equal(res.status, 201);
out = await body(res);
assert.equal(out.kind, 'issue');
assert.equal(out.number, 7);
assert.equal(out.url, 'https://github.com/jburt137/progression/issues/7');
assert.equal(calls.length, 2);
assert.deepEqual(JSON.parse(calls[0].options.body).labels, ['progression-proposal', 'needs-review']);
const issue = JSON.parse(calls[1].options.body);
assert.equal('labels' in issue, false);
assert.match(issue.title, /New progression: Shakespeare/);
assert.match(issue.body, /### Dimensions/);
assert.match(issue.body, /Hamlet/);
assert.match(issue.body, /Moderator checklist/);

console.log('proposal PR/issue endpoint tests OK');

// API List Add approval issue: one assigned, labeled issue per batch,
// deduped by a hidden fingerprint marker in the body.
const apiAdd = {
  source: 'album', targetKind: 'new-list', targetName: 'Louis Armstrong',
  query: 'louis armstrong',
  items: [
    { title: 'Hello, Dolly!', year: 1964, type: 'album', artist: 'Louis Armstrong', genre: 'Jazz', apiId: 'apple-1' },
    { title: 'What a Wonderful World', year: 1968, type: 'album', artist: 'Louis Armstrong', genre: 'Jazz', apiId: 'apple-2' }
  ]
};
res = await apiAddIssue({ request: req('/api/api-add-issue', apiAdd, tokB), env: SECRET_ENV });
assert.equal(res.status, 503, 'no token, no issue');
res = await apiAddIssue({ request: req('/api/api-add-issue', { ...apiAdd, items: [] }, tokB), env });
assert.equal(res.status, 400, 'empty batch rejected');
res = await apiAddIssue({ request: req('/api/api-add-issue', { ...apiAdd, source: 'nope' }, tokB), env });
assert.equal(res.status, 400, 'bad source rejected');
res = await apiAddIssue({ request: req('/api/api-add-issue', { ...apiAdd, email: 'a@example.com' }, tokB), env });
assert.equal(res.status, 400, 'personal fields rejected');

calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (String(url).includes('/search/issues')) return Response.json({ items: [] });
  if (String(url).endsWith('/issues')) {
    return Response.json({ number: 99, html_url: 'https://github.com/jburt137/progression/issues/99' }, { status: 201 });
  }
  return new Response('not found', { status: 404 });
};
res = await apiAddIssue({ request: req('/api/api-add-issue', apiAdd, tokB), env });
assert.equal(res.status, 201);
out = await body(res);
assert.equal(out.kind, 'issue');
assert.equal(out.number, 99);
const apiIssue = JSON.parse(calls.find(c => c.url.endsWith('/issues')).options.body);
assert.match(apiIssue.title, /API add approval: Louis Armstrong \(2 items\)/);
assert.deepEqual(apiIssue.labels, ['api-add', 'needs-review']);
assert.deepEqual(apiIssue.assignees, ['jburt137'], 'assigned to maintainer');
assert.match(apiIssue.body, /Hello, Dolly/);
assert.match(apiIssue.body, /What a Wonderful World/);
assert.match(apiIssue.body, /Moderator checklist/);
assert.match(apiIssue.body, /<!-- progression-api-add:[0-9a-f]{32} -->/);
assert.ok(calls[0].url.includes('/search/issues'), 'dedupe search runs first');

// Same batch again: existing issue returned, no second issue created.
calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (String(url).includes('/search/issues')) {
    return Response.json({ items: [{ number: 99, state: 'open', html_url: 'https://github.com/jburt137/progression/issues/99' }] });
  }
  throw new Error('must not create a duplicate issue');
};
res = await apiAddIssue({ request: req('/api/api-add-issue', apiAdd, tokB), env });
assert.equal(res.status, 200);
out = await body(res);
assert.equal(out.duplicate, true);
assert.equal(out.number, 99);
assert.equal(calls.length, 1, 'only the dedupe search ran');

console.log('api-add approval issue tests OK');
