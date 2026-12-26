// Static regression checks for the v23+ prototype UI decisions (Dec 24, 2026).
// These guard Jared's explicit choices so later edits don't silently undo them.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const index = JSON.parse(readFileSync(new URL('../data/index.json', import.meta.url), 'utf8'));

// Header: gear + share only, no profile icon, theme lives in Settings.
assert(!html.includes('id="auth-open"'), 'profile icon should stay out of the header');
assert(html.includes('id="settings-open"'), 'gear/settings button present');
assert(html.includes('id="share-open"'), 'share arrow present');
assert(html.includes('id="theme-toggle"'), 'theme toggle exists (in Settings)');

// Sign-in: Google + Facebook only; Apple skipped (no $99/yr fee).
assert(html.includes('data-auth="Google"') && html.includes('Log In With Google'), 'Google sign-in present with Log In With label');
assert(html.includes('data-auth="Microsoft"') && html.includes('Log In With Microsoft'), 'Microsoft sign-in present with Log In With label');
assert(html.includes('data-auth="Facebook"') && html.includes('Log In With Facebook'), 'Facebook sign-in present with Log In With label');
assert(!html.includes('data-auth="Apple"'), 'Apple sign-in should stay removed');

// Default lists: Saga, Scripture, TV, Place, Board Games, then Music. No Quran or M*A*S*H.
assert(html.includes("DEFAULT_CATALOGS=['star-wars','marvel','lord-of-the-rings','bible','lds-scripture','harry-potter','blizzard','dc','star-trek','james-bond','disney','pixar','studio-ghibli','nintendo','dune','narnia','psych','seinfeld','friends','x-files','countries','us-states','classic-board-games','modern-board-games','radiohead','u2','beatles','nirvana','foo-fighters','bach']"),
  'default catalogs with TV before Place/Board Games and Music lower');
assert(!existsSync(new URL('../data/disney-pixar', import.meta.url)), 'disney-pixar split into disney and pixar');
assert(index.universes.some(u => u.id === 'disney') && index.universes.some(u => u.id === 'pixar'), 'Disney and Pixar catalogs present in index');
assert(html.includes("labelMode:'full'"), 'long-form names by default');
assert(!existsSync(new URL('../data/quran', import.meta.url)), 'Quran catalog stays removed');
assert(!index.universes.some(u => u.id === 'quran'), 'Quran not in index');
assert(!existsSync(new URL('../data/mash', import.meta.url)), 'MASH catalog stays removed');
assert(!index.universes.some(u => u.id === 'mash'), 'MASH not in index');

// One category per list; names are Saga/Scripture/Topic/Place (no Progress suffix).
for (const u of index.universes) {
  const meta = JSON.parse(readFileSync(new URL(`../data/${u.id}/universe.json`, import.meta.url), 'utf8'));
  assert.equal((meta.domains || []).length, 1, `${u.id} must have exactly one category`);
}
const names = Object.fromEntries(index.domains.map(d => [d.id, d.name]));
assert.deepEqual(names, {
  'saga-progress': 'Saga', 'scripture-progress': 'Scripture',
  'topic-progress': 'Topic', 'place-progress': 'Place',
  'board-games-progress': 'Board Games', 'tv-progress': 'TV / Streaming',
  'music-rock': 'Music — Rock', 'music-pop': 'Music — Pop & Soul',
  'music-jazz': 'Music — Jazz & Blues', 'music-country': 'Music — Country',
  'music-classical': 'Music — Classical',
});
const bible = JSON.parse(readFileSync(new URL('../data/bible/universe.json', import.meta.url), 'utf8'));
assert.deepEqual(bible.domains, ['scripture-progress'], 'Bible is Scripture only');

// Settings: whole panel named Settings, collapsible sections, tiles picker top/bottom.
assert(html.includes('Main Page Tiles'), 'main page tiles picker present');
assert(html.includes('data-tile-pos'), 'per-tile top/bottom option present');
assert(html.includes("tilePosition:'top'"), 'tiles default to top');
assert(html.includes('id="main-tiles-top"'), 'top tiles slot present');
assert(html.includes('id="catalog-enabled"'), 'your-lists picker present');
assert(html.includes('id="pref-label-mode"'), 'label abbreviation toggle present');

// Tab bar: both arrows + position numbers.
assert(html.includes('tabs-fade-arrow-left'), 'left tab arrow present');
assert(html.includes('id="tabs-position"'), 'tab position numbers present');

// Current Profile shows selected lists only.
assert(html.includes('prefs.enabledCatalogs.indexOf(u.id)!==-1}).map'),
  'profile card filters to selected lists');

