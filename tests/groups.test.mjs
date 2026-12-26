/* End-to-end SQLite (Cloudflare D1-compatible) tests for:
   - migrations/0001_init.sql
   - functions/api/auth/me.js
   - functions/api/private.js (D1 storage + empty-overwrite guard + privacy scope)
   - functions/api/groups.js (CRUD, invite links, rotate-invite, public discovery,
     request/approve/reject/cancel, kick, leave/ownership-transfer/delete-empty,
     and strict group-only privacy)
   - functions/api/profiles.js (direct ?id= single-file lookup) */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { signSession, userFileId } from '../functions/_auth.js';
import { onRequestGet as authMeGet } from '../functions/api/auth/me.js';
import { onRequestGet as privateGet, onRequestPut as privatePut } from '../functions/api/private.js';
import { onRequestGet as groupsGet, onRequestPost as groupsPost } from '../functions/api/groups.js';
import { onRequestGet as profilesGet } from '../functions/api/profiles.js';

// Minimal Cloudflare D1 adapter over Node 22 built-in SQLite (DatabaseSync).
function makeD1(schemaSql) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schemaSql);
  function wrapStmt(sql, params = []) {
    return {
      _sql: sql,
      _params: params,
      bind(...args) { return wrapStmt(sql, args); },
      async first() {
        const row = sqlite.prepare(sql).get(...params);
        return row === undefined ? null : row;
      },
      async all() {
        const results = sqlite.prepare(sql).all(...params);
        return { results, success: true };
      },
      async run() {
        const info = sqlite.prepare(sql).run(...params);
        return { success: true, meta: { changes: info.changes } };
      }
    };
  }
  return {
    prepare(sql) { return wrapStmt(sql); },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    }
  };
}

const schema = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8');
const DB = makeD1(schema);
const env = { DB, GOOGLE_CLIENT_SECRET: 'test-hmac-secret' };

async function cookieFor(user) {
  const token = await signSession(env, { ...user, exp: Math.floor(Date.now() / 1000) + 3600 });
  return 'prog_session=' + encodeURIComponent(token);
}
function req(url, opts = {}, cookie = '') {
  const headers = { ...(opts.headers || {}) };
  if (cookie) headers.cookie = cookie;
  return new Request(url, { ...opts, headers });
}
async function jsonBody(res) { return JSON.parse(await res.text()); }

const aliceCookie = await cookieFor({ sub: 'alice-sub-1', name: 'Alice Real', email: 'alice@example.com' });
const bobCookie = await cookieFor({ sub: 'bob-sub-2', name: 'Bob Real', email: 'bob@example.com' });
const carolCookie = await cookieFor({ sub: 'carol-sub-3', name: 'Carol Real', email: 'carol@example.com' });
const aliceId = await userFileId('alice-sub-1');
const bobId = await userFileId('bob-sub-2');
const carolId = await userFileId('carol-sub-3');

// 1. /api/auth/me returns stable server accountId.
let res = await authMeGet({ env, request: req('https://example.test/api/auth/me', {}, aliceCookie) });
let out = await jsonBody(res);
assert.equal(out.signedIn, true);
assert.equal(out.accountId, aliceId);

// 2. Unauthenticated & unconfigured guards.
res = await groupsGet({ env, request: req('https://example.test/api/groups') });
assert.equal(res.status, 401);
res = await groupsGet({ env: { GOOGLE_CLIENT_SECRET: 'test-hmac-secret' }, request: req('https://example.test/api/groups', {}, aliceCookie) });
assert.equal(res.status, 503);
assert.equal((await jsonBody(res)).code, 'db_not_configured');

// 3. /api/private on D1: save profileId, progress, and shareScope='groups' vs 'private'.
res = await privatePut({
  env,
  request: req('https://example.test/api/private', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      profileId: 'alice-profile-uuid-0001',
      profile: { name: 'Alice Display', city: 'Kent', region: 'WA', storeInfo: false },
      prefs: { shareScope: 'groups', mainTiles: ['my-groups'] },
      progress: { 'marvel/movies-tv/iron-man': true, 'star-wars/movies/a-new-hope': true },
      meta: { 'marvel/movies-tv/iron-man': { times: 2, firstDate: '2026-01-01' } },
      customLists: []
    })
  }, aliceCookie)
});
assert.equal(res.status, 200);
assert.equal((await jsonBody(res)).storage, 'd1');

// Empty-overwrite guard on D1.
res = await privatePut({
  env,
  request: req('https://example.test/api/private', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ profile: { name: 'Alice Display' }, prefs: { shareScope: 'groups' }, progress: {} })
  }, aliceCookie)
});
assert.equal(res.status, 409);

// Read back from D1 preserves profileId and shareScope.
res = await privateGet({ env, request: req('https://example.test/api/private', {}, aliceCookie) });
out = await jsonBody(res);
assert.equal(out.storage, 'd1');
assert.equal(out.data.profileId, 'alice-profile-uuid-0001');
assert.equal(out.data.prefs.shareScope, 'groups');
assert.equal(out.data.profile.storeInfo, false);

// Bob keeps shareScope='private', Carol sets shareScope='community'.
await privatePut({
  env,
  request: req('https://example.test/api/private', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      profileId: 'bob-profile-uuid-0002',
      profile: { name: 'Secret Bob' },
      prefs: { shareScope: 'private' },
      progress: { 'marvel/movies-tv/iron-man': true }
    })
  }, bobCookie)
});
await privatePut({
  env,
  request: req('https://example.test/api/private', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      profileId: 'carol-profile-uuid-0003',
      profile: { name: 'Carol Public', storeInfo: true },
      prefs: { shareScope: 'community' },
      progress: { 'star-wars/movies/a-new-hope': true }
    })
  }, carolCookie)
});

