/* End-to-end SQLite (Cloudflare D1-compatible) tests for:
   - Additive migration sequence: 0001_init.sql -> 0002_user_data.sql -> legacy rows -> 0003_groups_v2.sql
   - functions/api/auth/me.js
   - functions/api/private.js (D1 accounts table, empty-overwrite guard, privacy scope)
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

function makeD1(sqlite) {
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

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../migrations/0002_user_data.sql', import.meta.url), 'utf8'));

const aliceId = await userFileId('alice-sub-1');
const bobId = await userFileId('bob-sub-2');
const carolId = await userFileId('carol-sub-3');

// Seed pre-0003 legacy rows to verify additive migration backfill.
sqlite.prepare('INSERT INTO user_data(user_id, data) VALUES(?, ?)').run(
  aliceId,
  JSON.stringify({
    profileId: 'legacy-alice-profile-1',
    profile: { name: 'Legacy Alice', city: 'Kent', region: 'WA', storeInfo: false },
    prefs: { shareScope: 'groups' },
    progress: { 'marvel/movies-tv/iron-man': true },
    meta: {}
  })
);
sqlite.prepare("INSERT INTO groups(id, name, visibility, owner_user_id, owner_profile_id) VALUES(?, ?, 'private', ?, ?)").run(
  'legacy-grp-1', 'Legacy Group', aliceId, 'legacy-alice-profile-1'
);
sqlite.prepare('INSERT INTO group_members(group_id, profile_id, user_id, label) VALUES(?, ?, ?, ?)').run(
  'legacy-grp-1', 'legacy-alice-profile-1', aliceId, 'Legacy Alice'
);
// Even if owner erroneously requested to join their own group in legacy data, backfill skips it.
sqlite.prepare('INSERT INTO join_requests(group_id, user_id, profile_id, name) VALUES(?, ?, ?, ?)').run(
  'legacy-grp-1', aliceId, 'legacy-alice-profile-1', 'Legacy Alice'
);
sqlite.prepare('INSERT INTO join_requests(group_id, user_id, profile_id, name) VALUES(?, ?, ?, ?)').run(
  'legacy-grp-1', bobId, 'legacy-bob-profile-2', 'Legacy Bob'
);

// Apply additive migration 0003_groups_v2.sql on top of existing tables + data.
sqlite.exec(readFileSync(new URL('../migrations/0003_groups_v2.sql', import.meta.url), 'utf8'));

// Verify backfill succeeded cleanly.
const migratedAlice = sqlite.prepare('SELECT display_name, share_scope, profile_id FROM accounts WHERE account_id = ?').get(aliceId);
assert.equal(migratedAlice.display_name, 'Legacy Alice');
assert.equal(migratedAlice.share_scope, 'groups');
assert.equal(migratedAlice.profile_id, 'legacy-alice-profile-1');

const migratedGroup = sqlite.prepare('SELECT invite_code, join_mode FROM groups WHERE id = ?').get('legacy-grp-1');
assert.ok(migratedGroup.invite_code && migratedGroup.invite_code.length >= 16, 'legacy group backfilled with invite_code');
assert.equal(migratedGroup.join_mode, 'invite');

const migratedReqs = sqlite.prepare('SELECT account_id FROM group_join_requests WHERE group_id = ?').all('legacy-grp-1').map(r => r.account_id);
assert.deepEqual(migratedReqs, [bobId], 'self-request filtered out during backfill; Bob preserved');

const DB = makeD1(sqlite);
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

// Clean up legacy group via API delete to test owner delete cascade too.
let res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'delete', groupId: 'legacy-grp-1' })
  }, aliceCookie)
});
assert.equal(res.status, 200);

// 1. /api/auth/me returns stable server accountId.
res = await authMeGet({ env, request: req('https://example.test/api/auth/me', {}, aliceCookie) });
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

// Read back preserves profileId and shareScope.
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

// 5. Bob rejected with wrong invite code (403), succeeds with valid invite code.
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

// 6. Group-only privacy: Bob's private data stays hidden from Alice; Alice's 'groups' data shows to Bob.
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

// 7. Non-owner authorization enforcement (403).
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

// 8. Rotate invite invalidates old invite code.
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

// 9. Public group discovery + approval workflow.
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'update', groupId: created.id, visibility: 'public', joinMode: 'approval' })
  }, aliceCookie)
});
assert.equal(res.status, 200);

res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, carolCookie) });
out = await jsonBody(res);
assert.equal(out.publicGroups.length, 1);
assert.equal(out.publicGroups[0].memberCount, 2);

// Owner cannot request to join own group (409).
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request', groupId: created.id })
  }, aliceCookie)
});
assert.equal(res.status, 409);

// Carol requests -> Alice approves -> Alice leaves (ownership transfers to Bob) -> Bob kicks Carol -> Bob leaves (group deleted).
await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'request', groupId: created.id, displayName: 'Carol Public' })
  }, carolCookie)
});
res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'approve', groupId: created.id, accountId: carolId })
  }, aliceCookie)
});
assert.equal(res.status, 200);

res = await groupsPost({
  env,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'leave', groupId: created.id })
  }, aliceCookie)
});
assert.equal((await jsonBody(res)).newOwnerId, bobId);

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
assert.equal((await jsonBody(res)).deletedGroup, true);

// 10. Direct ?id= lookup in /api/profiles makes 1 GitHub fetch.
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
assert.equal(out.profiles[0].profile.name, 'Direct Reader');

console.log('SQLite additive migration (0001->0002->0003) & API tests OK');
