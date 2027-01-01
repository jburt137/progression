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
const srcMods = [...html.matchAll(/<script src="(src\/[^"]+)"><\/script>/g)]
  .map(m => fs.readFileSync(new URL('../' + m[1], import.meta.url), 'utf8')).join('\n');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
scripts[1] = srcMods + '\n' + scripts[1];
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

// Headless account-switch isolation: signing into a different (empty) account
// must not assume the previous account's local or copied server state.
{
  async function runAccountScenario(store, me, privateData, sessionStore = new Map()) {
    const elMap = new Map();
    function mkEl(id) {
      if (!elMap.has(id)) elMap.set(id, {
        id, value: id === 'filter' ? 'all' : '', textContent: '', innerHTML: '', checked: false,
        disabled: false, hidden: false, style: {}, dataset: {}, listeners: {},
        addEventListener(type, handler) { this.listeners[type] = handler; },
        appendChild() {}, remove() {}, click() {}, setAttribute() {},
        getAttribute() { return 'light'; }, closest() { return null; }, querySelectorAll() { return []; }
      });
      return elMap.get(id);
    }
    const calls = [];
    let reloads = 0;
    const ctx = {
      console,
      localStorage: {
        getItem: k => store.has(k) ? store.get(k) : null,
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: k => store.delete(k),
        get length() { return store.size; },
        key: i => [...store.keys()][i] || null
      },
      document: {
        documentElement: mkEl('html'), body: mkEl('body'), getElementById: mkEl,
        createElement: () => mkEl('created-' + Math.random()), querySelectorAll: () => []
      },
      location: { protocol: 'https:', origin: 'https://example.test', pathname: '/', hash: '', reload() { reloads++; } },
      sessionStorage: {
        getItem: k => sessionStore.has(k) ? sessionStore.get(k) : null,
        setItem: (k, v) => sessionStore.set(k, String(v)),
        removeItem: k => sessionStore.delete(k)
      },
      crypto: globalThis.crypto, Blob: globalThis.Blob,
      URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
      fetch: async (url, options = {}) => {
        calls.push({ url, method: options.method || 'GET', body: options.body || null });
        if (url === '/api/auth/me') return { ok: true, status: 200, json: async () => me };
        if (url === '/api/private' && (!options.method || options.method === 'GET')) return { ok: true, status: 200, json: async () => ({ ok: true, data: privateData }) };
        if (url === '/api/groups') return { ok: true, status: 200, json: async () => ({ ok: true, me: me.accountId, myGroups: [], pendingGroups: [], publicGroups: [] }) };
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      },
      FileReader: class {}, setTimeout, clearTimeout, btoa, atob, addEventListener() {}
    };
    ctx.window = ctx; ctx.window.location = ctx.location; ctx.window.crypto = globalThis.crypto;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8'), ctx);
    vm.runInContext(scripts[1], ctx);
    await new Promise(resolve => setTimeout(resolve, 40));
    return { calls, reloads };
  }
  const jbState = () => new Map([
    ['universe100-progress-v1', JSON.stringify({ [a]: 1, [b]: 1 })],
    ['universe100-meta-v1', JSON.stringify({ [a]: { times: 2 } })],
    ['universe100-profile-v1', JSON.stringify({ name: 'JB', city: 'Covington', region: 'WA, USA', storeInfo: false })],
    ['progression-profile-id-v1', jbId],
    ['progression-custom-lists-v1', JSON.stringify([{ id: 'jb-custom', name: 'JB Custom', domains: ['saga-progress'], dimensions: [{ id: 'items', name: 'Items', entries: [{ id: 'one', title: 'One', year: 2001, type: 'item', order: 1 }] }], custom: true }])]
  ]);
  const vizMe = { signedIn: true, accountId: 'acct-viz', email: 'viz@example.com', name: 'Viz' };

  // 1) Normal switch: previous account markers present.
  {
    const store = jbState();
    store.set('progression-account', 'acct-jb');
    store.set('progression-prefs-v1', JSON.stringify({ accountId: 'acct-jb', googleUser: 'jb@example.com', demoUser: 'JB', shareScope: 'groups', enabledCatalogs: ['marvel'] }));
    const { calls, reloads } = await runAccountScenario(store, vizMe, null);
    assert.equal(reloads, 1, 'account switch reloads into a clean slate');
    assert.deepEqual(JSON.parse(store.get('universe100-progress-v1')), {}, 'empty new account starts at zero, not previous progress');
    assert.equal(JSON.parse(store.get('universe100-profile-v1')).name, '', 'empty new account is anonymous, not previous profile');
    assert.notEqual(store.get('progression-profile-id-v1'), jbId, 'new account gets its own Profile ID');
    const prefs = JSON.parse(store.get('progression-prefs-v1'));
    assert.equal(prefs.accountId, 'acct-viz', 'prefs identity is the new account');
    assert.equal(prefs.googleUser, 'viz@example.com', 'prefs email is the new account');
    assert.deepEqual(prefs.enabledCatalogs, [], 'new account gets zero lists until onboarding');
    assert.deepEqual(JSON.parse(store.get('progression-custom-lists-v1')), [], 'previous custom lists do not carry over');
    const snap = JSON.parse(store.get('progression-acct-data:acct-jb'));
    assert.equal(Object.keys(snap.progress).length, 2, 'previous account state is snapshotted for switch-back');
    assert.equal(snap.customLists[0].id, 'jb-custom', 'previous custom lists are snapshotted');
    assert.equal(calls.filter(c => c.url === '/api/private').length, 0, 'no private sync happens before the switch reload');
  }

  // 2) Markers already overwritten to the new account, but local state is
  // still the previous account's (profileId owned by its snapshot).
  {
    const store = jbState();
    store.set('progression-account', 'acct-viz');
    store.set('progression-prefs-v1', JSON.stringify({ accountId: 'acct-viz', googleUser: 'viz@example.com', demoUser: 'Viz', shareScope: 'groups' }));
    store.set('progression-acct-data:acct-jb', JSON.stringify({ profileId: jbId, progress: { [a]: 1 }, meta: {}, profile: { name: 'JB' } }));
    const { reloads } = await runAccountScenario(store, vizMe, null);
    assert.equal(reloads, 1, 'copied local state still triggers a switch reset');
    assert.deepEqual(JSON.parse(store.get('universe100-progress-v1')), {}, 'copied progress is cleared for the empty account');
    assert.equal(JSON.parse(store.get('universe100-profile-v1')).name, '', 'copied profile is cleared for the empty account');
    assert.ok(!store.has('progression-acct-data:acct-viz'), 'previous state is not snapshotted under the new account');
  }

  // 3) Server private data already polluted with the previous account's
  // Profile ID/progress: refuse it and clean the stored copy.
  {
    const store = new Map([
      ['universe100-progress-v1', '{}'],
      ['universe100-meta-v1', '{}'],
      ['universe100-profile-v1', JSON.stringify({ name: '', city: '', region: '', storeInfo: false })],
      ['progression-profile-id-v1', 'viz-profile-1234567890'],
      ['progression-account', 'acct-viz'],
      ['progression-prefs-v1', JSON.stringify({ accountId: 'acct-viz', googleUser: 'viz@example.com', demoUser: 'Viz', shareScope: 'groups' })],
      ['progression-acct-data:acct-jb', JSON.stringify({ profileId: jbId, progress: { [a]: 1 }, meta: {}, profile: { name: 'JB' } })]
    ]);
    const polluted = {
      profileId: jbId, progress: { [a]: 1, [b]: 1 }, meta: {},
      profile: { name: 'JB', city: 'Covington', region: 'WA, USA' },
      prefs: { enabledCatalogs: ['marvel'] }, customLists: [{ id: 'jb-custom', name: 'JB Custom', domains: ['saga-progress'], dimensions: [{ id: 'items', name: 'Items', entries: [] }], custom: true }]
    };
    const { calls } = await runAccountScenario(store, vizMe, polluted);
    assert.deepEqual(JSON.parse(store.get('universe100-progress-v1')), {}, 'copied server progress is not adopted');
    assert.equal(JSON.parse(store.get('universe100-profile-v1')).name, '', 'copied server profile is not adopted');
    assert.equal(store.get('progression-profile-id-v1'), 'viz-profile-1234567890', 'own Profile ID is kept');
    const put = calls.find(c => c.url === '/api/private' && c.method === 'PUT');
    assert.ok(put, 'polluted stored copy is replaced');
    const body = JSON.parse(put.body);
    assert.equal(body.allowEmpty, true, 'cleanup may overwrite the copied nonempty state');
    assert.deepEqual(body.progress, {}, 'cleanup writes this account empty progress');
    assert.equal(body.profileId, 'viz-profile-1234567890', 'cleanup writes this account Profile ID');
  }
  // 4) Duplicate ownership: the same profileId sits in BOTH accounts'
  // snapshots (copied before isolation). Own snapshot wins, so the switch
  // check does not fire again after its reload and flip the page forever.
  {
    const store = jbState();
    store.set('progression-account', 'acct-viz');
    store.set('progression-prefs-v1', JSON.stringify({ accountId: 'acct-viz', googleUser: 'viz@example.com', demoUser: 'Viz', shareScope: 'groups' }));
    // Other account's snapshot inserted first: first-match iteration used
    // to return it and re-trigger the switch on every load.
    store.set('progression-acct-data:acct-jb', JSON.stringify({ profileId: jbId, progress: { [a]: 1, [b]: 1 }, meta: {}, profile: { name: 'JB' } }));
    store.set('progression-acct-data:acct-viz', JSON.stringify({ profileId: jbId, progress: { [a]: 1, [b]: 1 }, meta: {}, profile: { name: 'JB' } }));
    const first = await runAccountScenario(store, vizMe, null);
    assert.equal(first.reloads, 0, 'duplicate profile ownership does not reload');
    const second = await runAccountScenario(store, vizMe, null);
    assert.equal(second.reloads, 0, 'duplicate profile ownership stays stable on the next load');
  }

  // 5) Reload guard: the exact same switch firing again in this tab session
  // falls through to the private pull instead of reloading again.
  {
    const store = jbState();
    store.set('progression-account', 'acct-jb');
    store.set('progression-prefs-v1', JSON.stringify({ accountId: 'acct-jb', googleUser: 'jb@example.com', demoUser: 'JB', shareScope: 'groups', enabledCatalogs: ['marvel'] }));
    const session = new Map([['progression-acct-switch-reload', 'acct-viz|acct-jb|' + jbId]]);
    const { calls, reloads } = await runAccountScenario(store, vizMe, null, session);
    assert.equal(reloads, 0, 'repeated switch does not reload again');
    assert.deepEqual(JSON.parse(store.get('universe100-progress-v1')), {}, 'repeated switch still resets to the empty account');
    assert.ok(calls.some(c => c.url === '/api/private' && (!c.method || c.method === 'GET')), 'repeated switch falls through to the private pull');
    const jbSnap = JSON.parse(store.get('progression-acct-data:acct-jb'));
    assert.equal(Object.keys(jbSnap.progress).length, 2, 'previous account snapshot is preserved, not emptied');
  }
  console.log('account switch isolation tests OK');
}
