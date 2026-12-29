import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('/* sync-merge-helpers:start */');
const end = html.indexOf('/* sync-merge-helpers:end */');
assert.ok(start >= 0 && end > start, 'sync merge helpers present');
const helpers = html.slice(start, end);
const { threeWayMergeProgress, mergeMetaMaps, isEmptyOverwrite, mergeProfileFields } = new Function(
  helpers + '; return {threeWayMergeProgress, mergeMetaMaps, isEmptyOverwrite, mergeProfileFields};'
)();
// Display name: blank server value must not erase a locally set name on login;
// non-empty server value is the account truth and wins.
assert.equal(mergeProfileFields({name:'Fiznurbs42',city:'Kent',region:'WA'}, {name:'',city:'',region:''}).name, 'Fiznurbs42');
assert.equal(mergeProfileFields({name:'Fiznurbs42'}, {name:'Fiznurbs42'}).name, 'Fiznurbs42');
assert.equal(mergeProfileFields({name:''}, {name:'Fiznurbs42',city:'Kent',region:'WA, USA'}).name, 'Fiznurbs42');
assert.deepEqual(
  mergeProfileFields({name:'Local',city:'',region:'WA',storeInfo:false}, {name:'Server',city:'Kent',region:'',storeInfo:true}),
  {name:'Server',city:'Kent',region:'WA',storeInfo:true}
);
// Login/Sync-now pulls merge profile fields instead of overwriting with blanks.
assert.doesNotMatch(html, /Object\.assign\(profile,d\.profile\)/);
assert.match(html, /profile=mergeProfileFields\(profile,d\.profile\)/);
assert.match(html, /profile=mergeProfileFields\(profile,res\.data\.profile\)/);

const a='marvel/movies-tv/iron-man', b='marvel/movies-tv/iron-man-2', c='marvel/movies-tv/the-incredible-hulk';
// Empty/stale local must adopt server, never erase it.
assert.deepEqual(threeWayMergeProgress([], [], [a,b,c]), [a,b,c]);
assert.equal(isEmptyOverwrite([], [a]), true);
assert.equal(isEmptyOverwrite([a], [a]), false);
// No baseline: union prevents loss from either PC.
assert.deepEqual(threeWayMergeProgress([], [a], [b]), [a,b]);
// With baseline: additions from both survive; explicit removal wins over keep.
assert.deepEqual(threeWayMergeProgress([a,b], [a,c], [a,b]), [a,c]);
assert.deepEqual(threeWayMergeProgress([a,b], [a,b], [a,c]), [a,c]);
assert.deepEqual(threeWayMergeProgress([a], [a,b], [a,c]), [a,b,c]);
// Meta merges conservatively.
assert.deepEqual(
  mergeMetaMaps({[a]:{times:2,firstDate:'2026-01-02',lastDate:'2026-01-03'}},
                {[a]:{times:3,firstDate:'2026-01-01',lastDate:'2026-01-04'},[b]:{times:9}},
                [a]),
  {[a]:{times:3,firstDate:'2026-01-01',lastDate:'2026-01-04'}}
);
// Startup and submit paths pull before push; load adopts before push.
assert.match(html, /pullAndReconcileOwnProfile\(\);\s*<\/script>/);
assert.match(html, /Pulling stored progress before syncing/);
assert.match(html, /Auto-sync blocked: empty local progress/);
assert.match(html, /adoptServerProfile\(person,merged,mergedMeta,true\)/);
console.log('sync merge tests OK');

// Headless startup check: empty local JB + stored JB(3) pulls/merges and never POSTs empty.
import vm from 'node:vm';
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    id, value: id === 'filter' ? 'all' : '', textContent: '', innerHTML: '', checked: false,
    disabled: false, style: {}, listeners: {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    appendChild() {}, remove() {}, click() {}, setAttribute() {}, getAttribute() { return 'light'; }
  });
  return elements.get(id);
}
const jbId = 'ce076c53-7a55-40b1-abce-1d5aac22829f';
const storage = new Map([
  ['universe100-progress-v1', '{}'],
  ['universe100-profile-v1', JSON.stringify({name:'JB',city:'Covington',region:'WA, USA',storeInfo:true})],
  ['progression-profile-id-v1', jbId]
]);
let posts = 0;
const context = {
  console,
  localStorage: { getItem: k => storage.get(k) || null, setItem: (k,v) => storage.set(k,String(v)) },
  document: { documentElement: element('html'), body: element('body'), getElementById: element,
              createElement: () => element('created'), querySelectorAll: () => [] },
  location: { protocol: 'https:' }, crypto: globalThis.crypto, Blob: globalThis.Blob,
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
  fetch: async (url, options={}) => {
    if (options.method === 'POST') { posts++; throw new Error('startup must not POST'); }
    return { ok: true, status: 200, json: async () => ({ ok:true, profiles:[{
      profileId: jbId, consent:true, profile:{name:'JB',city:'Covington',region:'WA, USA'},
      progress:[a,b,c], meta:{}, summary:[], updatedAt:'2026-12-24T10:04:14.509Z'
    }]}) };
  },
  FileReader: class {}, setTimeout, clearTimeout, btoa, atob, addEventListener() {}
};
context.window = context; context.window.location = context.location; context.window.crypto = globalThis.crypto;
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8'), context);
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
vm.runInContext(scripts[1], context);
await new Promise(resolve => setTimeout(resolve, 20));
assert.equal(posts, 0);
assert.deepEqual(Object.keys(JSON.parse(storage.get('universe100-progress-v1'))).sort(), [a,b,c]);
console.log('sync startup pull/no-empty-post test OK');

