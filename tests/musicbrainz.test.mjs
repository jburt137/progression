// MusicBrainz albums-by-song: Pages Function proxy + client fetch/cache.
// All network is mocked; no live MusicBrainz calls in tests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet, openOpusConstituents } from '../functions/api/musicbrainz.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const env = { MB_MIN_INTERVAL_MS: 0 };
function req(qs) {
  return { request: new Request('https://example.test/api/musicbrainz?' + qs), env };
}
async function body(res) { return JSON.parse(await res.text()); }

const searchPayload = { releases: [
  { id: 'bootleg-1', title: 'Abbey Road', score: 100, status: 'Bootleg', date: '1969', 'track-count': 17 },
  { id: 'official-1', title: 'Abbey Road', score: 98, status: 'Official', date: '1969-09-26', 'track-count': 17 },
  { id: 'empty-1', title: 'Abbey Road', score: 99, status: 'Official', date: '1969', 'track-count': 0 },
]};
const releasePayload = { id: 'official-1', title: 'Abbey Road', date: '1969-09-26', media: [
  { tracks: [
    { position: 1, title: 'Come Together', length: 259000 },
    { position: 2, title: 'Something', length: 182000 },
  ]},
]};

// Proxy: search + release, identifying User-Agent, normalized tracks, cacheable.
{
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url: String(url), headers: opts.headers });
    return { ok: true, status: 200,
      json: async () => (String(url).includes('/release/?') ? searchPayload : releasePayload) };
  };
  const res = await onRequestGet(req('artist=Beatles&album=Abbey%20Road&year=1969'));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /public, max-age=/, 'tracklist response is cacheable');
  const data = await body(res);
  assert.equal(data.ok, true);
  assert.equal(data.releaseId, 'official-1', 'official release with tracks beats bootleg/empty');
  assert.deepEqual(data.tracks.map(t => t.title), ['Come Together', 'Something']);
  assert.equal(data.tracks[0].id, 'come-together-1-1', 'stable track progress id');
  assert.equal(data.tracks[0].lengthMs, 259000);
  assert.equal(calls.length, 2, 'one search + one release lookup');
  assert.ok(calls[0].url.startsWith('https://musicbrainz.org/ws/2/release/?query='));
  assert.ok(decodeURIComponent(calls[0].url).includes('artist:"Beatles"'));
  for (const c of calls)
    assert.match(c.headers['user-agent'], /^Progression\//, 'meaningful User-Agent sent');
  assert.ok(!('authorization' in calls[0].headers), 'no API key needed or sent');
}

// Proxy validation / not-found / upstream failure.
{
  globalThis.fetch = async () => { throw new Error('fetch should not run'); };
  assert.equal((await onRequestGet(req('artist=Beatles'))).status, 400, 'album required');

  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ releases: [] }) });
  const nf = await onRequestGet(req('artist=Nobody&album=Nothing'));
  assert.equal(nf.status, 404);
  assert.equal((await body(nf)).error, 'not_found');

  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
  assert.equal((await onRequestGet(req('artist=A&album=B'))).status, 502, 'upstream failure is 502');
}

// Client helpers, extracted like the other prototype-ui behavior tests.
const start = html.indexOf('function catalogEntryCount');
const end = html.indexOf('function save(){', start);
assert(start > 0 && end > start, 'sublist/MusicBrainz helper block found');
assert(html.includes("addEventListener('toggle'") && html.includes('mbLoadSongs(d)'),
  'expanding Songs lazily loads MusicBrainz tracklist');
assert(html.includes('data-mb-retry'), 'retry offered when MusicBrainz load fails');

function runClient(prefs, progress, store) {
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const fn = new Function('prefs', 'progress', 'key', 'esc', 'universes', 'meta', 'KEY', 'MKEY', 'localStorage',
    html.slice(start, end) +
    ';return {entrySublistHtml,entryMusicKind,mbFetchTracks,mbCacheStore,mbCacheKey,mbArtistAlbum,mbCached};');
  return fn(prefs, progress, (u, d, id) => u + '/' + d + '/' + id,
    s => String(s == null ? '' : s), [], {}, 'K', 'M', ls);
}
const beatles = { id: 'beatles', name: 'Beatles', dimensions: [
  { id: 'albums', name: 'Albums', entries: [{ id: 'abbey-road', title: 'Abbey Road', year: 1969, type: 'album' }] }] };
const album = beatles.dimensions[0].entries[0];

// Pending state: no fetch on render, expand-to-load affordance with artist/album.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const out = h.entrySublistHtml(beatles, beatles.dimensions[0], album);
  assert(out.includes('data-mb-artist="Beatles"') && out.includes('data-mb-album="Abbey Road"')
    && out.includes('data-mb-year="1969"'), 'pending Songs carries MusicBrainz lookup attrs');
  assert(out.includes('Expand to load songs'), 'lazy load, not fetched on render');
  assert.deepEqual(h.mbArtistAlbum({ name: 'Christmas Classics' },
    { title: 'Bing Crosby \u2014 White Christmas' }),
    { artist: 'Bing Crosby', album: 'White Christmas', year: null },
    'Artist \u2014 Album titles split for lookup');
  assert.equal(h.mbArtistAlbum({ name: 'U2, Band' }, { title: 'Joshua Tree' }).artist, 'U2');
}

// Cached tracks render immediately with progress keys + attribution, no fetch.
{
  const store = {};
  const h = runClient({ albumsBySong: true },
    { 'beatles/albums/abbey-road/come-together-1-1': 1 }, store);
  h.mbCacheStore(h.mbCacheKey('Beatles', 'Abbey Road'), {
    tracks: [{ id: 'come-together-1-1', title: 'Come Together', position: 1, disc: 1, lengthMs: 259000 }],
    releaseId: 'official-1', sourceUrl: 'https://musicbrainz.org/release/official-1',
    fetchedAt: Date.now(),
  });
  assert(store['progression-musicbrainz-tracks-v7'], 'tracklist cached in localStorage');
  const out = h.entrySublistHtml(beatles, beatles.dimensions[0], album);
  assert(out.includes('Come Together') && out.includes('1 / 1') && out.includes('4:19'),
    'cached songs render with count and length');
  assert(out.includes('data-k="beatles/albums/abbey-road/come-together-1-1"'), 'song progress key');
  assert(out.includes('MusicBrainz'), 'source credited');
  assert(!out.includes('data-mb-artist'), 'cached album does not refetch');
}

