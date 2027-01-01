// Regression test for Davy Battle 3D showing the same 8 items every battle.
//
// Bug (dev, pre-fix): davy-battle-3d.html loads the catalog bundle
// (data.js), which defines exactly one global, window.UNIVERSE_DATA -
// the main app bridges it at index.html via
//     var DATA=window.UNIVERSE_DATA||{...}
// but buildItemPool() in the standalone 3D page read a different name:
//     const data = window.DATA;
// Nothing in the page ever sets window.DATA, so it was always undefined
// and buildItemPool ALWAYS took its drawFallback() branch: every battle,
// for every user, was fought over the same 8 hard-coded FALLBACK_ITEMS
// (A New Hope, Fellowship of the Ring, Abbey Road, Spirited Away,
// Iron Man, Dune, Dark Side of the Moon, The Office Season 1), only
// their order changed. The real stratified pool with the shared
// recent-100 exclusion was unreachable.
//
// Fix: buildItemPool reads window.UNIVERSE_DATA. This test asserts the
// source uses UNIVERSE_DATA (and no longer reads window.DATA), and it
// EXECUTES the shipped buildItemPool/drawFallback code in a vm against
// a stub window.UNIVERSE_DATA and stub localStorage, asserting the pool
// comes from the real catalog data and contains no FALLBACK_ITEMS.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../davy-battle-3d.html', import.meta.url), 'utf8');

// --- Source assertions ------------------------------------------------------
assert.ok(html.includes('const data = window.UNIVERSE_DATA;'),
  'buildItemPool must read window.UNIVERSE_DATA (the global data.js defines)');
assert.ok(!/window\.DATA(?![\w])/.test(html.replaceAll('window.UNIVERSE_DATA', '')),
  'davy-battle-3d.html still reads window.DATA, which nothing ever sets');

// --- Verbatim extraction helpers --------------------------------------------
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'function ' + name + ' not found in davy-battle-3d.html');
  const end = src.indexOf('\n}\n', start);
  assert.ok(end >= 0, 'end of function ' + name + ' not found');
  return src.slice(start, end + 3);
}
function extractConst(src, marker, closer) {
  const start = src.indexOf(marker);
  assert.ok(start >= 0, marker + ' not found in davy-battle-3d.html');
  const end = src.indexOf(closer, start);
  assert.ok(end >= 0, 'end of ' + marker + ' not found');
  return src.slice(start, end + closer.length);
}

const code = [
  extractFn(html, 'readLS'),
  extractConst(html, 'const FALLBACK_ITEMS = [', '];'),
  extractConst(html, "const BATTLE_RECENT_KEY = '", "';"),
  extractFn(html, 'battleRecentKeys'),
  extractFn(html, 'battleRememberKeys'),
  extractFn(html, 'drawFallback'),
  extractFn(html, 'buildItemPool'),
].join('\n');

// --- Stub environment ---------------------------------------------------------
const store = new Map();
const localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: k => { store.delete(k); },
};

function makeUniverse(id, name, dimId, dimName, prefix, count) {
  const entries = [];
  for (let i = 1; i <= count; i++) {
    entries.push({ id: prefix + i, title: 'Real Item ' + prefix.toUpperCase() + i, year: '200' + i, order: i });
  }
  return { id, name, dimensions: [{ id: dimId, name: dimName, entries }] };
}
// Two stub catalogs, 4 unchecked items each = exactly the pool limit of 8,
// none of them a FALLBACK_ITEM.
const stubData = {
  domains: [],
  universes: [
    makeUniverse('test-catalog-a', 'Test Catalog A', 'movies', 'Movies', 'a', 4),
    makeUniverse('test-catalog-b', 'Test Catalog B', 'albums', 'Albums', 'b', 4),
  ],
  profiles: [],
};

const sandbox = { window: { UNIVERSE_DATA: stubData }, localStorage, console };
vm.createContext(sandbox);
vm.runInContext(code + '\n;this.__pool = buildItemPool("any", 8); this.__fallbackKeys = new Set(FALLBACK_ITEMS.map(f => f.key));', sandbox);

const pool = sandbox.__pool;
assert.ok(Array.isArray(pool), 'buildItemPool did not return an array');
assert.equal(pool.length, 8, 'expected a pool of 8 items, got ' + pool.length);
for (const item of pool) {
  assert.ok(!sandbox.__fallbackKeys.has(item.key),
    'pool contains FALLBACK_ITEM ' + item.key + ' - the data branch never ran');
  assert.ok(item.key.startsWith('test-catalog-'),
    'pool item did not come from the stub catalog data: ' + item.key);
  assert.ok(item.title.startsWith('Real Item '),
    'pool item title did not come from the stub catalog data: ' + item.title);
}
// Every stub item is drawn exactly once (pool = the whole stub catalog).
assert.deepEqual(new Set(pool.map(i => i.key)).size, 8, 'pool items are not 8 distinct catalog items');

console.log('PASS battle-3d-data: buildItemPool draws from window.UNIVERSE_DATA, not the fallback set');