// Headless sign-out check: logging out must keep list data in the browser and flush private sync before /api/auth/logout.
{
  const elMap = new Map();
  function mkEl(id) {
    if (!elMap.has(id)) elMap.set(id, {
      id, value: id === 'filter' ? 'all' : '', textContent: '', innerHTML: '', checked: false,
      disabled: false, hidden: false, style: {}, dataset: {}, listeners: {},
      addEventListener(type, handler) { this.listeners[type] = handler; },
      appendChild() {}, remove() {}, click() { if (this.listeners.click) this.listeners.click({ target: this, preventDefault() {}, stopPropagation() {} }); },
      setAttribute() {}, getAttribute() { return 'light'; }, closest() { return null; }, querySelectorAll() { return []; }
    });
    return elMap.get(id);
  }
  const store = new Map([
    ['universe100-progress-v1', JSON.stringify({ [a]: 1, [b]: 1 })],
    ['universe100-meta-v1', JSON.stringify({ [a]: { times: 2, firstDate: '2026-01-01', lastDate: '2026-01-02' } })],
    ['universe100-profile-v1', JSON.stringify({ name: 'JB', city: 'Covington', region: 'WA, USA', storeInfo: false })],
    ['progression-profile-id-v1', jbId],
    ['progression-account', 'acct-jb'],
    ['progression-prefs-v1', JSON.stringify({ accountId: 'acct-jb', googleUser: 'jb@example.com', demoUser: 'JB', shareScope: 'groups' })]
  ]);
  const calls = [];
  const ctx = {
    console,
    localStorage: {
      getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    document: {
      documentElement: mkEl('html'), body: mkEl('body'), getElementById: mkEl,
      createElement: () => mkEl('created'), querySelectorAll: () => []
    },
    location: { protocol: 'https:', origin: 'https://example.test', pathname: '/', hash: '' },
    crypto: globalThis.crypto, Blob: globalThis.Blob,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    fetch: async (url, options = {}) => {
      calls.push({ url, method: options.method || 'GET', body: options.body || null });
      if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => ({ signedIn: true, accountId: 'acct-jb', email: 'jb@example.com', name: 'JB' }) };
      if (url === '/api/private' && (!options.method || options.method === 'GET')) return { ok: true, status: 200, json: async () => ({ ok: true, data: null }) };
      if (url === '/api/groups') return { ok: true, status: 200, json: async () => ({ ok: true, me: 'acct-jb', myGroups: [], pendingGroups: [], publicGroups: [] }) };
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
    FileReader: class {}, setTimeout, clearTimeout, btoa, atob, addEventListener() {}
  };
  ctx.window = ctx; ctx.window.location = ctx.location; ctx.window.crypto = globalThis.crypto;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8'), ctx);
  vm.runInContext(scripts[1], ctx);
  await new Promise(resolve => setTimeout(resolve, 25));
  calls.length = 0;
  mkEl('auth-signout').click();
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.deepEqual(Object.keys(JSON.parse(store.get('universe100-progress-v1'))).sort(), ['marvel/movies/iron-man', 'marvel/movies/iron-man-2'], 'sign-out keeps progress, legacy marvel/movies-tv keys migrated to marvel/movies');
  assert.deepEqual(JSON.parse(store.get('universe100-meta-v1'))['marvel/movies/iron-man'], { times: 2, firstDate: '2026-01-01', lastDate: '2026-01-02' }, 'sign-out must keep meta in localStorage');
  assert.equal(JSON.parse(store.get('universe100-profile-v1')).name, 'JB', 'sign-out must keep profile in localStorage');
  const prefsAfter = JSON.parse(store.get('progression-prefs-v1'));
  assert.equal(prefsAfter.accountId, '', 'sign-out clears session accountId');
  assert.equal(prefsAfter.googleUser, '', 'sign-out clears session googleUser');
  const putIdx = calls.findIndex(c => c.url === '/api/private' && c.method === 'PUT');
  const logoutIdx = calls.findIndex(c => c.url === '/api/auth/logout' && c.method === 'POST');
  assert.ok(putIdx >= 0 && logoutIdx > putIdx, 'sign-out flushes PUT /api/private before POST /api/auth/logout');
  console.log('sign-out local retention & sync flush test OK');
}
