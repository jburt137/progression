/* Private per-user data sync.
   Primary storage: Cloudflare D1 SQLite (env.DB, accounts table from 0003_groups_v2.sql).
   Reads fall back once to legacy user_data or GitHub private repo if no accounts row exists yet.
   Groups are stored separately in D1 via /api/groups, never duplicated inside account data. */
import { assertSameOrigin, currentUser, decodeBase64Utf8, encodeBase64Utf8, json, userFileId } from '../_auth.js';

const MAX_PAYLOAD_BYTES = 500000;

function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.trim().replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, max);
}
function cleanScope(body) {
  const s = body && body.prefs && body.prefs.shareScope;
  if (s === 'private' || s === 'groups' || s === 'community') return s;
  return body && body.profile && body.profile.storeInfo ? 'community' : 'private';
}
function cleanProfileId(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return /^[A-Za-z0-9_-]{8,80}$/.test(s) ? s : null;
}
function countTruthy(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
  let n = 0;
  for (const k of Object.keys(obj)) if (obj[k]) n++;
  return n;
}
function safeParse(str, fallback) {
  try {
    const v = JSON.parse(str);
    return v && typeof v === 'object' ? v : fallback;
  } catch { return fallback; }
}

async function gh(env, path, opts = {}) {
  return fetch('https://api.github.com/repos/' + env.PRIVATE_DATA_REPO + '/contents/' + path, {
    ...opts,
    headers: {
      authorization: 'Bearer ' + env.PRIVATE_DATA_TOKEN,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'Progression private sync',
      ...(opts.headers || {})
    }
  });
}

export async function onRequestGet({ env, request }) {
  const u = await currentUser(env, request);
  if (!u) return json(401, { ok: false, error: 'not signed in' });
  const id = await userFileId(u.sub);

  if (env.DB) {
    const row = await env.DB.prepare(
      'SELECT profile_id, display_name, city, region, share_scope, progress_json, meta_json, prefs_json, custom_lists_json, reset_at, updated_at FROM accounts WHERE account_id = ?'
    ).bind(id).first();
    if (row) {
      const prefs = safeParse(row.prefs_json, {});
      prefs.shareScope = row.share_scope || prefs.shareScope || 'private';
      const customLists = safeParse(row.custom_lists_json, []);
      return json(200, {
        ok: true,
        storage: 'd1',
        data: {
          profileId: row.profile_id || '',
          progress: safeParse(row.progress_json, {}),
          meta: safeParse(row.meta_json, {}),
          profile: {
            name: row.display_name || '',
            city: row.city || '',
            region: row.region || '',
            storeInfo: row.share_scope === 'community'
          },
          prefs,
          customLists: Array.isArray(customLists) ? customLists : [],
          resetAt: row.reset_at || null,
          updatedAt: row.updated_at
        }
      });
    }
    const legacy = await env.DB.prepare('SELECT data FROM user_data WHERE user_id = ?').bind(id).first().catch(() => null);
    if (legacy) {
      const parsed = safeParse(legacy.data, null);
      if (parsed) {
        delete parsed.groups;
        return json(200, { ok: true, storage: 'd1-legacy', data: parsed });
      }
    }
    if (!env.PRIVATE_DATA_TOKEN || !env.PRIVATE_DATA_REPO) {
      return json(200, { ok: true, storage: 'd1', data: null });
    }
  }

  if (!env.PRIVATE_DATA_TOKEN || !env.PRIVATE_DATA_REPO) {
    return json(503, { ok: false, error: 'private storage not configured' });
  }
  const r = await gh(env, 'users/' + id + '.json');
  if (r.status === 404) return json(200, { ok: true, storage: 'github', data: null });
  if (!r.ok) return json(502, { ok: false, error: 'private storage read failed' });
  const f = await r.json();
  const parsed = JSON.parse(decodeBase64Utf8(f.content));
  delete parsed.groups;
  return json(200, { ok: true, storage: 'github', data: parsed, sha: f.sha });
}

