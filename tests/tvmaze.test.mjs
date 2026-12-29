// TVmaze TV-by-episode: Pages Function proxy + client fetch/cache/render.
// All network is mocked; no live TVmaze calls in tests. Fixtures mirror
// TVmaze's real Star Trek listing (show "Star Trek", 1966, S1E1 "The
// Man Trap", plus "The Cage" as a season-1 special).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet, parseShowQuery, pickShow, normalizeEpisodes } from '../functions/api/tvmaze.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const env = { TVMAZE_MIN_INTERVAL_MS: 0 };
function req(qs) {
  return { request: new Request('https://example.test/api/tvmaze?' + qs), env };
}
async function body(res) { return JSON.parse(await res.text()); }

const trekSearch = [
  { score: 0.9, show: { id: 490, name: 'Star Trek', premiered: '1966-09-08',
    url: 'https://www.tvmaze.com/shows/490/star-trek' } },
  { score: 0.8, show: { id: 633, name: 'Star Trek: The Next Generation', premiered: '1987-09-28',
    url: 'https://www.tvmaze.com/shows/633/star-trek-the-next-generation' } },
];
const trekEpisodes = [
  { id: 44376, name: 'The Cage', season: 1, number: null, type: 'insignificant_special', airdate: '1988-10-04' },
  { id: 44377, name: 'The Man Trap', season: 1, number: 1, type: 'regular', airdate: '1966-09-08' },
  { id: 44378, name: 'Charlie X', season: 1, number: 2, type: 'regular', airdate: '1966-09-15' },
  { id: 44460, name: 'Turnabout Intruder', season: 3, number: 24, type: 'regular', airdate: '1969-06-03' },
  { id: 999999, name: 'Future Episode', season: 4, number: 1, type: 'regular', airdate: '2999-01-01' },
];

// Title parsing: series, season entries, parenthetical years.
assert.deepEqual(parseShowQuery('Star Trek: The Original Series'),
  { query: 'Star Trek: The Original Series', season: null });
assert.deepEqual(parseShowQuery('Daredevil S1'), { query: 'Daredevil', season: 1 });
assert.deepEqual(parseShowQuery('The Mandalorian Season 2'), { query: 'The Mandalorian', season: 2 });
assert.deepEqual(parseShowQuery('Doctor Who Series 13: Flux'), { query: 'Doctor Who', season: 13 });
assert.deepEqual(parseShowQuery('Doctor Who (1963–1989)'), { query: 'Doctor Who', season: null });
assert.deepEqual(parseShowQuery('The Flash (TV)'), { query: 'The Flash', season: null });

// Strict matching: pre-colon + premiere year, never a wrong show.
assert.equal(pickShow(trekSearch, 'Star Trek: The Original Series', 1966).id, 490,
  'TOS matches TVmaze "Star Trek" (1966)');
assert.equal(pickShow(trekSearch, 'Star Trek: The Original Series', 1987), null,
  'pre-colon match rejected when premiere year differs');
assert.equal(pickShow(trekSearch, 'Star Trek: The Next Generation', 1987).id, 633);
assert.equal(pickShow(trekSearch, 'Daredevil', 2016), null, 'no fuzzy substitution');

// Clone Wars 2003 vs The Clone Wars 2008 are distinct exact matches.
{
  const cloneSearch = [
    { score: 0.9, show: { id: 1259, name: 'Star Wars: Clone Wars', premiered: '2003-11-07' } },
    { score: 0.95, show: { id: 563, name: 'Star Wars: The Clone Wars', premiered: '2008-10-03' } },
  ];
  assert.equal(pickShow(cloneSearch, 'Star Wars: Clone Wars', 2003).id, 1259);
  assert.equal(pickShow(cloneSearch, 'Star Wars: The Clone Wars', 2008).id, 563);
  const eps2003 = normalizeEpisodes([
    { id: 1, name: 'Chapter I', season: 1, number: 1, type: 'regular', airdate: '2003-11-07' },
    { id: 25, name: 'Chapter XXV', season: 3, number: 5, type: 'regular', airdate: '2005-03-25' },
  ], null, 2003, '2026-12-28');
  assert.deepEqual(eps2003.map(e => [e.season, e.number]), [[1, 1], [3, 5]],
    '2003 micro-series keeps its seasons');
}

