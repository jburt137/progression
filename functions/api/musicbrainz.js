/* Cloudflare Pages Function: GET /api/musicbrainz?artist=&album=&year=
   Album tracklists for "Albums by song" from the MusicBrainz API
   (https://musicbrainz.org/doc/MusicBrainz_API). No API key exists or is
   needed; MusicBrainz asks for a meaningful User-Agent identifying the
   app and at most ~1 request/second, both handled here server-side
   (browsers cannot set User-Agent). Core MusicBrainz data is CC0.

   This is deliberately not an open proxy: only artist/album/year are
   accepted, and only the two fixed MusicBrainz lookups below are made.
   Responses are cacheable for a week; the client also caches locally,
   so a given album normally costs two upstream requests ever. */

const MB_BASE = 'https://musicbrainz.org/ws/2';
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

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const artist = cleanText(url.searchParams.get('artist') || '', 200);
  const album = cleanText(url.searchParams.get('album') || '', 300);
  const yearParam = url.searchParams.get('year') || '';
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : null;
  if (!artist || !album) {
    return json(400, { ok: false, error: 'artist and album are required' });
  }
  const minIntervalMs = env && env.MB_MIN_INTERVAL_MS != null
    ? Math.max(0, Number(env.MB_MIN_INTERVAL_MS) || 0)
    : DEFAULT_MIN_INTERVAL_MS;

  try {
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
