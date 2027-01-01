/* Cloudflare Pages Function: GET /api/musicbrainz?artist=&album=&year=
   Album tracklists for "Albums by song" from the MusicBrainz API, and
   with kind=classical, movements for a classical work: Open Opus
   (api.openopus.org, public-domain data, no key) identifies the
   composer and canonical work, then MusicBrainz work "parts"
   relationships supply the movements. Open Opus catalogues works,
   not movements, so it is the identifier/fallback, not the source
   of movement titles when MusicBrainz has parts. Collections
   (Partitas for Keyboard = BWV 825-830) expand constituent by
   constituent, which is 12 MusicBrainz calls and fails outright
   when MusicBrainz is busy (503, seen live Dec 28 2026, leaving
   only the 6 constituents listed); for those, a complete-set album
   tracklist from the Apple Music/iTunes Search API (no key) is
   tried first -- one album's tracks are the movements, the way
   Spotify/Apple break them out -- verified against every
   constituent's catalog number before it is accepted. Single works
   get the same treatment: MusicBrainz "parts" can be incomplete
   (St John Passion, BWV 245, has only Part I's 11 movements there,
   vs 40 on a complete album), so a dedicated Apple album is tried
   first and accepted only when its tracks verify against the work
   -- catalog number (BWV 245 on every track, St Matthew BWV 244
   rejected) or title -- with MusicBrainz parts as fallback.
   (https://musicbrainz.org/doc/MusicBrainz_API). No API key exists or is
   needed; MusicBrainz asks for a meaningful User-Agent identifying the
   app and at most ~1 request/second, both handled here server-side
   (browsers cannot set User-Agent). Core MusicBrainz data is CC0.

   This is deliberately not an open proxy: only artist/album/year are
   accepted, and only the two fixed MusicBrainz lookups below are made.
   Responses are cacheable for a week; the client also caches locally,
   so a given album normally costs two upstream requests ever. */

import { withEdgeCache } from './_edge-cache.js';