export async function onRequestPut({ env, request }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  const u = await currentUser(env, request);
  if (!u) return json(401, { ok: false, error: 'not signed in' });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body) || JSON.stringify(body).length > MAX_PAYLOAD_BYTES) {
    return json(400, { ok: false, error: 'invalid or too large' });
  }
  const id = await userFileId(u.sub);
  const now = new Date().toISOString();

  if (env.DB) {
    const existing = await env.DB.prepare('SELECT progress_json FROM accounts WHERE account_id = ?').bind(id).first();
    const oldCount = existing ? countTruthy(safeParse(existing.progress_json, {})) : 0;
    const newProgress = body.progress && typeof body.progress === 'object' && !Array.isArray(body.progress) ? body.progress : {};
    const newCount = countTruthy(newProgress);
    if (oldCount > 0 && newCount === 0 && !body.allowEmpty) {
      return json(409, { ok: false, error: 'empty_overwrite_blocked' });
    }
    const profile = body.profile && typeof body.profile === 'object' ? body.profile : {};
    const prefs = body.prefs && typeof body.prefs === 'object' && !Array.isArray(body.prefs) ? { ...body.prefs } : {};
    const shareScope = cleanScope(body);
    prefs.shareScope = shareScope;
    const meta = body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta) ? body.meta : {};
    const customLists = Array.isArray(body.customLists) ? body.customLists : [];
    const profileId = cleanProfileId(body.profileId);
    const resetAt = typeof body.resetAt === 'string' ? body.resetAt.slice(0, 40) : null;
    // A blank display name/city/region from a stale or freshly-reset client
    // must not erase the stored value. Only an explicit profile save
    // (allowBlankProfile) or a full reset (allowEmpty) may clear them.
    const allowBlank = body.allowEmpty || body.allowBlankProfile ? 1 : 0;

    await env.DB.prepare(
      `INSERT INTO accounts (account_id, profile_id, display_name, city, region, share_scope, progress_json, meta_json, prefs_json, custom_lists_json, reset_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id) DO UPDATE SET
         profile_id = COALESCE(excluded.profile_id, accounts.profile_id),
         display_name = CASE WHEN ? = 1 OR excluded.display_name <> '' THEN excluded.display_name ELSE accounts.display_name END,
         city = CASE WHEN ? = 1 OR excluded.city <> '' THEN excluded.city ELSE accounts.city END,
         region = CASE WHEN ? = 1 OR excluded.region <> '' THEN excluded.region ELSE accounts.region END,
         share_scope = excluded.share_scope,
         progress_json = excluded.progress_json,
         meta_json = excluded.meta_json,
         prefs_json = excluded.prefs_json,
         custom_lists_json = excluded.custom_lists_json,
         reset_at = COALESCE(excluded.reset_at, accounts.reset_at),
         updated_at = excluded.updated_at`
    ).bind(
      id,
      profileId,
      cleanText(profile.name, 40),
      cleanText(profile.city, 60),
      cleanText(profile.region, 60),
      shareScope,
      JSON.stringify(newProgress),
      JSON.stringify(meta),
      JSON.stringify(prefs),
      JSON.stringify(customLists),
      resetAt,
      now,
      now,
      allowBlank,
      allowBlank,
      allowBlank
    ).run();

    return json(200, { ok: true, storage: 'd1', updatedAt: now });
  }

  if (!env.PRIVATE_DATA_TOKEN || !env.PRIVATE_DATA_REPO) {
    return json(503, { ok: false, error: 'private storage not configured' });
  }
  const path = 'users/' + id + '.json';
  const cur = await gh(env, path);
  let sha = null;
  if (cur.ok) {
    const f = await cur.json();
    sha = f.sha;
    const old = JSON.parse(decodeBase64Utf8(f.content));
    const oldCount = countTruthy(old.progress);
    const newCount = countTruthy(body.progress);
    if (oldCount > 0 && newCount === 0 && !body.allowEmpty) {
      return json(409, { ok: false, error: 'empty_overwrite_blocked' });
    }
    // Same blank-profile guard as D1: keep stored name/city/region unless
    // the client explicitly saved a blank profile or reset.
    if (!body.allowEmpty && !body.allowBlankProfile && old.profile) {
      body.profile = body.profile && typeof body.profile === 'object' ? { ...body.profile } : {};
      for (const f of ['name', 'city', 'region']) {
        if (!cleanText(body.profile[f], 60) && old.profile[f]) body.profile[f] = old.profile[f];
      }
    }
  }
  const cleanBody = { ...body };
  delete cleanBody.groups;
  const content = encodeBase64Utf8(JSON.stringify({ ...cleanBody, updatedAt: now }));
  const r = await gh(env, path, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Private sync', content, ...(sha ? { sha } : {}) })
  });
  if (!r.ok) return json(502, { ok: false, error: 'private storage write failed' });
  return json(200, { ok: true, storage: 'github', updatedAt: now });
}