// Normalization: specials, unaired dropped, stable ids, season filter.
{
  const eps = normalizeEpisodes(trekEpisodes, null, 1966, '2026-12-28');
  assert.deepEqual(eps.map(e => e.title),
    ['The Man Trap', 'Charlie X', 'The Cage', 'Turnabout Intruder'],
    'regular episodes first per season, special after, unaired dropped');
  assert.equal(eps[0].id, 's1e1-the-man-trap', 'stable episode progress id');
  assert.equal(eps[2].special, true);
  const s3 = normalizeEpisodes(trekEpisodes, 3, 1969, '2026-12-28');
  assert.deepEqual(s3.map(e => e.title), ['Turnabout Intruder'], 'season entry keeps only its season');
  // Doctor Who "Season 1" (2024) is TVmaze season 14: year remaps it.
  const who = [
    { id: 1, name: 'Rose', season: 1, number: 1, type: 'regular', airdate: '2005-03-26' },
    { id: 2, name: 'Space Babies', season: 14, number: 1, type: 'regular', airdate: '2024-05-11' },
  ];
  assert.deepEqual(normalizeEpisodes(who, 1, 2024, '2026-12-28').map(e => e.title),
    ['Space Babies'], 'season renumbering resolved by airdate year');
}

// Proxy: search + episodes, identifying User-Agent, cacheable, credited.
{
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), headers: opts.headers });
    return { ok: true, status: 200,
      json: async () => (String(url).includes('/search/shows') ? trekSearch : trekEpisodes) };
  };
  const res = await onRequestGet(req('show=' + encodeURIComponent('Star Trek: The Original Series') + '&year=1966'));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /public, max-age=/, 'episode response is cacheable');
  const data = await body(res);
  assert.equal(data.ok, true);
  assert.equal(data.show, 'Star Trek');
  assert.equal(data.source, 'TVmaze');
  assert.ok(data.sourceUrl.includes('tvmaze.com'), 'TVmaze credited with link (CC BY-SA)');
  assert.equal(data.episodes.length, 4);
  assert.equal(calls.length, 2, 'one search + one episode lookup');
  assert.ok(calls[1].url.includes('/shows/490/episodes?specials=1'), 'specials included');
  for (const c of calls)
    assert.match(c.headers['user-agent'], /^Progression\//, 'meaningful User-Agent sent');
  assert.ok(!('authorization' in calls[0].headers), 'no API key needed or sent');
}

// Proxy validation / not-found / upstream failure.
{
  globalThis.fetch = async () => { throw new Error('fetch should not run'); };
  assert.equal((await onRequestGet(req('year=1966'))).status, 400, 'show required');

  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [] });
  const nf = await onRequestGet(req('show=Nothing&year=2000'));
  assert.equal(nf.status, 404);
  assert.equal((await body(nf)).error, 'not_found');

  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  assert.equal((await onRequestGet(req('show=Star%20Trek'))).status, 502, 'upstream failure is 502');
}

// Client: toggle, lazy load wiring, retry, grouped checkable rendering.
assert(html.includes('id="pref-tv-by-episode"') && html.includes('TV / Streaming by episode'),
  'tv by episode toggle present');
assert(html.includes('tvLoadEpisodes(d)') && html.includes('data-tv-retry'),
  'expanding Episodes lazily loads TVmaze, retry offered on failure');

const start = html.indexOf('function catalogEntryCount');
const end = html.indexOf('function save(){', start);
assert(start > 0 && end > start, 'sublist helper block found');
function runClient(prefs, progress, store) {
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const fn = new Function('prefs', 'progress', 'key', 'esc', 'universes', 'meta', 'KEY', 'MKEY', 'localStorage',
    html.slice(start, end) +
    ';return {entrySublistHtml,tvFetchEpisodes,tvParseShow,tvEpisodesBodyHtml,tvCacheStore,tvCacheKey};');
  const key = (u, d, id) => u + '/' + d + '/' + id;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return fn(prefs, progress, key, esc, [], {}, 'K', 'M', ls);
}
const trek = { id: 'star-trek', name: 'Star Trek', dimensions: [
  { id: 'tv', name: 'TV / Streaming', entries: [
    { id: 'star-trek-the-original-series', title: 'Star Trek: The Original Series', year: 1966, type: 'tv' },
    { id: 'star-trek-section-31', title: 'Star Trek: Section 31', year: 2025, type: 'tv' },
  ]},
  { id: 'movies', name: 'Movies', entries: [
    { id: 'star-trek-2009', title: 'Star Trek', year: 2009, type: 'movie' },
  ]},
]};