// Client fetch via proxy (mocked), not-found, and direct fallback with
// User-Agent + rate-limit spacing when no Pages Function exists.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const urls = [];
  const data = await h.mbFetchTracks('Beatles', 'Abbey Road', 1969, {
    intervalMs: 0,
    fetchFn: async url => { urls.push(String(url)); return {
      ok: true, status: 200,
      json: async () => ({ ok: true, tracks: [{ id: 'x-1-1', title: 'X' }], releaseId: 'r1' }) }; },
  });
  assert.equal(data.tracks[0].title, 'X');
  assert(urls[0].startsWith('/api/musicbrainz?artist=Beatles&album=Abbey%20Road&year=1969'));

  const nf = await h.mbFetchTracks('Nobody', 'Nothing', null, {
    intervalMs: 0, fetchFn: async url => String(url).startsWith('/api/')
      ? { ok: false, status: 404, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => ({ releases: [], results: [] }) },
  });
  assert.equal(nf.notFound, true, 'proxy 404 retries direct, then cached not-found');

  const h2 = runClient({ albumsBySong: true }, {}, {});
  const directCalls = [];
  const t0 = Date.now();
  const direct = await h2.mbFetchTracks('Beatles', 'Abbey Road', 1969, {
    intervalMs: 40,
    fetchFn: async (url, opts) => {
      directCalls.push({ url: String(url), headers: opts.headers, at: Date.now() - t0 });
      if (String(url).startsWith('/api/')) return { ok: false, status: 501, json: async () => ({}) };
      return { ok: true, status: 200,
        json: async () => (String(url).includes('/release/?') ? searchPayload : releasePayload) };
    },
  });
  assert.deepEqual(direct.tracks.map(t => t.title), ['Come Together', 'Something'],
    'direct MusicBrainz fallback when proxy missing');
  const mbCalls = directCalls.filter(c => c.url.includes('musicbrainz.org'));
  assert.equal(mbCalls.length, 2);
  for (const c of mbCalls) assert.match(c.headers['User-Agent'], /^Progression\//);
  assert(mbCalls[1].at - mbCalls[0].at >= 35, 'upstream calls spaced for rate limit');
}

console.log('musicbrainz.test.mjs ok');

// Classical fallback: Open Opus identifies composer/work, MusicBrainz
// work "parts" supply movements. All mocked.
const ooComposer = { composers: [
  { id: '999', name: 'Bach, C.P.E.', complete_name: 'Carl Philipp Emanuel Bach' },
  { id: '87', name: 'Bach', complete_name: 'Johann Sebastian Bach' },
]};
const ooWorks = { works: [
  { id: '1', title: 'Brandenburg Concertos', subtitle: '', genre: 'Orchestral' },
  { id: '2', title: 'Toccata and Fugue in D minor, BWV 565', subtitle: '', genre: 'Keyboard' },
  { id: '3', title: 'Goldberg Variations, BWV 988', subtitle: '', genre: 'Keyboard' },
]};
const mbWorkSearch = { works: [
  { id: 'work-toccata', title: 'Toccata and Fugue in D minor, BWV 565', score: 100 },
]};
const mbWorkFull = {
  id: 'work-toccata', title: 'Toccata and Fugue in D minor, BWV 565',
  relations: [
    { type: 'parts', direction: 'forward', 'ordering-key': 2,
      work: { id: 'part-fugue', title: 'Toccata and Fugue in D minor, BWV 565: Fugue' } },
    { type: 'parts', direction: 'forward', 'ordering-key': 1,
      work: { id: 'part-toccata', title: 'Toccata and Fugue in D minor, BWV 565: Toccata' } },
    { type: 'parts', direction: 'backward', 'ordering-key': 1,
      work: { id: 'parent', title: 'Some Collection' } },
    { type: 'composer', direction: 'backward',
      artist: { id: 'bach-artist', name: 'Johann Sebastian Bach' } },
  ],
};
{
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    calls.push({ url: u, headers: opts.headers });
    const payload = u.includes('api.openopus.org/composer/list/search/') ? ooComposer
      : u.includes('api.openopus.org/work/list/composer/87/') ? ooWorks
      : u.includes('itunes.apple.com/') ? { results: [] }
      : u.includes('musicbrainz.org/ws/2/work/?') ? mbWorkSearch
      : u.includes('musicbrainz.org/ws/2/work/work-toccata') ? mbWorkFull
      : null;
    assert(payload, 'unexpected upstream URL ' + u);
    return { ok: true, status: 200, json: async () => payload };
  };
  const res = await onRequestGet(req(
    'artist=Bach&album=Toccata%20and%20Fugue%20in%20D%20Minor&year=1704&kind=classical'));
  assert.equal(res.status, 200);
  const data = await body(res);
  assert.equal(data.kind, 'movements');
  assert.equal(data.source, 'MusicBrainz');
  assert.equal(data.openOpus.composer, 'Johann Sebastian Bach', 'Open Opus picks J.S. Bach');
  assert.equal(data.openOpus.work, 'Toccata and Fugue in D minor, BWV 565');
  assert.deepEqual(data.tracks.map(t => t.title), ['Toccata', 'Fugue'],
    'parts ordered by ordering-key, parent prefix stripped, reverse part-of ignored');
  assert.equal(data.tracks[0].id, 'toccata-1', 'stable movement progress id');
  assert(calls.some(c => c.url.includes('api.openopus.org/composer/list/search/bach.json')));
  assert(calls.some(c => decodeURIComponent(c.url).includes('artist:"Johann Sebastian Bach"')),
    'MusicBrainz work search uses Open Opus complete composer name');
  for (const c of calls)
    assert.match(c.headers['user-agent'], /^Progression\//, 'identifying User-Agent');
}

