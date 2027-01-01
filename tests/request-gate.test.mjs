// Tests for the shared request gate (functions/api/_request-gate.js):
// - One 3-per-day budget per signed-in user across ALL request areas:
//   /api/feature-request, /api/propose-item, /api/propose-progression,
//   /api/api-add-issue, all counted in the feature_requests D1 table.
// - Signed-out submits get 401 and file nothing (signed-out API adds
//   stay local in the client; no approval issue is filed).
// - Missing D1 binding fails closed (503), nothing is filed.
// - A filing that fails upstream, or an API-add duplicate, releases
//   its slot and does not burn the budget.
import assert from 'node:assert/strict';
import { signSession } from '../functions/_auth.js';
import { onRequestGet as featureGet, onRequestPost as featurePost } from '../functions/api/feature-request.js';
import { onRequestPost as proposeItem } from '../functions/api/propose-item.js';
import { onRequestPost as proposeProgression } from '../functions/api/propose-progression.js';
import { onRequestPost as apiAddIssue } from '../functions/api/api-add-issue.js';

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
const baseEnv = { SESSION_SECRET: 'test-secret', GITHUB_TOKEN: 'ghp-test', DB: db };
const exp = Math.floor(Date.now() / 1000) + 3600;
const tokA = await signSession(baseEnv, { sub: 'gate-user-a', exp });
const tokB = await signSession(baseEnv, { sub: 'gate-user-b', exp });
const tokD = await signSession(baseEnv, { sub: 'gate-user-d', exp });

function post(path, payload, tok) {
  const headers = { 'content-type': 'application/json', origin: 'https://example.test' };
  if (tok) headers.cookie = `prog_session=${encodeURIComponent(tok)}`;
  return new Request('https://example.test' + path, {
    method: 'POST', headers, body: JSON.stringify(payload)
  });
}

let fetchCalls = [];
let fetchMode = 'ok';
const origFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  const u = String(url);
  fetchCalls.push(u);
  if (fetchMode === 'fail') return new Response('upstream down', { status: 500 });
  if (u.includes('/search/issues')) return Response.json({ items: [] });
  if (u.endsWith('/issues')) {
    return Response.json({ number: 55, html_url: 'https://github.com/jburt137/progression/issues/55' }, { status: 201 });
  }
  return new Response('not found', { status: 404 });
};

try {
  const progression = {
    title: 'Shakespeare', category: 'Topic',
    description: 'Plays, poems, and adaptations.',
    dimensions: ['Plays', 'Poems'], starterItems: ['Hamlet'], why: 'A definable body of work.'
  };
  const apiAdd = {
    source: 'album', targetKind: 'new-list', targetName: 'Louis Armstrong',
    query: 'louis armstrong',
    items: [{ title: 'Hello, Dolly!', year: 1964, type: 'album', artist: 'Louis Armstrong', genre: 'Jazz', apiId: 'apple-1' }]
  };
  const item = {
    catalogId: 'marvel', dimensionId: 'movies-tv', title: 'Example Movie',
    year: 2027, note: 'Announced example.', source: 'Official example'
  };

  // 1. Signed-out: 401 everywhere, nothing filed, no upstream call.
  fetchCalls = [];
  for (const [fn, path, payload] of [
    [proposeItem, '/api/propose-item', item],
    [proposeProgression, '/api/propose-progression', progression],
    [apiAddIssue, '/api/api-add-issue', apiAdd]
  ]) {
    const r = await fn({ request: post(path, payload, null), env: baseEnv });
    assert.equal(r.status, 401, path + ' signed-out is 401');
    assert.equal((await r.json()).code, 'sign_in_required');
  }
  assert.equal(fetchCalls.length, 0, 'signed-out submits file nothing upstream');
  assert.equal(db.rows.length, 0, 'signed-out submits log nothing');

  // 2. Shared budget: feature + progression + api-add = 3 for user A,
  //    then every area is throttled, including a 4th feature request.
  let r = await featurePost({
    request: post('/api/feature-request', { kind: 'flavor', title: 'Mango Chili', details: 'Spicy mango fizz' }, tokA),
    env: baseEnv
  });
  assert.equal(r.status, 201, 'feature request 1 of 3');
  r = await proposeProgression({ request: post('/api/propose-progression', progression, tokA), env: baseEnv });
  assert.equal(r.status, 201, 'progression proposal 2 of 3');
  r = await apiAddIssue({ request: post('/api/api-add-issue', apiAdd, tokA), env: baseEnv });
  assert.equal(r.status, 201, 'api-add 3 of 3');
  assert.equal(db.rows.length, 3, 'all three areas logged in the shared table');
  assert.deepEqual(db.rows.map(x => x.kind).sort(), ['api-add', 'flavor', 'propose-progression']);

  const callsBefore = fetchCalls.length;
  r = await proposeItem({ request: post('/api/propose-item', item, tokA), env: baseEnv });
  assert.equal(r.status, 429, 'item proposal over the shared budget is 429');
  assert.equal((await r.json()).code, 'request_limit');
  r = await featurePost({
    request: post('/api/feature-request', { kind: 'feature', title: 'Fourth', details: 'Over budget' }, tokA),
    env: baseEnv
  });
  assert.equal(r.status, 429, 'feature request over the shared budget is 429');
  assert.equal(fetchCalls.length, callsBefore, 'throttled submits file nothing upstream');

  // 3. A different user still has a full budget.
  r = await proposeProgression({ request: post('/api/propose-progression', progression, tokB), env: baseEnv });
  assert.equal(r.status, 201, 'other user has their own budget');

  // 4. Fail closed without D1: 503 and nothing filed.
  const noDbEnv = { SESSION_SECRET: 'test-secret', GITHUB_TOKEN: 'ghp-test' };
  const callsNoDb = fetchCalls.length;
  r = await proposeItem({ request: post('/api/propose-item', item, tokB), env: noDbEnv });
  assert.equal(r.status, 503, 'missing D1 fails closed');
  assert.equal((await r.json()).code, 'request_gate_not_configured');
  r = await featurePost({
    request: post('/api/feature-request', { kind: 'feature', title: 'No DB', details: 'Fail closed' }, tokB),
    env: noDbEnv
  });
  assert.equal(r.status, 503, 'feature request also fails closed without D1');
  assert.equal(fetchCalls.length, callsNoDb, 'fail-closed submits file nothing');

  // 5. A failed filing releases its slot: user D's quota is untouched.
  fetchMode = 'fail';
  r = await proposeProgression({ request: post('/api/propose-progression', progression, tokD), env: baseEnv });
  assert.equal(r.status, 502, 'upstream failure surfaces');
  fetchMode = 'ok';
  const g = await featureGet({ request: new Request('https://example.test/api/feature-request', {
    headers: { cookie: `prog_session=${encodeURIComponent(tokD)}` }
  }), env: baseEnv });
  const gBody = await g.json();
  assert.equal(gBody.remaining, 3, 'failed filing did not burn budget');

  console.log('request-gate tests OK');
} finally {
  globalThis.fetch = origFetch;
}
