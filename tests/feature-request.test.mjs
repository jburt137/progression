// Tests for POST & GET /api/feature-request:
// - Requires Progression Google/Facebook sign-in (no GitHub/GitLab login needed)
// - Enforces 3 requests/day per signed-in user in D1
// - Creates GitLab issue when GITLAB_TOKEN + GITLAB_PROJECT_ID are set, else GitHub issue
import assert from 'node:assert/strict';
import { signSession } from '../functions/_auth.js';
import { DAILY_REQUEST_LIMIT, onRequestGet, onRequestPost } from '../functions/api/feature-request.js';

function makeFakeDb() {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes('SELECT COUNT(*)')) {
                const [accountId, day] = args;
                return { cnt: rows.filter(r => r.account_id === accountId && r.created_day === day).length };
              }
              return null;
            },
            async run() {
              if (sql.includes('INSERT INTO feature_requests')) {
                const [account_id, kind, title, body, issue_url, created_day, created_at] = args;
                rows.push({ account_id, kind, title, body, issue_url, created_day, created_at });
              }
              return { success: true };
            }
          };
        },
        async run() { return { success: true }; }
      };
    }
  };
}

const origFetch = globalThis.fetch;
const upstreamCalls = [];
globalThis.fetch = async (url, init) => {
  upstreamCalls.push({ url: String(url), init });
  if (String(url).includes('/api/v4/projects/')) {
    return new Response(JSON.stringify({ iid: 42, web_url: 'https://gitlab.com/jburt137/progression/-/issues/42' }), { status: 201 });
  }
  return new Response(JSON.stringify({ number: 99, html_url: 'https://github.com/jburt137/progression/issues/99' }), { status: 201 });
};

try {
  const db = makeFakeDb();
  const baseEnv = {
    SESSION_SECRET: 'test-secret',
    DB: db,
    GITLAB_TOKEN: 'glpat-test',
    GITLAB_PROJECT_ID: 'jburt137/progression'
  };

  // 1. Unauthenticated GET & POST
  const g0 = await onRequestGet({ request: new Request('https://progression.app/api/feature-request'), env: baseEnv });
  const g0Body = await g0.json();
  assert.equal(g0Body.signedIn, false);
  assert.equal(g0Body.remaining, 0);

  const p0 = await onRequestPost({
    request: new Request('https://progression.app/api/feature-request', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://progression.app' },
      body: JSON.stringify({ kind: 'flavor', title: 'Mango Chili', details: 'Spicy mango fizz' })
    }),
    env: baseEnv
  });
  assert.equal(p0.status, 401, 'signed-out users cannot submit requests');

  // 2. Signed-in user (Google/FB session cookie) can submit up to 3/day -> GitLab issue
  const tokA = await signSession(baseEnv, { sub: 'user-a', exp: Math.floor(Date.now() / 1000) + 3600 });
  const makeReq = (tok, payload) => new Request('https://progression.app/api/feature-request', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://progression.app',
      cookie: `prog_session=${encodeURIComponent(tok)}`
    },
    body: JSON.stringify(payload)
  });

  assert.equal(DAILY_REQUEST_LIMIT, 3);
  for (let i = 0; i < 3; i++) {
    const kind = ['feature', 'flavor', 'recipe'][i];
    const r = await onRequestPost({
      request: makeReq(tokA, { kind, title: `Idea ${i + 1}`, details: `Details for ${kind}` }),
      env: baseEnv
    });
    assert.equal(r.status, 201, `request ${i + 1} succeeds`);
    const body = await r.json();
    assert.equal(body.ok, true);
    assert.equal(body.provider, 'gitlab');
    assert.equal(body.remaining, 2 - i);
  }
  assert.equal(upstreamCalls.length, 3);
  assert(upstreamCalls[0].url.includes('/api/v4/projects/jburt137%2Fprogression/issues'), 'posts to GitLab project issues API');

  // 3. 4th request same day is throttled (429)
  const r4 = await onRequestPost({
    request: makeReq(tokA, { kind: 'flavor', title: 'Fourth', details: 'Should be throttled' }),
    env: baseEnv
  });
  assert.equal(r4.status, 429, '4th request same day rejected with 429');

  // 4. Different signed-in user gets their own 3/day quota (and falls back to GitHub when GITLAB_TOKEN unset)
  const tokB = await signSession(baseEnv, { sub: 'user-b', exp: Math.floor(Date.now() / 1000) + 3600 });
  const ghEnv = { SESSION_SECRET: 'test-secret', DB: db, GITHUB_TOKEN: 'ghp-test' };
  const rB = await onRequestPost({
    request: makeReq(tokB, { kind: 'recipe', title: 'Cosmic Float', details: 'Root Beer + Vanilla + Ice' }),
    env: ghEnv
  });
  assert.equal(rB.status, 201);
  const bBody = await rB.json();
  assert.equal(bBody.provider, 'github');
  assert.equal(bBody.remaining, 2);

  console.log('feature-request tests OK');
} finally {
  globalThis.fetch = origFetch;
}
