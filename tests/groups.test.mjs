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
import { hashIp, recordSignIn, signSession, touchSession, userFileId } from '../functions/_auth.js';
import { onRequest as securityMiddleware } from '../functions/_middleware.js';
import { onRequestGet as authMeGet } from '../functions/api/auth/me.js';
import { onRequestPost as authLogoutPost } from '../functions/api/auth/logout.js';
import { onRequestPost as authPingPost } from '../functions/api/auth/ping.js';
import { onRequestGet as privateGet, onRequestPut as privatePut } from '../functions/api/private.js';
import { onRequestGet as groupsGet, onRequestPost as groupsPost } from '../functions/api/groups.js';
import { onRequestGet as profilesGet } from '../functions/api/profiles.js';
import { onRequestPost as helpTicketPost } from '../functions/api/help-ticket.js';
import { onRequestPost as resetProfilePost } from '../functions/api/reset-profile.js';
import { onRequestPost as restoreBackupPost } from '../functions/api/restore-backup.js';
import { onRequestPost as backupProfilePost } from '../functions/api/backup-profile.js';
import { onRequestPost as submitProfilePost } from '../functions/api/submit-profile.js';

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

// Apply additive migrations 0003, 0004, and 0005 on top of existing tables + data.
sqlite.exec(readFileSync(new URL('../migrations/0003_groups_v2.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../migrations/0004_auth_metadata.sql', import.meta.url), 'utf8'));
sqlite.exec(readFileSync(new URL('../migrations/0005_help_tickets.sql', import.meta.url), 'utf8'));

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