// Classical Open Opus constituent fallback when MusicBrainz has no parts.
{
  const works = { works: [
    { id: '1', title: 'Brandenburg Concertos', subtitle: '', genre: 'Orchestral' },
    { id: '11', title: 'Brandenburg Concerto no. 1 in F major, BWV 1046', subtitle: '' },
    { id: '12', title: 'Brandenburg Concerto no. 2 in F major, BWV 1047', subtitle: '' },
    { id: '13', title: 'Brandenburg-ish Fantasy', subtitle: '' },
  ]};
  globalThis.fetch = async url => {
    const u = String(url);
    const payload = u.includes('/composer/list/search/') ? ooComposer
      : u.includes('/work/list/composer/') ? works
      : u.includes('itunes.apple.com/') ? { results: [] }
      : u.includes('/ws/2/work/?') ? { works: [] }
      : null;
    assert(payload, 'unexpected upstream URL ' + u);
    return { ok: true, status: 200, json: async () => payload };
  };
  const res = await onRequestGet(req('artist=Bach&album=Brandenburg%20Concertos&kind=classical'));
  assert.equal(res.status, 200);
  const data = await body(res);
  assert.equal(data.source, 'Open Opus');
  assert.deepEqual(data.tracks.map(t => t.title), [
    'Brandenburg Concerto no. 1 in F major, BWV 1046',
    'Brandenburg Concerto no. 2 in F major, BWV 1047',
  ], 'constituent works become movements, unrelated titles excluded');
}

// Client: classical catalogs label Movements (not Songs), pending attrs
// carry kind=classical, cached movements render with source credit, and
// the old Songs not-found cache does not poison the movements cache.
{
  const bach = { id: 'bach', name: 'Bach', domains: ['music-classical'], dimensions: [
    { id: 'albums', name: 'Works', entries: [
      { id: 'toccata-and-fugue-in-d-minor', title: 'Toccata and Fugue in D Minor', year: 1704, type: 'album' }] }] };
  const work = bach.dimensions[0].entries[0];
  const h = runClient({ albumsBySong: true }, {}, {});
  const pending = h.entrySublistHtml(bach, bach.dimensions[0], work);
  assert(pending.includes('>Songs') && !pending.includes('Movements'),
    'classical sublist labeled Songs on the UI (movements under the hood)');
  assert(pending.includes('data-mb-kind="classical"'), 'pending movements carry classical kind');
  assert(pending.includes('Expand to load songs'));

  const store = {};
  const h2 = runClient({ albumsBySong: true },
    { 'bach/albums/toccata-and-fugue-in-d-minor/toccata-1': 1 }, store);
  h2.mbCacheStore(h2.mbCacheKey('Bach', 'Toccata and Fugue in D Minor'),
    { notFound: true, tracks: [], fetchedAt: Date.now() });
  assert(h2.entrySublistHtml(bach, bach.dimensions[0], work).includes('data-mb-kind="classical"'),
    'stale Songs not-found cache ignored for movements');
  h2.mbCacheStore(h2.mbCacheKey('Bach', 'Toccata and Fugue in D Minor', 'movements'), {
    tracks: [
      { id: 'toccata-1', title: 'Toccata', position: 1, disc: 1, lengthMs: null },
      { id: 'fugue-2', title: 'Fugue', position: 2, disc: 1, lengthMs: null },
    ],
    source: 'MusicBrainz', sourceUrl: 'https://musicbrainz.org/work/work-toccata',
    openOpus: { work: 'Toccata and Fugue in D minor, BWV 565' },
    kind: 'movements', fetchedAt: Date.now(),
  });
  const out = h2.entrySublistHtml(bach, bach.dimensions[0], work);
  assert(out.includes('>Songs') && out.includes('Toccata') && out.includes('Fugue')
    && out.includes('1 / 2'), 'cached classical songs render with count');
  assert(out.includes('data-k="bach/albums/toccata-and-fugue-in-d-minor/toccata-1"'),
    'movement progress key');
  assert(out.includes('Songs:') && out.includes('Open Opus'),
    'source credited as Songs');

  // Client classical fetch hits proxy with kind=classical.
  const urls = [];
  const data = await h.mbFetchTracks('Bach', 'Toccata and Fugue in D Minor', 1704, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => { urls.push(String(url)); return {
      ok: true, status: 200,
      json: async () => ({ ok: true, kind: 'movements', tracks: [{ id: 'toccata-1', title: 'Toccata' }] }) }; },
  });
  assert.equal(data.kind, 'movements');
  assert(urls[0].includes('kind=classical'), 'proxy classical kind param');
}
console.log('classical movements ok');


