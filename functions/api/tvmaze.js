/* Cloudflare Pages Function: GET /api/tvmaze?show=&year=
   Episode lists for "TV / Streaming by episode" from the TVmaze API
   (https://www.tvmaze.com/api). Free, no API key, CORS-enabled;
   rate limit at least 20 calls / 10 seconds per IP, so upstream
   calls are serialized ~0.55s apart here. TVmaze data is CC BY-SA
   4.0: the client credits TVmaze with a link wherever episodes are
   shown, and only episode titles/numbers/airdates (facts) are used.

   Catalog entries are series ("Star Trek: The Next Generation") or
   single seasons ("Daredevil S1", "The Mandalorian Season 2",
   "Doctor Who Series 13: Flux"); season entries get only that
   season's episodes. Matching is strict -- exact title, or a
   colon-part / title-prefix variant plus an exact premiere year
   ("Star Trek: The Original Series" -> TVmaze "Star Trek", 1966;
   "Star Wars: Droids" -> "Star Wars Droids The Adventures of
   R2-D2 and C-3P0", 1985; "Star Wars: Ewoks" -> "Ewoks", 1985) --
   so a wrong show is never silently substituted; no match is 404.
   If the full title search picks nothing, variant searches (no
   colon, post-colon, pre-colon) are tried, still matched strictly
   against the original catalog title.

   Not an open proxy: only show/year are accepted, and only the two
   fixed TVmaze lookups below are made. Responses cache a day
   (ongoing shows gain episodes); the client also caches locally. */

import { withEdgeCache } from './_edge-cache.js';

const TVMAZE_BASE = 'https://api.tvmaze.com';
const USER_AGENT = 'Progression/0.1.12 ( https://progressionapp.pages.dev/ )';
const DEFAULT_MIN_INTERVAL_MS = 550; // TVmaze: >=20 calls / 10s per IP
const CACHE_SECONDS = 24 * 60 * 60;

let lastUpstreamAt = 0;
let upstreamChain = Promise.resolve();

function json(status, body, cacheable) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheable ? 'public, max-age=' + CACHE_SECONDS : 'no-store'
    }
  });
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const text = value.trim().replace(/\s+/g, ' ');
  return text.length <= max && !/[\u0000-\u001f\u007f<>]/.test(text) ? text : '';
}