const MB_BASE = 'https://musicbrainz.org/ws/2';
const OPEN_OPUS_BASE = 'https://api.openopus.org';
const ITUNES_BASE = 'https://itunes.apple.com';
const MB_USER_AGENT = 'Progression/0.1.8 ( https://progressionapp.pages.dev/ )';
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
        ? 'public, max-age=' + (typeof cacheable === 'number' ? cacheable : CACHE_SECONDS)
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
function mbFetchOnce(url, minIntervalMs) {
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
/* MusicBrainz answers 503 "web server is currently busy" under load
   (and 429 when rate-limited); one spaced retry rides out the
   transient case instead of failing the whole lookup. */
async function mbFetch(url, minIntervalMs) {
  const res = await mbFetchOnce(url, minIntervalMs);
  if (res.status !== 503 && res.status !== 429) return res;
  if (minIntervalMs > 0)
    await new Promise(resolve => setTimeout(resolve, 1500));
  return mbFetchOnce(url, minIntervalMs);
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
/* Light plural stemming so collections match their constituents:
   partitas->partita, sonatas->sonata, concertos->concerto. */
export function stemToken(t) {
  if (t.length > 3 && t.endsWith('ies')) return t.slice(0, -3) + 'y';
  if (t.length > 3 && t.endsWith('s') && !/(ss|us|is)$/.test(t)) return t.slice(0, -1);
  return t;
}
function titleTokens(text) {
  return new Set(normalizeTitle(text).split(' ')
    .filter(t => t && !TITLE_STOP.has(t)).map(stemToken));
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
  return bestScore >= 0.55 ? { work: best, score: bestScore } : null;
}
/* Conservative Open Opus fallback: constituent works of a collection.
   Two shapes: (a) stem prefix, e.g. "Brandenburg Concerto no. 1 ..."
   under "Brandenburg Concertos"; (b) plural form + qualifier, e.g.
   "Partitas for Keyboard" -> "Partita no. 1 in B flat major, BWV.825"
   .. no. 6 (genre Keyboard), "Violin Sonatas and Partitas" -> the six
   solo-violin works BWV 1001-1006. Open Opus has no collection entry
   for those, and plural "partitas" never token-matched "partita", so
   they used to return not-found. */
const WORK_FORMS = new Set(['partita', 'sonata', 'sonatina', 'concerto',
  'suite', 'symphony', 'quartet', 'trio', 'quintet', 'sextet', 'cantata',
  'prelude', 'fugue', 'invention', 'sinfonia', 'variation', 'nocturne',
  'etude', 'mazurka', 'polonaise', 'waltz', 'rhapsody', 'overture',
  'oratorio', 'mass', 'requiem', 'aria', 'chorale', 'toccata', 'fantasia',
  'capriccio', 'divertimento', 'serenade', 'ballade', 'scherzo', 'rondo']);
const QUALIFIER_SYNONYMS = { keyboard: ['keyboard', 'harpsichord', 'piano', 'clavier'],
  cello: ['cello', 'violoncello'], violin: ['violin'] };
function catalogNumber(title) {
  const m = String(title || '').match(/\b(?:bwv|op|k|hob|d|rv)\.?\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}
function sortConstituents(list) {
  const withCat = list.filter(w => catalogNumber(w.title) != null);
  return list.slice().sort((a, b) => {
    if (withCat.length === list.length)
      return catalogNumber(a.title) - catalogNumber(b.title);
    const no = w => { const m = String(w.title).match(/\bno\.?\s*(\d+)/i);
      return m ? Number(m[1]) : 999; };
    return no(a) - no(b) || String(a.title).localeCompare(String(b.title));
  });
}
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
  const seen = new Set(), out = [];
  const add = w => {
    const key = String(w.id || normalizeTitle(w.title));
    if (!seen.has(key)) { seen.add(key); out.push(w); }
  };
  (works || []).forEach(w => {
    if (!w || !w.title || (matched && String(w.id) === String(matched.id))) return;
    const nt = normalizeTitle(w.title);
    for (const stem of stems) {
      if (stem && nt.startsWith(stem + ' ')) {
        const rest = nt.slice(stem.length + 1);
        if (/^(no|number|book|part|volume|vol|act|scene|\d|i{1,3}\b|iv\b|v\b)/.test(rest)) add(w);
        break;
      }
    }
  });
  if (out.length >= 2) return sortConstituents(out);

  /* Plural-form collection: "Partitas for Keyboard",
     "Violin Sonatas and Partitas", "Cello Suites". */
  const rawTokens = normalizeTitle(title).split(' ').filter(t => t && !TITLE_STOP.has(t));
  const forms = [], qualifiers = [];
  let pluralForm = false;
  rawTokens.forEach(t => {
    const stem = stemToken(t);
    if (WORK_FORMS.has(stem)) {
      if (!forms.includes(stem)) forms.push(stem);
      if (t !== stem) pluralForm = true;
    } else if (!/^(complete|selected|works|work|collection|cycle|book|volume|vol|the)$/.test(t)
        && !/^\d+$/.test(t)) {
      qualifiers.push(stem);
    }
  });
  if (!pluralForm || !forms.length || !qualifiers.length) return [];
  const found = [];
  (works || []).forEach(w => {
    if (!w || !w.title || (matched && String(w.id) === String(matched.id))) return;
    if (!/\bno\.?\s*\d+/i.test(w.title)) return; // numbered constituents only
    const tokens = titleTokens(w.title);
    if (!forms.some(f => tokens.has(f))) return;
    const genreTokens = titleTokens(w.genre || '');
    const qualifierOk = qualifiers.every(q =>
      (QUALIFIER_SYNONYMS[q] || [q]).some(syn => tokens.has(syn) || genreTokens.has(syn)));
    if (qualifierOk) found.push(w);
  });
  /* "Violin Sonatas and Partitas" is the solo set BWV 1001-1006, not
     the violin+harpsichord sonatas BWV 1014-1019: prefer a solo subset
     when it still covers every requested form. */
  const solo = found.filter(w => titleTokens(w.title).has('solo'));
  const soloForms = new Set();
  solo.forEach(w => forms.forEach(f => { if (titleTokens(w.title).has(f)) soloForms.add(f); }));
  const chosen = (solo.length >= 2 && soloForms.size === forms.length) ? solo : found;
  return chosen.length >= 2 ? sortConstituents(chosen) : [];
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
function shortWorkLabel(title) {
  const m = String(title || '').match(/^(.+?\bno\.?\s*\d+)/i);
  if (m) return cleanText(m[1], 120);
  return cleanText(String(title || '').split(/\s+in\s+|,/)[0], 120);
}
/* Collection (e.g. Partitas for Keyboard): expand each constituent
   work to its MusicBrainz movements, prefixed "Partita no. 1: ...".
   Returns null when MusicBrainz cannot expand at least half of them
   (rate-limited/down/no parts), so the caller can list the
   constituents themselves instead of showing nothing. */
async function expandConstituents(constituents, composerName, minIntervalMs) {
  const tracks = [];
  let expanded = 0, tried = 0;
  for (const constituent of constituents) {
    /* Give up early when MusicBrainz is down (first two constituents
       unexpandable) or half can no longer be reached, rather than
       spending a dozen spaced calls to learn the same thing. */
    if (tried >= 2 && expanded === 0) break;
    if (expanded + (constituents.length - tried) <
        Math.ceil(constituents.length / 2)) break;
    tried++;
    const searchTitle = constituent.title.replace(/\b(BWV|Op|K|Hob|D|RV)\.(\d)/gi, '$1 $2');
    const query = 'work:' + luceneQuote(searchTitle) +
      ' AND artist:' + luceneQuote(composerName);
    let candidates = [];
    try {
      const res = await mbFetch(MB_BASE + '/work/?query=' +
        encodeURIComponent(query) + '&fmt=json&limit=10', minIntervalMs);
      if (res.ok) candidates = ((await res.json()).works || []).filter(w => w && w.id);
    } catch (err) { /* fall through to constituents list */ }
    candidates = candidates
      .filter(w => !String(w.title || '').includes(':'))
      .sort((a, b) => titleSimilarity(b.title, searchTitle) -
        titleSimilarity(a.title, searchTitle));
    const candidate = candidates[0];
    if (!candidate || titleSimilarity(candidate.title, searchTitle) < 0.7) continue;
    let movements = [];
    try {
      const res = await mbFetch(MB_BASE + '/work/' + encodeURIComponent(candidate.id) +
        '?inc=work-rels+artist-rels&fmt=json', minIntervalMs);
      if (res.ok) movements = normalizeMovements(await res.json());
    } catch (err) { /* fall through */ }
    if (!movements.length) continue;
    expanded++;
    const label = shortWorkLabel(constituent.title);
    movements.forEach(m => {
      const title = label + ': ' + m.title;
      tracks.push({ id: slug(title) + '-' + (tracks.length + 1), title,
        position: tracks.length + 1, disc: 1, lengthMs: null, workId: m.workId });
    });
  }
  return expanded >= Math.ceil(constituents.length / 2) && tracks.length
    ? tracks : null;
}

/* Complete-set album tracklist from Apple Music/iTunes Search (no
   key): for a collection, one album's tracks ARE the movements
   (Bach: Complete Partitas = 40 tracks, BWV 825-830 broken out).
   An album is accepted only if its tracks cover every constituent
   -- by catalog number when constituents have them (BWV 825..830
   all present, so the solo-violin partitas album cannot pass for
   the keyboard set), else by form + number -- and it has more
   tracks than constituents. Tracks belonging to other catalog
   numbers are dropped. Returns {album, tracks} or null. */
async function itunesFetch(path) {
  /* country=US pins the storefront (Cloudflare egress lands in
     arbitrary countries, and some storefronts lack these albums).
     Apple rate-limits shared datacenter IPs (~20 calls/min), which
     is why big classical works 404d on dev while working locally;
     one retry with a browser UA, then give up -- the client retries
     the whole lookup direct from the user's browser on our 404. */
  const url = ITUNES_BASE + path + (path.includes('?') ? '&' : '?') + 'country=US';
  for (const ua of [MB_USER_AGENT,
      'Mozilla/5.0 (compatible; Progression/0.1.8; +https://progressionapp.pages.dev/)']) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': ua, accept: 'application/json' }
      });
      if (res.ok) return await res.json();
      if (res.status !== 403 && res.status !== 429) return null;
    } catch (err) { return null; }
  }
  return null;
}
function trackCatalogNumber(title) {
  const m = String(title || '').match(/\b(?:bwv|op|k|hob|d|rv|hwv)\.?\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}
/* Catalog identity incl. prefix and sub-number, so BWV 245 != BWV 244
   and op. 27 no. 2 != op. 27 no. 1 (both Moonlight-album neighbours). */
export function catalogKey(title) {
  const m = String(title || '').match(
    /\b(bwv|op|k|hob|d|rv|hwv)\.?\s*(\d+)(?:\s*,?\s*no\.?\s*(\d+))?/i);
  return m ? m[1].toLowerCase() + m[2] + (m[3] ? '-' + m[3] : '') : null;
}
/* Catalog range, e.g. Inventions & Sinfonias BWV 772-801, Well-
   Tempered Clavier Book I BWV 846-869: each number is a constituent
   piece, so an album verifies by covering the range. */
export function catalogRange(text) {
  const m = String(text || '').match(
    /\b(bwv|op|k|hob|d|rv|hwv)\.?\s*(\d+)\s*[-\u2013]\s*(\d+)/i);
  if (!m) return null;
  const lo = Number(m[2]), hi = Number(m[3]);
  return hi > lo ? { prefix: m[1].toLowerCase(), lo, hi } : null;
}
function catalogLabel(key) {
  const m = String(key || '').match(/^([a-z]+)(\d+)(?:-(\d+))?$/);
  return m ? m[1].toUpperCase() + ' ' + m[2] + (m[3] ? ' no. ' + m[3] : '') : '';
}
export function appleCollectionTracks(results, constituents) {
  const raw = (results || []).filter(r => r && r.wrapperType === 'track' && r.trackName)
    .sort((a, b) => ((Number(a.discNumber) || 1) - (Number(b.discNumber) || 1)) ||
      ((Number(a.trackNumber) || 0) - (Number(b.trackNumber) || 0)));
  if (raw.length <= constituents.length) return null;
  const byCatalog = new Map();
  constituents.forEach(w => {
    const cat = catalogNumber(w.title);
    if (cat != null) byCatalog.set(cat, w);
  });
  const useCatalog = byCatalog.size === constituents.length;
  const covered = new Set();
  const tracks = [];
  for (const track of raw) {
    const name = cleanText(track.trackName, 300);
    if (!name) continue;
    let constituent = null;
    if (useCatalog) {
      const cat = trackCatalogNumber(name);
      if (cat != null && !byCatalog.has(cat)) continue; // other work on the album
      constituent = cat != null ? byCatalog.get(cat) : null;
    } else {
      const tokens = titleTokens(name);
      constituent = constituents.find(w => {
        const no = String(w.title).match(/\bno\.?\s*(\d+)/i);
        const forms = [...titleTokens(w.title)].filter(t => WORK_FORMS.has(t));
        return no && forms.some(f => tokens.has(f)) &&
          new RegExp('\\bno\\.?\\s*' + no[1] + '\\b', 'i').test(name);
      }) || null;
    }
    if (constituent) covered.add(String(constituent.id || constituent.title));
    let title = name;
    const colon = name.indexOf(': ');
    if (constituent && colon > 0) {
      /* "Partita No. 1 in B-Flat Major, BWV 825: I. Praeludium"
         -> "Partita no. 1: I. Praeludium" */
      title = shortWorkLabel(constituent.title) + ': ' + name.slice(colon + 2).trim();
    }
    tracks.push({
      id: slug(title) + '-' + (tracks.length + 1),
      title,
      position: tracks.length + 1,
      disc: Number(track.discNumber) || 1,
      lengthMs: Number(track.trackTimeMillis) || null,
      workId: constituent && constituent.id ? String(constituent.id) : null
    });
  }
  if (covered.size < constituents.length) return null;
  if (tracks.length <= constituents.length) return null;
  return tracks;
}
function appleCandidateScore(album, surname, title, constituents) {
  const name = String(album.collectionName || '');
  const tokens = titleTokens(name);
  if (!tokens.has(surname) &&
      !titleTokens(album.artistName || '').has(surname)) return -1;
  const forms = [...titleTokens(title)].filter(t => WORK_FORMS.has(t));
  if (forms.length && !forms.some(f => tokens.has(f))) return -1;
  const count = Number(album.trackCount) || 0;
  if (count && count <= constituents.length) return -1;
  let score = titleSimilarity(name, surname + ' ' + title) * 4;
  if (tokens.has('complete')) score += 3;
  if (tokens.has(surname)) score += 2;
  if (/classical/i.test(album.primaryGenreName || '')) score += 1;
  if (/\b(vol|volume|part|disc|highlights|best|selection|favourites|favorites)\b/i
      .test(name) && !tokens.has('complete')) score -= 4;
  return score;
}
async function appleCollectionMovements(constituents, composerName, title) {
  const surname = surnameOf(composerName);
  if (!surname) return null;
  const terms = [
    surname + ' ' + title,
    surname + ' complete ' + title.replace(/\s+for\s+.*$/i, '')
  ].filter((t, i, a) => a.indexOf(t) === i);
  const candidates = new Map();
  for (const term of terms) {
    const data = await itunesFetch('/search?term=' + encodeURIComponent(term) +
      '&entity=album&media=music&limit=25');
    ((data && data.results) || []).forEach(album => {
      if (!album || !album.collectionId || candidates.has(album.collectionId)) return;
      const score = appleCandidateScore(album, surname, title, constituents);
      if (score >= 0) candidates.set(album.collectionId, { album, score });
    });
    if (candidates.size) break;
  }
  const ranked = [...candidates.values()]
    .sort((a, b) => b.score - a.score).slice(0, 6);
  for (const { album } of ranked) {
    const data = await itunesFetch('/lookup?id=' +
      encodeURIComponent(album.collectionId) + '&entity=song&limit=200');
    const tracks = appleCollectionTracks(data && data.results, constituents);
    if (tracks) return { album, tracks };
  }
  return null;
}

/* Single-work album tracklist from Apple Music/iTunes Search: a
   dedicated album's tracks are the movements (Bach: St. John Passion
   = 40 tracks, every one tagged BWV 245). Accepted only when the
   tracks verify against the work: with a catalog number, at least
   half the tracks must carry it (other catalog numbers dropped, so
   a paired St Matthew BWV 244 cannot leak in), or the album name
   itself carries it with no foreign catalog numbers; without one,
   most track titles must name the work, or the album title must be
   the work title. Fewer than 3 verified tracks rejects, so a
   2-movement work (Toccata and Fugue) still falls through to
   MusicBrainz parts. Returns {album, tracks} or null. */
export function appleSingleTracks(results, albumName, title, canonicalTitle) {
  const raw = (results || []).filter(r => r && r.wrapperType === 'track' && r.trackName)
    .sort((a, b) => ((Number(a.discNumber) || 1) - (Number(b.discNumber) || 1)) ||
      ((Number(a.trackNumber) || 0) - (Number(b.trackNumber) || 0)));
  if (raw.length < 3) return null;
  const wantedRange = catalogRange(canonicalTitle) || catalogRange(title);
  const albumRange = catalogRange(albumName);
  /* Album-named range is trusted only when the album actually names
     the work (Inventions & Sinfonias, BWV 772-801). */
  const range = wantedRange || (albumRange &&
    Math.max(titleSimilarity(albumName, title),
      titleSimilarity(albumName, canonicalTitle)) >= 0.5 ? albumRange : null);
  const wanted = range ? null : (catalogKey(canonicalTitle) || catalogKey(title));
  const albumKey = catalogKey(albumName);
  const titleMatch = name => {
    const colon = name.indexOf(': ');
    const prefix = colon > 0 ? name.slice(0, colon) : name;
    return Math.max(titleSimilarity(prefix, title),
      titleSimilarity(prefix, canonicalTitle)) >= 0.6;
  };
  let matched = 0, other = 0;
  const coveredNumbers = new Set();
  const verdict = raw.map(track => {
    const name = cleanText(track.trackName, 300);
    if (!name) return 'drop';
    const key = catalogKey(name);
    if (range && key) {
      const m = key.match(/^([a-z]+)(\d+)/);
      const n = m ? Number(m[2]) : null;
      if (m && m[1] === range.prefix && n >= range.lo && n <= range.hi) {
        matched++; coveredNumbers.add(n); return 'keep';
      }
      other++; return 'drop'; // outside BWV 772-801: another work
    }
    if (wanted && key === wanted) { matched++; return 'keep'; }
    if (wanted && key) { other++; return 'drop'; }
    if (!wanted && titleMatch(name)) { matched++; return 'keep'; }
    /* Spoken bonus tracks on otherwise-verified albums (the Gould
       Goldberg interview) are not movements. */
    if (/\b(interview|discusses|commentary|spoken|bonus track|trailer)\b/i.test(name))
      return 'drop';
    return 'unknown';
  });
  let keepUnknown = false;
  if (range) {
    const size = range.hi - range.lo + 1;
    if (matched < 3 || coveredNumbers.size < Math.ceil(size * 0.9)) return null;
    /* Untagged tracks only when numbers are missing (they may be the
       missing pieces); full coverage means untagged is bonus. */
    const unknownCount = verdict.filter(v => v === 'unknown').length;
    keepUnknown = coveredNumbers.size < size &&
      unknownCount <= (size - coveredNumbers.size) + 2;
  } else if (wanted) {
    if (matched >= 3 && matched >= raw.length / 2)
      /* Mostly catalog-tagged: untagged remainder is bonus material.
         Half-tagged: untagged tracks are likely movements too. */
      keepUnknown = other === 0 && matched < raw.length * 0.8;
    else if (albumKey === wanted && other === 0) keepUnknown = true;
    else return null;
  } else if (matched >= 3 && matched >= raw.length * 0.6) {
    keepUnknown = false;
  } else if (Math.max(titleSimilarity(albumName, title),
      titleSimilarity(albumName, canonicalTitle)) >= 0.85) {
    keepUnknown = true;
  } else return null;
  /* Exact-album acceptance with catalog-tagged tracks: keep the
     dominant consecutive run (772-801) and drop extras (BWV 832,
     996 on a 46-track Inventions album). */
  if (!range && !wanted && keepUnknown) {
    const numbers = raw.map(t => {
      const m = String(catalogKey(t.trackName) || '').match(/^([a-z]+)(\d+)/);
      return m ? { prefix: m[1], n: Number(m[2]) } : null;
    });
    const tagged = numbers.filter(Boolean);
    const distinct = [...new Set(tagged.map(x => x.n))].sort((a, b) => a - b);
    if (tagged.length >= raw.length * 0.8 && distinct.length >= 10) {
      let runStart = distinct[0], bestRun = [distinct[0], distinct[0]];
      for (let i = 1; i <= distinct.length; i++) {
        if (i === distinct.length || distinct[i] !== distinct[i - 1] + 1) {
          if (distinct[i - 1] - runStart > bestRun[1] - bestRun[0])
            bestRun = [runStart, distinct[i - 1]];
          runStart = distinct[i];
        }
      }
      if (bestRun[1] - bestRun[0] + 1 >= distinct.length * 0.8) {
        numbers.forEach((x, i) => {
          if (x && (x.n < bestRun[0] || x.n > bestRun[1])) verdict[i] = 'drop';
        });
      }
    }
  }
  const tracks = [];
  const seenVersion = new Set();
  raw.forEach((track, i) => {
    if (verdict[i] === 'drop' || (verdict[i] === 'unknown' && !keepUnknown)) return;
    const name = cleanText(track.trackName, 300);
    let text = name;
    const colon = name.indexOf(': ');
    if (colon > 0) {
      const prefix = name.slice(0, colon);
      /* "St. John Passion, BWV 245: No. 1, Chorus: ..." -> "No. 1, ..." */
      if ((wanted && catalogKey(prefix) === wanted) || titleMatch(name))
        text = name.slice(colon + 2).trim() || name;
    }
    /* Alternate-version duplicates (BWV 772 first/second version on
       the Complete Inventions album) are one movement, not two. */
    const versionKey = slug(text.replace(
      /\s*\((?:first|second|alternate|early|late) version\)\s*$/i, ''));
    if (versionKey !== slug(text)) {
      if (seenVersion.has(versionKey)) return;
      seenVersion.add(versionKey);
    }
    tracks.push({
      id: slug(text) + '-' + (tracks.length + 1),
      title: text,
      position: tracks.length + 1,
      disc: Number(track.discNumber) || 1,
      lengthMs: Number(track.trackTimeMillis) || null,
      workId: null
    });
  });
  return tracks.length >= 3 ? tracks : null;
}
function appleSingleCandidateScore(album, surname, title, canonicalTitle, wanted, rank) {
  const name = String(album.collectionName || '');
  const tokens = titleTokens(name);
  if (!tokens.has(surname) &&
      !titleTokens(album.artistName || '').has(surname)) return -1;
  const albumKey = catalogKey(name);
  if (wanted && albumKey && albumKey !== wanted) return -1; // BWV 244 album
  const wantedRange = catalogRange(canonicalTitle) || catalogRange(title);
  const albumRange = catalogRange(name);
  if (wantedRange && albumRange &&
      (albumRange.prefix !== wantedRange.prefix ||
       albumRange.lo !== wantedRange.lo || albumRange.hi !== wantedRange.hi))
    return -1; // partial set, e.g. BWV 772-786 for 772-801
  const similarity = Math.max(
    titleSimilarity(name, surname + ' ' + title),
    titleSimilarity(name, surname + ' ' + canonicalTitle),
    titleSimilarity(name, title));
  if (similarity < 0.5 && !(wanted && albumKey === wanted)) return -1;
  const count = Number(album.trackCount) || 0;
  if (count && (count < 3 || count > 200)) return -1;
  let score = similarity * 4 - rank * 0.05;
  if (wanted && albumKey === wanted) score += 3;
  if (albumRange) score += 3; // range-named album verifies by coverage
  if (tokens.has(surname)) score += 2;
  if (/classical/i.test(album.primaryGenreName || '')) score += 1;
  if (/\b(highlights|best|selection|favourites|favorites|vol|volume|part|disc)\b/i
      .test(name)) score -= 4;
  if (/\b(deluxe|live|remaster)/i.test(name)) score -= 1;
  return score;
}
async function appleSingleWorkMovements(composerName, title, canonicalTitle) {
  const surname = surnameOf(composerName);
  if (!surname) return null;
  const range = catalogRange(canonicalTitle) || catalogRange(title);
  const wanted = range ? null : (catalogKey(canonicalTitle) || catalogKey(title));
  const terms = [surname + ' ' + title];
  if (wanted) terms.push(surname + ' ' + catalogLabel(wanted));
  if (range) terms.push(surname + ' ' + range.prefix.toUpperCase() +
    ' ' + range.lo + '-' + range.hi);
  const tried = new Set();
  for (const term of terms) {
    const data = await itunesFetch('/search?term=' + encodeURIComponent(term) +
      '&entity=album&media=music&limit=25');
    const candidates = [];
    ((data && data.results) || []).forEach((album, rank) => {
      if (!album || !album.collectionId || tried.has(album.collectionId)) return;
      const score = appleSingleCandidateScore(
        album, surname, title, canonicalTitle, wanted, rank);
      if (score >= 0) candidates.push({ album, score });
    });
    candidates.sort((a, b) => b.score - a.score);
    for (const { album } of candidates.slice(0, 6)) {
      tried.add(album.collectionId);
      const lookup = await itunesFetch('/lookup?id=' +
        encodeURIComponent(album.collectionId) + '&entity=song&limit=200');
      const tracks = appleSingleTracks(lookup && lookup.results,
        album.collectionName || '', title, canonicalTitle);
      if (tracks) return { album, tracks };
    }
  }
  return null;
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

  /* 2. Collection of constituent works (Partitas for Keyboard,
        Violin Sonatas and Partitas, Brandenburg Concertos): expand
        each to its movements; if MusicBrainz cannot, list the
        constituents themselves rather than nothing. */
  const constituents = openOpusConstituents(works, matched, title);
  if (constituents.length >= 2) {
    /* Complete-set album first: 2 fast calls and every movement,
       vs 12 spaced MusicBrainz calls that all fail when it is busy
       (which is how Partitas ended up listing only 6 constituents). */
    const apple = await appleCollectionMovements(constituents, composerName, title);
    if (apple) {
      return {
        ok: true, kind: 'movements', source: 'Apple Music',
        sourceUrl: cleanText(apple.album.collectionViewUrl || '', 500) ||
          'https://music.apple.com/',
        workId: null, openOpus,
        artist: composerName,
        album: cleanText(apple.album.collectionName || title, 300), year,
        tracks: apple.tracks
      };
    }
    const expanded = await expandConstituents(constituents, composerName, minIntervalMs);
    if (expanded) {
      return {
        ok: true, kind: 'movements', source: 'MusicBrainz',
        sourceUrl: 'https://musicbrainz.org/search?query=' +
          encodeURIComponent(title) + '&type=work',
        workId: null, openOpus,
        artist: composerName, album: cleanText(title, 300), year,
        tracks: expanded
      };
    }
    return {
      ok: true, kind: 'movements', source: 'Open Opus',
      sourceUrl: 'https://openopus.org/', workId: null, openOpus,
      artist: composerName, album: canonicalTitle, year, cacheSeconds: 300,
      tracks: constituents.map((w, i) => ({
        id: slug(w.title) + '-' + (i + 1),
        title: cleanText(w.title, 300),
        position: i + 1, disc: 1, lengthMs: null,
        workId: w.id ? String(w.id) : null
      }))
    };
  }

  /* 3. Single work: dedicated Apple album first (its tracks are all
        the movements; MusicBrainz parts can be partial, e.g. only
        Part I of BWV 245), verified by catalog number/title. */
  const appleSingle = await appleSingleWorkMovements(composerName, title, canonicalTitle);
  if (appleSingle) {
    return {
      ok: true, kind: 'movements', source: 'Apple Music',
      sourceUrl: cleanText(appleSingle.album.collectionViewUrl || '', 500) ||
        'https://music.apple.com/',
      workId: null, openOpus,
      artist: composerName,
      album: cleanText(appleSingle.album.collectionName || title, 300), year,
      tracks: appleSingle.tracks
    };
  }

  /* 4. MusicBrainz work search, then parts of the best candidate. */
  const queries = [
    'work:' + luceneQuote(canonicalTitle) + ' AND artist:' + luceneQuote(composerName)
  ];
  if (canonicalTitle !== title || composerName !== artist) {
    queries.push('work:' + luceneQuote(title) + ' AND artist:' + luceneQuote(artist));
  }
  /* Catalog-number search finds the entity that actually carries
     parts (Johannes-Passion, BWV 245) when title searches only find
     a same-named work with no parts attached. */
  const wantedKey = catalogKey(canonicalTitle) || catalogKey(title);
  if (wantedKey) queries.push('work:' + luceneQuote(catalogLabel(wantedKey)));
  /* Accumulate across queries instead of stopping at the first
     non-empty one: that first hit may have no parts at all. */
  const seenCandidate = new Set();
  let candidates = [];
  for (const query of queries) {
    const res = await mbFetch(MB_BASE + '/work/?query=' +
      encodeURIComponent(query) + '&fmt=json&limit=10', minIntervalMs);
    if (!res.ok) continue;
    const data = await res.json();
    for (const w of (data.works || [])) {
      if (w && w.id && !seenCandidate.has(w.id)) {
        seenCandidate.add(w.id); candidates.push(w);
      }
    }
    if (candidates.length >= 10) break;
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

  return null;
}



/* Plain-album songs from Apple Music/iTunes Search (no key): the
   fallback when MusicBrainz is busy (503) or has no match, so an
   album like Louis Armstrong - All Time Greatest Hits does not end
   at "Could not load songs from MusicBrainz". Accepted only when
   artist and album title both match. Track ids use the MusicBrainz
   slug-disc-position shape so check-offs survive switching source. */
export function appleAlbumScore(albumObj, artist, album, year) {
  if (!albumObj || !albumObj.collectionId) return -1;
  const artistSim = titleSimilarity(albumObj.artistName || '', artist);
  const albumSim = titleSimilarity(albumObj.collectionName || '', album);
  if (artistSim < 0.5 || albumSim < 0.5) return -1;
  let score = artistSim * 2 + albumSim * 3;
  const y = Number(String(albumObj.releaseDate || '').slice(0, 4)) || null;
  if (year && y === Number(year)) score += 1;
  if (albumObj.trackCount) score += Math.min(albumObj.trackCount, 30) / 100;
  return score;
}
export function normalizeAppleAlbumTracks(results) {
  const raw = (results || []).filter(r => r && r.wrapperType === 'track' && r.trackName)
    .sort((a, b) => ((Number(a.discNumber) || 1) - (Number(b.discNumber) || 1)) ||
      ((Number(a.trackNumber) || 0) - (Number(b.trackNumber) || 0)));
  return raw.map((r, i) => {
    const disc = Number(r.discNumber) || 1;
    const position = Number(r.trackNumber) || i + 1;
    const title = cleanText(r.trackName, 300);
    return { id: slug(title) + '-' + disc + '-' + position, title,
      position, disc, lengthMs: Number(r.trackTimeMillis) || null };
  }).filter(t => t.title);
}
async function appleAlbumSongs(artist, album, year) {
  const data = await itunesFetch('/search?term=' +
    encodeURIComponent(artist + ' ' + album) +
    '&entity=album&media=music&limit=25');
  const candidates = [];
  ((data && data.results) || []).forEach(a => {
    const score = appleAlbumScore(a, artist, album, year);
    if (score >= 0) candidates.push({ album: a, score });
  });
  candidates.sort((a, b) => b.score - a.score);
  for (const { album: found } of candidates.slice(0, 4)) {
    const lookup = await itunesFetch('/lookup?id=' +
      encodeURIComponent(found.collectionId) + '&entity=song&limit=200');
    const tracks = normalizeAppleAlbumTracks(lookup && lookup.results);
    if (tracks.length) return { album: found, tracks };
  }
  return null;
}

async function handleMusicbrainzGet({ request, env }) {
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
        return json(404, { ok: false, error: 'not_found', kind: 'movements', artist, album });
      }
      const cacheSeconds = result.cacheSeconds;
      delete result.cacheSeconds;
      return json(200, result, cacheSeconds || true);
    }
    /* MusicBrainz first; Apple Music fallback when it is busy
       (503/429 after retry) or has no match, instead of failing
       the whole album. Only if both fail is it an error/not-found. */
    let mbStatus = null, mbResult = null;
    try {
      const query = 'release:' + luceneQuote(album) + ' AND artist:' + luceneQuote(artist);
      const searchUrl = MB_BASE + '/release/?query=' + encodeURIComponent(query) +
        '&fmt=json&limit=10';
      const searchRes = await mbFetch(searchUrl, minIntervalMs);
      if (!searchRes.ok) mbStatus = searchRes.status;
      else {
        const search = await searchRes.json();
        const release = pickRelease(search.releases, year);
        if (release) {
          const releaseUrl = MB_BASE + '/release/' + encodeURIComponent(release.id) +
            '?inc=recordings&fmt=json';
          const releaseRes = await mbFetch(releaseUrl, minIntervalMs);
          if (!releaseRes.ok) mbStatus = releaseRes.status;
          else {
            const full = await releaseRes.json();
            const tracks = normalizeTracks(full);
            if (tracks.length) mbResult = {
              ok: true,
              source: 'MusicBrainz',
              sourceUrl: 'https://musicbrainz.org/release/' + release.id,
              releaseId: release.id,
              artist,
              album: cleanText(full.title || album, 300),
              year: Number(String(full.date || '').slice(0, 4)) || year,
              tracks
            };
          }
        }
      }
    } catch (err) { mbStatus = mbStatus || 502; }
    if (mbResult) return json(200, mbResult, true);
    const apple = await appleAlbumSongs(artist, album, year);
    if (apple) {
      return json(200, {
        ok: true,
        source: 'Apple Music',
        sourceUrl: cleanText(apple.album.collectionViewUrl || '', 500) ||
          'https://music.apple.com/',
        artist,
        album: cleanText(apple.album.collectionName || album, 300),
        year: Number(String(apple.album.releaseDate || '').slice(0, 4)) || year,
        tracks: apple.tracks
      }, true);
    }
    if (mbStatus) {
      return json(502, { ok: false, error: 'musicbrainz_search_failed', status: mbStatus });
    }
    return json(404, { ok: false, error: 'not_found', artist, album });
  } catch (err) {
    return json(502, { ok: false, error: 'musicbrainz_unreachable' });
  }
}

export function onRequestGet(context) {
  return withEdgeCache(context, handleMusicbrainzGet);
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method_not_allowed' });
}
