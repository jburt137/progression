/* Cloudflare Pages Function: POST /api/submit-profile
   Stores one consented profile as a JSON file in GitHub via the
   Contents API. The GitHub token exists only as a server-side
   Cloudflare secret/environment variable; it is never sent to or
   stored in the browser.

   Required env: GITHUB_TOKEN
   Optional env: GITHUB_OWNER (default jburt137),
                 GITHUB_REPO (default progression),
                 GITHUB_BRANCH (default main),
                 GITHUB_PROFILES_DIR (default data/profiles)
*/

import { assertSameOrigin, currentUser, userFileId } from '../_auth.js';

const MAX_BODY_BYTES = 256 * 1024;
const MAX_PROGRESS_KEYS = 2000;
const FORBIDDEN_KEYS = new Set([
  'email', 'emailaddress', 'ip', 'ipaddress', 'remoteaddr', 'signinip', 'lastsigninip', 'iphash', 'lastiphash',
  'fullname', 'full_name', 'realname', 'real_name',
  'accountid', 'sessionid', 'invitecode', 'authmeta', 'geocity', 'georegion'
]);

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
function bad(message) { return json(400, { ok: false, error: message }); }
function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function hasForbiddenKey(value, depth = 0) {
  if (!isObject(value) || depth > 4) return false;
  return Object.entries(value).some(([k, v]) =>
    FORBIDDEN_KEYS.has(k.toLowerCase().replace(/[^a-z_]/g, '')) || hasForbiddenKey(v, depth + 1));
}
function cleanText(value, label, max) {
  if (value == null) return '';
  if (typeof value !== 'string') throw new Error(label + ' must be text');
  const text = value.trim().replace(/\s+/g, ' ');
  if (text.length > max) throw new Error(label + ' is too long');
  if (/[\u0000-\u001f\u007f<>]/.test(text)) throw new Error(label + ' contains unsupported characters');
  return text;
}
function cleanProgress(value) {
  if (value == null) return [];
  let keys;
  if (Array.isArray(value)) keys = value;
  else if (isObject(value)) keys = Object.keys(value).filter(k => value[k]);
  else throw new Error('progress must be an object or array');
  if (keys.length > MAX_PROGRESS_KEYS) throw new Error('too many progress entries');
  const keyPattern = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
  const unique = [...new Set(keys)];
  for (const key of unique) {
    if (typeof key !== 'string' || key.length > 180 || !keyPattern.test(key)) {
      throw new Error('invalid progress entry key');
    }
  }
  return unique.sort();
}
function cleanMeta(value, progress) {
  if (value == null) return {};
  if (!isObject(value)) throw new Error('meta must be an object');
  const allowed = new Set(progress);
  const out = {};
  for (const [key, item] of Object.entries(value).slice(0, MAX_PROGRESS_KEYS)) {
    if (!allowed.has(key) || !isObject(item)) continue;
    const clean = {};
    for (const field of ['firstDate', 'lastDate']) {
      if (item[field] == null || item[field] === '') continue;
      const date = cleanText(item[field], 'meta date', 20);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('invalid meta date');
      clean[field] = date;
    }
    if (item.times != null) {
      const times = Number(item.times);
      if (!Number.isInteger(times) || times < 0 || times > 100000) throw new Error('invalid meta times');
      if (times > 0) clean.times = times;
    }
    if (Object.keys(clean).length) out[key] = clean;
  }
  return out;
}
function cleanSummary(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 250) throw new Error('invalid summary');
  return value.map(item => {
    if (!isObject(item)) throw new Error('invalid summary');
    const universe = cleanText(item.universe, 'summary universe', 80);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(universe)) throw new Error('invalid summary universe');
    const domains = Array.isArray(item.domains) ? item.domains.slice(0, 10).map(d => {
      const domain = cleanText(d, 'summary domain', 80);
      if (!/^[a-z0-9][a-z0-9-]*$/.test(domain)) throw new Error('invalid summary domain');
      return domain;
    }) : [];
    const pct = Number(item.pct), done = Number(item.done), total = Number(item.total);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100 ||
        !Number.isInteger(done) || done < 0 || done > 100000 ||
        !Number.isInteger(total) || total < 0 || total > 100000 || done > total) {
      throw new Error('invalid summary numbers');
    }
    return { universe, domains, pct: Math.round(pct * 10) / 10, done, total };
  });
}
function cleanConfig(env) {
  const config = {
    token: typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '',
    owner: env.GITHUB_OWNER || 'jburt137',
    repo: env.GITHUB_REPO || 'progression',
    branch: env.GITHUB_BRANCH || 'main',
    dir: (env.GITHUB_PROFILES_DIR || 'data/profiles').replace(/^\/+|\/+$/g, '')
  };
  if (!config.token) return null;
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(config.owner) ||
      !/^[A-Za-z0-9._-]{1,100}$/.test(config.repo) ||
      !/^[A-Za-z0-9._/-]{1,200}$/.test(config.branch) || config.branch.includes('..') ||
      !/^[A-Za-z0-9._/-]{1,200}$/.test(config.dir) || config.dir.includes('..')) {
    throw new Error('backend GitHub configuration is invalid');
  }
  return config;
}
function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
function decodeBase64Utf8(text) {
  const binary = atob(String(text || '').replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function githubHeaders(token) {
  return {
    authorization: 'Bearer ' + token,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'Progression profile submitter'
  };
}

export async function onRequestPost({ request, env }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  let config;
  try { config = cleanConfig(env || {}); }
  catch (e) { return json(503, { ok: false, code: 'backend_not_configured', error: e.message }); }
  if (!config) {
    return json(503, {
      ok: false,
      code: 'backend_not_configured',
      error: 'Profile storage backend is not configured yet. Download your data as a CSV and upload it later.'
    });
  }

  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) return json(413, { ok: false, error: 'submission is too large' });
  let body;
  try { body = await request.json(); }
  catch { return bad('request body must be JSON'); }
  if (!isObject(body)) return bad('request body must be a JSON object');
  if (body.consent !== true) return json(403, { ok: false, error: 'consent is required' });
  if (body.shareScope !== 'community') return json(403, { ok: false, error: 'community share scope is required for public profile storage' });
  if (hasForbiddenKey(body)) return bad('email, IP address, and full-name fields are not accepted');
  if (!isObject(body.profile)) return bad('profile is required');

  let profile, progress, summary, profileId, meta;
  try {
    profile = {
      name: cleanText(body.profile.name, 'display name', 40),
      city: cleanText(body.profile.city, 'city', 60),
      region: cleanText(body.profile.region, 'state / region / country', 60)
    };
    progress = cleanProgress(body.progress);
    meta = cleanMeta(body.meta, progress);
    summary = cleanSummary(body.summary);
    profileId = body.profileId == null || body.profileId === ''
      ? crypto.randomUUID()
      : cleanText(body.profileId, 'profile ID', 80);
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(profileId)) throw new Error('invalid profile ID');
  } catch (e) { return bad(e.message); }

  if (env && env.DB) {
    try {
      const ownerRow = await env.DB.prepare('SELECT account_id FROM accounts WHERE profile_id = ?').bind(profileId).first();
      if (ownerRow) {
        const u = await currentUser(env, request);
        const me = u ? await userFileId(u.sub) : null;
        if (!me || me !== ownerRow.account_id) {
          return json(403, { ok: false, error: 'Sign in as the owner of this profile to update it.' });
        }
      }
    } catch { /* Graceful fallback before accounts table exists. */ }
  }

  const path = config.dir + '/' + profileId + '.json';
  const apiPath = path.split('/').map(encodeURIComponent).join('/');
  const apiUrl = 'https://api.github.com/repos/' + encodeURIComponent(config.owner) + '/' +
    encodeURIComponent(config.repo) + '/contents/' + apiPath;
  const headers = githubHeaders(config.token);

  let existingSha = null;
  let submittedAt = null;
  let priorRecord = null;
  const existingResponse = await fetch(apiUrl + '?ref=' + encodeURIComponent(config.branch), { headers });
  if (existingResponse.status === 200) {
    const existing = await existingResponse.json();
    existingSha = existing.sha || null;
    try {
      priorRecord = JSON.parse(decodeBase64Utf8(existing.content));
      if (typeof priorRecord.submittedAt === 'string') submittedAt = priorRecord.submittedAt;
    } catch { /* A malformed prior file is replaced, preserving only its SHA. */ }
  } else if (existingResponse.status !== 404) {
    return json(502, { ok: false, error: 'GitHub could not check the existing profile file' });
  }

  const priorProgress = priorRecord && Array.isArray(priorRecord.progress) ? priorRecord.progress : [];
  if (priorProgress.length > 0 && progress.length === 0 && body.allowEmptyOverwrite !== true) {
    return json(409, {
      ok: false,
      code: 'empty_overwrite_blocked',
      error: 'Empty progress would overwrite a stored profile with ' + priorProgress.length + ' entries. Pull/merge first, or explicitly confirm clearing it.',
      existingProgressCount: priorProgress.length,
      existingUpdatedAt: typeof priorRecord.updatedAt === 'string' ? priorRecord.updatedAt : null
    });
  }
  const baseUpdatedAt = typeof body.baseUpdatedAt === 'string' ? body.baseUpdatedAt : '';
  const priorUpdatedAt = priorRecord && typeof priorRecord.updatedAt === 'string' ? priorRecord.updatedAt : '';
  if (priorUpdatedAt && baseUpdatedAt && priorUpdatedAt > baseUpdatedAt) {
    const incoming = new Set(progress);
    const wouldRemove = priorProgress.some(key => !incoming.has(key));
    if (wouldRemove && body.allowEmptyOverwrite !== true) {
      return json(409, {
        ok: false,
        code: 'stale_profile',
        error: 'Stored profile is newer than this browser copy. Pull and merge before pushing.',
        existingProgressCount: priorProgress.length,
        existingUpdatedAt: priorUpdatedAt
      });
    }
  }

  const now = new Date().toISOString();
  const record = {
    schemaVersion: 1,
    profileId,
    consent: true,
    shareScope: body.shareScope,
    profile,
    progress,
    meta,
    summary,
    submittedAt: submittedAt || now,
    updatedAt: now
  };
  const payload = {
    message: (existingSha ? 'Update' : 'Add') + ' consented Progression profile ' + profileId,
    content: encodeBase64Utf8(JSON.stringify(record, null, 2) + '\n'),
    branch: config.branch
  };
  if (existingSha) payload.sha = existingSha;

  const writeResponse = await fetch(apiUrl, {
    method: 'PUT',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!writeResponse.ok) {
    return json(502, { ok: false, error: 'GitHub could not store the profile file' });
  }
  const result = await writeResponse.json();
  return json(existingSha ? 200 : 201, {
    ok: true,
    profileId,
    path,
    url: result.content && result.content.html_url || null,
    commitUrl: result.commit && result.commit.html_url || null,
    updated: !!existingSha,
    updatedAt: now
  });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
