/* Cloudflare Pages Function: GET /api/musicbrainz?artist=&album=&year=
   Album tracklists for "Albums by song" from the MusicBrainz API, and
   with kind=classical, movements for a classical work: Open Opus
   (api.openopus.org, public-domain data, no key) identifies the
   composer and canonical work, then MusicBrainz work "parts"
   relationships supply the movements. Open Opus catalogues works,
   not movements, so it is the identifier/fallback, not the source
   of movement titles when MusicBrainz has parts.
   (https://musicbrainz.org/doc/MusicBrainz_API). No API key exists or is
   needed; MusicBrainz asks for a meaningful User-Agent identifying the
   app and at most ~1 request/second, both handled here server-side
   (browsers cannot set User-Agent). Core MusicBrainz data is CC0.

   This is deliberately not an open proxy: only artist/album/year are
   accepted, and only the two fixed MusicBrainz lookups below are made.
   Responses are cacheable for a week; the client also caches locally,
   so a given album normally costs two upstream requests ever. */

const MB_BASE = 'https://musicbrainz.org/ws/2';
const OPEN_OPUS_BASE = 'https://api.openopus.org';
const MB_USER_AGENT = 'Progression/0.1.3 ( https://progressionapp.pages.dev/ )';
const DEFAULT_MIN_INTERVAL_MS = 1100; // MusicBrainz: ~1 request/second
const CACHE_SECONDS = 7 * 24 * 60 * 60;

let lastUpstreamAt = 0;
let upstreamChain = Promise.resolve();

function json(status, body, cacheable) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheable
        ? 'public, max-age=' + CACHE_SECONDS
        : 'no-store'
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
    .replace(/^-+|-+$/g, '') || 'track';
}

/* Serialize upstream calls and space them out, across requests sharing
   this isolate, to stay inside the MusicBrainz rate limit. */
function mbFetch(url, minIntervalMs) {
  const run = upstreamChain.then(async () => {
    const wait = lastUpstreamAt + minIntervalMs - Date.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    lastUpstreamAt = Date.now();
    return fetch(url, {
      headers: { 'user-agent': MB_USER_AGENT, accept: 'application/json' }
    });
  });
  upstreamChain = run.then(() => {}, () => {});
  return run;
}