// Regression: Bach "Partitas for Keyboard" showed no movements.
// Open Opus has no collection entry, only Partita no. 1..6 (genre
// Keyboard, BWV 825-830) plus violin/lute/flute partitas that must be
// excluded; plural "partitas" also never token-matched "partita".
const ooPartitas = { works: [
  { id: '9652', title: 'Partita no. 1 in B flat major, BWV.825', genre: 'Keyboard' },
  { id: '9715', title: 'Partita no. 2 in C minor, BWV.826', genre: 'Keyboard' },
  { id: '9582', title: 'Partita no. 3 in A minor, BWV.827', genre: 'Keyboard' },
  { id: '10090', title: 'Partita no. 4 in D major, BWV.828', genre: 'Keyboard' },
  { id: '9090', title: 'Partita no. 5 in G major, BWV.829', genre: 'Keyboard' },
  { id: '9836', title: 'Partita no. 6 in E minor, BWV.830', genre: 'Keyboard' },
  { id: '9613', title: 'Partita no. 1 for Solo Violin in B minor, BWV.1002', genre: 'Chamber' },
  { id: '9226', title: 'Partita for Lute in C minor, BWV.997', genre: 'Chamber' },
  { id: '9701', title: 'Partita in C minor', genre: 'Keyboard' },
  { id: '1001', title: 'Sonata no. 1 for Solo Violin in G minor, BWV.1001', genre: 'Chamber' },
  { id: '1003', title: 'Sonata no. 2 for Solo Violin in A minor, BWV.1003', genre: 'Chamber' },
  { id: '1014', title: 'Violin Sonata no. 1 in B minor, BWV.1014', genre: 'Chamber' },
]};
{
  const kb = openOpusConstituents(ooPartitas.works, null, 'Partitas for Keyboard');
  assert.deepEqual(kb.map(w => w.title.match(/BWV\.(\d+)/)[1]),
    ['825', '826', '827', '828', '829', '830'],
    'keyboard partitas are the six BWV 825-830 constituents, sorted');
  const vn = openOpusConstituents(ooPartitas.works, null, 'Violin Sonatas and Partitas');
  assert.deepEqual(vn.map(w => w.title.match(/BWV\.(\d+)/)[1]),
    ['1001', '1002', '1003'],
    'violin sonatas/partitas prefer the solo set over BWV 1014+');
  assert.deepEqual(openOpusConstituents(ooPartitas.works, null, 'Partita for Lute'), [],
    'singular work title is not treated as a collection');
}
// Proxy expands each keyboard partita to its MusicBrainz movements.
{
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes('/composer/list/search/'))
      return { ok: true, status: 200, json: async () => ooComposer };
    if (u.includes('/work/list/composer/'))
      return { ok: true, status: 200, json: async () => ooPartitas };
    if (u.includes('itunes.apple.com/'))
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    if (u.includes('/ws/2/work/?')) {
      const q = decodeURIComponent(u);
      const bwv = q.match(/BWV (\d+)/)[1];
      return { ok: true, status: 200, json: async () => ({ works: [
        { id: 'mb-' + bwv, title: 'Partita no. ' + (Number(bwv) - 824) +
          ' in X major, BWV ' + bwv, score: 100 }] }) };
    }
    const m = u.match(/\/ws\/2\/work\/mb-(\d+)/);
    assert(m, 'unexpected upstream URL ' + u);
    const n = Number(m[1]) - 824;
    return { ok: true, status: 200, json: async () => ({
      id: 'mb-' + m[1], title: 'Partita no. ' + n + ' in X major, BWV ' + m[1],
      relations: [
        { type: 'parts', direction: 'forward', 'ordering-key': 1,
          work: { id: 'p' + n + 'a', title: 'Partita no. ' + n + ': Prelude' } },
        { type: 'parts', direction: 'forward', 'ordering-key': 2,
          work: { id: 'p' + n + 'b', title: 'Partita no. ' + n + ': Gigue' } },
      ] }) };
  };
  const res = await onRequestGet(req(
    'artist=Bach&album=Partitas%20for%20Keyboard&year=1731&kind=classical'));
  assert.equal(res.status, 200, 'Partitas for Keyboard no longer 404s');
  const data = await body(res);
  assert.equal(data.source, 'MusicBrainz');
  assert.equal(data.tracks.length, 12, 'six partitas expanded to movements');
  assert.equal(data.tracks[0].title, 'Partita no. 1: Prelude');
  assert.equal(data.tracks[11].title, 'Partita no. 6: Gigue');
  assert.equal(new Set(data.tracks.map(t => t.id)).size, 12, 'unique movement ids');
}
// MusicBrainz down/rate-limited and no Apple album: constituents
// themselves are listed, short-cached so movements can replace them.
{
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes('/composer/list/search/'))
      return { ok: true, status: 200, json: async () => ooComposer };
    if (u.includes('/work/list/composer/'))
      return { ok: true, status: 200, json: async () => ooPartitas };
    if (u.includes('itunes.apple.com/'))
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    return { ok: false, status: 503, json: async () => ({}) };
  };
  const res = await onRequestGet(req(
    'artist=Bach&album=Partitas%20for%20Keyboard&kind=classical'));
  assert.equal(res.status, 200);
  const data = await body(res);
  assert.equal(data.source, 'Open Opus');
  assert.deepEqual(data.tracks.map(t => t.title.match(/no\. (\d)/)[1]),
    ['1', '2', '3', '4', '5', '6'], 'constituent partitas listed as fallback');
}
// Client direct fallback (no proxy) also resolves the collection.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const data = await h.mbFetchTracks('Bach', 'Partitas for Keyboard', 1731, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url);
      if (u.startsWith('/api/')) return { ok: false, status: 501, json: async () => ({}) };
      if (u.includes('/composer/list/search/'))
        return { ok: true, status: 200, json: async () => ooComposer };
      if (u.includes('/work/list/composer/'))
        return { ok: true, status: 200, json: async () => ooPartitas };
      return { ok: false, status: 503, json: async () => ({}) };
    },
  });
  assert.equal(data.tracks.length, 6, 'client direct fallback lists keyboard partitas');
  assert.match(data.tracks[0].title, /Partita no\. 1/);
}
console.log('bach partitas ok');

