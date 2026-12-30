/* Shared contribution handling for Cloudflare Pages Functions.
   Item additions become GitHub pull requests. New progressions become
   structured GitHub issues. Nothing is committed directly to main. */

const MAX_BODY_BYTES = 64 * 1024;
const FORBIDDEN_KEYS = new Set([
  'email', 'emailaddress', 'ip', 'ipaddress', 'remoteaddr',
  'fullname', 'full_name', 'realname', 'real_name'
]);
const TYPE_BY_DIMENSION = {
  'movies-tv': 'movie',
  'tv-streaming': 'tv',
  movies: 'movie',
  tv: 'tv',
  books: 'book',
  'comic-books': 'comic',
  'video-games': 'video game',
  'short-stories': 'short story',
  'old-testament': 'book',
  'new-testament': 'book'
};

export function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
export function bad(message) { return json(400, { ok: false, error: message }); }
export function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
export function hasForbiddenKey(value, depth = 0) {
  if (!isObject(value) || depth > 4) return false;
  return Object.entries(value).some(([k, v]) =>
    FORBIDDEN_KEYS.has(k.toLowerCase().replace(/[^a-z_]/g, '')) || hasForbiddenKey(v, depth + 1));
}
export function cleanText(value, label, max, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string') throw new Error(label + ' must be text');
  const text = value.trim().replace(/\s+/g, ' ');
  if (required && !text) throw new Error(label + ' is required');
  if (text.length > max) throw new Error(label + ' is too long');
  if (/[\u0000-\u001f\u007f<>]/.test(text)) throw new Error(label + ' contains unsupported characters');
  return text;
}
export function cleanLongText(value, label, max, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string') throw new Error(label + ' must be text');
  const text = value.trim().replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ');
  if (required && !text) throw new Error(label + ' is required');
  if (text.length > max) throw new Error(label + ' is too long');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/.test(text)) {
    throw new Error(label + ' contains unsupported characters');
  }
  return text;
}
export function cleanSlug(value, label) {
  const slug = cleanText(value, label, 80, true);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(label + ' is invalid');
  return slug;
}
export function cleanList(value, label, maxItems, maxLength) {
  let items;
  if (value == null) items = [];
  else if (Array.isArray(value)) items = value;
  else if (typeof value === 'string') items = value.split(/\n|,/);
  else throw new Error(label + ' must be a list');
  const cleaned = [...new Set(items.map(item => cleanText(item, label, maxLength)).filter(Boolean))];
  if (cleaned.length > maxItems) throw new Error(label + ' has too many entries');
  return cleaned;
}
function cleanConfig(env) {
  const config = {
    token: typeof env.GITHUB_TOKEN === 'string' ? env.GITHUB_TOKEN.trim() : '',
    owner: env.GITHUB_OWNER || 'jburt137',
    repo: env.GITHUB_REPO || 'progression',
    branch: env.GITHUB_BRANCH || 'main'
  };
  if (!config.token) return null;
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(config.owner) ||
      !/^[A-Za-z0-9._-]{1,100}$/.test(config.repo) ||
      !/^[A-Za-z0-9._/-]{1,200}$/.test(config.branch) || config.branch.includes('..')) {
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
function githubHeaders(config, withBody = false) {
  const headers = {
    authorization: 'Bearer ' + config.token,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'Progression contribution submitter'
  };
  if (withBody) headers['content-type'] = 'application/json';
  return headers;
}
function repoApi(config, path) {
  return 'https://api.github.com/repos/' + encodeURIComponent(config.owner) + '/' +
    encodeURIComponent(config.repo) + path;
}
async function githubJson(config, path, options = {}) {
  const response = await fetch(repoApi(config, path), {
    ...options,
    headers: { ...githubHeaders(config, !!options.body), ...(options.headers || {}) }
  });
  let data = null;
  try { data = await response.json(); } catch { /* handled by caller */ }
  return { response, data };
}
function contentsPath(path) {
  return '/contents/' + path.split('/').map(encodeURIComponent).join('/');
}
async function getRepoFile(config, path, ref) {
  const { response, data } = await githubJson(
    config, contentsPath(path) + '?ref=' + encodeURIComponent(ref));
  if (!response.ok || !data || typeof data.content !== 'string' || !data.sha) return null;
  return { sha: data.sha, text: decodeBase64Utf8(data.content) };
}
async function putRepoFile(config, path, branch, sha, text, message) {
  const { response, data } = await githubJson(config, contentsPath(path), {
    method: 'PUT',
    body: JSON.stringify({ message, content: encodeBase64Utf8(text), branch, sha })
  });
  return response.ok ? data : null;
}
function markdown(value) {
  return String(value || '').replace(/([\\`*_{}\[\]()#+\-.!|])/g, '\\$1');
}
function slugify(title) {
  return title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/g, '');
}

export async function readProposalBody(request, env) {
  let config;
  try { config = cleanConfig(env || {}); }
  catch (e) { return { response: json(503, { ok: false, code: 'backend_not_configured', error: e.message }) }; }
  if (!config) {
    return { response: json(503, {
      ok: false,
      code: 'backend_not_configured',
      error: 'Contribution backend is not configured yet. Download the proposal JSON and submit it later.'
    }) };
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) return { response: json(413, { ok: false, error: 'proposal is too large' }) };
  let body;
  try { body = await request.json(); }
  catch { return { response: bad('request body must be JSON') }; }
  if (!isObject(body)) return { response: bad('request body must be a JSON object') };
  if (hasForbiddenKey(body)) return { response: bad('email, IP address, and full-name fields are not accepted') };
  return { config, body };
}

export async function createIssue(config, title, body, labels, assignees) {
  const payload = { title, body, labels };
  if (assignees && assignees.length) payload.assignees = assignees;
  let result = await githubJson(config, '/issues', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  // Labels/assignees may not exist yet in a fresh repository; retry plain.
  if (!result.response.ok && result.response.status === 422 &&
      ((labels && labels.length) || (assignees && assignees.length))) {
    result = await githubJson(config, '/issues', {
      method: 'POST',
      body: JSON.stringify({ title, body })
    });
  }
  if (!result.response.ok || !result.data || !result.data.html_url) {
    return json(502, { ok: false, error: 'GitHub could not create the issue' });
  }
  return json(201, {
    ok: true,
    kind: 'issue',
    number: result.data.number || null,
    url: result.data.html_url,
    status: 'pending-review'
  });
}

const API_ADD_SOURCE_LABELS = {
  movie: 'Movies', tv: 'TV / Streaming', book: 'Books',
  comic: 'Comic Books / Graphic Novels', shortstory: 'Short Stories',
  videogame: 'Video Games', boardgame: 'Board Games', album: 'Albums',
  scripture: 'Scripture', play: 'Plays', place: 'Places'
};

async function apiAddFingerprint(record) {
  const canonical = JSON.stringify({
    source: record.source,
    targetKind: record.targetKind,
    catalogId: record.catalogId || '',
    targetName: record.targetKind === 'catalog' ? '' : record.targetName.toLowerCase(),
    items: record.items.map(i => [
      i.apiId || '', i.title.toLowerCase(), i.year || '', (i.artist || '').toLowerCase()
    ]).sort()
  });
  const digest = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)]
    .map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

/* One approval issue per API List Add batch, assigned to the repo owner.
   A hidden fingerprint marker dedupes re-adds: if an issue (open or
   closed, so a rejected batch is not re-filed) already carries it, that
   issue is returned instead of creating a second one. */
export async function createApiAddIssue(config, record) {
  const fingerprint = await apiAddFingerprint(record);
  const marker = 'progression-api-add:' + fingerprint;
  try {
    const q = 'repo:' + config.owner + '/' + config.repo +
      ' is:issue in:body "' + marker + '"';
    const search = await fetch(
      'https://api.github.com/search/issues?q=' + encodeURIComponent(q) + '&per_page=1',
      { headers: githubHeaders(config) });
    if (search.ok) {
      const data = await search.json().catch(() => null);
      const hit = data && Array.isArray(data.items) && data.items[0];
      if (hit && hit.html_url) {
        return json(200, {
          ok: true, kind: 'issue', duplicate: true,
          number: hit.number || null, url: hit.html_url,
          status: hit.state === 'closed' ? 'already-reviewed' : 'pending-review'
        });
      }
    }
  } catch { /* Search is best-effort; still file the approval issue. */ }

  const target = record.targetKind === 'catalog'
    ? 'existing catalog **' + markdown(record.targetName) + '**' +
      (record.catalogId ? ' (`' + record.catalogId + '`)' : '') +
      ' (currently a local overlay on that catalog)'
    : record.targetKind === 'existing-list'
      ? 'existing local list **' + markdown(record.targetName) + '**'
      : 'new local list **' + markdown(record.targetName) + '**';
  const lines = record.items.map(item => {
    const bits = [
      item.year ? String(item.year) : '',
      item.type || '',
      item.artist ? 'by ' + item.artist : '',
      item.genre || '',
      item.subtitle || ''
    ].filter(Boolean);
    return '- [ ] **' + markdown(item.title) + '**' +
      (bits.length ? ' - ' + bits.map(markdown).join(' - ') : '') +
      (item.apiId ? ' - apiId `' + item.apiId.replace(/`/g, '') + '`' : '');
  });
  const body = [
    '## API-added items awaiting approval',
    '',
    'A user added these items with **API List Add**. They are live only in',
    'that user\'s local/group list. Approve here to add them to the shared',
    'catalog (or scaffold a new progression); close to reject.',
    '',
    '**Category:** ' + (API_ADD_SOURCE_LABELS[record.source] || record.source),
    '**Added to:** ' + target,
    '**Search:** ' + markdown(record.query || 'Not supplied'),
    '',
    '### Items (' + record.items.length + ')',
    ...lines,
    '',
    '### Moderator checklist',
    '- [ ] Verify each item is real, correctly titled/yeared, and not already in the shared catalog.',
    '- [ ] Decide placement: existing catalog/dimension, or a new progression.',
    '- [ ] Add approved items to the catalog data (or scaffold from `data/_template/`), run `python3 tools/build_bundle.py` and `python3 tools/validate.py`.',
    '- [ ] Close this issue when accepted or rejected.',
    '',
    '<!-- ' + marker + ' -->'
  ].join('\n');
  const title = ('API add approval: ' + record.targetName +
    ' (' + record.items.length + (record.items.length === 1 ? ' item' : ' items') + ')')
    .slice(0, 140);
  return createIssue(config, title, body,
    ['api-add', 'needs-review'], [config.owner]);
}

export async function createProgressionIssue(config, record) {
  const dimensions = record.dimensions.map(d => '- ' + markdown(d)).join('\n');
  const starters = record.starterItems.length
    ? record.starterItems.map(item => '- ' + markdown(item)).join('\n')
    : '_None supplied._';
  const body = [
    '## New progression proposal',
    '',
    '**Title:** ' + markdown(record.title),
    '**Category/domain suggestion:** ' + markdown(record.category || 'Not supplied'),
    '',
    '### Description',
    markdown(record.description),
    '',
    '### Dimensions',
    dimensions,
    '',
    '### Starter items',
    starters,
    '',
    '### Why it fits',
    markdown(record.why || 'Not supplied.'),
    '',
    '### Moderator checklist',
    '- [ ] Confirm this has a definable 100% and fits Progression.',
    '- [ ] Choose the domain/category and dimension list.',
    '- [ ] Scaffold the catalog from `data/_template/`, register it in `data/index.json`, and add starter entries.',
    '- [ ] Run `python3 tools/build_bundle.py` and `python3 tools/validate.py`.',
    '- [ ] Close this issue when accepted or rejected.'
  ].join('\n');
  return createIssue(
    config,
    'New progression: ' + record.title,
    body,
    ['progression-proposal', 'needs-review']);
}

async function itemIssueFallback(config, record, reason) {
  const body = [
    '## Item addition proposal',
    '',
    'The backend could not safely edit the catalog file automatically: ' + markdown(reason),
    '',
    '**Catalog:** `' + record.catalogId + '`',
    '**Dimension:** `' + record.dimensionId + '`',
    '**Title:** ' + markdown(record.title),
    '**Year:** ' + (record.year == null ? 'Not supplied' : record.year),
    '**Note:** ' + markdown(record.note || 'Not supplied'),
    '**Source:** ' + markdown(record.source || 'Not supplied'),
    '',
    '### Moderator checklist',
    '- [ ] Verify the item belongs in this catalog/dimension and is not a duplicate.',
    '- [ ] Add it to the dimension JSON with a unique slug/order and update the manifest count.',
    '- [ ] Run `python3 tools/build_bundle.py` and `python3 tools/validate.py`.',
    '- [ ] Close this issue when accepted or rejected.'
  ].join('\n');
  return createIssue(
    config,
    'Add item: ' + record.title + ' (' + record.catalogId + '/' + record.dimensionId + ')',
    body,
    ['item-proposal', 'needs-review']);
}

export async function createItemPullRequest(config, record) {
  const indexFile = await getRepoFile(config, 'data/index.json', config.branch);
  if (!indexFile) return itemIssueFallback(config, record, 'data/index.json could not be read.');
  let index;
  try { index = JSON.parse(indexFile.text); }
  catch { return itemIssueFallback(config, record, 'data/index.json is not valid JSON.'); }
  const catalogRef = Array.isArray(index.universes)
    ? index.universes.find(u => u && u.id === record.catalogId)
    : null;
  if (!catalogRef || typeof catalogRef.manifest !== 'string') {
    return bad('unknown catalog');
  }
  const manifestFile = await getRepoFile(config, catalogRef.manifest, config.branch);
  if (!manifestFile) return itemIssueFallback(config, record, 'the catalog manifest could not be read.');
  let manifest;
  try { manifest = JSON.parse(manifestFile.text); }
  catch { return itemIssueFallback(config, record, 'the catalog manifest is not valid JSON.'); }
  const dimensionRef = Array.isArray(manifest.dimensions)
    ? manifest.dimensions.find(d => d && d.id === record.dimensionId)
    : null;
  if (!dimensionRef || typeof dimensionRef.file !== 'string') return bad('unknown dimension for catalog');

  const manifestDir = catalogRef.manifest.split('/').slice(0, -1).join('/');
  const dimensionPath = manifestDir + '/' + dimensionRef.file;
  const dimensionFile = await getRepoFile(config, dimensionPath, config.branch);
  if (!dimensionFile) return itemIssueFallback(config, record, 'the dimension file could not be read.');
  let dimension;
  try { dimension = JSON.parse(dimensionFile.text); }
  catch { return itemIssueFallback(config, record, 'the dimension file is not valid JSON.'); }
  if (!dimension || dimension.dimension !== record.dimensionId || !Array.isArray(dimension.entries)) {
    return itemIssueFallback(config, record, 'the dimension file shape was unexpected.');
  }

  const entryId = slugify(record.title);
  if (!entryId) return bad('title does not produce a valid entry id');
  const normalizedTitle = record.title.toLowerCase();
  if (dimension.entries.some(e => e && (e.id === entryId || String(e.title || '').toLowerCase() === normalizedTitle))) {
    return json(409, { ok: false, error: 'that item already appears to be in this dimension' });
  }
  const order = dimension.entries.reduce(
    (max, e) => Math.max(max, Number.isInteger(e && e.order) ? e.order : 0), 0) + 1;
  const entry = {
    id: entryId,
    title: record.title,
    year: record.year,
    type: TYPE_BY_DIMENSION[record.dimensionId] || 'item',
    order
  };
  if (record.note) entry.notes = record.note;
  dimension.entries.push(entry);
  dimensionRef.count = dimension.entries.length;

  const bundleFile = await getRepoFile(config, 'data.js', config.branch);
  if (!bundleFile) return itemIssueFallback(config, record, 'data.js could not be read.');
  let bundle;
  try {
    const match = bundleFile.text.match(/^\/\/[^\n]*\nwindow\.UNIVERSE_DATA = (.*);\s*$/s);
    if (!match) throw new Error('unexpected bundle');
    bundle = JSON.parse(match[1]);
    const bundledCatalog = bundle.universes.find(u => u.id === record.catalogId);
    const bundledDimension = bundledCatalog.dimensions.find(d => d.id === record.dimensionId);
    bundledDimension.entries.push(entry);
    bundledDimension.entries.sort((a, b) => a.order - b.order);
  } catch {
    return itemIssueFallback(config, record, 'data.js could not be updated safely.');
  }

  const refResult = await githubJson(
    config, '/git/ref/heads/' + config.branch.split('/').map(encodeURIComponent).join('/'));
  const mainSha = refResult.data && refResult.data.object && refResult.data.object.sha;
  if (!refResult.response.ok || !mainSha) {
    return json(502, { ok: false, error: 'GitHub could not read the main branch' });
  }
  const branch = 'progression-proposal/item-' + crypto.randomUUID();
  const branchResult = await githubJson(config, '/git/refs', {
    method: 'POST',
    body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: mainSha })
  });
  if (!branchResult.response.ok) {
    return json(502, { ok: false, error: 'GitHub could not create the proposal branch' });
  }

  const updates = [
    [dimensionPath, dimensionFile.sha, JSON.stringify(dimension, null, 2) + '\n',
      'Add ' + record.title + ' to ' + record.catalogId + '/' + record.dimensionId],
    [catalogRef.manifest, manifestFile.sha, JSON.stringify(manifest, null, 2) + '\n',
      'Update ' + record.catalogId + ' dimension count'],
    ['data.js', bundleFile.sha,
      '// GENERATED by tools/build_bundle.py from data/*.json — do not edit by hand.\n' +
        'window.UNIVERSE_DATA = ' + JSON.stringify(bundle) + ';\n',
      'Regenerate Progression data bundle']
  ];
  for (const [path, sha, text, message] of updates) {
    const updated = await putRepoFile(config, path, branch, sha, text, message);
    if (!updated) {
      return json(502, {
        ok: false,
        error: 'GitHub could not update ' + path + ' on the proposal branch',
        branch
      });
    }
  }

  const prBody = [
    '## Item addition proposal',
    '',
    '**Catalog:** `' + record.catalogId + '`',
    '**Dimension:** `' + record.dimensionId + '`',
    '**Title:** ' + markdown(record.title),
    '**Year:** ' + (record.year == null ? 'Not supplied' : record.year),
    '**Note:** ' + markdown(record.note || 'Not supplied'),
    '**Source:** ' + markdown(record.source || 'Not supplied'),
    '',
    'This pull request was created from the Progression website contribution form. It adds the item to the dimension JSON, updates the manifest count, and regenerates the bundled entry in `data.js`.',
    '',
    '### Moderator checklist',
    '- [ ] Verify the item belongs in this catalog/dimension and is not a duplicate.',
    '- [ ] Verify title, year, type, order, and note; adjust if needed.',
    '- [ ] Confirm CI validation passes.',
    '- [ ] Merge if accepted, or close if rejected.'
  ].join('\n');
  const prResult = await githubJson(config, '/pulls', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Add item: ' + record.title + ' (' + record.catalogId + '/' + record.dimensionId + ')',
      head: branch,
      base: config.branch,
      body: prBody,
      maintainer_can_modify: true
    })
  });
  if (!prResult.response.ok || !prResult.data || !prResult.data.html_url) {
    return json(502, { ok: false, error: 'GitHub could not create the pull request', branch });
  }
  return json(201, {
    ok: true,
    kind: 'pull-request',
    number: prResult.data.number || null,
    url: prResult.data.html_url,
    branch,
    status: 'pending-review'
  });
}
