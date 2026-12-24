import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('/* sync-merge-helpers:start */');
const end = html.indexOf('/* sync-merge-helpers:end */');
assert.ok(start >= 0 && end > start, 'sync merge helpers present');
const helpers = html.slice(start, end);
const { threeWayMergeProgress, mergeMetaMaps, isEmptyOverwrite } = new Function(
  helpers + '; return {threeWayMergeProgress, mergeMetaMaps, isEmptyOverwrite};'
)();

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