// Regression (Dec 28 2026): MusicBrainz busy (503) left Partitas
// listing only the 6 constituents. A complete-set Apple Music album
// supplies every movement instead, verified by BWV 825-830 coverage
// so the solo-violin partitas album cannot pass for the keyboard set.
const applePartitaTracks = { results: [
  { wrapperType: 'collection', collectionId: 1325581979,
    collectionName: 'Bach: Complete Partitas' },
  ...[825, 826, 827, 828, 829, 830].flatMap((bwv, i) => [
    { wrapperType: 'track', discNumber: 1, trackNumber: i * 2 + 1,
      trackTimeMillis: 180000,
      trackName: 'Partita No. ' + (i + 1) + ' in X Major, BWV ' + bwv + ': I. Praeludium' },
    { wrapperType: 'track', discNumber: 1, trackNumber: i * 2 + 2,
      trackTimeMillis: 120000,
      trackName: 'Partita No. ' + (i + 1) + ' in X Major, BWV ' + bwv + ': II. Gigue' },
  ]),
]};
const appleViolinTracks = { results: [
  { wrapperType: 'collection', collectionId: 1452811954 },
  ...[1001, 1002, 1003, 1004, 1005, 1006].flatMap((bwv, i) => [
    { wrapperType: 'track', discNumber: 1, trackNumber: i * 2 + 1,
      trackName: 'Sonata No. ' + (i + 1) + ', BWV ' + bwv + ': I. Adagio' },
    { wrapperType: 'track', discNumber: 1, trackNumber: i * 2 + 2,
      trackName: 'Partita No. ' + (i + 1) + ', BWV ' + bwv + ': II. Allemande' },
  ]),
]};
function appleSearchPayload() {
  return { results: [
    { collectionId: 1452811954, artistName: 'Arthur Grumiaux',
      collectionName: 'Bach: Complete Sonatas & Partitas for Solo Violin',
      trackCount: 31, primaryGenreName: 'Classical',
      collectionViewUrl: 'https://music.apple.com/us/album/violin/1452811954' },
    { collectionId: 1325581979, artistName: 'SHENG Yuan',
      collectionName: 'Bach: Complete Partitas',
      trackCount: 41, primaryGenreName: 'Classical',
      collectionViewUrl: 'https://music.apple.com/us/album/bach-complete-partitas/1325581979' },
    { collectionId: 882446517, artistName: 'Mehmet Okonsar',
      collectionName: 'J.S. Bach Complete Partitas, Vol. 1 (1,2,3,5) BWV 825-827,829',
      trackCount: 26, primaryGenreName: 'Classical' },
  ]};
}
{
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes('/composer/list/search/'))
      return { ok: true, status: 200, json: async () => ooComposer };
    if (u.includes('/work/list/composer/'))
      return { ok: true, status: 200, json: async () => ooPartitas };
    if (u.includes('itunes.apple.com/search'))
      return { ok: true, status: 200, json: async () => appleSearchPayload() };
    if (u.includes('itunes.apple.com/lookup?id=1452811954'))
      return { ok: true, status: 200, json: async () => appleViolinTracks };
    if (u.includes('itunes.apple.com/lookup?id=1325581979'))
      return { ok: true, status: 200, json: async () => applePartitaTracks };
    if (u.includes('itunes.apple.com/lookup'))
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    return { ok: false, status: 503, json: async () => ({}) }; // MusicBrainz busy
  };
  const res = await onRequestGet(req(
    'artist=Bach&album=Partitas%20for%20Keyboard&year=1731&kind=classical'));
  assert.equal(res.status, 200);
  const data = await body(res);
  assert.equal(data.source, 'Apple Music',
    'complete-set album supplies movements while MusicBrainz is busy');
  assert.equal(data.tracks.length, 12, 'all constituents expanded to movements, not just 6');
  assert.equal(data.tracks[0].title, 'Partita no. 1: I. Praeludium',
    'album track title shortened to constituent + movement');
  assert.equal(data.tracks[11].title, 'Partita no. 6: II. Gigue');
  assert.equal(data.tracks[0].lengthMs, 180000);
  assert.match(data.sourceUrl, /music\.apple\.com/);
}
// Client direct fallback (no proxy) uses the same Apple expansion.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const data = await h.mbFetchTracks('Bach', 'Partitas for Keyboard', 1731, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url);
      if (u.startsWith('/api/')) return { ok: false, status: 501, json: async () => ({}) };
      if (u.includes('/composer/list/search/'))
        return { ok: true, status: 200, json: async () => ooComposer };
      if (u.includes('/work/list/composer/'))
        return { ok: true, status: 200, json: async () => ooPartitas };
      if (u.includes('itunes.apple.com/search'))
        return { ok: true, status: 200, json: async () => appleSearchPayload() };
      if (u.includes('itunes.apple.com/lookup?id=1325581979'))
        return { ok: true, status: 200, json: async () => applePartitaTracks };
      if (u.includes('itunes.apple.com/lookup?id=1452811954'))
        return { ok: true, status: 200, json: async () => appleViolinTracks };
      if (u.includes('itunes.apple.com/'))
        return { ok: true, status: 200, json: async () => ({ results: [] }) };
      return { ok: false, status: 503, json: async () => ({}) };
    },
  });
  assert.equal(data.source, 'Apple Music');
  assert.equal(data.tracks.length, 12, 'client direct fallback expands to movements');
  assert.equal(data.tracks[0].title, 'Partita no. 1: I. Praeludium');
}
console.log('apple complete-set movements ok');