// 11. Sign-in metadata (0004): first/last sign-in, IP, Cloudflare rough location, session length,
//     revocation on logout, zero private-data leakage over HTTP, CSRF blocking, and security headers.
function fakeCfReq(url, opts = {}, cookie = '', cf = {}) {
  const r = req(url, opts, cookie);
  Object.defineProperty(r, 'cf', { value: cf });
  return r;
}
const t1 = '2026-12-20T10:00:00.000Z';
const t2 = '2026-12-20T10:05:30.000Z';
const t3 = '2026-12-25T18:00:00.000Z';
const t4 = '2026-12-25T18:10:00.000Z';
const signInReq1 = fakeCfReq(
  'https://example.test/api/auth/callback/google',
  { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', 'cf-connecting-ip': '203.0.113.42' } },
  '',
  { city: 'Kent', region: 'Washington', country: 'US', timezone: 'America/Los_Angeles' }
);
const s1 = await recordSignIn(env, signInReq1, { accountId: aliceId, provider: 'google', sid: 'ses_test_1', now: t1 });
assert.equal('signInIp' in s1, false, 'raw IP must never be captured or stored');
assert.match(s1.ipHash, /^[a-f0-9]{32}$/, 'salted IP hash stored');
assert.equal(s1.ipHash.includes('203'), s1.ipHash.includes('203'));
// Same IP + same salt => same hash; different salt => different hash.
assert.equal(await hashIp(env, '203.0.113.42'), s1.ipHash);
assert.notEqual(await hashIp({ IP_HASH_SALT: 'other-salt' }, '203.0.113.42'), s1.ipHash);
assert.notEqual(await hashIp(env, '198.51.100.7'), s1.ipHash);
assert.equal(s1.city, 'Kent');
assert.equal(s1.region, 'Washington');
assert.equal(s1.country, 'US');
assert.equal(s1.deviceType, 'desktop');
assert.equal(s1.clientHint, 'Chrome / Windows');

// Touch session 5m30s later -> 330 seconds recorded.
const aliceSessionCookie1 = await cookieFor({ sub: 'alice-sub-1', provider: 'google', sid: 'ses_test_1', name: 'Alice Real', email: 'alice@example.com' });
const touched = await touchSession(env, { sub: 'alice-sub-1', provider: 'google', sid: 'ses_test_1' }, signInReq1, { now: t2 });
assert.equal(touched.durationSeconds, 330);

// Second sign-in preserves first_sign_in_at/date, updates last_sign_in_at/date, increments count.
const signInReq2 = fakeCfReq(
  'https://example.test/api/auth/callback/google',
  { headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1', 'cf-connecting-ip': '198.51.100.7' } },
  '',
  { city: 'Seattle', region: 'Washington', country: 'US', timezone: 'America/Los_Angeles' }
);
await recordSignIn(env, signInReq2, { accountId: aliceId, provider: 'google', sid: 'ses_test_2', now: t3 });
const acctMetaRow = sqlite.prepare(
  'SELECT provider, first_sign_in_at, first_sign_in_date, last_sign_in_at, last_sign_in_date, sign_in_count, total_session_seconds, last_city, last_region, last_country, last_device_type, last_client FROM accounts WHERE account_id = ?'
).get(aliceId);
assert.equal(acctMetaRow.first_sign_in_at, t1);
assert.equal(acctMetaRow.first_sign_in_date, '2026-12-20');
assert.equal(acctMetaRow.last_sign_in_at, t3);
assert.equal(acctMetaRow.last_sign_in_date, '2026-12-25');
assert.equal(acctMetaRow.sign_in_count, 2);
assert.equal(acctMetaRow.total_session_seconds, 330);
assert.equal(acctMetaRow.last_city, 'Seattle');
assert.equal(acctMetaRow.last_device_type, 'mobile');

// Security: only hashed IP columns exist; no raw IP value is stored anywhere in D1.
const acctCols = sqlite.prepare('PRAGMA table_info(accounts)').all().map(c => c.name);
const sessCols = sqlite.prepare('PRAGMA table_info(auth_sessions)').all().map(c => c.name);
assert.deepEqual(acctCols.filter(c => c.includes('ip')), ['last_ip_hash']);
assert.deepEqual(sessCols.filter(c => c.includes('ip')), ['ip_hash']);
const dbDump = JSON.stringify([
  sqlite.prepare('SELECT * FROM accounts').all(),
  sqlite.prepare('SELECT * FROM auth_sessions').all()
]);
assert.equal(dbDump.includes('203.0.113.42'), false, 'raw IP must not be stored in D1');
assert.equal(dbDump.includes('198.51.100.7'), false, 'raw IP must not be stored in D1');
assert.equal(sqlite.prepare('SELECT last_ip_hash FROM accounts WHERE account_id = ?').get(aliceId).last_ip_hash, await hashIp(env, '198.51.100.7'));
assert.equal(sqlite.prepare('SELECT ip_hash FROM auth_sessions WHERE session_id = ?').get('ses_test_1').ip_hash, s1.ipHash);
const aliceSessionCookie2 = await cookieFor({ sub: 'alice-sub-1', provider: 'google', sid: 'ses_test_2', name: 'Alice Real', email: 'alice@example.com' });
res = await authMeGet({ env, request: req('https://example.test/api/auth/me', {}, aliceSessionCookie2) });
const meRaw = await res.text();
assert.equal(meRaw.includes('198.51.100.7'), false, '/api/auth/me must never leak IP');
assert.equal(meRaw.includes('203.0.113.42'), false, '/api/auth/me must never leak prior IP');
assert.equal(meRaw.includes('Seattle'), false, '/api/auth/me must never leak GeoIP city');
assert.equal(meRaw.includes(s1.ipHash), false, '/api/auth/me must never leak IP hash');
assert.equal(meRaw.includes('ip_hash') || meRaw.includes('ipHash'), false, '/api/auth/me must never expose IP hash fields');
const meParsed = JSON.parse(meRaw);
assert.equal(meParsed.authMeta.signInCount, 2);
assert.equal(meParsed.authMeta.firstSignInDate, '2026-12-20');

// Heartbeat /api/auth/ping updates session.
res = await authPingPost({ env, request: req('https://example.test/api/auth/ping', { method: 'POST', headers: { origin: 'https://example.test' } }, aliceSessionCookie2) });
assert.equal(res.status, 200);
assert.equal((await jsonBody(res)).ok, true);

// Logout ends session and revokes cookie server-side!
res = await authLogoutPost({ env, request: req('https://example.test/api/auth/logout', { method: 'POST', headers: { origin: 'https://example.test' } }, aliceSessionCookie2) });
assert.equal(res.status, 200);
assert.match(res.headers.get('set-cookie') || '', /Max-Age=0/);
const endedSess = sqlite.prepare('SELECT ended_at, end_reason FROM auth_sessions WHERE session_id = ?').get('ses_test_2');
assert.ok(endedSess.ended_at);
assert.equal(endedSess.end_reason, 'logout');
// Replaying the revoked cookie is rejected!
res = await authMeGet({ env, request: req('https://example.test/api/auth/me', {}, aliceSessionCookie2) });
assert.equal((await jsonBody(res)).signedIn, false, 'revoked session cookie must be rejected');
res = await groupsGet({ env, request: req('https://example.test/api/groups', {}, aliceSessionCookie2) });
assert.equal(res.status, 401, 'revoked session cookie must get 401 on /api/groups');

// CSRF protection: cross-origin POST/PUT is blocked with 403.
for (const [fn, url, method] of [
  [groupsPost, 'https://example.test/api/groups', 'POST'],
  [privatePut, 'https://example.test/api/private', 'PUT'],
  [authLogoutPost, 'https://example.test/api/auth/logout', 'POST'],
  [authPingPost, 'https://example.test/api/auth/ping', 'POST']
]) {
  res = await fn({
    env,
    request: req(url, { method, headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' }, aliceSessionCookie1)
  });
  assert.equal(res.status, 403, `cross-origin ${method} ${url} must be 403`);
}

// Security headers middleware sets no-store + security headers on /api/*.
const mwRes = await securityMiddleware({
  request: new Request('https://example.test/api/private'),
  next: async () => new Response('{}', { status: 200 })
});
assert.equal(mwRes.headers.get('x-content-type-options'), 'nosniff');
assert.equal(mwRes.headers.get('x-frame-options'), 'DENY');
assert.equal(mwRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
assert.equal(mwRes.headers.get('cache-control'), 'no-store, private');
assert.equal(mwRes.headers.get('vary'), 'Cookie');

// 12. Help ticket API: CSRF, validation, newline sanitization, salted IP hash, and 429 rate limit.
res = await helpTicketPost({
  env,
  request: req('https://example.test/api/help-ticket', {
    method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ profileId: 'alice-profile-uuid-0001', displayName: 'Alice', message: 'Hi' })
  })
});
assert.equal(res.status, 403, 'cross-origin help-ticket must be 403');

res = await helpTicketPost({
  env,
  request: req('https://example.test/api/help-ticket', {
    method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ profileId: 'alice-profile-uuid-0001', displayName: 'Alice', email: 'not-an-email', message: 'Hi' })
  })
});
assert.equal(res.status, 400, 'invalid email must be 400');

for (let i = 1; i <= 5; i++) {
  res = await helpTicketPost({
    env,
    request: req('https://example.test/api/help-ticket', {
      method: 'POST',
      headers: { origin: 'https://example.test', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.99' },
      body: JSON.stringify({
        profileId: 'alice-profile-uuid-0001',
        displayName: 'Alice\r\nBcc: evil@example.com',
        email: 'alice@example.com',
        message: 'Ticket #' + i,
        shareScope: 'groups'
      })
    })
  });
  assert.equal(res.status, 200, `ticket #${i} should succeed`);
}
// 6th ticket in the same hour from same IP hash is rate-limited (429).
res = await helpTicketPost({
  env,
  request: req('https://example.test/api/help-ticket', {
    method: 'POST',
    headers: { origin: 'https://example.test', 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.99' },
    body: JSON.stringify({ profileId: 'alice-profile-uuid-0001', displayName: 'Alice', message: 'Spam #6' })
  })
});
assert.equal(res.status, 429, '6th help ticket in 1 hour must be 429');
const savedTicket = sqlite.prepare('SELECT display_name, ip_hash FROM help_tickets LIMIT 1').get();
assert.equal(/[\r\n]/.test(savedTicket.display_name), false, 'newlines stripped from displayName');
assert.equal(savedTicket.ip_hash, await hashIp(env, '203.0.113.99'));
assert.equal(JSON.stringify(sqlite.prepare('SELECT * FROM help_tickets').all()).includes('203.0.113.99'), false, 'raw IP never stored in help_tickets');

// 13. reset-profile & restore-backup: CSRF 403 and D1 account-ownership protection.
const envWithGh = { ...env, GITHUB_TOKEN: 'test-token' };
for (const [fn, path] of [
  [resetProfilePost, '/api/reset-profile'],
  [restoreBackupPost, '/api/restore-backup']
]) {
  // Cross-origin blocked.
  res = await fn({
    env: envWithGh,
    request: req('https://example.test' + path, {
      method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: 'alice-profile-uuid-0001' })
    })
  });
  assert.equal(res.status, 403, `cross-origin ${path} must be 403`);

  // Unauthenticated caller cannot reset/restore Alice's D1-linked profileId.
  res = await fn({
    env: envWithGh,
    request: req('https://example.test' + path, {
      method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: 'alice-profile-uuid-0001' })
    })
  });
  assert.equal(res.status, 403, `unauthenticated ${path} on D1-owned profile must be 403`);

  // Wrong signed-in user (Bob) cannot reset/restore Alice's D1-linked profileId.
  res = await fn({
    env: envWithGh,
    request: req('https://example.test' + path, {
      method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: 'alice-profile-uuid-0001' })
    }, bobCookie)
  });
  assert.equal(res.status, 403, `wrong-user ${path} on D1-owned profile must be 403`);
}

