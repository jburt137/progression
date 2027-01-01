// Regression test for "bought items do not show in Player Inventory
// until refresh".
//
// Bug (dev before this fix): the Coin Shop buy handler in index.html
// applies the purchase and then re-renders with a bare
// renderProfileCard() call (no arguments), exactly like the title
// equip, costume wear, and FP award/spend handlers. But
// renderProfileCard(st, badges) ran `badges.filter(...)` unguarded, so
// every bare call threw "TypeError: Cannot read properties of
// undefined (reading 'filter')" before el.innerHTML was rebuilt. The
// purchase itself was already saved (savePrefs/pushPrivate ran first),
// which is why the item appeared after a page refresh but not right
// away. The older tests only string-matched the source, so they could
// not see a runtime-only TypeError. This test EXECUTES the real code.
//
// How: it loads the real src/shop/coin-shop.js (shopBuy,
// playerInventoryHtml, coinShopHtml) and the real renderProfileCard
// extracted verbatim from index.html into a vm context with a stub DOM
// and stubbed Davy/stats dependencies, then replays the buy handler's
// exact sequence - shopBuy(...) followed by a bare renderProfileCard() -
// for each purchase kind (toy, boost, title, costume) and asserts the
// freshly rendered profile card already contains the item in the
// Player Inventory (and, for a title, that it is equipped there).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const shopSrc = readFileSync(new URL('../src/shop/coin-shop.js', import.meta.url), 'utf8');

// Source-level guards: the fix must be present, and the buy handler must
// still be the bare-call path this test replays.
assert.ok(html.includes('if(!Array.isArray(badges))badges=computeBadges(computeStats());'),
  'renderProfileCard is missing the no-badges fallback (bare calls will throw again)');
assert.ok(html.includes('shopBuy(prefs,kind,id)'),
  'Coin Shop buy handler not found in index.html');
assert.ok(html.includes('renderProfileCard()}'),
  'buy/equip/wear handlers no longer call renderProfileCard() bare - update this test');

// --- Verbatim extraction helpers (same approach as
// overall-score-controls.test.mjs) -------------------------------------
function extractFn(src, name) {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, 'function ' + name + ' not found in index.html');
  const nl = src.indexOf('\n', start);
  const firstLine = src.slice(start, nl);
  if (firstLine.trimEnd().endsWith('}') && firstLine.includes('return')) {
    return firstLine; // one-liner
  }
  const end = src.indexOf('\n}\n', start);
  assert.ok(end >= 0, 'end of function ' + name + ' not found');
  return src.slice(start, end + 3);
}
function extractLine(src, marker) {
  const i = src.indexOf(marker);
  assert.ok(i >= 0, marker + ' not found in index.html');
  return src.slice(src.lastIndexOf('\n', i) + 1, src.indexOf('\n', i));
}

const renderProfileCardSrc = extractFn(html, 'renderProfileCard');
assert.ok(renderProfileCardSrc.includes('gamesScoresHtml'),
  'extracted renderProfileCard does not reach the Free Play section - extraction is truncated');

const indexCode = [
  extractLine(html, 'function plainDashes('),
  extractLine(html, 'function esc('),
  renderProfileCardSrc,
].join('\n');

// --- Stub DOM + data ----------------------------------------------------
const profileEl = {
  innerHTML: '',
  firstElementChild: null,
  querySelector() { return null; },
};
const context = {
  console,
  window: {},
  document: {
    getElementById(id) { return id === 'profilecard' ? profileEl : null; },
  },
  profile: { name: 'Tester', city: '', region: '' },
  universes: [],
  // The one prefs object the shop handler, shopBuy and the renderers all
  // share in the real page. 500 coins covers every purchase below.
  prefs: { fpCoins: 500 },
  DAVY_VERSIONS: {
    baby: { label: 'Baby Davy', short: 'Baby', unlockLevel: 0 },
    testKnight: { label: 'Test Knight', unlockLevel: 12 },
  },
  DAVY_BATTLE_SPECIES: [],
  // Stats/badge stubs: renderProfileCard computes its own score views;
  // these only feed the badge chips and the Davy companion.
  computeStats() { return { pct: 10, score: 100, totalDone: 1, total: 10, per: {}, byCategory: {} }; },
  computeBadges() { return []; },
  scoreCategories() { return []; },
  scoreBasisHtml() { return ''; },
  davyVersion() { return 'baby'; },
  davyCompanion() {
    return { level: 1, title: 'Test Title', stats: [], nextPreviewId: 'baby',
      mood: '', costumeLabel: '', costumeTheme: '', xp: 0, levelXp: 0,
      levelSpan: 100, pct: 0, toNext: 10, nextLevelTitle: '', nextTitle: null,
      nextTitleLevel: 0, unlockNextId: null, unlockNextLabel: '',
      unlockNextLevel: 0, unlockNextTheme: '', nextUnlockId: null,
      nextUnlockLabel: '', nextUnlockLevel: 0, toNextCostumeXp: 0,
      weakest: '', quest: '', itemsToLevel: 1 };
  },
  davyArtHtml() { return ''; },
  davyCostumeButtonsHtml() { return ''; },
  davyThemeName() { return ''; },
  davySectionIsOpen() { return false; },
  davyPlayableItemCount() { return 0; },
  davyGamesUnlocked() { return { drop: false, glyph: false, battle: false, battle3d: false, battleTeam: false }; },
  battleTeamCollectedCount() { return 0; },
};
vm.createContext(context);
// Load as separate scripts so coin-shop.js's own 'use strict' does not
// leak into the extracted index.html code (which assigns globals).
vm.runInContext('var currentDavyLevel=0;', context);
vm.runInContext(shopSrc, context, { filename: 'coin-shop.js' });
vm.runInContext(indexCode, context, { filename: 'index-extracted.js' });
assert.equal(typeof context.shopBuy, 'function', 'shopBuy was not defined by coin-shop.js');
assert.equal(typeof context.renderProfileCard, 'function', 'renderProfileCard was not defined by the extracted code');
assert.equal(typeof context.playerInventoryHtml, 'function', 'playerInventoryHtml was not defined by coin-shop.js');

