/* Shared request gate for every Progression request area that files
   something upstream (a GitHub issue or pull request): the feature
   request form (/api/feature-request, which logs its own rows), item
   proposals, progression proposals, and API List Add approval issues.

   One shared budget per signed-in account: at most 3 requests per
   UTC day across ALL of those areas, counted in the same D1 table
   the feature-request endpoint already uses (feature_requests,
   migration 0006). Signed out is rejected before the body is read,
   so nothing can be filed anonymously; without a D1 binding the
   gate fails closed, because the limit could not be checked.

   A slot is reserved with a single INSERT ... SELECT ... WHERE
   count < limit statement, so concurrent submits cannot race past
   the limit. Call release() when nothing was actually filed
   (upstream failed, or an API-add batch turned out to be a
   duplicate) so a failed submit does not burn the user's budget;
   call complete(url) to record the filed issue/PR URL on the row.
   The log row stores only the hashed account id (userFileId), the
   request kind, a short title, and the filed URL: no email, name,
   IP, or request details. */
import { assertSameOrigin, currentUser, json, userFileId } from '../_auth.js';

export const REQUEST_DAILY_LIMIT = 3;
export const GATE_KINDS = new Set(['propose-item', 'propose-progression', 'api-add']);

export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export async function ensureRequestTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS feature_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      issue_url TEXT NOT NULL DEFAULT '',
      created_day TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`
  ).run();
  await db.prepare(
    'CREATE INDEX IF NOT EXISTS idx_feature_requests_user_day ON feature_requests(account_id, created_day)'
  ).run();
}

export async function countRequestsToday(db, accountId, day = utcDay()) {
  await ensureRequestTable(db);
  const row = await db.prepare(
    'SELECT COUNT(*) AS cnt FROM feature_requests WHERE account_id = ? AND created_day = ?'
  ).bind(accountId, day).first();
  return Number(row && row.cnt) || 0;
}

/* Same-origin + signed-in check, run before the request body is
   read so a signed-out request is refused no matter what it holds. */
export async function requireRequestUser(env, request) {
  if (!assertSameOrigin(request)) {
    return { response: json(403, { ok: false, code: 'cross_origin', error: 'cross-site request rejected' }) };
  }
  const user = await currentUser(env, request);
  if (!user || !user.sub) {
    return {
      response: json(401, {
        ok: false,
        code: 'sign_in_required',
        error: 'Sign in to Progression to submit a request. Requests are limited to ' +
          REQUEST_DAILY_LIMIT + ' per user per day across all request areas.'
      })
    };
  }
  return { user, accountId: await userFileId(user.sub) };
}

/* Reserve one slot from the shared daily budget in feature_requests.
   Fails closed (503) when D1 is missing or errors, and returns 429
   once the day's budget across every request area is spent. */
export async function reserveRequestSlot(env, accountId, kind, title) {
  if (!GATE_KINDS.has(kind)) {
    return { response: json(400, { ok: false, error: 'unknown request kind' }) };
  }
  if (!env || !env.DB) {
    return {
      response: json(503, {
        ok: false,
        code: 'request_gate_not_configured',
        error: 'Request limit check is not configured yet, so nothing was submitted.'
      })
    };
  }
  const day = utcDay();
  const nowIso = new Date().toISOString();
  let inserted;
  try {
    await ensureRequestTable(env.DB);
    inserted = await env.DB.prepare(
      `INSERT INTO feature_requests (account_id, kind, title, body, issue_url, created_day, created_at)
       SELECT ?, ?, ?, '', '', ?, ?
       WHERE (SELECT COUNT(*) FROM feature_requests
              WHERE account_id = ? AND created_day = ?) < ?`
    ).bind(accountId, kind, String(title || '').slice(0, 160), day, nowIso,
      accountId, day, REQUEST_DAILY_LIMIT).run();
  } catch {
    return {
      response: json(503, {
        ok: false,
        code: 'request_gate_not_configured',
        error: 'Request limit check is unavailable, so nothing was submitted.'
      })
    };
  }
  const changes = inserted && inserted.meta ? Number(inserted.meta.changes) || 0 : 0;
  if (!changes) {
    const used = await countRequestsToday(env.DB, accountId, day).catch(() => REQUEST_DAILY_LIMIT);
    return {
      response: json(429, {
        ok: false,
        code: 'request_limit',
        error: 'Daily limit reached (' + REQUEST_DAILY_LIMIT +
          ' requests per day across all request areas). Try again tomorrow!',
        limit: REQUEST_DAILY_LIMIT,
        used,
        remaining: 0
      })
    };
  }
  const used = await countRequestsToday(env.DB, accountId, day).catch(() => null);
  let released = false;
  return {
    ok: true,
    limit: REQUEST_DAILY_LIMIT,
    used,
    remaining: used == null ? null : Math.max(0, REQUEST_DAILY_LIMIT - used),
    async release() {
      if (released) return;
      released = true;
      try {
        await env.DB.prepare(
          `DELETE FROM feature_requests
           WHERE id = (SELECT MAX(id) FROM feature_requests
                       WHERE account_id = ? AND kind = ? AND created_at = ?)`
        ).bind(accountId, kind, nowIso).run();
      } catch { /* a stuck row only tightens the limit until tomorrow */ }
    },
    async complete(issueUrl) {
      try {
        await env.DB.prepare(
          `UPDATE feature_requests SET issue_url = ?
           WHERE id = (SELECT MAX(id) FROM feature_requests
                       WHERE account_id = ? AND kind = ? AND created_at = ?)`
        ).bind(String(issueUrl || ''), accountId, kind, nowIso).run();
      } catch { /* the row already counts; the URL is bookkeeping */ }
    }
  };
}

/* Gate one upstream-filing request end to end: sign-in first, then
   (after the caller has validated its body) a reserved slot. */
export async function gateRequest(env, request) {
  const auth = await requireRequestUser(env, request);
  if (auth.response) return auth;
  return {
    ...auth,
    reserve: (kind, title) => reserveRequestSlot(env, auth.accountId, kind, title)
  };
}