// Regression (Dec 28 2026): Bach "St John Passion" showed only Part I.
// MusicBrainz parts for BWV 245 stop at No. 11; a dedicated Apple
// album has all 40, every track tagged BWV 245. Single works now try
// that album first, verified by catalog number: the St Matthew
// (BWV 244) album is rejected, an untagged St John album is rejected,
// and a stray BWV 244 track is dropped.
const ooPassions = { works: [
  { id: '9651', title: 'Passion According to St. John, BWV.245', genre: 'Vocal' },
  { id: '9848', title: 'Passion According to St. Matthew, BWV.244', genre: 'Vocal' },
]};
const appleJohnSearch = { results: [
  { collectionId: 111, artistName: 'English Baroque Soloists',
    collectionName: 'Bach: St. Matthew Passion, BWV 244',
    trackCount: 68, primaryGenreName: 'Classical' },
  { collectionId: 222, artistName: 'Collegium Vocale Gent',
    collectionName: 'Bach: St. John Passion',
    trackCount: 40, primaryGenreName: 'Classical' },
  { collectionId: 333, artistName: 'English Baroque Soloists & John Eliot Gardiner',
    collectionName: 'Bach: St. John Passion',
    trackCount: 40, primaryGenreName: 'Classical',
    collectionViewUrl: 'https://music.apple.com/us/album/bach-st-john-passion/1453066590' },
]};
const appleJohnUntagged = { results: [
  { wrapperType: 'collection', collectionId: 222 },
  ...[1, 2, 3, 4].map(n => ({ wrapperType: 'track', discNumber: 1,
    trackNumber: n, trackName: 'St. John Passion, Part 1: No. ' + n + '. Chorus' })),
]};
const appleJohnTracks = { results: [
  { wrapperType: 'collection', collectionId: 333,
    collectionName: 'Bach: St. John Passion' },
  ...[1, 2, 3, 39, 40].map((n, i) => ({ wrapperType: 'track', discNumber: n > 20 ? 2 : 1,
    trackNumber: i + 1, trackTimeMillis: 300000,
    trackName: 'St. John Passion, BWV 245: No. ' + n + ', Chorus: "Movement ' + n + '"' })),
  { wrapperType: 'track', discNumber: 2, trackNumber: 6,
    trackName: 'St. Matthew Passion, BWV 244: No. 1, Chorus' },
]};
function johnFetch(u) {
  if (u.includes('/composer/list/search/'))
    return { ok: true, status: 200, json: async () => ooComposer };
  if (u.includes('/work/list/composer/'))
    return { ok: true, status: 200, json: async () => ooPassions };
  if (u.includes('itunes.apple.com/search'))
    return { ok: true, status: 200, json: async () => appleJohnSearch };
  if (u.includes('itunes.apple.com/lookup?id=222'))
    return { ok: true, status: 200, json: async () => appleJohnUntagged };
  if (u.includes('itunes.apple.com/lookup?id=333'))
    return { ok: true, status: 200, json: async () => appleJohnTracks };
  if (u.includes('itunes.apple.com/'))
    return { ok: true, status: 200, json: async () => ({ results: [] }) };
  return { ok: false, status: 503, json: async () => ({}) }; // MusicBrainz busy/partial
}
{
  globalThis.fetch = async url => johnFetch(String(url));
  const res = await onRequestGet(req(
    'artist=Bach&album=St%20John%20Passion&year=1724&kind=classical'));
  assert.equal(res.status, 200, 'St John Passion resolves without MusicBrainz');
  const data = await body(res);
  assert.equal(data.source, 'Apple Music');
  assert.equal(data.openOpus.work, 'Passion According to St. John, BWV.245',
    'Open Opus identifies BWV 245, not St Matthew BWV 244');
  assert.deepEqual(data.tracks.map(t => t.title), [
    'No. 1, Chorus: "Movement 1"', 'No. 2, Chorus: "Movement 2"',
    'No. 3, Chorus: "Movement 3"', 'No. 39, Chorus: "Movement 39"',
    'No. 40, Chorus: "Movement 40"',
  ], 'all BWV 245 movements, prefix stripped, BWV 244 track dropped');
  assert.equal(data.tracks[4].disc, 2);
  assert.match(data.sourceUrl, /music\.apple\.com/);
}
// Client direct fallback (no proxy) uses the same single-work album.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const data = await h.mbFetchTracks('Bach', 'St John Passion', 1724, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url);
      if (u.startsWith('/api/')) return { ok: false, status: 501, json: async () => ({}) };
      return johnFetch(u);
    },
  });
  assert.equal(data.source, 'Apple Music');
  assert.equal(data.tracks.length, 5, 'client direct fallback gets BWV 245 movements');
  assert.equal(data.tracks[0].title, 'No. 1, Chorus: "Movement 1"');
}
// Regression (Dec 28 2026, live dev): proxy 404d St John Passion
// because Apple/iTunes rate-limits Cloudflare's shared egress IPs,
// and the client cached that not-found for 7 days without ever
// trying direct. Classical proxy 404 must retry direct from the
// browser, where the same Apple lookup succeeds.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const data = await h.mbFetchTracks('Bach', 'St John Passion', 1724, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url);
      if (u.startsWith('/api/'))
        return { ok: false, status: 404, json: async () => ({ ok: false, error: 'not_found' }) };
      return johnFetch(u);
    },
  });
  assert.equal(data.source, 'Apple Music',
    'classical proxy 404 retries direct instead of caching not-found');
  assert.equal(data.tracks.length, 5);
  assert(!data.notFound);
}
console.log('apple single-work movements ok');

