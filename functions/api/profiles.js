/* Cloudflare Pages Function: GET /api/profiles
   Reads consented profile JSON files from GitHub and returns public
   summaries for the People section. The GitHub token exists only as a
   server-side Cloudflare secret/environment variable.

   Required env: GITHUB_TOKEN
   Optional env: GITHUB_OWNER (default jburt137),
                 GITHUB_REPO (default progression),
                 GITHUB_BRANCH (default main),
                 GITHUB_PROFILES_DIR (default data/profiles)
*/

const MAX_PROFILES = 100;
const MAX_PROGRESS_KEYS = 2000;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const text = value.trim().replace(/\s+/g, ' ');
  return text.length <= max && !/[\u0000-\u001f\u007f<>]/.test(text) ? text : '';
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
function githubHeaders(token) {
  return {
    authorization: 'Bearer ' + token,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'Progression profile reader'
  };
}
function decodeBase64Utf8(text) {
  const binary = atob(String(text || '').replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function publicProfile(record, byId) {
  if (!isObject(record) || record.consent !== true || !isObject(record.profile)) return null;
  if (!byId && record.demo !== true && record.shareScope !== 'community') return null;
  const profileId = cleanText(record.profileId, 80);
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(profileId)) return null;
  const keyPattern = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
  const progress = Array.isArray(record.progress)
    ? [...new Set(record.progress.filter(k => typeof k === 'string' && k.length <= 180 && keyPattern.test(k)))].slice(0, MAX_PROGRESS_KEYS).sort()
    : [];
  const summary = Array.isArray(record.summary) ? record.summary.slice(0, 250).flatMap(item => {
    if (!isObject(item)) return [];
    const universe = cleanText(item.universe, 80);
    const pct = Number(item.pct), done = Number(item.done), total = Number(item.total);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(universe) || !Number.isFinite(pct) || pct < 0 || pct > 100 ||
        !Number.isInteger(done) || !Number.isInteger(total) || done < 0 || total < 0 || done > total) return [];
    const domains = Array.isArray(item.domains)
      ? item.domains.slice(0, 10).map(d => cleanText(d, 80)).filter(d => /^[a-z0-9][a-z0-9-]*$/.test(d))
      : [];
    return [{ universe, domains, pct: Math.round(pct * 10) / 10, done, total }];
  }) : [];
  const allowed = new Set(progress);
  const meta = {};
  if (isObject(record.meta)) {
    for (const [key, item] of Object.entries(record.meta).slice(0, MAX_PROGRESS_KEYS)) {
      if (!allowed.has(key) || !isObject(item)) continue;
      const clean = {};
      for (const field of ['firstDate', 'lastDate']) {
        const date = cleanText(item[field], 20);
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) clean[field] = date;
      }
      const times = Number(item.times);
      if (Number.isInteger(times) && times > 0 && times <= 100000) clean.times = times;
      if (Object.keys(clean).length) meta[key] = clean;
    }
  }
  return {
    schemaVersion: 1,
    profileId,
    consent: true,
    demo: record.demo === true,
    shareScope: record.shareScope === 'community' || record.shareScope === 'groups' ? record.shareScope : '',
    profile: {
      name: cleanText(record.profile.name, 40),
      city: cleanText(record.profile.city, 60),
      region: cleanText(record.profile.region, 60)
    },
    progress,
    meta,
    summary,
    submittedAt: cleanText(record.submittedAt, 40),
    updatedAt: cleanText(record.updatedAt, 40)
  };
}

export async function onRequestGet({ env, request }) {
  const wantId = request ? new URL(request.url).searchParams.get('id') : null;
  let config;
  try { config = cleanConfig(env || {}); }
  catch (e) { return json(503, { ok: false, code: 'backend_not_configured', error: e.message }); }
  if (!config) {
    return json(503, {
      ok: false,
      code: 'backend_not_configured',
      error: 'Profile storage backend is not configured yet.'
    });
  }

  const headers = githubHeaders(config.token);
  if (wantId) {
    if (!/^[A-Za-z0-9_-]{8,80}$/.test(wantId)) return json(200, { ok: true, profiles: [] });
    const filePath = config.dir + '/' + wantId + '.json';
    const fileApiPath = filePath.split('/').map(encodeURIComponent).join('/');
    const fileUrl = 'https://api.github.com/repos/' + encodeURIComponent(config.owner) + '/' +
      encodeURIComponent(config.repo) + '/contents/' + fileApiPath +
      '?ref=' + encodeURIComponent(config.branch);
    const response = await fetch(fileUrl, { headers });
    if (response.status === 404) return json(200, { ok: true, profiles: [] });
    if (!response.ok) return json(502, { ok: false, error: 'GitHub could not read profile file' });
    try {
      const payload = await response.json();
      const record = JSON.parse(decodeBase64Utf8(payload.content));
      const profile = publicProfile(record, record.profileId === wantId);
      return json(200, { ok: true, profiles: profile ? [profile] : [] });
    } catch {
      return json(200, { ok: true, profiles: [] });
    }
  }

  const apiPath = config.dir.split('/').map(encodeURIComponent).join('/');
  const listUrl = 'https://api.github.com/repos/' + encodeURIComponent(config.owner) + '/' +
    encodeURIComponent(config.repo) + '/contents/' + apiPath +
    '?ref=' + encodeURIComponent(config.branch);
  const listResponse = await fetch(listUrl, { headers });
  if (listResponse.status === 404) return json(200, { ok: true, profiles: [] });
  if (!listResponse.ok) return json(502, { ok: false, error: 'GitHub could not list profile files' });

  const listing = await listResponse.json();
  if (!Array.isArray(listing)) return json(502, { ok: false, error: 'GitHub returned an invalid profile listing' });
  const files = listing
    .filter(item => isObject(item) && item.type === 'file' && typeof item.name === 'string' && item.name.endsWith('.json'))
    .slice(0, MAX_PROFILES);

  const profiles = [];
  for (const file of files) {
    const filePath = config.dir + '/' + file.name;
    const fileApiPath = filePath.split('/').map(encodeURIComponent).join('/');
    const fileUrl = 'https://api.github.com/repos/' + encodeURIComponent(config.owner) + '/' +
      encodeURIComponent(config.repo) + '/contents/' + fileApiPath +
      '?ref=' + encodeURIComponent(config.branch);
    const response = await fetch(fileUrl, { headers });
    if (!response.ok) continue;
    try {
      const payload = await response.json();
      const record = JSON.parse(decodeBase64Utf8(payload.content));
      const profile = publicProfile(record, !!wantId && record.profileId === wantId);
      if (profile) profiles.push(profile);
    } catch { /* Skip malformed profile files rather than failing the People list. */ }
  }
  profiles.sort((a, b) => (a.profile.name || '').localeCompare(b.profile.name || ''));
  return json(200, { ok: true, profiles: wantId ? profiles.filter(p => p.profileId === wantId) : profiles });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
