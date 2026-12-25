import assert from 'node:assert/strict';
import { onRequestGet } from '../functions/api/profiles.js';

const env = { GITHUB_TOKEN: 'test-token-not-real' };
async function body(res) { return JSON.parse(await res.text()); }
function encoded(record) {
  return { content: Buffer.from(JSON.stringify(record)).toString('base64') };
}
const demo = {
  schemaVersion: 1,
  profileId: 'demo-bookwyrm-reader',
  consent: true,
  shareScope: "community",
  demo: true,
  profile: { name: 'Demo Bookwyrm', city: 'Kent', region: 'WA, USA', email: 'must-not-leak@example.com' },
  progress: ['marvel/movies-tv/iron-man', 'bad key', 'marvel/movies-tv/iron-man'],
  meta: {'marvel/movies-tv/iron-man': {times: 2, firstDate: '2026-01-01', evil: 'x'}, 'marvel/movies-tv/not-checked': {times: 9}},
  summary: [{ universe: 'marvel', domains: ['saga-progress'], pct: 0.2, done: 1, total: 563 }],
  submittedAt: '2026-12-24T08:30:00.000Z',
  updatedAt: '2026-12-24T08:30:00.000Z',
  ip: 'must-not-leak'
};
const real = {
  ...demo,
  profileId: 'profile-real-1234567890',
  demo: false,
  profile: { name: 'Real Reader', city: 'Auburn', region: 'WA, USA' }
};

// Not configured: no token, no GitHub call.
globalThis.fetch = async () => { throw new Error('fetch should not run'); };
let res = await onRequestGet({ env: {} });
assert.equal(res.status, 503);
assert.equal((await body(res)).code, 'backend_not_configured');

// List + fetch profile files; malformed/non-JSON entries are skipped and
// only whitelisted public fields are returned.
let calls = [];
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  if (String(url).endsWith('/contents/data/profiles?ref=main')) {
    return Response.json([
      { type: 'file', name: 'demo-bookwyrm-reader.json' },
      { type: 'file', name: 'profile-real-1234567890.json' },
      { type: 'file', name: 'broken.json' },
      { type: 'file', name: 'README.md' },
      { type: 'dir', name: 'nested' }
    ]);
  }
  if (String(url).includes('demo-bookwyrm-reader.json')) return Response.json(encoded(demo));
  if (String(url).includes('profile-real-1234567890.json')) return Response.json(encoded(real));
  if (String(url).includes('broken.json')) return Response.json({ content: Buffer.from('{nope').toString('base64') });
  return new Response('not found', { status: 404 });
};
res = await onRequestGet({ env });
assert.equal(res.status, 200);
let out = await body(res);
assert.equal(out.ok, true);
assert.equal(out.profiles.length, 2);
assert.deepEqual(out.profiles.map(p => p.profile.name), ['Demo Bookwyrm', 'Real Reader']);
assert.equal(out.profiles[0].demo, true);
assert.deepEqual(out.profiles[0].progress, ['marvel/movies-tv/iron-man']);
assert.deepEqual(out.profiles[0].meta, {'marvel/movies-tv/iron-man': {times: 2, firstDate: '2026-01-01'}});
assert.equal('email' in out.profiles[0].profile, false);
assert.equal('ip' in out.profiles[0], false);
assert.equal(calls[0].options.headers.authorization, 'Bearer test-token-not-real');
assert.match(calls[0].url, /repos\/jburt137\/progression\/contents\/data\/profiles\?ref=main/);

// Missing profiles directory is an empty People list, not an error.
globalThis.fetch = async () => new Response('not found', { status: 404 });
res = await onRequestGet({ env });
assert.equal(res.status, 200);
assert.deepEqual((await body(res)).profiles, []);

console.log('profiles endpoint tests OK');
