import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeTv, normalizeAlbums, normalizeAppleAlbums, albumMusicBrainzQuery,
  normalizeBooks, normalizeBoardGames,
  normalizeWikidataBoardGames, normalizeWikidata, normalizePlaces, onRequestGet }
  from '../functions/api/api-search.js';

const tv = normalizeTv([{ show: { id: 490, name: 'Star Trek', premiered: '1966-09-08',
  network: { name: 'NBC' }, status: 'Ended' } }, { show: null }]);
assert.equal(tv.length, 1);
assert.deepEqual([tv[0].title, tv[0].year, tv[0].type], ['Star Trek', 1966, 'tv']);

const alb = normalizeAlbums({ 'release-groups': [{ id: 'x1', title: 'OK Computer',
  'first-release-date': '1997-05-21', 'primary-type': 'Album',
  'artist-credit': [{ name: 'Radiohead' }] }] });
assert.deepEqual([alb[0].title, alb[0].artist, alb[0].year, alb[0].type],
  ['OK Computer', 'Radiohead', 1997, 'album']);

// "ravel debussy bolero": loose terms, not exact-phrase title only.
assert.equal(albumMusicBrainzQuery('ravel debussy bolero'),
  '(releasegroup:(ravel debussy bolero) OR artist:(ravel debussy bolero))');
assert.ok(!albumMusicBrainzQuery('a+b "c"').includes('"'), 'lucene specials stripped');
// Relevance score beats type/date; duplicate title+artist collapsed.
const bolero = normalizeAlbums({ 'release-groups': [
  { id: 'old', title: 'Bolero', score: 40, 'first-release-date': '1950-01-01',
    'primary-type': 'Album', 'artist-credit': [{ name: 'Someone' }] },
  { id: 'hit', title: 'Ravel: Bolero / Debussy: La Mer', score: 95,
    'first-release-date': '1989-03-02', 'primary-type': 'Album',
    'artist-credit': [{ name: 'Maurice Ravel' }, { name: 'Claude Debussy' }] },
  { id: 'dup', title: 'Ravel: Boléro / Debussy: La Mer', score: 90,
    'first-release-date': '1985-01-01', 'primary-type': 'Album',
    'artist-credit': [{ name: 'Maurice Ravel' }, { name: 'Claude Debussy' }] } ] });
assert.equal(bolero.length, 2, 'accent duplicate collapsed');
assert.equal(bolero[0].id, 'mb-hit', 'best score first');
const apple = normalizeAppleAlbums({ results: [
  { collectionId: 968867217, artistName: 'Berlin Philharmonic Orchestra & Herbert von Karajan',
    collectionName: 'Ravel: Boléro, M. 81 - Debussy: La mer, L. 109',
    releaseDate: '1995-01-01T00:00:00Z', primaryGenreName: 'Classical' },
  { collectionId: 1, collectionName: 'Ravel: Boléro, M. 81 - Debussy: La mer, L. 109',
    artistName: 'Berlin Philharmonic Orchestra & Herbert von Karajan' } ] });
assert.equal(apple.length, 1);
assert.deepEqual([apple[0].id, apple[0].year, apple[0].type], ['apple-968867217', 1995, 'album']);
assert.equal(apple[0].genre, 'Classical', 'genre kept: drives movements vs tracks');

const bk = normalizeBooks({ docs: [{ key: '/works/OL1W', title: 'Dune',
  author_name: ['Frank Herbert'], first_publish_year: 1965 }] });
assert.deepEqual([bk[0].title, bk[0].year, bk[0].type], ['Dune', 1965, 'book']);

const bg = normalizeBoardGames({ data: [
  { id: 'u1', slug: 'catan', name: 'Catan', kind: 'game', yearPublished: 1995,
    players: { min: 3, max: 4 } },
  { id: 'u2', slug: 'seafarers', name: 'Seafarers of Catan', kind: 'expansion',
    yearPublished: 1997, players: { min: 3, max: 4 } },
  { name: null } ] });
assert.equal(bg.length, 2);
assert.deepEqual([bg[0].id, bg[0].title, bg[0].year, bg[0].type],
  ['bgdb-catan', 'Catan', 1995, 'board game']);
assert.ok(bg[0].subtitle.includes('3\u20134 players'), bg[0].subtitle);
assert.ok(bg[1].subtitle.startsWith('Expansion'), bg[1].subtitle);