// 14. backup-profile & submit-profile: CSRF 403, community-only scope, and D1 ownership.
res = await backupProfilePost({
  env: envWithGh,
  request: req('https://example.test/api/backup-profile', {
    method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ profileId: 'alice-profile-uuid-0001' })
  })
});
assert.equal(res.status, 403, 'cross-origin /api/backup-profile must be 403');

res = await backupProfilePost({
  env: envWithGh,
  request: req('https://example.test/api/backup-profile', {
    method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ profileId: 'alice-profile-uuid-0001' })
  }, bobCookie)
});
assert.equal(res.status, 403, 'wrong-user /api/backup-profile on D1-owned profile must be 403');

res = await submitProfilePost({
  env: envWithGh,
  request: req('https://example.test/api/submit-profile', {
    method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
    body: JSON.stringify({ consent: true, shareScope: 'community', profileId: 'alice-profile-uuid-0001', profile: { name: 'Alice' }, progress: [] })
  })
});
assert.equal(res.status, 403, 'cross-origin /api/submit-profile must be 403');

res = await submitProfilePost({
  env: envWithGh,
  request: req('https://example.test/api/submit-profile', {
    method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ consent: true, shareScope: 'groups', profileId: 'alice-profile-uuid-0001', profile: { name: 'Alice' }, progress: [] })
  }, aliceCookie)
});
assert.equal(res.status, 403, 'groups-only shareScope must not be submitted to public GitHub');