// Regression (Dec 28 2026): Bach "Inventions and Sinfonias" must show
// all BWV 772-801. Open Opus only has the two range works (772-786,
// 787-801) plus an unrelated "Sinfonia, for organ" that must not be
// picked as the canonical work. A range-named Apple album verifies by
// covering every number; an exact-name album with extra works
// (BWV 832/996) and an alternate-version duplicate is cleaned to 30.
const ooInventions = { works: [
  { id: '9101', title: '2-Part Inventions, BWV.772-786', genre: 'Keyboard' },
  { id: '9872', title: '3-Part Inventions, BWV.787-801', genre: 'Keyboard' },
  { id: '9604', title: 'Sinfonia, for organ', genre: 'Keyboard' },
]};
function inventionTracks(extra) {
  const tracks = [];
  for (let bwv = 772; bwv <= 801; bwv++) {
    const n = bwv - 771;
    tracks.push({ wrapperType: 'track', discNumber: 1, trackNumber: tracks.length + 1,
      trackTimeMillis: 90000,
      trackName: (bwv <= 786 ? 'Invention No. ' + n : 'Sinfonia No. ' + (n - 15)) +
        ' in C Major, BWV ' + bwv });
  }
  if (extra) {
    tracks.splice(1, 0, { wrapperType: 'track', discNumber: 1, trackNumber: 2,
      trackName: 'Invention No. 1 in C Major, BWV 772 (second version)' });
    tracks[0].trackName = 'Invention No. 1 in C Major, BWV 772 (first version)';
    tracks.push({ wrapperType: 'track', discNumber: 1, trackNumber: 32,
      trackName: 'Partita in A Major, BWV 832: Gigue' });
    tracks.push({ wrapperType: 'track', discNumber: 1, trackNumber: 33,
      trackName: 'Lute Suite in E Minor, BWV 996: Bourree' });
  }
  return { results: [{ wrapperType: 'collection' }, ...tracks] };
}
function inventionsFetch(u, rangeAlbum) {
  if (u.includes('/composer/list/search/'))
    return { ok: true, status: 200, json: async () => ooComposer };
  if (u.includes('/work/list/composer/'))
    return { ok: true, status: 200, json: async () => ooInventions };
  if (u.includes('itunes.apple.com/search'))
    return { ok: true, status: 200, json: async () => ({ results: [
      { collectionId: 444, artistName: 'Ramin Bahrami',
        collectionName: 'Bach: Inventions and Sinfonias',
        trackCount: 46, primaryGenreName: 'Classical' },
      ...(rangeAlbum ? [{ collectionId: 555, artistName: 'Simone Dinnerstein',
        collectionName: 'Bach: Inventions & Sinfonias, BWV 772-801',
        trackCount: 30, primaryGenreName: 'Classical',
        collectionViewUrl: 'https://music.apple.com/us/album/inventions/778883429' }] : []),
    ] }) };
  if (u.includes('itunes.apple.com/lookup?id=555'))
    return { ok: true, status: 200, json: async () => inventionTracks(false) };
  if (u.includes('itunes.apple.com/lookup?id=444'))
    return { ok: true, status: 200, json: async () => inventionTracks(true) };
  if (u.includes('itunes.apple.com/'))
    return { ok: true, status: 200, json: async () => ({ results: [] }) };
  return { ok: false, status: 503, json: async () => ({}) };
}
{
  globalThis.fetch = async url => inventionsFetch(String(url), true);
  const res = await onRequestGet(req(
    'artist=Bach&album=Inventions%20and%20Sinfonias&year=1723&kind=classical'));
  assert.equal(res.status, 200);
  const data = await body(res);
  assert.equal(data.source, 'Apple Music');
  assert.equal(data.openOpus.work, null,
    '"Sinfonia, for organ" is not the canonical work');
  assert.equal(data.tracks.length, 30, 'all BWV 772-801, range album preferred');
  assert.match(data.tracks[0].title, /Invention No\. 1.*BWV 772/);
  assert.match(data.tracks[14].title, /Invention No\. 15.*BWV 786/);
  assert.match(data.tracks[15].title, /Sinfonia No\. 1.*BWV 787/);
  assert.match(data.tracks[29].title, /Sinfonia No\. 15.*BWV 801/);
}
{
  // No range-named album: exact-name album cleaned of extras/duplicates.
  globalThis.fetch = async url => inventionsFetch(String(url), false);
  const res = await onRequestGet(req(
    'artist=Bach&album=Inventions%20and%20Sinfonias&year=1723&kind=classical'));
  const data = await body(res);
  assert.equal(data.tracks.length, 30,
    'BWV 832/996 extras and alternate-version duplicate dropped');
  assert.match(data.tracks[29].title, /BWV 801/);
}
// Client direct fallback (no proxy) uses the same range verification.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const data = await h.mbFetchTracks('Bach', 'Inventions and Sinfonias', 1723, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url);
      if (u.startsWith('/api/')) return { ok: false, status: 501, json: async () => ({}) };
      return inventionsFetch(u, true);
    },
  });
  assert.equal(data.source, 'Apple Music');
  assert.equal(data.tracks.length, 30, 'client direct fallback gets BWV 772-801');
  assert.match(data.tracks[29].title, /Sinfonia No\. 15.*BWV 801/);
}
console.log('inventions sinfonias ok');

// Regression (Dec 29 2026, Jared screenshot): Partitas for Keyboard
// showed Movements 0/6, source Open Opus. Apple/MusicBrainz failed
// server-side, proxy returned constituent-only fallback as success,
// client cached it a day and never retried direct (where Apple gives
// every movement, 40 live). Degraded Open Opus success must retry
// direct and keep the longer list; cache key v6 drops the stuck 6.
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const urls = [];
  const data = await h.mbFetchTracks('Bach', 'Partitas for Keyboard', 1731, {
    kind: 'classical', intervalMs: 0,
    fetchFn: async url => {
      const u = String(url); urls.push(u);
      if (u.startsWith('/api/')) return { ok: true, status: 200, json: async () => ({
        ok: true, kind: 'movements', source: 'Open Opus',
        tracks: [1,2,3,4,5,6].map(i => ({ id: 'p'+i, title: 'Partita no. '+i, position: i })),
      }) };
      if (u.includes('/composer/list/search/'))
        return { ok: true, status: 200, json: async () => ooComposer };
      if (u.includes('/work/list/composer/'))
        return { ok: true, status: 200, json: async () => ooPartitas };
      if (u.includes('itunes.apple.com/search'))
        return { ok: true, status: 200, json: async () => appleSearchPayload() };
      if (u.includes('itunes.apple.com/lookup?id=1325581979'))
        return { ok: true, status: 200, json: async () => applePartitaTracks };
      if (u.includes('itunes.apple.com/lookup?id=1452811954'))
        return { ok: true, status: 200, json: async () => appleViolinTracks };
      if (u.includes('itunes.apple.com/'))
        return { ok: true, status: 200, json: async () => ({ results: [] }) };
      return { ok: false, status: 503, json: async () => ({}) };
    },
  });
  assert(urls[0].includes('&v=7'), 'proxy URL busts CDN-cached fallback');
  assert.equal(data.source, 'Apple Music',
    'constituent-only proxy success retries direct for real movements');
  assert.equal(data.tracks.length, 12, 'expanded movements beat 6 constituents');
  assert.match(html, /MB_CACHE_KEY='progression-musicbrainz-tracks-v7'/,
    'cache v7 drops stuck not-founds');
  assert.match(html, /MB_FALLBACK_TTL_MS=60\*60\*1000/,
    'constituent fallback expires within the hour');
}
console.log('partitas degraded fallback retry ok');

