import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/submit-profile.js';

const env = { GITHUB_TOKEN: 'test-token-not-real' };
const payload = {
  consent: true,
  shareScope: "community",
  profileId: 'profile-test-1234567890',
  profile: { name: 'Bookwyrm', city: 'Kent', region: 'WA, USA' },
  progress: ['marvel/movies-tv/iron-man'],
  meta: {'marvel/movies-tv/iron-man': {times: 2, firstDate: '2026-01-01', lastDate: '2026-01-02'}, 'marvel/movies-tv/not-checked': {times: 9}},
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
assert.deepEqual(record.meta, {'marvel/movies-tv/iron-man': {times: 2, firstDate: '2026-01-01', lastDate: '2026-01-02'}});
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

// Empty overwrite guard: prior non-empty + incoming empty => 409, no PUT.
calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (!options.method) return Response.json({ sha: 'existing-sha', content: Buffer.from(JSON.stringify(prior)).toString('base64') });
  throw new Error('PUT should not run for empty overwrite');
};
res = await onRequestPost({ request: req({ ...payload, progress: [], meta: {} }), env });
assert.equal(res.status, 409);
assert.equal((await body(res)).code, 'empty_overwrite_blocked');
assert.equal(calls.length, 1);

// Explicit confirmed clear is allowed.
calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (!options.method) return Response.json({ sha: 'existing-sha', content: Buffer.from(JSON.stringify(prior)).toString('base64') });
  return Response.json({ content: { html_url: 'https://example.test/file' }, commit: { html_url: 'https://example.test/commit' } });
};
res = await onRequestPost({ request: req({ ...payload, progress: [], meta: {}, allowEmptyOverwrite: true }), env });
assert.equal(res.status, 200);
assert.equal(calls.length, 2);

// Stale guard: server newer than client's base and incoming removes entries => 409.
const stalePrior = { ...prior, progress: ['marvel/movies-tv/iron-man', 'marvel/movies-tv/iron-man-2'], updatedAt: '2026-12-24T02:00:00.000Z' };
calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (!options.method) return Response.json({ sha: 'existing-sha', content: Buffer.from(JSON.stringify(stalePrior)).toString('base64') });
  throw new Error('PUT should not run for stale profile');
};
res = await onRequestPost({ request: req({ ...payload, baseUpdatedAt: '2026-12-24T01:00:00.000Z' }), env });
assert.equal(res.status, 409);
assert.equal((await body(res)).code, 'stale_profile');
assert.equal(calls.length, 1);
console.log('submit-profile sync guard tests OK');