function inventorySection(rendered) {
  const i = rendered.indexOf('Player Inventory');
  assert.ok(i >= 0, 'Player Inventory section missing from rendered profile card');
  return rendered.slice(i);
}

// Baseline render (bare call, like the handlers make) shows empty states.
assert.doesNotThrow(() => context.renderProfileCard(),
  'bare renderProfileCard() threw - the no-badges bug is back');
assert.ok(inventorySection(profileEl.innerHTML).includes('No toys yet.'),
  'baseline inventory should start with no toys');

// --- Toy: buy, then the handler's bare re-render must show it at once --
let r = context.shopBuy(context.prefs, 'prize', 'paperStraw');
assert.equal(r.ok, true, 'toy purchase failed: ' + JSON.stringify(r));
assert.doesNotThrow(() => context.renderProfileCard(),
  'renderProfileCard() after toy purchase threw');
let inv = inventorySection(profileEl.innerHTML);
assert.ok(inv.includes('Paper Straw'),
  'bought toy missing from Player Inventory right after purchase (refresh bug)');
assert.ok(inv.includes('data-toy-play="paperStraw"'),
  'bought toy is not playable in the inventory right after purchase');

// --- Boost --------------------------------------------------------------
r = context.shopBuy(context.prefs, 'boost', 'miniVent');
assert.equal(r.ok, true, 'boost purchase failed: ' + JSON.stringify(r));
assert.doesNotThrow(() => context.renderProfileCard(),
  'renderProfileCard() after boost purchase threw');
inv = inventorySection(profileEl.innerHTML);
assert.ok(inv.includes('Mini Vent') && inv.includes('Boost x 1'),
  'bought boost missing from Player Inventory right after purchase');

// --- Title: bought titles auto-equip; inventory + profile must show it -
r = context.shopBuy(context.prefs, 'title', 'strawTester');
assert.equal(r.ok, true, 'title purchase failed: ' + JSON.stringify(r));
assert.equal(context.prefs.equippedTitle, 'strawTester', 'bought title did not auto-equip');
assert.doesNotThrow(() => context.renderProfileCard(),
  'renderProfileCard() after title purchase threw');
inv = inventorySection(profileEl.innerHTML);
assert.ok(inv.includes('Straw Tester') && inv.includes('Equipped'),
  'bought title missing (or not equipped) in Player Inventory right after purchase');
assert.ok(profileEl.innerHTML.includes('data-profile-title-select'),
  'profile title selector did not pick up the new title after purchase');

// --- Costume ------------------------------------------------------------
r = context.shopBuy(context.prefs, 'costume', 'testKnight');
assert.equal(r.ok, true, 'costume purchase failed: ' + JSON.stringify(r));
assert.doesNotThrow(() => context.renderProfileCard(),
  'renderProfileCard() after costume purchase threw');
inv = inventorySection(profileEl.innerHTML);
assert.ok(inv.includes('Test Knight') && inv.includes('data-shop-wear="testKnight"'),
  'bought costume missing from Player Inventory right after purchase');

// --- Equip path (same bare re-render the equip handler makes) ----------
context.prefs.equippedTitle = 'sipScout'; // starting coin title, always unlocked
assert.doesNotThrow(() => context.renderProfileCard(),
  'renderProfileCard() after title equip threw');
inv = inventorySection(profileEl.innerHTML);
assert.ok(inv.includes('Sip Scout'),
  'equipped coin title missing from Player Inventory after equip re-render');

console.log('inventory-refresh.test.mjs: PASS');