function slug(text) {
  return String(text || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'episode';
}

function normalizeTitle(t) {
  return String(t || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

/* "Daredevil S1" / "The Mandalorian Season 2" / "Doctor Who Series 13:
   Flux" / "Doctor Who (1963-1989)" -> {query, season|null}. */
export function parseShowQuery(title) {
  let text = String(title || '').trim();
  let season = null;
  let m = text.match(/^(.*?)[\s:—–-]*\b(?:season|series)\s*(\d+)\b.*$/i);
  if (m) { text = m[1]; season = Number(m[2]); }
  else {
    m = text.match(/^(.*?)\s+S(\d+)$/);
    if (m) { text = m[1]; season = Number(m[2]); }
  }
  text = text.replace(/\s*\((?:tv|\d{4}(?:\s*[–—-]\s*\d{4})?)\)\s*$/i, '').trim();
  return { query: text, season };
}

/* Strict pick: exact normalized title wins; otherwise the part before
   a colon ("Star Trek: The Original Series" -> "Star Trek") only
   with an exact premiere-year match. Season entries pass the season
   year, which can differ from the premiere year, so exact-title
   matches are accepted regardless of year. */
export function searchVariants(query) {
  const text = String(query || '').trim();
  const parts = text.split(':');
  const variants = [text, text.replace(/:/g, ' ').replace(/\s+/g, ' ').trim()];
  if (parts.length > 1) {
    variants.push(parts.slice(1).join(':').trim());
    variants.push(parts[0].trim());
  }
  return [...new Set(variants.filter(Boolean))];
}

export function pickShow(results, query, year) {
  const wanted = normalizeTitle(query);
  const preColon = normalizeTitle(String(query).split(':')[0]);
  const postColon = String(query).includes(':')
    ? normalizeTitle(String(query).split(':').slice(1).join(':')) : '';
  const wantedYear = Number(year) || null;
  let best = null;
  for (const r of results || []) {
    const show = r && r.show;
    if (!show || !show.id || !show.name) continue;
    const name = normalizeTitle(show.name);
    const premiereYear = Number(String(show.premiered || '').slice(0, 4)) || null;
    let score = -1;
    const yearOk = wantedYear && premiereYear === wantedYear;
    // Exact title, several shows share it (Doctor Who 2005 vs 2023):
    // premiere closest to (not after) the entry year wins.
    if (name === wanted) score = 100 + (premiereYear === wantedYear ? 10
      : wantedYear && premiereYear
        ? (premiereYear < wantedYear ? -Math.min(wantedYear - premiereYear, 50) / 100 : -1)
        : 0);
    else if (preColon && name === preColon && yearOk) score = 90;
    else if (postColon && name === postColon && yearOk) score = 88;
    else if (yearOk && name.startsWith(wanted + ' ')) score = 86;
    else if (yearOk && wanted.startsWith(name + ' ')) score = 84;
    else if (name === wanted.replace(/^the /, '') || 'the ' + name === wanted)
      score = 80 + (premiereYear === wantedYear ? 10 : 0);
    if (score < 0) continue;
    score += Math.min(Number(r.score) || 0, 1);
    if (!best || score > best.score) best = { score, show };
  }
  return best ? best.show : null;
}

/* Episodes -> checkable items grouped by season in the client.
   Unaired episodes (airdate in the future) are left out so the
   denominator only counts what can be watched. Season entries keep
   only their season; if that season's episodes aired in a very
   different year than the entry (Doctor Who "Season 1" 2024 is
   TVmaze season 14), the season that aired in the entry year wins. */
export function normalizeEpisodes(episodes, season, year, today) {
  const todayStr = today || new Date().toISOString().slice(0, 10);
  let list = (episodes || []).filter(e => e && e.name &&
    !(e.airdate && e.airdate > todayStr));
  if (season != null) {
    const inSeason = list.filter(e => Number(e.season) === season);
    const years = inSeason.map(e => Number(String(e.airdate || '').slice(0, 4))).filter(Boolean);
    const wantedYear = Number(year) || null;
    const close = !wantedYear || !years.length ||
      Math.min(...years) <= wantedYear + 1 && Math.max(...years) >= wantedYear - 1;
    if (inSeason.length && close) list = inSeason;
    else if (wantedYear) {
      const byYear = list.filter(e => Number(String(e.airdate || '').slice(0, 4)) === wantedYear);
      const seasons = [...new Set(byYear.map(e => Number(e.season)))];
      if (seasons.length === 1) list = list.filter(e => Number(e.season) === seasons[0]);
      else list = inSeason;
    } else list = inSeason;
  }
  return list.map(e => {
    const s = Number(e.season) || null;
    const n = Number(e.number) || null;
    const special = n == null || /special/i.test(String(e.type || ''));
    return {
      id: (special ? 'special-' + (e.id || slug(e.name)) : 's' + s + 'e' + n) + '-' + slug(e.name),
      title: e.name,
      season: s,
      number: n,
      special,
      airdate: e.airdate || null,
      year: Number(String(e.airdate || '').slice(0, 4)) || null
    };
  }).sort((a, b) =>
    (a.season || 0) - (b.season || 0) ||
    (a.special ? 1 : 0) - (b.special ? 1 : 0) ||
    (a.number || 0) - (b.number || 0) ||
    String(a.airdate || '').localeCompare(String(b.airdate || '')));
}

function tvmazeFetch(url, minIntervalMs) {
  const run = upstreamChain.then(async () => {
    const wait = lastUpstreamAt + minIntervalMs - Date.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    lastUpstreamAt = Date.now();
    return fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' } });
  });
  upstreamChain = run.then(() => {}, () => {});
  return run;
}

async function handleTvmazeGet(context) {
  const url = new URL(context.request.url);
  const show = cleanText(url.searchParams.get('show') || '', 120);
  const year = Number(url.searchParams.get('year')) || null;
  if (!show) return json(400, { ok: false, error: 'show_required' });
  const minIntervalMs = context.env && context.env.TVMAZE_MIN_INTERVAL_MS != null
    ? Number(context.env.TVMAZE_MIN_INTERVAL_MS) : DEFAULT_MIN_INTERVAL_MS;
  const parsed = parseShowQuery(show);
  try {
    let picked = null;
    for (const variant of searchVariants(parsed.query)) {
      const searchRes = await tvmazeFetch(
        TVMAZE_BASE + '/search/shows?q=' + encodeURIComponent(variant), minIntervalMs);
      if (!searchRes.ok) return json(502, { ok: false, error: 'upstream_' + searchRes.status });
      picked = pickShow(await searchRes.json(), parsed.query, year);
      if (picked) break;
    }
    if (!picked) return json(404, { ok: false, error: 'not_found' });
    const epRes = await tvmazeFetch(
      TVMAZE_BASE + '/shows/' + encodeURIComponent(picked.id) + '/episodes?specials=1',
      minIntervalMs);
    if (!epRes.ok) return json(502, { ok: false, error: 'upstream_' + epRes.status });
    const episodes = normalizeEpisodes(await epRes.json(), parsed.season, year);
    if (!episodes.length) return json(404, { ok: false, error: 'not_found' });
    return json(200, {
      ok: true, kind: 'episodes', source: 'TVmaze',
      sourceUrl: picked.url || 'https://www.tvmaze.com/',
      showId: picked.id, show: picked.name,
      season: parsed.season, episodes
    }, true);
  } catch (err) {
    return json(502, { ok: false, error: 'upstream_failed' });
  }
}

export function onRequestGet(context) {
  return withEdgeCache(context, handleTvmazeGet);
}
