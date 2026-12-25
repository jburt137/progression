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
assert(html.includes('data-auth="Google"'), 'Google sign-in present');
assert(html.includes('data-auth="Facebook"'), 'Facebook sign-in present');
assert(!html.includes('data-auth="Apple"'), 'Apple sign-in should stay removed');

// Default lists: Saga, Scripture, TV, Place, Board Games, then Music. No Quran or M*A*S*H.
assert(html.includes("DEFAULT_CATALOGS=['star-wars','marvel','lord-of-the-rings','bible','lds-scripture','harry-potter','blizzard','dc','star-trek','james-bond','disney-pixar','studio-ghibli','nintendo','dune','narnia','psych','seinfeld','friends','x-files','countries','us-states','classic-board-games','modern-board-games','radiohead','u2','beatles','nirvana','foo-fighters','bach']"),
  'default catalogs with TV before Place/Board Games and Music lower');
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
assert(html.includes('Main page tiles'), 'main page tiles picker present');
assert(html.includes('id="pref-tile-position"'), 'tile top/bottom option present');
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
assert(html.includes('id="pref-public-summary"'), 'public summary opt-in present');
assert(html.includes('id="pref-data-sharing"'), 'data-sharing opt-in present');
assert(html.includes('publicSummary:false') && html.includes('dataSharing:false'),
  'opt-ins default off');

assert(html.includes('Track your progress, share it with friends.'), 'tagline present');
assert(html.includes('data-add-more'), 'plus Add more tab at end of list');
for (const u of index.universes) {
  const meta = JSON.parse(readFileSync(new URL(`../data/${u.id}/universe.json`, import.meta.url), 'utf8'));
  for (const dim of meta.dimensions || []) {
    if (dim.name.includes('TV')) assert(dim.name.includes('TV / Streaming'), `${u.id} dimension "${dim.name}" must use TV / Streaming`);
  }
}
console.log('prototype UI tests OK');

assert(html.includes('id="catalog-filter"'), 'searchable grouped list picker');