const wd = normalizeWikidataBoardGames({ results: { bindings: [
  { item: { value: 'http://www.wikidata.org/entity/Q1' },
    itemLabel: { value: 'Catan Dice Game' }, year: { value: '2007' } },
  { item: { value: 'http://www.wikidata.org/entity/Q17271' },
    itemLabel: { value: 'Catan' }, year: { value: '1995' } },
  { item: { value: 'http://www.wikidata.org/entity/Q17271' },
    itemLabel: { value: 'Catan' }, year: { value: '1995' } } ] } }, 'Catan');
assert.equal(wd.length, 2, 'wikidata deduped by QID');
assert.deepEqual([wd[0].id, wd[0].title, wd[0].year, wd[0].type],
  ['wikidata-Q17271', 'Catan', 1995, 'board game'], 'exact title boosted first');

const wdMovie = normalizeWikidata({ results: { bindings: [
  { item: { value: 'http://www.wikidata.org/entity/Q462' },
    itemLabel: { value: 'Star Wars' }, year: { value: '1977' } } ] } },
  'Star Wars', 'movie', 'Movie');
assert.deepEqual([wdMovie[0].title, wdMovie[0].year, wdMovie[0].type, wdMovie[0].subtitle],
  ['Star Wars', 1977, 'movie', 'Movie']);
const places = normalizePlaces([{ osm_type: 'relation', osm_id: 1453306,
  name: 'Yellowstone National Park',
  display_name: 'Yellowstone National Park, Wyoming, United States', type: 'nature_reserve' }]);
assert.deepEqual([places[0].id, places[0].title, places[0].type],
  ['osm-relation-1453306', 'Yellowstone National Park', 'place']);
assert.ok(places[0].subtitle.includes('Wyoming'), places[0].subtitle);