function luceneQuote(text) {
  return '"' + text.replace(/(["\\])/g, '\\$1') + '"';
}

/* Pick the most plausible release: search score first, then an official
   release whose year matches the catalog entry, with tracks, earliest. */
export function pickRelease(releases, year) {
  const usable = (releases || []).filter(r => r && r.id && r['track-count'] > 0);
  if (!usable.length) return null;
  const wantedYear = Number(year) || null;
  return usable.slice().sort((a, b) => {
    const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
    if (Math.abs(scoreDiff) > 5) return scoreDiff;
    const official = r => (r.status === 'Official' ? 0 : 1);
    if (official(a) !== official(b)) return official(a) - official(b);
    const yearOf = r => Number(String(r.date || '').slice(0, 4)) || null;
    if (wantedYear) {
      const aMatch = yearOf(a) === wantedYear ? 0 : 1;
      const bMatch = yearOf(b) === wantedYear ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
    }
    const aDate = String(a.date || '9999'), bDate = String(b.date || '9999');
    if (aDate !== bDate) return aDate < bDate ? -1 : 1;
    return scoreDiff;
  })[0];
}

export function normalizeTracks(release) {
  const tracks = [];
  (release.media || []).forEach((medium, mediumIndex) => {
    (medium.tracks || []).forEach(track => {
      const title = cleanText(track.title || (track.recording && track.recording.title) || '', 300);
      if (!title) return;
      const position = Number(track.position) || tracks.length + 1;
      tracks.push({
        id: slug(title) + '-' + (mediumIndex + 1) + '-' + position,
        title,
        position,
        disc: mediumIndex + 1,
        lengthMs: Number(track.length) || null
      });
    });
  });
  return tracks;
}

function normalizeTitle(text) {
  return String(text || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
const TITLE_STOP = new Set(['the', 'a', 'an', 'and', 'of', 'in', 'for', 'to']);
function titleTokens(text) {
  return new Set(normalizeTitle(text).split(' ')
    .filter(t => t && !TITLE_STOP.has(t)));
}
/* Dice similarity over title tokens; exact/containment wins outright. */
export function titleSimilarity(a, b) {
  const na = normalizeTitle(a), nb = normalizeTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.92;
  const ta = titleTokens(a), tb = titleTokens(b);
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  ta.forEach(t => { if (tb.has(t)) hit++; });
  return (2 * hit) / (ta.size + tb.size);
}
function surnameOf(name) {
  const parts = normalizeTitle(name).split(' ').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}
export function pickComposer(composers, artist) {
  const list = (composers || []).filter(c => c && c.id);
  if (!list.length) return null;
  const wanted = normalizeTitle(artist), surname = surnameOf(artist);
  return list.slice().sort((a, b) => {
    const score = c => {
      if (normalizeTitle(c.complete_name) === wanted) return 4;
      if (normalizeTitle(c.name) === wanted) return 3;
      if (surnameOf(c.complete_name || c.name) === surname) return 2;
      if (normalizeTitle(c.name) === surname) return 2;
      return titleSimilarity(c.complete_name || c.name, artist);
    };
    return score(b) - score(a);
  })[0];
}
export function pickOpenOpusWork(works, title) {
  let best = null, bestScore = 0;
  (works || []).forEach(w => {
    if (!w || !w.title) return;
    const score = Math.max(
      titleSimilarity(w.title, title),
      w.subtitle ? titleSimilarity(w.title + ' ' + w.subtitle, title) : 0,
      w.searchterms ? titleSimilarity(w.searchterms, title) : 0);
    if (score > bestScore) { best = w; bestScore = score; }
  });
  return bestScore >= 0.45 ? { work: best, score: bestScore } : null;
}
/* Conservative Open Opus fallback: constituent works listed under a
   collection title, e.g. "Brandenburg Concerto no. 1 ..." under
   "Brandenburg Concertos". Only numbered/book/part constituents. */
export function openOpusConstituents(works, matched, title) {
  const bases = [matched && matched.title, title].filter(Boolean).map(t =>
    normalizeTitle(String(t).replace(/,?\s*(op\.?|bwv|k\.?|hob\.?|d\.?)\s*[\w.-]+$/i, '')));
  const stems = new Set();
  bases.forEach(base => {
    stems.add(base);
    const words = base.split(' ');
    if (words.length && words[words.length - 1].endsWith('s')) {
      words[words.length - 1] = words[words.length - 1].slice(0, -1);
      stems.add(words.join(' '));
    }
  });
  const out = [];
  (works || []).forEach(w => {
    if (!w || !w.title || (matched && String(w.id) === String(matched.id))) return;
    const nt = normalizeTitle(w.title);
    for (const stem of stems) {
      if (stem && nt.startsWith(stem + ' ')) {
        const rest = nt.slice(stem.length + 1);
        if (/^(no|number|book|part|volume|vol|act|scene|\d|i{1,3}\b|iv\b|v\b)/.test(rest)) {
          out.push(w);
        }
        break;
      }
    }
  });
  return out.length >= 2 ? out : [];
}
function stripParentPrefix(title, parentTitle) {
  const text = cleanText(title, 300);
  const colon = text.indexOf(': ');
  if (colon > 0 && titleSimilarity(text.slice(0, colon), parentTitle) >= 0.6) {
    return text.slice(colon + 2).trim() || text;
  }
  return text;
}
/* MusicBrainz work "parts" relationships (forward) are the movements,
   ordered by ordering-key. Reverse "part of" links are ignored. */
export function normalizeMovements(work) {
  const parentTitle = (work && work.title) || '';
  const parts = ((work && work.relations) || [])
    .filter(r => r && r.type === 'parts' && r.direction !== 'backward' && r.work && r.work.title)
    .sort((a, b) => (Number(a['ordering-key']) || 0) - (Number(b['ordering-key']) || 0));
  return parts.map((r, i) => {
    const title = stripParentPrefix(r.work.title, parentTitle);
    const position = i + 1;
    return {
      id: slug(title) + '-' + position,
      title,
      position,
      disc: 1,
      lengthMs: null,
      workId: r.work.id || null
    };
  }).filter(m => m.title);
}
async function openOpusFetch(path) {
  const res = await fetch(OPEN_OPUS_BASE + path, {
    headers: { 'user-agent': MB_USER_AGENT, accept: 'application/json' }
  });
  if (!res.ok) return null;
  try { return await res.json(); } catch (err) { return null; }
}
async function classicalMovements(artist, title, year, minIntervalMs) {
  /* 1. Open Opus identifies composer + canonical work (best effort;
        MusicBrainz alone still works if Open Opus is down). */
  let composer = null, works = [], matched = null;
  const searchTerm = surnameOf(artist) || artist;
  const composerData = await openOpusFetch(
    '/composer/list/search/' + encodeURIComponent(searchTerm) + '.json');
  if (composerData) composer = pickComposer(composerData.composers, artist);
  if (composer) {
    const worksData = await openOpusFetch(
      '/work/list/composer/' + encodeURIComponent(composer.id) + '/genre/all.json');
    if (worksData && Array.isArray(worksData.works)) {
      works = worksData.works;
      const picked = pickOpenOpusWork(works, title);
      if (picked) matched = picked.work;
    }
  }
  const composerName = (composer && (composer.complete_name || composer.name)) || artist;
  const canonicalTitle = (matched && matched.title) || title;
  const openOpus = composer ? {
    composerId: String(composer.id),
    composer: composerName,
    workId: matched ? String(matched.id) : null,
    work: matched ? matched.title : null,
    genre: matched ? (matched.genre || null) : null
  } : null;

  /* 2. MusicBrainz work search, then parts of the best candidate. */
  const queries = [
    'work:' + luceneQuote(canonicalTitle) + ' AND artist:' + luceneQuote(composerName)
  ];
  if (canonicalTitle !== title || composerName !== artist) {
    queries.push('work:' + luceneQuote(title) + ' AND artist:' + luceneQuote(artist));
  }
  let candidates = [];
  for (const query of queries) {
    const res = await mbFetch(MB_BASE + '/work/?query=' +
      encodeURIComponent(query) + '&fmt=json&limit=10', minIntervalMs);
    if (!res.ok) continue;
    const data = await res.json();
    candidates = (data.works || []).filter(w => w && w.id);
    if (candidates.length) break;
  }
  candidates.sort((a, b) =>
    (titleSimilarity(b.title, canonicalTitle) - titleSimilarity(a.title, canonicalTitle)) ||
    ((Number(b.score) || 0) - (Number(a.score) || 0)));
  let best = null;
  for (const candidate of candidates.slice(0, 5)) {
    const res = await mbFetch(MB_BASE + '/work/' + encodeURIComponent(candidate.id) +
      '?inc=work-rels+artist-rels&fmt=json', minIntervalMs);
    if (!res.ok) continue;
    const full = await res.json();
    const movements = normalizeMovements(full);
    if (!movements.length) continue;
    const composerHit = (full.relations || []).some(r =>
      r && r.artist && surnameOf(r.artist.name) === surnameOf(composerName));
    const score = titleSimilarity(full.title, canonicalTitle) * 2 +
      (composerHit ? 1 : 0) + Math.min(movements.length, 20) / 100 +
      (Number(candidate.score) || 0) / 1000;
    if (!best || score > best.score) best = { full, movements, score };
    if (composerHit && titleSimilarity(full.title, canonicalTitle) >= 0.9) break;
  }
  if (best) {
    return {
      ok: true, kind: 'movements', source: 'MusicBrainz',
      sourceUrl: 'https://musicbrainz.org/work/' + best.full.id,
      workId: best.full.id, openOpus,
      artist: composerName, album: cleanText(best.full.title || canonicalTitle, 300),
      year, tracks: best.movements
    };
  }

  /* 3. Open Opus constituent-works fallback for collections. */
  const constituents = openOpusConstituents(works, matched, title);
  if (constituents.length) {
    return {
      ok: true, kind: 'movements', source: 'Open Opus',
      sourceUrl: 'https://openopus.org/', workId: null, openOpus,
      artist: composerName, album: canonicalTitle, year,
      tracks: constituents.map((w, i) => ({
        id: slug(w.title) + '-' + (i + 1),
        title: cleanText(w.title, 300),
        position: i + 1, disc: 1, lengthMs: null,
        workId: w.id ? String(w.id) : null
      }))
    };
  }
  return null;
}


export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const artist = cleanText(url.searchParams.get('artist') || '', 200);
  const album = cleanText(url.searchParams.get('album') || '', 300);
  const yearParam = url.searchParams.get('year') || '';
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : null;
  const kind = url.searchParams.get('kind') === 'classical' ? 'classical' : 'album';
  if (!artist || !album) {
    return json(400, { ok: false, error: 'artist and album are required' });
  }
  const minIntervalMs = env && env.MB_MIN_INTERVAL_MS != null
    ? Math.max(0, Number(env.MB_MIN_INTERVAL_MS) || 0)
    : DEFAULT_MIN_INTERVAL_MS;

  try {
    if (kind === 'classical') {
      const result = await classicalMovements(artist, album, year, minIntervalMs);
      if (!result) {
        return json(404, { ok: false, error: 'not_found', kind: 'movements', artist, album }, true);
      }
      return json(200, result, true);
    }
    const query = 'release:' + luceneQuote(album) + ' AND artist:' + luceneQuote(artist);
    const searchUrl = MB_BASE + '/release/?query=' + encodeURIComponent(query) +
      '&fmt=json&limit=10';
    const searchRes = await mbFetch(searchUrl, minIntervalMs);
    if (!searchRes.ok) {
      return json(502, { ok: false, error: 'musicbrainz_search_failed', status: searchRes.status });
    }
    const search = await searchRes.json();
    const release = pickRelease(search.releases, year);
    if (!release) {
      return json(404, { ok: false, error: 'not_found', artist, album }, true);
    }

    const releaseUrl = MB_BASE + '/release/' + encodeURIComponent(release.id) +
      '?inc=recordings&fmt=json';
    const releaseRes = await mbFetch(releaseUrl, minIntervalMs);
    if (!releaseRes.ok) {
      return json(502, { ok: false, error: 'musicbrainz_release_failed', status: releaseRes.status });
    }
    const full = await releaseRes.json();
    const tracks = normalizeTracks(full);
    if (!tracks.length) {
      return json(404, { ok: false, error: 'not_found', artist, album }, true);
    }
    return json(200, {
      ok: true,
      source: 'MusicBrainz',
      sourceUrl: 'https://musicbrainz.org/release/' + release.id,
      releaseId: release.id,
      artist,
      album: cleanText(full.title || album, 300),
      year: Number(String(full.date || '').slice(0, 4)) || year,
      tracks
    }, true);
  } catch (err) {
    return json(502, { ok: false, error: 'musicbrainz_unreachable' });
  }
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method_not_allowed' });
}
