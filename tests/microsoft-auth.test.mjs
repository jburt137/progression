import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { b64u, verifySession } from '../functions/_auth.js';
import { onRequestGet as startMicrosoft } from '../functions/api/auth/start/microsoft.js';
import { onRequestGet as callbackMicrosoft } from '../functions/api/auth/callback/microsoft.js';

function makeD1(sqlite) {
  function stmt(sql, params = []) {
    return {
      bind(...args) { return stmt(sql, args); },
      async first() { return sqlite.prepare(sql).get(...params) || null; },
      async all() { return { results: sqlite.prepare(sql).all(...params) }; },
      async run() { sqlite.prepare(sql).run(...params); return { success: true }; }
    };
  }
  return {
    prepare(sql) { return stmt(sql); },
    async batch(list) { return Promise.all(list.map(s => s.run())); }
  };
}

// 1. Unconfigured returns 503.
{
  const res = await startMicrosoft({ env: {}, request: new Request('https://example.test/api/auth/start/microsoft') });
  assert.equal(res.status, 503);
}

// 2. Configured start redirects to Microsoft v2.0 authorize with state + PKCE cookies.
const envBase = {
  MICROSOFT_CLIENT_ID: 'ms-client-123',
  MICROSOFT_CLIENT_SECRET: 'ms-secret-456',
  SESSION_SECRET: 'test-session-secret'
};
let state = '', verifier = '';
{
  const res = await startMicrosoft({ env: envBase, request: new Request('https://example.test/api/auth/start/microsoft') });
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get('location'));
  assert.equal(loc.origin, 'https://login.microsoftonline.com');
  assert.equal(loc.pathname, '/common/oauth2/v2.0/authorize');
  assert.equal(loc.searchParams.get('client_id'), 'ms-client-123');
  assert.equal(loc.searchParams.get('redirect_uri'), 'https://example.test/api/auth/callback/microsoft');
  assert.equal(loc.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(loc.searchParams.get('code_challenge'));
  state = loc.searchParams.get('state');
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  const joined = setCookies.join('; ');
  assert.ok(joined.includes('prog_oauth_state=' + state));
  const pkceMatch = joined.match(/prog_ms_pkce=([^;]+)/);
  assert.ok(pkceMatch && pkceMatch[1]);
  verifier = pkceMatch[1];
}

// 3. Callback rejects state mismatch with 400.
{
  const res = await callbackMicrosoft({
    env: envBase,
    request: new Request('https://example.test/api/auth/callback/microsoft?code=abc&state=wrong', {
      headers: { cookie: `prog_oauth_state=${state}; prog_ms_pkce=${verifier}` }
    })
  });
  assert.equal(res.status, 400);
}

// 4. Callback exchanges code, validates ID token claims, records microsoft provider in D1, and sets prog_session cookie.
{
  const sqlite = new DatabaseSync(':memory:');
  for (const mig of ['0001_init.sql', '0002_user_data.sql', '0003_groups_v2.sql', '0004_auth_metadata.sql']) {
    sqlite.exec(readFileSync(new URL('../migrations/' + mig, import.meta.url), 'utf8'));
  }
  const env = { ...envBase, DB: makeD1(sqlite) };
  const fakeClaims = {
    aud: 'ms-client-123',
    iss: 'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0',
    sub: 'ms-user-sub-789',
    name: 'Jared MS',
    preferred_username: 'jared@outlook.com',
    exp: Math.floor(Date.now() / 1000) + 3600
  };
  const fakeIdToken = b64u(JSON.stringify({ alg: 'RS256' })) + '.' + b64u(JSON.stringify(fakeClaims)) + '.sig';
  const origFetch = globalThis.fetch;
  let tokenReqBody = '';
  globalThis.fetch = async (url, opts = {}) => {
    assert.equal(url, 'https://login.microsoftonline.com/common/oauth2/v2.0/token');
    assert.equal(opts.method, 'POST');
    tokenReqBody = String(opts.body || '');
    return new Response(JSON.stringify({ id_token: fakeIdToken, access_token: 'tok' }), { status: 200 });
  };
  try {
    const res = await callbackMicrosoft({
      env,
      request: new Request(`https://example.test/api/auth/callback/microsoft?code=good-code&state=${encodeURIComponent(state)}`, {
        headers: { cookie: `prog_oauth_state=${state}; prog_ms_pkce=${verifier}` }
      })
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/?signed-in=1');
    assert.ok(tokenReqBody.includes('code_verifier=' + encodeURIComponent(verifier)));
    const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
    const sesCookie = cookies.find(c => c.startsWith('prog_session='));
    assert.ok(sesCookie, 'prog_session cookie set');
    const token = decodeURIComponent(sesCookie.split(';')[0].slice('prog_session='.length));
    const verified = await verifySession(env, token);
    assert.equal(verified.provider, 'microsoft');
    assert.equal(verified.sub, 'microsoft:ms-user-sub-789');
    assert.equal(verified.email, 'jared@outlook.com');
    assert.equal(verified.name, 'Jared MS');
    const row = sqlite.prepare('SELECT provider FROM accounts').get();
    assert.equal(row.provider, 'microsoft');
  } finally {
    globalThis.fetch = origFetch;
  }
}

console.log('Microsoft OAuth scaffolding tests OK');
