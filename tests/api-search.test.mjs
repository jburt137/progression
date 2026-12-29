import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeTv, normalizeAlbums, normalizeBooks, onRequestGet }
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

const bk = normalizeBooks({ docs: [{ key: '/works/OL1W', title: 'Dune',
  author_name: ['Frank Herbert'], first_publish_year: 1965 }] });
assert.deepEqual([bk[0].title, bk[0].year, bk[0].type], ['Dune', 1965, 'book']);

// Bad params rejected without upstream call.
let res = await onRequestGet({ request: new Request('https://x/api/api-search?source=nope&q=ab') });
assert.equal(res.status, 400);
res = await onRequestGet({ request: new Request('https://x/api/api-search?source=tv&q=a') });
assert.equal(res.status, 400);

// Client wiring present.
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const needle of ['API List Add', 'api-add-source', 'api-add-search', 'api-add-add',
  '/api/api-search?source=', 'apiAddBuildList', 'apiAddAppend'])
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
  { id: 'beatles', name: 'Beatles', domains: ['music-rock'],
    dimensions: [{ id: 'albums', name: 'Albums', entries: [{ title: 'Abbey Road', year: 1969 }] }] },
  { id: 'custom-x', name: 'Donald Duck', custom: true, dimensions: [] },
];
const helpers = new Function('slugify', 'universes', 'DATA',
  [extractFn('titleCaseListName'), extractFn('applyCustomList'), hints,
   extractFn('apiAddNorm'), extractFn('apiAddRecommendCatalogs'),
   extractFn('apiAddDimName'), extractFn('apiAddDomain'), extractFn('apiAddEntry'),
   extractFn('apiAddBuildList'), extractFn('apiAddCatalogOverlay'), extractFn('apiAddAppend'),
  ].join('\n') + ';return {titleCaseListName,applyCustomList,apiAddRecommendCatalogs,apiAddBuildList,apiAddCatalogOverlay,apiAddAppend};'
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

// Choosing the catalog stores a local overlay merged into Disney;
// the shared catalog gains a TV / Streaming sublist locally, deduped.
const overlay = helpers.apiAddCatalogOverlay(universes[0], 'tv');
assert.equal(overlay.extendsCatalog, 'disney');
assert.equal(helpers.apiAddAppend(overlay, 'tv', [{ id: 'dd1', title: 'Donald Duck', year: 1934, type: 'tv' }]), 1);
helpers.applyCustomList(overlay);
helpers.applyCustomList(overlay); // reload / re-apply must not duplicate
const disneyTv = universes[0].dimensions.find(d => d.name === 'TV / Streaming');
assert.equal(disneyTv.entries.filter(e => e.title === 'Donald Duck').length, 1);
assert.equal(universes.length, 3, 'overlay is not its own catalog tile');
for (const needle of ['api-add-recommend', 'catalog:', 'extendsCatalog', 'titleCaseListName',
  'Keep as its own list', 'recommended existing catalog'])
  assert.ok(html.includes(needle), 'index.html missing ' + needle);
console.log('api-search title-case/recommend tests passed');