{
  // Off by default; on -> pending Episodes sublist; movies never get one.
  let h = runClient({}, {}, {});
  assert.equal(h.entrySublistHtml(trek, trek.dimensions[0], trek.dimensions[0].entries[0]), '',
    'episodes sublist off by default');
  h = runClient({ tvByEpisode: true }, {}, {});
  const pending = h.entrySublistHtml(trek, trek.dimensions[0], trek.dimensions[0].entries[0]);
  assert(pending.includes('Episodes') && pending.includes('data-tv-show="Star Trek: The Original Series"') &&
    pending.includes('Expand to load episodes from TVmaze'), 'pending episodes sublist lazy-loads');
  assert.equal(h.entrySublistHtml(trek, trek.dimensions[1], trek.dimensions[1].entries[0]), '',
    'movie entries get no episodes sublist');

  // Cached episodes render grouped by season, checkable, credited.
  const store = {};
  h = runClient({ tvByEpisode: true },
    { 'star-trek/tv/star-trek-the-original-series/s1e1-the-man-trap': 1 }, store);
  h.tvCacheStore(h.tvCacheKey('Star Trek: The Original Series', 1966), {
    episodes: [
      { id: 's1e1-the-man-trap', title: 'The Man Trap', season: 1, number: 1, special: false, airdate: '1966-09-08' },
      { id: 'special-44376-the-cage', title: 'The Cage', season: 1, number: null, special: true, airdate: '1988-10-04' },
      { id: 's3e24-turnabout-intruder', title: 'Turnabout Intruder', season: 3, number: 24, special: false, airdate: '1969-06-03' },
    ],
    showId: 490, show: 'Star Trek',
    sourceUrl: 'https://www.tvmaze.com/shows/490/star-trek', fetchedAt: Date.now(),
  });
  const rendered = h.entrySublistHtml(trek, trek.dimensions[0], trek.dimensions[0].entries[0]);
  assert(rendered.includes('Season 1') && rendered.includes('Season 3'), 'episodes grouped by season');
  assert(rendered.includes('S1 E1 · The Man Trap') && rendered.includes('Special · The Cage'),
    'episode numbering and specials labeled');
  assert(rendered.includes('1 / 3') && rendered.includes('checked'), 'episode progress counted');
  assert(rendered.includes('>TVmaze</a>'), 'TVmaze credit link shown');
  // Season select-all: one checkbox per season group; partial season is
  // indeterminate, untouched season unchecked, full season checked.
  assert.equal((rendered.match(/data-season-all=/g) || []).length, 2,
    'one select-all checkbox per season');
  assert(rendered.includes('data-season="1"  data-indeterminate="1"') &&
    rendered.includes('aria-label="Select all Season 1 episodes"'),
    'partial season select-all is indeterminate');
  assert(rendered.includes('data-season="3"  aria-label="Select all Season 3 episodes"'),
    'untouched season select-all unchecked');
  const hFull = runClient({ tvByEpisode: true }, { 'x/tv/y/s1e1-a': 1 }, {});
  assert(hFull.tvEpisodesBodyHtml('x/tv/y', { episodes: [
    { id: 's1e1-a', title: 'A', season: 1, number: 1, airdate: '2000-01-01' },
  ] }).includes('data-season="1" checked'), 'full season select-all checked');
  assert(html.includes("seasonAll.closest('[data-season-group]')") &&
    html.includes("group.querySelectorAll('input[type=checkbox][data-k]')"),
    'season checkbox toggles only its season group episodes');
  assert.deepEqual(h.tvParseShow('Daredevil S1'), { query: 'Daredevil', season: 1 });
}

// Client direct fallback (no Pages Function): search + episodes, strict pick.
{
  const h = runClient({ tvByEpisode: true }, {}, {});
  const calls = [];
  const fetchFn = async url => {
    calls.push(String(url));
    return { ok: true, status: 200,
      json: async () => (String(url).includes('/search/shows') ? trekSearch : trekEpisodes) };
  };
  const result = await h.tvFetchEpisodes('Star Trek: The Original Series', 1966,
    { fetchFn, proxyBase: '' });
  assert.equal(result.show, 'Star Trek');
  assert.equal(result.episodes[0].title, 'The Man Trap');
  assert.equal(calls.length, 2);
  const missing = await h.tvFetchEpisodes('Star Trek: Section 31', 2025, { fetchFn, proxyBase: '' });
  assert.equal(missing.notFound, true, 'film with no TVmaze series is not-found, not a wrong show');
}

console.log('tvmaze.test.mjs ok');
