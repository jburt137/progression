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