// Every score category has an API source, routed to its upstream.
const realFetch = globalThis.fetch;
try {
  const routes = {
    movie: 'Q11424', comic: 'Q1004', shortstory: 'Q49084', videogame: 'Q7889',
    scripture: 'Q179461', play: 'Q25379' };
  for (const [source, qid] of Object.entries(routes)) {
    globalThis.fetch = async url => {
      assert.ok(decodeURIComponent(String(url)).includes('wd:' + qid), source + ' class ' + qid);
      return new Response(JSON.stringify({ results: { bindings: [
        { item: { value: 'http://www.wikidata.org/entity/Q1' },
          itemLabel: { value: 'Hit' }, year: { value: '2000' } } ] } }),
        { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const r = await onRequestGet({ request: new Request(
      'https://x/api/api-search?source=' + source + '&q=Hit') });
    assert.equal(r.status, 200, source);
    const body = await r.json();
    assert.equal(body.credit, 'Wikidata', source);
    assert.equal(body.results[0].title, 'Hit', source);
  }
  globalThis.fetch = async url => {
    assert.ok(String(url).includes('nominatim.openstreetmap.org'), url);
    return new Response(JSON.stringify([{ osm_type: 'relation', osm_id: 1,
      name: 'Yellowstone National Park',
      display_name: 'Yellowstone National Park, Wyoming, United States' }]),
      { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const rp = await onRequestGet({ request: new Request(
    'https://x/api/api-search?source=place&q=Yellowstone') });
  assert.equal(rp.status, 200);
  const placeBody = await rp.json();
  assert.equal(placeBody.credit, 'OpenStreetMap');
  assert.equal(placeBody.results[0].type, 'place');
} finally { globalThis.fetch = realFetch; }

// Board games: primary success credited; primary failure falls back to Wikidata.
try {
  globalThis.fetch = async url => {
    assert.ok(String(url).includes('api.theboardgamedb.com'), url);
    return new Response(JSON.stringify({ data: [{ slug: 'catan', name: 'Catan',
      kind: 'game', yearPublished: 1995, players: { min: 3, max: 4 } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  };
  let r = await onRequestGet({ request: new Request(
    'https://x/api/api-search?source=boardgame&q=Catan') });
  assert.equal(r.status, 200);
  let body = await r.json();
  assert.equal(body.credit, 'The Board Game Database');
  assert.equal(body.results[0].title, 'Catan');

  const seen = [];
  globalThis.fetch = async url => {
    seen.push(String(url));
    if (String(url).includes('theboardgamedb'))
      return new Response('down', { status: 500 });
    assert.ok(String(url).includes('query.wikidata.org'), url);
    assert.ok(decodeURIComponent(String(url)).includes('haswbstatement:P2339'));
    return new Response(JSON.stringify({ results: { bindings: [
      { item: { value: 'http://www.wikidata.org/entity/Q17271' },
        itemLabel: { value: 'The Settlers of Catan' }, year: { value: '1995' } } ] } }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  };
  r = await onRequestGet({ request: new Request(
    'https://x/api/api-search?source=boardgame&q=Catan') });
  assert.equal(r.status, 200);
  body = await r.json();
  assert.equal(seen.length, 2, 'primary tried, then fallback');
  assert.equal(body.credit, 'Wikidata');
  assert.equal(body.results[0].type, 'board game');
} finally { globalThis.fetch = realFetch; }

// Albums: MusicBrainz throttled (503, retried once) falls back to Apple.
try {
  const seen = [];
  globalThis.fetch = async url => {
    seen.push(String(url));
    if (String(url).includes('musicbrainz.org')) {
      assert.ok(decodeURIComponent(String(url)).includes(
        'releasegroup:(ravel debussy bolero)'), url);
      return new Response('busy', { status: 503 });
    }
    assert.ok(String(url).includes('itunes.apple.com/search'), url);
    return new Response(JSON.stringify({ results: [
      { collectionId: 968867217, artistName: 'Berlin Philharmonic Orchestra',
        collectionName: 'Ravel: Boléro, M. 81 - Debussy: La mer, L. 109',
        releaseDate: '1995-01-01T00:00:00Z', primaryGenreName: 'Classical' } ] }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const r = await onRequestGet({ request: new Request(
    'https://x/api/api-search?source=album&q=ravel%20debussy%20bolero') });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.credit, 'Apple Music');
  assert.ok(body.results[0].title.includes('Boléro'), body.results[0].title);
  assert.equal(seen.filter(u => u.includes('itunes.apple.com')).length, 1);
} finally { globalThis.fetch = realFetch; }

// Bad params rejected without upstream call.
let res = await onRequestGet({ request: new Request('https://x/api/api-search?source=nope&q=ab') });
assert.equal(res.status, 400);
res = await onRequestGet({ request: new Request('https://x/api/api-search?source=tv&q=a') });
assert.equal(res.status, 400);

// Client wiring present.
const _groupsJsPath = new URL('../src/social/groups.js', import.meta.url);
const html = (fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8') +
  (fs.existsSync(_groupsJsPath) ? '\n' + fs.readFileSync(_groupsJsPath, 'utf8') : '')).replace(/\r\n/g, '\n');
for (const needle of ['API List Add', 'api-add-source', 'api-add-search', 'api-add-add',
  '/api/api-search?source=', 'apiAddBuildList', 'apiAddAppend',
  'value="boardgame"', 'Board games (The Board Game Database)', 'board-games-progress',
  'value="movie"', 'Movies (Wikidata)', 'value="comic"', 'Comic Books / Graphic Novels (Wikidata)',
  'value="shortstory"', 'Short Stories (Wikidata)', 'value="videogame"', 'Video Games (Wikidata)',
  'value="scripture"', 'Scripture (Wikidata)', 'value="play"', 'Plays (Wikidata)',
  'value="place"', 'Places (OpenStreetMap)', 'API_ADD_DIM_NAMES', 'API_ADD_DOMAINS',
  'Albums / Works (MusicBrainz + Apple Music)', 'apiAddNormalizeAppleAlbums',
  'https://itunes.apple.com/search?term='])
  assert.ok(html.includes(needle), 'index.html missing ' + needle);
console.log('api-search tests passed');

// Title Case + existing-catalog recommendation (Donald Duck -> Disney),
// exercised by extracting the pure helpers from index.html.
function extractFn(name) {
  const start = html.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'missing function ' + name);
  let depth = 0;
  for (let i = html.indexOf('{', start); i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error('unbalanced ' + name);
}
const hintsStart = html.indexOf('var API_ADD_CATALOG_HINTS=');
const hints = html.slice(hintsStart, html.indexOf('};', hintsStart) + 2);
const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'list';
const universes = [
  { id: 'disney', name: 'Disney', domains: ['saga-progress'],
    dimensions: [{ id: 'movies', name: 'Movies', entries: [{ title: 'Fantasia', year: 1940 }] }] },
  { id: 'star-wars', name: 'Star Wars', domains: ['saga-progress'],
    dimensions: [{ id: 'tv', name: 'TV / Streaming', entries: [
      { title: 'Star Wars: Clone Wars', year: 2003, type: 'tv' },
      { title: 'Star Wars: The Clone Wars', year: 2008, type: 'tv' }] }] },
  { id: 'beatles', name: 'Beatles', domains: ['music-rock'],
    dimensions: [{ id: 'albums', name: 'Albums', entries: [{ title: 'Abbey Road', year: 1969 }] }] },
  { id: 'custom-x', name: 'Donald Duck', custom: true, dimensions: [] },
];
const helpers = new Function('slugify', 'universes', 'DATA',
  [extractFn('titleCaseListName'), extractFn('applyCustomList'), hints,
   extractFn('apiAddNorm'), extractFn('apiAddRecommendCatalogs'),
   html.slice(html.indexOf('var API_ADD_DIM_NAMES='),
     html.indexOf('function apiAddEntry')),
   extractFn('apiAddEntry'), extractFn('apiAddEntry'),
   extractFn('apiAddBuildList'), extractFn('apiAddCatalogOverlay'), extractFn('apiAddAppend'),
  ].join('\n') + ';return {titleCaseListName,applyCustomList,apiAddRecommendCatalogs,apiAddBuildList,apiAddCatalogOverlay,apiAddAppend,apiAddDimName,apiAddDomain,apiAddCatalogMatchesSource,apiAddTargetDimName};'
)(slugify, universes, { universes });

assert.equal(helpers.titleCaseListName('donald duck'), 'Donald Duck');
assert.equal(helpers.titleCaseListName('DONALD DUCK'), 'Donald Duck');
assert.equal(helpers.titleCaseListName('lord of the rings'), 'Lord of the Rings');
assert.equal(helpers.titleCaseListName('OK Computer'), 'OK Computer');
assert.equal(helpers.titleCaseListName('  star   trek: the next generation '), 'Star Trek: The Next Generation');
assert.equal(helpers.apiAddBuildList('donald duck', 'tv', [{ title: 'Donald Duck', type: 'tv' }]).name, 'Donald Duck');

const recs = helpers.apiAddRecommendCatalogs('donald duck', [{ title: 'Donald Duck', type: 'tv' }]);
assert.equal(recs[0].id, 'disney', 'Donald Duck recommends Disney, not the custom list');
assert.equal(helpers.apiAddRecommendCatalogs('abbey road',
  [{ title: 'Abbey Road', artist: 'Beatles', type: 'album' }])[0].id, 'beatles');
assert.deepEqual(helpers.apiAddRecommendCatalogs('zzzz unknown thing', []), []);

// Clone Wars: both series already live in Star Wars, so dedupe blocks
// re-adding; Star Wars must outrank Disney, whose only signal was the
// "Disney+" network subtitle (subtitles are not franchise hints).
{
  const cloneRecs = helpers.apiAddRecommendCatalogs('clon wars', [
    { title: 'Star Wars: Clone Wars', year: 2003, type: 'tv', subtitle: 'Cartoon Network · Ended' },
    { title: 'Star Wars: The Clone Wars', year: 2008, type: 'tv', subtitle: 'Disney+ · Ended' },
  ]);
  assert.equal(cloneRecs[0].id, 'star-wars', 'Clone Wars recommends Star Wars first');
  assert.equal(cloneRecs[0].allAlready, true, 'both Clone Wars series already listed');
  assert.equal(cloneRecs[0].alreadyListed, 2);
  assert.ok(!cloneRecs.some(r => r.id === 'disney'), 'Disney+ subtitle does not recommend Disney');
  for (const needle of ['data-api-enable-episodes', 'Turn on episodes',
    'will not add duplicates', 'expand <strong>Episodes</strong>'])
    assert.ok(html.includes(needle), 'index.html missing ' + needle);
}

// Choosing the catalog stores a local overlay merged into Disney;
// the shared catalog gains a TV / Streaming sublist locally, deduped.
const overlay = helpers.apiAddCatalogOverlay(universes[0], 'tv');
assert.equal(overlay.extendsCatalog, 'disney');
assert.equal(helpers.apiAddAppend(overlay, 'tv', [{ id: 'dd1', title: 'Donald Duck', year: 1934, type: 'tv' }]), 1);
helpers.applyCustomList(overlay);
helpers.applyCustomList(overlay); // reload / re-apply must not duplicate
const disneyTv = universes[0].dimensions.find(d => d.name === 'TV / Streaming');
assert.equal(disneyTv.entries.filter(e => e.title === 'Donald Duck').length, 1);
assert.equal(universes.length, 4, 'overlay is not its own catalog tile');
for (const needle of ['api-add-recommend', 'catalog:', 'extendsCatalog', 'titleCaseListName',
  'Keep as its own list', 'recommended existing catalog'])
  assert.ok(html.includes(needle), 'index.html missing ' + needle);
const bgList = helpers.apiAddBuildList('my board games', 'boardgame',
  [{ id: 'bgdb-catan', title: 'Catan', year: 1995, type: 'board game' }]);
assert.equal(bgList.name, 'My Board Games');
assert.deepEqual(bgList.domains, ['board-games-progress']);
assert.equal(bgList.dimensions[0].name, 'Games');
assert.equal(bgList.dimensions[0].id, 'games');
assert.equal(bgList.dimensions[0].entries[0].type, 'board game');
assert.equal(helpers.apiAddDimName('boardgame'), 'Games');
assert.equal(helpers.apiAddDomain('boardgame'), 'board-games-progress');
for (const [source, dim, domain] of [
  ['movie', 'Movies', 'saga-progress'], ['comic', 'Comic Books / Graphic Novels', 'saga-progress'],
  ['shortstory', 'Short Stories', 'saga-progress'], ['videogame', 'Video Games', 'saga-progress'],
  ['scripture', 'Scripture', 'scripture-progress'], ['play', 'Plays', 'saga-progress'],
  ['place', 'Places', 'place-progress']]) {
  assert.equal(helpers.apiAddDimName(source), dim, source + ' dim');
  assert.equal(helpers.apiAddDomain(source), domain, source + ' domain');
}
const placeList = helpers.apiAddBuildList('national parks', 'place',
  [{ id: 'osm-relation-1', title: 'Yellowstone National Park', type: 'place' }]);
assert.equal(placeList.dimensions[0].name, 'Places');
assert.equal(placeList.dimensions[0].entries[0].type, 'place');
// Any existing catalog is an Add to target, not just recommended
// ones: a board game with no franchise hint (Overturn: Rising Sands)
// must still be addable to Board Games, Modern/Classic, listed under
// Existing catalogs for this category ahead of unrelated catalogs.
{
  const modern = { id: 'modern-board-games', name: 'Board Games, Modern',
    domains: ['board-games-progress'],
    dimensions: [{ id: 'games', name: 'Games', entries: [{ title: 'Catan', year: 1995 }] }] };
  const classic = { id: 'classic-board-games', name: 'Board Games, Classic',
    domains: ['board-games-progress'],
    dimensions: [{ id: 'games', name: 'Games', entries: [] }] };
  assert.equal(helpers.apiAddCatalogMatchesSource(modern, 'boardgame'), true);
  assert.equal(helpers.apiAddCatalogMatchesSource(modern, 'movie'), false);
  assert.equal(helpers.apiAddCatalogMatchesSource(universes[0], 'movie'), true, 'Disney Movies');
  assert.equal(helpers.apiAddCatalogMatchesSource(universes[3], 'tv'), false, 'custom list is not a catalog');
  assert.equal(helpers.apiAddTargetDimName(modern, 'boardgame'), 'Games');
  assert.equal(helpers.apiAddTargetDimName(
    { dimensions: [{ name: 'Albums / Works' }] }, 'album'), 'Albums / Works',
    'overlay merges into the catalog sublist, not a new Albums sublist');
  const bgOverlay = helpers.apiAddCatalogOverlay(modern, 'boardgame');
  assert.equal(helpers.apiAddAppend(bgOverlay, 'boardgame',
    [{ id: 'bgdb-overturn', title: 'Overturn: Rising Sands', year: 2017, type: 'board game' }],
    helpers.apiAddTargetDimName(modern, 'boardgame')), 1);
  assert.equal(bgOverlay.dimensions[0].name, 'Games');
  // Rendered Add to menu for a boardgame search with no recommendation
  // and one custom list (the screenshot: only New list + donald duck).
  const sel = { value: '', innerHTML: '', options: [] };
  const renderTargets = new Function('document', 'localStorage', 'esc', 'universes', 'prefs',
    'apiAddCatalogMatchesSource',
    extractFn('renderApiAddTargets') + ';return renderApiAddTargets;')(
    { getElementById: () => sel },
    { getItem: () => JSON.stringify([{ id: 'custom-donald-duck', name: 'donald duck', dimensions: [] }]) },
    x => String(x), [universes[0], classic, modern], { enabledCatalogs: ['modern-board-games'] },
    helpers.apiAddCatalogMatchesSource);
  renderTargets([], 'boardgame');
  for (const needle of ['New list (its own list)', 'Existing catalogs for this category',
    'value="catalog:modern-board-games"', 'value="catalog:classic-board-games"',
    'My lists', 'donald duck', 'All other existing catalogs', 'value="catalog:disney"'])
    assert.ok(sel.innerHTML.includes(needle), 'Add to menu missing ' + needle);
  assert.ok(sel.innerHTML.indexOf('catalog:modern-board-games')
    < sel.innerHTML.indexOf('catalog:classic-board-games'),
    'enabled category catalog first');
  assert.ok(sel.innerHTML.indexOf('catalog:classic-board-games')
    < sel.innerHTML.indexOf('catalog:disney'), 'category catalogs before other catalogs');
  for (const needle of ['any existing catalog', 'renderApiAddTargets(recs,srcEl.value)',
    "srcEl.addEventListener('change',refreshRecommend)"])
    assert.ok(html.includes(needle), 'index.html missing ' + needle);
}
console.log('api-search title-case/recommend tests passed');

// Added-list visibility: saveCustom syncs, add opens the list, and a
// private pull merges custom lists instead of replacing them (a
// just-added Louis Armstrong list must not vanish on reload/pull).
for (const needle of ['function openAddedList', 'openAddedList(openId)',
  'function mergeCustomLists', 'mergeCustomLists(_localCustom',
  'window.pushPrivate)window.pushPrivate();\n  return enableId',
  "genre:r.primaryGenreName||''", 'e.genre=r.genre',
  'albums expand by song'])
  assert.ok(html.includes(needle), 'index.html missing ' + needle);
{
  const merge = new Function('slugify', extractFn('mergeCustomLists') + ';return mergeCustomLists;')(slugify);
  const local = [{ id: 'custom-louis-armstrong', name: 'Louis Armstrong', dimensions: [
    { id: 'albums', name: 'Albums', entries: [{ title: 'Louis Armstrong - Hello, Dolly!', apiId: 'apple-1' }] }] }];
  const server = [{ id: 'custom-old', name: 'Old', dimensions: [] },
    { id: 'custom-louis-armstrong', name: 'Louis Armstrong', dimensions: [
      { id: 'albums', name: 'Albums', entries: [{ title: 'Louis Armstrong - Satchmo', apiId: 'apple-2' }] }] }];
  const merged = merge(local, server);
  assert.equal(merged.length, 2, 'pull keeps local-only and server lists');
  assert.equal(merged.find(u => u.id === 'custom-louis-armstrong')
    .dimensions[0].entries.length, 2, 'entries unioned, not replaced');
  const entry = helpers.apiAddBuildList('louis armstrong', 'album', [
    { id: 'apple-1', title: 'Hello, Dolly!', artist: 'Louis Armstrong', genre: 'Jazz', type: 'album' },
    { id: 'apple-9', title: 'Ravel: Bolero', artist: 'Berlin Philharmonic', genre: 'Classical', type: 'album' },
  ]).dimensions[0].entries;
  assert.equal(entry[0].genre, 'Jazz');
  assert.equal(entry[1].genre, 'Classical', 'genre stored for movements decision');
}
console.log('api-search added-list visibility tests passed');

// API adds automatically file a maintainer approval issue (newly added
// items only), disclosed in the UI copy.
for (const needle of ['automatically sent to the maintainer as a GitHub issue for approval',
  'function sendApiAddIssue', "'/api/api-add-issue'", 'sendApiAddIssue(issuePayload,msg)',
  'apiAddFreshItems', 'apiAddIssuePayload', "'catalog'", "'existing-list'", "'new-list'",
  'Sent for maintainer approval'])
  assert.ok(html.includes(needle), 'index.html missing ' + needle);
{
  const fresh = new Function(extractFn('apiAddFreshItems') + ';return apiAddFreshItems;')();
  const existing = [{ title: 'Louis Armstrong - Hello, Dolly!', year: 1964, apiId: 'apple-1' }];
  const pickedItems = [
    { id: 'apple-1', title: 'Hello, Dolly!', artist: 'Louis Armstrong', year: 1964, type: 'album' },
    { id: 'apple-2', title: 'Satchmo', artist: 'Louis Armstrong', year: 1960, type: 'album' },
    { id: 'apple-2', title: 'Satchmo', artist: 'Louis Armstrong', year: 1960, type: 'album' }
  ];
  assert.deepEqual(fresh(existing, pickedItems).map(r => r.id), ['apple-2'],
    'only newly added, deduped items are sent for approval');
}
console.log('api-add approval wiring tests passed');