// Movements vs tracks decision: classical work/genre/catalog/Works
// sublist = movements (parts of the work); other albums (jazz etc.)
// = songs (tracks of the recording). API classical albums parse the
// composer out of "Performer - Composer: Work".
{
  const h = runClient({ albumsBySong: true }, {}, {});
  const albums = { id: 'albums', name: 'Albums' };
  const armstrong = { id: 'custom-louis-armstrong', name: 'Louis Armstrong', domains: ['music-rock'] };
  assert.equal(h.entryMusicKind(armstrong, albums,
    { title: 'Louis Armstrong - What a Wonderful World', type: 'album', genre: 'Jazz' }).kind,
    'songs', 'Armstrong jazz album = songs/tracks');
  assert.equal(h.entryMusicKind(armstrong, albums,
    { title: 'Berlin Philharmonic - Ravel: Bolero', type: 'album', genre: 'Classical' }).kind,
    'movements', 'classical-genre API album = movements');
  assert.equal(h.entryMusicKind({ domains: ['music-classical'] }, albums,
    { title: 'St John Passion', type: 'album' }).kind, 'movements', 'classical catalog');
  assert.equal(h.entryMusicKind({}, { name: 'Works' }, { title: 'X', type: 'album' }).kind,
    'movements', 'Works sublist');
  // Real built-in Armstrong catalog shape: music-jazz domain, shared
  // "Albums / Works" sublist name, entries with no genre. That name
  // alone must not turn jazz album tracks into Movements.
  const armstrongCatalog = { id: 'louis-armstrong', name: 'Louis Armstrong', domains: ['music-jazz'] };
  const albumsWorks = { id: 'albums', name: 'Albums / Works' };
  assert.equal(h.entryMusicKind(armstrongCatalog, albumsWorks,
    { title: 'All Time Greatest Hits', type: 'album' }).kind,
    'songs', 'Armstrong catalog Albums / Works = songs/tracks, not movements');
  assert.equal(h.entryMusicKind({ domains: ['music-classical'] }, albumsWorks,
    { title: 'St John Passion', type: 'album' }).kind,
    'movements', 'classical catalog Albums / Works still movements');
  assert.equal(h.entryMusicKind({}, { name: 'Works' },
    { title: 'X', type: 'album', genre: 'Jazz' }).kind,
    'songs', 'non-classical genre wins over Works sublist name');
  const armOut = h.entrySublistHtml(armstrongCatalog, albumsWorks,
    { id: 'greatest-hits', title: 'Louis Armstrong - All Time Greatest Hits', type: 'album', artist: 'Louis Armstrong' });
  assert(armOut.includes('>Songs') && !armOut.includes('>Movements'),
    'Armstrong Greatest Hits sublist labeled Songs');
  assert.equal(h.entryMusicKind({}, albums, { title: 'X', type: 'work' }).kind,
    'movements', 'work entry');
  assert.deepEqual(h.mbArtistAlbum(armstrong,
    { title: 'Berlin Philharmonic - Ravel: Bolero, M. 81', artist: 'Berlin Philharmonic', type: 'album', genre: 'Classical' },
    'movements'),
    { artist: 'Ravel', album: 'Bolero, M. 81', year: null },
    'composer parsed for movements lookup');
  const out = h.entrySublistHtml(armstrong, albums,
    { id: 'waww', title: 'Louis Armstrong - What a Wonderful World', type: 'album', genre: 'Jazz', artist: 'Louis Armstrong' });
  assert(out.includes('>Songs') && !out.includes('Movements') && !out.includes('tracks'),
    'Armstrong sublist labeled Songs only');
}
console.log('movements vs tracks decision ok');


// Regression (Dec 29 2026, Jared screenshot): Armstrong Greatest Hits
// "Could not load songs from MusicBrainz" - plain albums had no
// second source when MusicBrainz was busy. Server falls back to
// Apple Music; client retries direct (MusicBrainz, then Apple) on
// proxy 502. UI says Songs for everything.
{
  const appleSearch = { results: [
    { collectionId: 42, collectionName: 'All Time Greatest Hits',
      artistName: 'Louis Armstrong', releaseDate: '1994-01-01T08:00:00Z',
      trackCount: 2, collectionViewUrl: 'https://music.apple.com/us/album/42' },
    { collectionId: 43, collectionName: 'Greatest Hits',
      artistName: 'Someone Else', trackCount: 9 },
  ]};
  const appleLookup = { results: [
    { wrapperType: 'collection', collectionId: 42 },
    { wrapperType: 'track', trackName: 'What a Wonderful World',
      discNumber: 1, trackNumber: 1, trackTimeMillis: 140000 },
    { wrapperType: 'track', trackName: 'Hello, Dolly!',
      discNumber: 1, trackNumber: 2, trackTimeMillis: 148000 },
  ]};
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes('musicbrainz.org'))
      return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () =>
      (u.includes('/lookup') ? appleLookup : appleSearch) };
  };
  const res = await onRequestGet(req(
    'artist=Louis%20Armstrong&album=All%20Time%20Greatest%20Hits&year=1994'));
  assert.equal(res.status, 200, 'MusicBrainz 503 falls back to Apple, not 502');
  const data = await body(res);
  assert.equal(data.source, 'Apple Music');
  assert.deepEqual(data.tracks.map(t => t.title),
    ['What a Wonderful World', 'Hello, Dolly!']);
  assert.equal(data.tracks[0].id, 'what-a-wonderful-world-1-1',
    'Apple ids match MusicBrainz slug-disc-position shape');

  // Client: proxy 502 retries direct; MusicBrainz busy there too,
  // Apple direct from the browser supplies the songs.
  const h = runClient({ albumsBySong: true }, {}, {});
  const clientData = await h.mbFetchTracks(
    'Louis Armstrong', 'All Time Greatest Hits', 1994, {
      intervalMs: 0,
      fetchFn: async url => {
        const u = String(url);
        if (u.startsWith('/api/') || u.includes('musicbrainz.org'))
          return { ok: false, status: 502, json: async () => ({}) };
        return { ok: true, status: 200, json: async () =>
          (u.includes('/lookup') ? appleLookup : appleSearch) };
      },
    });
  assert.equal(clientData.source, 'Apple Music',
    'proxy 502 + MusicBrainz busy falls back to Apple direct');
  assert.equal(clientData.tracks.length, 2);
  assert(!html.includes('>Movements') && !html.includes('Movements:')
    && !html.includes('by movement') && !html.includes('No movements found'),
    'UI never says Movements; songs everywhere');
}
console.log('apple album fallback ok');