res = await submitProfilePost({
  env: envWithGh,
  request: req('https://example.test/api/submit-profile', {
    method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ consent: true, shareScope: 'community', profileId: 'alice-profile-uuid-0001', profile: { name: 'Alice' }, progress: [] })
  }, bobCookie)
});
assert.equal(res.status, 403, 'wrong-user /api/submit-profile on D1-owned profile must be 403');

// 15. /api/groups returns structured JSON 500 (not unhandled throw) when D1 schema is outdated.
const staleDb = new DatabaseSync(':memory:');
staleDb.exec('CREATE TABLE groups (group_id TEXT PRIMARY KEY, name TEXT NOT NULL)');
const staleEnv = { DB: makeD1(staleDb), GOOGLE_CLIENT_SECRET: 'test-hmac-secret' };
res = await groupsPost({
  env: staleEnv,
  request: req('https://example.test/api/groups', {
    method: 'POST', headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'create', name: 'Livi & Dad test grp', visibility: 'private', joinMode: 'approval' })
  }, aliceCookie)
});
assert.equal(res.status, 500);
out = await jsonBody(res);
assert.equal(out.ok, false);
assert.equal(out.code, 'db_schema_mismatch');

console.log('SQLite additive migrations (0001->0005), auth metadata, help tickets, and security tests OK');
