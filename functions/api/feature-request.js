/* Cloudflare Pages Function: GET & POST /api/feature-request
   Requires Progression sign-in (Google or Facebook session cookie — users
   never need a GitHub or GitLab account). Throttles to 3 requests per UTC day
   per signed-in user via D1, then creates an issue in GitLab (when
   GITLAB_TOKEN + GITLAB_PROJECT_ID are configured) or GitHub (GITHUB_TOKEN). */
import { assertSameOrigin, currentUser, json, userFileId } from '../_auth.js';
import { cleanLongText, cleanText, hasForbiddenKey, isObject } from './_proposals.js';

export const DAILY_REQUEST_LIMIT = 3;
const VALID_KINDS = new Set(['feature', 'flavor', 'recipe']);
const KIND_META = {
  feature: { prefix: 'Feature request', labels: ['feature-request'] },
  flavor:  { prefix: 'Soda Alchemy flavor request', labels: ['feature-request', 'soda-alchemy', 'flavor-request'] },
  recipe:  { prefix: 'Soda Alchemy recipe request', labels: ['feature-request', 'soda-alchemy', 'recipe-request'] }
};

function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

async function ensureTable(db) {
  if (!db) return;
  try {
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
  } catch { /* ignore if already exists or read-only */ }
}

async function countToday(db, accountId, day) {
  if (!db) return 0;
  await ensureTable(db);
  const row = await db.prepare(
    'SELECT COUNT(*) AS cnt FROM feature_requests WHERE account_id = ? AND created_day = ?'
  ).bind(accountId, day).first();
  return Number(row && row.cnt) || 0;
}

async function createUpstreamIssue(env, { kind, title, details, accountTag }) {
  const meta = KIND_META[kind] || KIND_META.feature;
  const issueTitle = `${meta.prefix}: ${title}`;
  const issueBody = [
    `### ${meta.prefix}`,
    '',
    `**Title:** ${title}`,
    `**Category:** \`${kind}\``,
    `**Submitted by:** Progression signed-in user (\`${accountTag}\`)`,
    '',
    '### Details',
    details
  ].join('\n');

  /* Prefer GitLab if GITLAB_TOKEN + GITLAB_PROJECT_ID are configured. */
  const glToken = typeof env.GITLAB_TOKEN === 'string' ? env.GITLAB_TOKEN.trim() : '';
  const glProject = typeof env.GITLAB_PROJECT_ID === 'string' ? env.GITLAB_PROJECT_ID.trim() : '';
  if (glToken && glProject) {
    const glBase = (typeof env.GITLAB_BASE_URL === 'string' && env.GITLAB_BASE_URL.trim())
      ? env.GITLAB_BASE_URL.trim().replace(/\/+$/, '')
      : 'https://gitlab.com';
    const res = await fetch(`${glBase}/api/v4/projects/${encodeURIComponent(glProject)}/issues`, {
      method: 'POST',
      headers: {
        'PRIVATE-TOKEN': glToken,
        'content-type': 'application/json',
        'user-agent': 'progression-app'
      },
      body: JSON.stringify({
        title: issueTitle,
        description: issueBody,
        labels: meta.labels.join(',')
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Could not create GitLab issue (' + res.status + ').' };
    }
    return { ok: true, provider: 'gitlab', issueNumber: data.iid || data.id || null, issueUrl: data.web_url || '' };
  }

  /* Fallback to GitHub Issues API (uses existing GITHUB_TOKEN secret). */
  const ghToken = typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '';
  if (ghToken) {
    const owner = (env.GITHUB_OWNER || 'jburt137').trim();
    const repo = (env.GITHUB_REPO || 'progression').trim();
    const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${ghToken}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
        'user-agent': 'progression-app',
        'x-github-api-version': '2022-11-28'
      },
      body: JSON.stringify({
        title: issueTitle,
        body: issueBody,
        labels: meta.labels
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Could not create issue (' + res.status + ').' };
    }
    return { ok: true, provider: 'github', issueNumber: data.number || null, issueUrl: data.html_url || '' };
  }

  return { ok: false, status: 503, error: 'Issue tracker backend is not configured yet.' };
}

export async function onRequestGet({ request, env }) {
  const user = await currentUser(env, request);
  if (!user) {
    return json(200, { ok: true, signedIn: false, limit: DAILY_REQUEST_LIMIT, used: 0, remaining: 0 });
  }
  const accountId = await userFileId(user.sub);
  const used = await countToday(env && env.DB, accountId, utcDay());
  return json(200, {
    ok: true,
    signedIn: true,
    limit: DAILY_REQUEST_LIMIT,
    used,
    remaining: Math.max(0, DAILY_REQUEST_LIMIT - used)
  });
}

export async function onRequestPost({ request, env }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-site request rejected' });
  const user = await currentUser(env, request);
  if (!user) {
    return json(401, { ok: false, error: 'Sign in with Google or Facebook to submit a request.' });
  }

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 16 * 1024) return json(413, { ok: false, error: 'Request is too large.' });
    body = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, error: 'Invalid JSON request.' });
  }
  if (!isObject(body) || hasForbiddenKey(body)) {
    return json(400, { ok: false, error: 'Invalid request fields.' });
  }

  let kind, title, details;
  try {
    kind = String(body.kind || 'feature').trim().toLowerCase();
    if (!VALID_KINDS.has(kind)) throw new Error('kind must be feature, flavor, or recipe');
    title = cleanText(body.title, 'title', 120, true);
    details = cleanLongText(body.details || body.description || body.body, 'details', 2000, true);
  } catch (e) {
    return json(400, { ok: false, error: e.message });
  }

  /* The daily limit is shared with every other request area and is
     counted in D1 (see _request-gate.js); without the binding the
     limit cannot be checked, so fail closed instead of filing. */
  if (!env || !env.DB) {
    return json(503, {
      ok: false,
      code: 'request_gate_not_configured',
      error: 'Request limit check is not configured yet, so nothing was submitted.'
    });
  }

  const accountId = await userFileId(user.sub);
  const day = utcDay();
  const used = await countToday(env.DB, accountId, day);
  if (used >= DAILY_REQUEST_LIMIT) {
    return json(429, {
      ok: false,
      error: `Daily limit reached (${DAILY_REQUEST_LIMIT} requests per day). Try again tomorrow!`,
      limit: DAILY_REQUEST_LIMIT,
      used,
      remaining: 0
    });
  }

  const upstream = await createUpstreamIssue(env || {}, {
    kind,
    title,
    details,
    accountTag: accountId.slice(0, 10)
  });
  if (!upstream.ok) {
    return json(upstream.status || 502, { ok: false, error: upstream.error });
  }

  const nowIso = new Date().toISOString();
  if (env && env.DB) {
    await ensureTable(env.DB);
    await env.DB.prepare(
      'INSERT INTO feature_requests (account_id, kind, title, body, issue_url, created_day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(accountId, kind, title, details, upstream.issueUrl || '', day, nowIso).run();
  }

  const newUsed = used + 1;
  return json(201, {
    ok: true,
    provider: upstream.provider,
    issueNumber: upstream.issueNumber,
    issueUrl: upstream.issueUrl,
    limit: DAILY_REQUEST_LIMIT,
    used: newUsed,
    remaining: Math.max(0, DAILY_REQUEST_LIMIT - newUsed)
  });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
