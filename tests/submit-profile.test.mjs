import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/submit-profile.js';

const env = { GITHUB_TOKEN: 'test-token-not-real' };
const payload = {
  consent: true,
  profileId: 'profile-test-1234567890',
  profile: { name: 'Bookwyrm', city: 'Kent', region: 'WA, USA' },
  progress: ['marvel/movies-tv/iron-man'],
  summary: [{ universe: 'marvel', domains: ['saga-progress'], pct: 0.2, done: 1, total: 563 }]
};
function req(body) {
  return new Request('https://example.test/api/submit-profile', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
}
async function body(res) { return JSON.parse(await res.text()); }

// Not configured: no token, no GitHub call.
globalThis.fetch = async () => { throw new Error('fetch should not run'); };
let res = await onRequestPost({ request: req(payload), env: {} });
assert.equal(res.status, 503);
assert.equal((await body(res)).code, 'backend_not_configured');

// Consent is mandatory.
res = await onRequestPost({ request: req({ ...payload, consent: false }), env });
assert.equal(res.status, 403);

// Forbidden identity fields are rejected.
res = await onRequestPost({ request: req({ ...payload, profile: { ...payload.profile, email: 'a@example.com' } }), env });
assert.equal(res.status, 400);

// Create: GET 404, then PUT without sha to data/profiles/<id>.json.
let calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (!options.method) return new Response('not found', { status: 404 });
  return Response.json({
    content: { html_url: 'https://github.com/jburt137/progression/blob/main/data/profiles/profile-test-1234567890.json' },
    commit: { html_url: 'https://github.com/jburt137/progression/commit/abc' }
  }, { status: 201 });
};
res = await onRequestPost({ request: req(payload), env });
assert.equal(res.status, 201);
let out = await body(res);
assert.equal(out.path, 'data/profiles/profile-test-1234567890.json');
assert.equal(calls.length, 2);
assert.match(calls[0].url, /repos\/jburt137\/progression\/contents\/data\/profiles\/profile-test-1234567890\.json\?ref=main/);
let put = JSON.parse(calls[1].options.body);
assert.equal(put.branch, 'main');
assert.equal('sha' in put, false);
let record = JSON.parse(Buffer.from(put.content, 'base64').toString('utf8'));
assert.equal(record.consent, true);
assert.equal(record.profile.city, 'Kent');
assert.deepEqual(record.progress, payload.progress);
assert.equal(calls[1].options.headers.authorization, 'Bearer test-token-not-real');

// Update: GET returns sha + prior submittedAt, PUT includes sha and preserves submittedAt.
calls = [];
const prior = { ...record, submittedAt: '2026-12-24T00:00:00.000Z' };
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (!options.method) return Response.json({ sha: 'existing-sha', content: Buffer.from(JSON.stringify(prior)).toString('base64') });
  return Response.json({ content: { html_url: 'https://example.test/file' }, commit: { html_url: 'https://example.test/commit' } });
};
res = await onRequestPost({ request: req({ ...payload, profile: { ...payload.profile, city: 'Auburn' } }), env });
assert.equal(res.status, 200);
out = await body(res);
assert.equal(out.updated, true);
put = JSON.parse(calls[1].options.body);
assert.equal(put.sha, 'existing-sha');
record = JSON.parse(Buffer.from(put.content, 'base64').toString('utf8'));
assert.equal(record.profile.city, 'Auburn');
assert.equal(record.submittedAt, '2026-12-24T00:00:00.000Z');

console.log('submit-profile endpoint tests OK');