// 4. Alice creates a private group.
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'create', name: 'Kunz Bros', visibility: 'private', joinMode: 'invite' })
  }, aliceCookie)
});
assert.equal(res.status, 201);
const created = (await jsonBody(res)).group;
assert.equal(created.ownerId, aliceId);
assert.ok(created.inviteCode);

// 5. Bob cannot join with wrong invite code (403), succeeds with valid invite code.
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'join', groupId: created.id, inviteCode: 'wrong-code' })
  }, bobCookie)
});
assert.equal(res.status, 403);

res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'join', groupId: created.id, inviteCode: created.inviteCode })
  }, bobCookie)
});
assert.equal(res.status, 200);
assert.equal((await jsonBody(res)).joined, true);

// 6. Group-only privacy: Alice sees Bob as private (no progress/name); Bob sees Alice's 'groups' progress!
res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, aliceCookie) });
out = await jsonBody(res);
assert.equal(out.myGroups.length, 1);
const bobInAliceView = out.myGroups[0].members.find(m => m.accountId === bobId);
assert.equal(bobInAliceView.sharing, false);
assert.equal(bobInAliceView.displayName, '');
assert.deepEqual(bobInAliceView.progress, []);

res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, bobCookie) });
out = await jsonBody(res);
assert.equal(out.myGroups.length, 1);
const aliceInBobView = out.myGroups[0].members.find(m => m.accountId === aliceId);
assert.equal(aliceInBobView.sharing, true);
assert.equal(aliceInBobView.displayName, 'Alice Display');
assert.deepEqual(aliceInBobView.progress, ['marvel/movies-tv/iron-man', 'star-wars/movies/a-new-hope']);
// Bob sees his own progress too even though his shareScope is 'private'.
const bobSelfView = out.myGroups[0].members.find(m => m.accountId === bobId);
assert.equal(bobSelfView.sharing, true);
assert.deepEqual(bobSelfView.progress, ['marvel/movies-tv/iron-man']);

// 7. Authorization: non-owner Bob cannot update, rotate-invite, kick, or delete.
for (const body of [
  { action: 'update', groupId: created.id, name: 'Hijacked' },
  { action: 'rotate-invite', groupId: created.id },
  { action: 'kick', groupId: created.id, accountId: aliceId },
  { action: 'delete', groupId: created.id }
]) {
  res = await groupsPost({
    env,
    request: req('https://example.test/api/groups', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
    }, bobCookie)
  });
  assert.equal(res.status, 403, `non-owner ${body.action} must be 403`);
}

// 8. Owner rotates invite code; old invite code stops working.
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'rotate-invite', groupId: created.id })
  }, aliceCookie)
});
const newCode = (await jsonBody(res)).inviteCode;
assert.notEqual(newCode, created.inviteCode);
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'join', groupId: created.id, inviteCode: created.inviteCode })
  }, carolCookie)
});
assert.equal(res.status, 403);

// 9. Public group discovery + approval workflow (request -> approve / reject).
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'update', groupId: created.id, visibility: 'public', joinMode: 'approval' })
  }, aliceCookie)
});
assert.equal(res.status, 200);

// Carol discovers the public group.
res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, carolCookie) });
out = await jsonBody(res);
assert.equal(out.publicGroups.length, 1);
assert.equal(out.publicGroups[0].id, created.id);
assert.equal(out.publicGroups[0].memberCount, 2);

// Owner Alice cannot request to join her own group (409).
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request', groupId: created.id })
  }, aliceCookie)
});
assert.equal(res.status, 409);

// Carol requests to join; appears in Carol's pendingGroups and Alice's requests; Alice approves.
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request', groupId: created.id, displayName: 'Carol Public' })
  }, carolCookie)
});
assert.equal(res.status, 200);

res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, carolCookie) });
assert.equal((await jsonBody(res)).pendingGroups.length, 1);

res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'approve', groupId: created.id, accountId: carolId })
  }, aliceCookie)
});
assert.equal(res.status, 200);

// 10. Owner leaves -> ownership transfers to Bob; then Bob kicks Carol, Bob leaves -> empty group deleted!
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'leave', groupId: created.id })
  }, aliceCookie)
});
out = await jsonBody(res);
assert.equal(out.left, true);
assert.equal(out.newOwnerId, bobId);

res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'kick', groupId: created.id, accountId: carolId })
  }, bobCookie)
});
assert.equal(res.status, 200);

res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'leave', groupId: created.id })
  }, bobCookie)
});
out = await jsonBody(res);
assert.equal(out.deletedGroup, true);

// 11. Direct ?id= lookup in /api/profiles makes 1 GitHub fetch (not a directory listing).
let profileCalls = [];
globalThis.fetch = async (url) => {
  profileCalls.push(String(url));
  return Response.json({
    content: Buffer.from(JSON.stringify({
      schemaVersion: 1,
      profileId: 'direct-lookup-id-1234',
      consent: true,
      shareScope: 'community',
      profile: { name: 'Direct Reader', city: 'Kent', region: 'WA' },
      progress: ['marvel/movies-tv/iron-man'],
      meta: {},
      summary: []
    })).toString('base64')
  });
};
res = await profilesGet({
  env: { GITHUB_TOKEN: 'test-token' },
  request: new Request('https://example.test/api/profiles?id=direct-lookup-id-1234')
});
out = await jsonBody(res);
assert.equal(profileCalls.length, 1);
assert.match(profileCalls[0], /data\/profiles\/direct-lookup-id-1234\.json/);
assert.equal(out.profiles.length, 1);
assert.equal(out.profiles[0].profile.name, 'Direct Reader');

console.log('SQLite D1 groups, private sync, auth, and direct profile lookup tests OK');