// Donate: footer + settings, PayPal link configurable in one place.
assert((html.match(/data-donate/g) || []).length >= 2, 'donate buttons in footer and settings');
assert(html.includes('DONATE_URL'), 'donate URL is a single configurable constant');

// Privacy opt-ins stay separate and off by default.
assert(html.includes('Public summary'), 'public summary opt-in present');
assert(html.includes('Private Groups (required to sign in)'), 'sharing radios present');
assert(html.includes('publicSummary:false') && html.includes('dataSharing:false'),
  'opt-ins default off');

assert(html.includes('Track progress, share with friends.'), 'tagline present');
assert(html.includes('data-add-more'), 'plus Add more tab at end of list');
for (const u of index.universes) {
  const meta = JSON.parse(readFileSync(new URL(`../data/${u.id}/universe.json`, import.meta.url), 'utf8'));
  for (const dim of meta.dimensions || []) {
    if (dim.name.includes('TV')) assert(dim.name.includes('TV / Streaming'), `${u.id} dimension "${dim.name}" must use TV / Streaming`);
  }
}
console.log('prototype UI tests OK');

assert(html.includes('id="catalog-filter"'), 'searchable grouped list picker');

// Consolidated settings sections, cookie info placement, light-mode dark blue text, and M3 icons/buttons.
assert(html.includes('id="settings-list-controls"') && html.includes('List Controls'), 'List Controls consolidated section present');
const lcStart = html.indexOf('id="settings-list-controls"');
const uiStart = html.indexOf('id="settings-appearance-ui"');
assert(lcStart > 0 && uiStart > lcStart && html.slice(lcStart, uiStart).includes('id="settings-upload-list"'), 'Upload a list is inside List Controls');
assert(html.includes('id="settings-appearance-ui"') && html.includes('Appearance &amp; UI'), 'Appearance & UI consolidated section present');
assert(html.includes('id="settings-groups-community"') && html.includes('Groups &amp; Community'), 'Groups & Community consolidated section present');
assert(html.includes("gcTargets={'my-groups':1,'Groups':1,'Community':1}"), 'My Groups, Manage Groups, and Community route into Groups & Community');
assert(html.includes('id="settings-progress-badges-info"') && html.includes('Progress, Badges &amp; Info'), 'Progress, Badges & Info consolidated section present');
assert(html.includes("pbiTargets={'Badges':1}"), 'Badges routes into Progress, Badges & Info when in Settings');
assert(html.includes('Material+Symbols+Rounded') && html.includes('border-radius:9999px'), 'M3 Material Symbols Rounded icons and pill buttons present');
assert(html.includes('id="headerMascot"') && html.includes('star_knight_header.png') && html.includes('id="mascot-reactions"') && html.includes('id="pref-mascot-enabled"'), 'Star Knight Dave header mascot, Appearance reaction buttons, and interactivity toggle present');
assert(html.includes('id="tabs-sort"') && html.includes('Sort: Most to Least Complete') && html.includes('Sort: Least to Most Complete'), 'List sort selector (Default, A-Z, Z-A, Most/Least Complete) present');
const orderBlock = html.slice(html.indexOf("document.getElementById('auth-panel'),"));
const idxAuth = orderBlock.indexOf("document.getElementById('auth-panel')");
const idxProf = orderBlock.indexOf("tileEl('Your profile')");
const idxLists = orderBlock.indexOf("document.getElementById('settings-list-controls')");
const idxUi = orderBlock.indexOf("document.getElementById('settings-appearance-ui')");
const idxGroups = orderBlock.indexOf('gc,');
const idxHelp = orderBlock.indexOf("tileEl('Contribute')");
const idxSync = orderBlock.indexOf("tileEl('Sync')");
const idxExp = orderBlock.search(/\bexp\b/);
assert(idxAuth >= 0 && idxAuth < idxProf && idxProf < idxLists && idxLists < idxUi && idxUi < idxGroups && idxGroups < idxHelp && idxHelp < idxSync && idxSync < idxExp,
  'Settings panel ordered: Sign in, Profiles, List Controls, Appearance, Groups, Get Help, Sync, Experimental');
assert(!html.includes('Privacy choices: opt in / opt out'), 'Privacy choices opt in/out section removed');
const pbiStart = html.indexOf('id="settings-progress-badges-info"');
const pbiEnd = html.indexOf('aria-label="Voting"', pbiStart);
assert(pbiStart > 0 && pbiEnd > pbiStart, 'Progress, Badges & Info section bounds found');
assert(html.slice(pbiStart, pbiEnd).includes('id="cookie-info"'), 'cookie info is inside Progress, Badges & Info');
assert(html.includes('--text:#10325c') && html.includes('--dim:#3d628c'), 'light mode text is dark blue');
