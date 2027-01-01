// Static regression checks for the v23+ prototype UI decisions (Dec 24, 2026).
// These guard Jared's explicit choices so later edits don't silently undo them.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const rawIndexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const extractedSrcJs = [...rawIndexHtml.matchAll(/<script src="(src\/[^"]+)"><\/script>/g)]
  .map(m => readFileSync(new URL('../' + m[1], import.meta.url), 'utf8').replace(/\r\n/g, '\n')).join('\n');
const scoreSrcJs = ['src/davy/companion.js', 'src/games/davy-games-core.js', 'src/shop/coin-shop.js', 'src/games/davy-drop-ui.js', 'src/games/glyph-drop2-ui.js', 'src/games/davy-battle-ui.js']
  .map(p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n')).join('\n');
const html = rawIndexHtml
  .replace(/<link rel="stylesheet" href="(styles\/[^"]+)">/g, (_, p) => '<style>\n' + readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n') + '</style>')
  .replace(/(?:<script src="src\/[^"]+"><\/script>\n?)+<script>/g, '<script>\n' + extractedSrcJs + '\n');
const index = JSON.parse(readFileSync(new URL('../data/index.json', import.meta.url), 'utf8'));

// Header: gear + share only, no profile icon, theme lives in Settings.
assert(!html.includes('id="auth-open"'), 'profile icon should stay out of the header');
assert(html.includes('id="settings-open"'), 'gear/settings button present');
assert(html.includes('id="share-open"'), 'share arrow present');
assert(/<button class="btn iconbtn" id="share-open"[^>]*aria-label="Share"[^>]*><span class="ms" aria-hidden="true">share<\/span><\/button>/.test(html),
  'share button is icon only with aria-label');
assert(html.includes('id="theme-toggle"'), 'theme toggle exists (in Settings)');

// Sign-in: Google + Facebook only; Apple skipped (no $99/yr fee).
assert(html.includes('data-auth="Google"') && html.includes('Log In With Google'), 'Google sign-in present with Log In With label');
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
assert(html.includes('--scroller-fade:color-mix(in srgb,var(--surface) 72%,var(--surface-2))'), 'catalog scroller fade matches subtile surface');
assert(html.includes('linear-gradient(270deg,transparent,var(--scroller-fade) 65%)') && html.includes('linear-gradient(90deg,transparent,var(--scroller-fade) 65%)'), 'scroller arrows fade to card surface, not page background');
assert(!html.includes('transparent,var(--bg) 55%'), 'no black page-background scroller fade');
assert(html.includes('id="tabs-position"'), 'tab position numbers present');
assert(html.includes("tabs.querySelectorAll('button[data-u]')") && !html.includes('var btns=Array.prototype.slice.call(tabs.children)'),
  'tab list count excludes Add more button and empty-state span');
assert(html.includes("total+(total===1?' list · ':' lists · ')"),
  'tab list count singular/plural (1 list, 0/2+ lists)');

// Current Profile shows selected lists only.
assert(html.includes('var enabledLists=universes.filter') && html.includes('prefs.enabledCatalogs.indexOf(u.id)!==-1'),
  'profile card filters to selected lists');

// Donate: footer + settings, PayPal link configurable in one place.
assert((html.match(/data-donate/g) || []).length >= 2, 'donate buttons in footer and settings');
assert(html.includes('DONATE_URL'), 'donate URL is a single configurable constant');

// Privacy opt-ins stay separate and off by default.
assert(html.includes('Public summary'), 'public summary opt-in present');
assert(html.includes('Private Groups (share with your groups)'), 'sharing radios present');
assert(html.includes('Only Me (default, private sync only)'), 'Only Me is the default sharing option');
assert(html.includes('name="share-scope-signin" value="private" checked'), 'Only Me radio checked by default');
assert((html.match(/shareScope:'private'/g) || []).length >= 2, 'fresh prefs default shareScope private');
assert(html.includes('To share data in Groups, select the Private Groups or Community option'), 'note explains sharing is separate from sign-in');
assert(!html.includes('required to sign in') && !html.includes('to sign in, select'), 'sign-in no longer requires sharing');
assert(html.includes("querySelectorAll('[data-auth]').forEach(function(b){b.disabled=false"), 'sign-in buttons always enabled');
// Leaving Community unpublishes the public profile file, not just the radio:
// Only Me / Private Groups remove data/profiles/<id>.json (backed up server
// side), and a still-listed own profile self-heals after the private pull.
assert(html.includes('function removeFromCommunity()') && html.includes("fetch('/api/reset-profile'"), 'leaving Community unpublishes the public profile');
assert(html.includes('else if(_wasCommunity||ownProfileListed())removeFromCommunity()'), 'radio change away from Community removes the listing');
assert(html.includes('function healCommunityVisibility()') && html.includes('healCommunityVisibility();'), 'stuck Community profile self-heals once server scope is known');
assert(html.includes('Removed from Community. Your progress and private sync are unchanged.'), 'removal confirms progress/private sync untouched');
assert(html.includes('Switching back to Only Me or Private Groups removes your profile from Community.'), 'FAQ says leaving Community removes the profile');
// Anonymous explorer is only for Only Me (private): choosing Private Groups
// or Community with no display name pops up a random display name first
// (adjective + oceanic creature, nature bug/animal if that name is taken).
assert(html.includes("if((r.value==='groups'||r.value==='community')&&isAnonymousDisplayName(profile.name))"),
  'anonymous Groups/Community choice intercepts for random name popup');
assert(html.includes('promptAnonymousSharingName(r.value,function(){applyShareScope(r.value,_wasCommunity,true)})'),
  'random name popup applies chosen sharing scope on confirm');
assert(html.includes('you will be given a random display name'), 'popup tells user they will be given a random display name');
assert(html.includes('Anonymous explorer is only for Only Me.'), 'popup/FAQ say Anonymous explorer is private only');
assert(html.includes("promptAnonymousSharingName('community'"), 'manual Community publish also prompts anonymous users');
{
  const start = html.indexOf('/* random-display-name:start */');
  const end = html.indexOf('/* random-display-name:end */');
  assert(start !== -1 && end > start, 'random display name helpers present');
  const { randomDisplayName, isAnonymousDisplayName, RANDOM_NAME_OCEAN, RANDOM_NAME_NATURE } =
    new Function(html.slice(start, end) + ';return {randomDisplayName,isAnonymousDisplayName,RANDOM_NAME_OCEAN,RANDOM_NAME_NATURE};')();
  const seq = values => { let i = 0; return () => values[i++ % values.length]; };
  // First adjective + first oceanic creature, like Jared's example.
  assert.equal(randomDisplayName({}, seq([0, 0])), 'Superb Salmon', 'random name is adjective + oceanic creature');
  // That oceanic name taken: fall back to a nature bug/animal.
  assert.equal(randomDisplayName({ 'superb salmon': true }, seq([0, 0, 0, 0])), 'Superb Ladybug',
    'taken oceanic name falls back to nature bug/animal');
  assert(RANDOM_NAME_OCEAN.includes('Salmon') && RANDOM_NAME_NATURE.includes('Ladybug'), 'ocean and nature name pools present');
  assert(isAnonymousDisplayName('') && isAnonymousDisplayName('Anonymous explorer') && !isAnonymousDisplayName('Superb Salmon'),
    'blank/Anonymous explorer counts as anonymous, generated name does not');
}
// Edit profile menu (Profile & Recovery) has a display name random
// generator for anyone who does not like the name they were given, and
// the popup/FAQ tell them to hit it there.
assert(html.includes('id="p-random-name"') && html.includes('Generate new random name</button>'),
  'Edit profile menu has Generate new random name button');
assert(html.includes("document.getElementById('p-random-name').addEventListener('click'") &&
  html.includes('var name=randomDisplayName(taken);') &&
  html.includes('pName.value=name;'),
  'generator button generates a name into the display name field');
assert(html.includes("taken[String(profile.name).trim().toLowerCase()]=true"),
  'generator never hands back the current display name');
assert(html.includes('hit Generate new random name in the Edit profile menu'),
  'random name popup tells users they can regenerate in the Edit profile menu');
assert(html.includes('Hit Generate new random name in the Edit profile menu'),
  'FAQ tells users they can regenerate in the Edit profile menu');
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
assert(html.includes('id="headerMascot"') && html.includes('assets/davy/star_knight_header.webp') && html.includes('id="mascot-reactions"') && html.includes('id="pref-mascot-enabled"'), 'Star Knight Davy header mascot, Appearance reaction buttons, and interactivity toggle present');
assert(html.includes('id="headerMascot" type="button" aria-label="Star Knight Davy"') && html.includes('<img class="sk-img" src="assets/davy/star_knight_header.webp" alt="Star Knight Davy">') && html.includes('headerImg.src=DAVY_VERSIONS.knight.src') && html.includes('The Davy at the top always stays Star Knight Davy') && !html.includes('[headerBtn,previewBtn].forEach(function(b){\n      if(!b)return;\n      var img='), 'header mascot fixed as Level 9 Star Knight Davy regardless of worn form or costume');
assert(html.includes('id="pref-mascot-sound"') && html.includes('Tap sound') && html.includes('mascotSound') && html.includes('playDavySound') && html.includes('AudioContext'), 'Davy tap sound synth with Settings toggle (default on)');
assert(!html.includes('Dave') && html.includes('"Davy" Reactions') && html.includes('Tap Davy'), 'mascot renamed Dave -> Davy everywhere user-facing');
assert(html.includes('id="mascot-versions"') && ['baby','page','squire','knight','pirate','king','music','mega'].every(v=>html.includes('data-mascot-version="'+v+'"')) && html.includes('assets/davy/baby_davy.webp') && html.includes('assets/davy/page_davy.webp') && html.includes('assets/davy/squire_davy.webp') && html.includes('assets/davy/pirate_davy.webp') && html.includes('assets/davy/king_davy.webp') && html.includes('assets/davy/music_davy.webp') && html.includes('assets/davy/mega_knight_davy.webp') && html.includes('Pirate Davy') && html.includes('King Davy') && html.includes('Cool Guy Music Davy') && html.includes('Mega Knight Davy') && html.includes('Baby Davy') && html.includes('Page Davy') && html.includes('Squire Davy') && html.includes('unlockLevel:0') && html.includes('unlockLevel:3') && html.includes('unlockLevel:6') && html.includes('unlockLevel:9') && html.includes('unlockLevel:12') && html.includes('unlockLevel:15') && html.includes('unlockLevel:18') && html.includes('unlockLevel:21') && html.includes('Unlocks Level 3') && html.includes('Unlocks Level 6') && html.includes('Unlocks Level 9') && html.includes('Unlocks Level 12') && html.includes('Unlocks Level 15') && html.includes('Unlocks Level 18') && html.includes('Unlocks Level 21') && html.includes('Davy costumes') && html.includes('mascotVersion') && html.includes('davyImgSrc()') && html.includes('applyMascotVersion') && html.includes('davyCostumeButtonsHtml'), 'Davy forms picker every 3 levels: Baby 0, Page 3, Squire 6, Star Knight 9, Mega Knight 12, Music 15, Pirate 18, King 21, choice in prefs');
assert(['Baby Davy Lullaby','Page Davy Trail Tune','Squire Davy Training March','Star Knight Fanfare','Pirate Davy Shanty','King Davy Royal March','Cool Guy Music Groove','Mega Knight Anthem',"Alchemist\\'s Bubbling Waltz","White Wizard\\'s First Light"].every(t=>html.includes(t)) && html.includes('var DAVY_THEMES=') && html.includes('function davyThemeFor') && html.includes('function playDavyTheme') && html.includes('id="mascot-theme-play"') && html.includes('data-davy-theme-play') && html.includes('playDavyTheme(id)') && html.includes('davyNextPreviewVersion(currentDavyLevel):davyVersion()'), 'every Davy costume has its own synthesized theme song, played on tap, pick, locked preview, and Play theme');
assert(html.includes('Next level preview') && html.includes('data-davy-next-preview') && html.includes('nextLevelTitle') && html.includes('davy-costumes'), 'Davy companion shows next-level preview with costume options');
assert(html.includes('Congrats! You reached Level ') && html.includes('id=\'davy-level-up\'') &&
  html.includes('.davy-confetti') && html.includes('@keyframes davy-confetti-fall') &&
  html.includes('data-davy-level-up-close') && html.includes('function playDavyLevelUpDing') &&
  html.includes('window.playDavyLevelUpDing=playDavyLevelUpDing') &&
  html.includes('var davyLevelBefore=currentDavyLevel') &&
  (html.match(/maybeCelebrateDavyLevelUp\(davyLevelBefore\)/g)||[]).length===5,
  'level-up ding + confetti + congrats, armed only by completion changes in the list');
assert(['anim-hop','anim-swing','anim-spin','anim-wiggle','anim-boop'].every(a=>html.includes('data-mascot-anim="'+a+'"')&&html.includes('.'+a+' .sk-img')), 'all five Davy animations apply to whichever version is picked (shared sk-img classes)');
assert((html.match(/data-mascot-sound-anim=/g)||[]).length===15 && html.includes('id="pref-mascot-sound-random"') && html.includes('Random rotation') && html.includes('mascotSounds') && html.includes('mascotSoundRandom') && html.includes('chooseSound'), 'three checkbox sounds per animation plus random rotation option');
assert(['boing','sparkle-hop','double-bounce','whoosh','heroic-slash','shing','arpeggio','twirl','star-chime','wobble','giggle-wobble','bubble-wiggle','boop','pop','squeak'].every(id=>html.includes('value="'+id+'"')), 'all 15 Davy sound variants present');
assert(html.includes('id="tabs-sort"') && html.includes('data-sort="default"') && html.includes('High to Low') && html.includes('Low to High'), 'List sort menu (Default, A-Z, Z-A, Most/Least Complete) present');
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

// List Controls sublists / joined timeline / empty lists / albums-by-song / books-by-chapter (Dec 28, 2026).
assert(html.includes('id="pref-show-empty-lists"') && html.includes('Show empty lists / sublists (e.g. Marvel Short Stories)'), 'show empty lists toggle present');
assert(html.includes('id="pref-albums-by-song"') && html.includes('Albums by song'), 'albums by song toggle present');
assert(html.includes('id="pref-books-by-chapter"') && html.includes('Books by chapter'), 'books by chapter toggle present');
assert(html.includes('id="pref-tv-by-episode"') && html.includes('TV / Streaming by episode'), 'tv by episode toggle present');
assert(html.includes('data-sublist=') && html.includes('data-join-lists='), 'per-list sublist checkboxes and join select present');
assert(html.includes('Joined: Timeline (Movies, TV / Streaming, Books, Comics / Graphic Novels, Short Stories)'), 'timeline template is the default joined option');
assert(html.includes('hiddenDimensions:{},joinedLists:{},listVersions:{},showEmptyLists:false,albumsBySong:false,booksByChapter:false,tvByEpisode:false'), 'sublist prefs default off/all-on');
{
  const start = html.indexOf('function catalogEntryCount');
  const end = html.indexOf('function save(){', start);
  assert(start > 0 && end > start, 'sublist helper block found');
  const marvel = {id:'marvel',name:'Marvel',version:2,
    versions:[{version:1,label:'Version 1 — Movies & TV combined',mergeDimensions:[{id:'movies-tv',name:'Movies & TV / Streaming',from:['movies','tv-streaming']}]},
              {version:2,label:'Version 2 — Movies and TV / Streaming separate (current)'}],
    keyAliases:[{from:'movies-tv',to:['movies','tv-streaming']}],
    dimensions:[
    {id:'movies',name:'Movies',entries:[{id:'m1',title:'Film',year:2008,order:1}]},
    {id:'tv-streaming',name:'TV / Streaming',entries:[{id:'t1',title:'Series',year:2021,order:1}]},
    {id:'video-games',name:'Video Games',entries:[{id:'g1',title:'Game',year:2000,order:1}]},
    {id:'comic-books',name:'Comic Books',entries:[{id:'c1',title:'Comic',year:1962,order:1}]},
    {id:'books',name:'Books',entries:[]},
    {id:'short-stories',name:'Short Stories',entries:[]},
  ]};
  const beatles = {id:'beatles',name:'Beatles',dimensions:[{id:'albums',name:'Albums',entries:[{id:'abbey-road',title:'Abbey Road',type:'album',tracks:[{id:'come-together',title:'Come Together'}]}]}]};
  const hp = {id:'harry-potter',name:'Harry Potter',dimensions:[{id:'books',name:'Books',entries:[{id:'ps',title:"Philosopher's Stone",type:'book'}]}]};
  const run = new Function('prefs','progress','key','esc','universes','meta','KEY','MKEY','localStorage', html.slice(start,end) +
    ';return {visibleDimensions,displayDimensions,entrySublistHtml,dimEnabled,selectedListVersion,currentListVersion,applyListVersion,migrateLegacyKeys};');
  const ls={setItem(){}};
  const key=(u,d,id)=>u+'/'+d+'/'+id;
  const esc=s=>String(s);
  // Empty sublists hidden by default, shown with toggle.
  let h=run({hiddenDimensions:{},joinedLists:{}},{},key,esc,[marvel],{},'K','M',ls);
  assert.deepEqual(h.visibleDimensions(marvel).map(d=>d.id),['movies','tv-streaming','video-games','comic-books'],'empty Marvel Books/Short Stories hidden by default');
  h=run({hiddenDimensions:{},joinedLists:{},showEmptyLists:true},{},key,esc,[marvel],{},'K','M',ls);
  assert.deepEqual(h.visibleDimensions(marvel).map(d=>d.id),['movies','tv-streaming','video-games','comic-books','books','short-stories'],'show-empty reveals Marvel Short Stories');
  // Turning a sublist off removes it.
  h=run({hiddenDimensions:{'marvel/comic-books':true},joinedLists:{},showEmptyLists:true},{},key,esc,[marvel],{},'K','M',ls);
  assert(!h.visibleDimensions(marvel).some(d=>d.id==='comic-books'),'disabled sublist hidden');
  // Timeline join: movies+comics (+empty books/short stories when shown), games stay separate, sorted by year, keys keep source dimension.
  h=run({hiddenDimensions:{},joinedLists:{marvel:'timeline'},showEmptyLists:true},{},key,esc,[marvel],{},'K','M',ls);
  const disp=h.displayDimensions(marvel);
  assert.equal(disp[0].name,'Marvel Timeline','joined timeline card first');
  assert.deepEqual(disp[0].entries.map(e=>e.id+':'+e._dimId),['c1:comic-books','m1:movies','t1:tv-streaming'],'joined timeline combines Movies + TV/Streaming, year-sorted, canonical source keys');
  assert(disp[0].description.includes('Short Stories (0)'),'empty short stories named in timeline when show-empty on');
  assert.deepEqual(disp.slice(1).map(d=>d.id),['video-games'],'video games not in timeline template, stays separate');
  // Albums by song / books by chapter entry sublists.
  h=run({albumsBySong:true,booksByChapter:true},{'beatles/albums/abbey-road/come-together':1},key,esc,[beatles,hp],{},'K','M',ls);
  const songHtml=h.entrySublistHtml(beatles,beatles.dimensions[0],beatles.dimensions[0].entries[0]);
  assert(songHtml.includes('Songs')&&songHtml.includes('Come Together')&&songHtml.includes('1 / 1'),'album song sublist with progress');
  const chapHtml=h.entrySublistHtml(hp,hp.dimensions[0],hp.dimensions[0].entries[0]);
  assert(chapHtml.includes('Chapters')&&chapHtml.includes('0 / 0')&&chapHtml.includes('No chapters added yet'),'book chapter sublist shows empty until data added');
  h=run({},{},key,esc,[beatles],{},'K','M',ls);
  assert.equal(h.entrySublistHtml(beatles,beatles.dimensions[0],beatles.dimensions[0].entries[0]),'','song sublist off by default');
  // List versioning: default current (v2, Movies separate from TV), v1 recombines.
  h=run({hiddenDimensions:{},joinedLists:{}},{},key,esc,[marvel],{},'K','M',ls);
  assert.equal(h.currentListVersion(marvel),2,'Marvel current list version is 2');
  assert.equal(h.selectedListVersion(marvel),2,'default selected version is current');
  h.applyListVersion(marvel);
  assert.deepEqual(marvel.dimensions.slice(0,2).map(d=>d.id),['movies','tv-streaming'],'v2 separate: Movies separate from TV / Streaming');
  h=run({hiddenDimensions:{},joinedLists:{},listVersions:{marvel:1}},{},key,esc,[marvel],{},'K','M',ls);
  assert.equal(h.selectedListVersion(marvel),1,'user can select version 1');
  h.applyListVersion(marvel);
  assert.equal(marvel.dimensions[0].id,'movies-tv','v1 recombines Movies & TV / Streaming');
  assert.deepEqual(marvel.dimensions[0].entries.map(e=>e.id+':'+e._dimId),['m1:movies','t1:tv-streaming'],'v1 entries keep canonical progress-key dimension');
  h=run({hiddenDimensions:{},joinedLists:{},listVersions:{marvel:99}},{},key,esc,[marvel],{},'K','M',ls);
  assert.equal(h.selectedListVersion(marvel),2,'unknown version falls back to current');
  h.applyListVersion(marvel);
  // Legacy key migration.
  const legacy={'marvel/movies-tv/m1':1,'marvel/movies-tv/t1':1,'marvel/movies/m1':1};
  h.migrateLegacyKeys(legacy);
  assert.deepEqual(Object.keys(legacy).sort(),['marvel/movies/m1','marvel/tv-streaming/t1'],'legacy movies-tv keys migrate to movies / tv-streaming');
}
assert(html.includes('data-list-version=') && html.includes('List version'), 'list version selector in List Controls');
assert(html.includes('prefs.listVersions'), 'selected list version stored in prefs');

// Select all lists + select all sublists in List Controls (Dec 28, 2026).
assert(html.includes('id="select-all-lists"') && html.includes('Select all lists'), 'select all lists present');
assert(html.includes('id="select-all-sublists"') && html.includes('Select all sublists (every list)'), 'global select all sublists present');
assert(html.includes('data-sublist-all=') && html.includes('<strong>Select all sublists</strong>'), 'per-list select all sublists present');
assert(html.includes('function matchingCatalogs()') && html.includes('function syncSelectAll()'), 'select-all respects search filter and syncs counts/indeterminate');
assert(html.includes("prefs.hiddenDimensions={}"), 'select all sublists clears hidden sublists');

// Overall progression score tile + Current Profile Overall Progression (Dec 28, 2026).
{
  const pbi = html.slice(pbiStart, pbiEnd);
  assert(pbi.includes('id="overall-score-tile"') && pbi.includes('Overall progression score'),
    'Overall progression score tile is inside Progress, Badges & Info');
  assert(html.includes('Include in score: All') && html.includes('data-score-all'),
    'Include in score: All checkbox present');
  assert(html.includes('data-score-category=') && html.includes('Include in score: '),
    'per-category Include in score checkboxes present');
  assert(html.includes('data-score-list=') && html.includes('data-score-lists=') && html.includes('Lists in '),
    'nested list sublist under each score category present');
  assert(!/sagas? \/ lists|individual sagas/i.test(html.slice(html.indexOf('id="overall-score-tile"'), html.indexOf('id="overall-score-controls"') + 20000)),
    'no saga wording in the score inclusion section');
  assert(html.includes("data-score-list-category=\"'+esc(c.id)+'\"") && html.includes('overallScoreOpenLists'),
    'nested list checkboxes carry category and stay expanded on re-render');
  assert(html.includes('scoreExcludedCategories:{},scoreListOverrides:{}'), 'score inclusion prefs default all included');
  assert(html.includes("var sst=computeStats(null,null,{scoreOnly:true})") && html.includes('included in score') && html.includes('not in score'),
    'saga page %/counts follow score inclusion');
  assert(html.includes('renderStatsView(u,sst,badges)') && html.includes('renderTabs(sst)'),
    'saga stats view and list sort use score-included stats');
  assert(html.includes('<strong>Overall Progression</strong>') && html.includes('scoreBasisNote()'),
    'Current Profile has Overall Progression item and score basis note');
  for (const name of ['Movies','TV / Streaming','Books','Comic Books / Graphic Novels','Short Stories','Video Games','Board Games','Albums / Works','Scripture','Plays','Places'])
    assert(html.includes("name:'"+name+"'"), 'score category listed: '+name);

  const hStart = html.indexOf('function catalogEntryCount');
  const hEnd = html.indexOf('function save(){', hStart);
  const cStart = html.indexOf('function computeStats(');
  const cEnd = html.indexOf('function computeBadges(', cStart);
  const rStart = html.indexOf('function renderProfileCard(');
  const rEnd = html.indexOf('function renderBadges(', rStart);
  assert(hStart>0 && cStart>hEnd && rStart>cEnd, 'score helper/stats/profile blocks found');
  const marvel2 = {id:'marvel',name:'Marvel',domains:['saga-progress'],dimensions:[
    {id:'movies',name:'Movies',entries:[{id:'m1',title:'Film',type:'movie'}]},
    {id:'tv-streaming',name:'TV / Streaming',entries:[{id:'t1',title:'Series',type:'tv'}]},
    {id:'video-games',name:'Video Games',entries:[{id:'g1',title:'Game',type:'video game'}]},
    {id:'comic-books',name:'Comic Books',entries:[{id:'c1',title:'Comic',type:'comic'}]},
    {id:'books',name:'Books',entries:[]},
    {id:'short-stories',name:'Short Stories',entries:[]},
  ]};
  const beatles2 = {id:'beatles',name:'Beatles',domains:['music-rock'],dimensions:[
    {id:'albums',name:'Albums',entries:[{id:'a1',title:'Album',type:'album'}]}]};
  const dune2 = {id:'dune',name:'Dune',domains:['saga-progress'],dimensions:[
    {id:'movies-tv',name:'Movies & TV / Streaming',entries:[
      {id:'dm',title:'Film',type:'movie'},{id:'dt',title:'Series',type:'tv'}]}]};
  const bible2 = {id:'bible',name:'Bible',domains:['scripture-progress'],dimensions:[
    {id:'old-testament',name:'Old Testament',entries:[{id:'genesis',title:'Genesis',type:'book'}]},
    {id:'new-testament',name:'New Testament',entries:[{id:'matthew',title:'Matthew',type:'book'}]}]};
  const progress2 = {'bible/old-testament/genesis':1,'bible/new-testament/matthew':1,'marvel/movies/m1':1,'marvel/tv-streaming/t1':1,'marvel/comic-books/c1':1,'beatles/albums/a1':1,'dune/movies-tv/dm':1,'dune/movies-tv/dt':1};
  const key2 = (u,d,id)=>u+'/'+d+'/'+id;
  const esc2 = s=>String(s==null?'':s);
  const pct2 = (done,total)=>total?Math.round(done/total*1000)/10:0;
  function runScore(prefs2, universes2){
    const els = {profilecard:{firstElementChild:null,innerHTML:''},'overall-score-summary':{textContent:''}};
    const document2 = {getElementById:id=>els[id]||null};
    const fn = new Function('prefs','progress','meta','key','esc','pct','universes','domains','document','profile','dimIcon','domainName','KEY','MKEY','localStorage',
      scoreSrcJs + '\n' + html.slice(hStart,hEnd) + html.slice(cStart,cEnd) + html.slice(rStart,rEnd) +
      ';return {computeStats,scoreBasisNote,scoreBasisHtml,scoreCategories,scoreCategory,davyCompanion,davyCostumeUnlocked,DAVY_VERSIONS,DAVY_THEMES,davyThemeFor,davyArtHtml,davySpritePos,davyCostumeButtonsHtml,davyTitle,davyStarterVersion,davyVersion,davyNextPreviewVersion,davyLevelUpInfo,davyDropPool,davyDropFinalists,davyDropBlockStyle,davyBattleCharacter,davyBattleOutcome,davyBattleDraw,davyBattlePool,glyphDrop2Pool,glyphDrop2Glyph,glyphDrop2MoveCol,glyphDrop2FallMs,glyphDrop2ApplyChoice,glyphDrop2Land,glyphDrop2Winner,davyPlayableItemCount,davyGamesUnlocked,normalizeBattleTeam,mergeBattleTeam,battleTeamCollectedCount,davyBattleTeamAwards,battleTeamHtml,battleTeamAwardHtml,davySectionIsOpen,fpCoinsBalance,fpAwardCoins,mergeFpCoins,fpCoinsHtml,davyBattleSpriteHtml,davyBattleSpectatorsHtml,davyBattleSeaSvg,renderProfileCard,els:document};');
    const h = fn(prefs2, progress2, {}, key2, esc2, pct2, universes2, [], document2,
      {name:'Tester',city:'',region:''}, ()=> '', id=>id, 'K','M',{setItem(){}});
    h.els = els;
    return h;
  }
  const basePrefs = ()=>({enabledCatalogs:['marvel'],hiddenDimensions:{},joinedLists:{},scoreExcludedCategories:{},scoreListOverrides:{}});
  // All categories: only enabled list (Marvel) counts toward Overall, subscores per category.
  let h = runScore(basePrefs(), [marvel2,beatles2]);
  let ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.equal(ost.total,4,'overall total is enabled-list items only');
  assert.equal(ost.totalDone,3,'overall done counts included categories');
  assert.equal(ost.pct,75,'overall pct');
  assert.equal(ost.score,300,'overall score');
  assert.equal(ost.byCategory.movies.done,1,'Movies subscore');
  assert.equal(ost.byCategory['tv-streaming'].done,1,'TV / Streaming subscore');
  assert.equal(ost.byCategory['comic-books'].done,1,'Comics subscore');
  assert.equal(h.scoreBasisNote(),'Scoring: everything.','basis note: all');
  let pAllBut=basePrefs();pAllBut.scoreExcludedCategories={'comic-books':true};
  assert.equal(runScore(pAllBut,[marvel2]).scoreBasisNote(),'Scoring: everything except Comic Books / Graphic Novels.','basis note: all except');
  // Movies + TV / Streaming only.
  let p2 = basePrefs();
  for (const c of ['books','comic-books','short-stories','video-games','board-games','albums','scripture','plays','places']) p2.scoreExcludedCategories[c]=true;
  h = runScore(p2,[marvel2,beatles2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.deepEqual([ost.total,ost.totalDone,ost.pct,ost.score],[2,2,100,200],'Movies+TV only overall');
  assert.equal(ost.per.marvel.total,2,'list subscore denominator follows inclusion');
  assert.equal(h.scoreBasisNote(),'Scoring: Movies, TV / Streaming.','basis note: Movies, TV');
  // Movies only + Current Profile rendering (overall item first, basis note, category subscore).
  p2.scoreExcludedCategories['tv-streaming']=true;
  h = runScore(p2,[marvel2,beatles2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.deepEqual([ost.total,ost.totalDone,ost.pct],[1,1,100],'Movies only overall');
  assert.equal(h.scoreBasisNote(),'Scoring: Movies only.','basis note: Movies only');
  h.renderProfileCard(h.computeStats(),[]);
  const card = h.els.profilecard.innerHTML;
  assert(card.includes('Scoring') && card.includes('>Movies</span>') && !card.includes('profile-basis'),
    'Current Profile summary shows Scoring chips, not a basis paragraph');
  // Simplified tile header (Dec 28, 2026): photo upload circle, display
  // name only, "Progress: N% ★ score" — no "Current Profile" title, no dots.
  const tileHead = card.slice(0, card.indexOf('profile-subtiles'));
  assert(tileHead.includes('data-profile-photo') && tileHead.includes('aria-label="Upload profile photo"') &&
    card.includes('id="profile-photo-file"') && card.includes('accept="image/*"') &&
    tileHead.includes('profile-head-name">Tester<') &&
    tileHead.includes('Progress: 100% ★ 100') &&
    !tileHead.includes('badge</span> Current Profile') && !tileHead.includes('·') &&
    !tileHead.includes('Overall Progression'),
    'Current Profile header is photo + name + Progress % ★ score, no title or dots');
  assert(html.includes('function wireProfilePhoto') && html.includes('prefs.profilePhoto') &&
    html.includes("canvas.toDataURL('image/jpeg',0.87)") && html.includes('data-profile-photo-remove') &&
    html.includes('function openProfilePhotoOptions') && html.includes('id=\'profile-photo-options\'') &&
    html.includes('aria-label="Profile photo options"') &&
    html.includes('function openProfilePhotoCropper') && html.includes('profile-crop-stage') &&
    html.includes('data-crop-use') && html.includes('Choose another') &&
    html.includes("addEventListener('pointermove'") && html.includes('lastPinch') &&
    html.includes('id="profile-crop-zoom-range"'),
    'profile photo cropper has drag pan, pinch/slider zoom, and saves downscaled into prefs');
  {
    const start=html.indexOf('function profileCropState');
    const end=html.indexOf('function openProfilePhotoCropper',start);
    const cropState=new Function(html.slice(start,end)+';return profileCropState;')();
    assert.deepEqual(cropState(1200,800,1),{zoom:1,side:800,centerX:600,centerY:400,x:200,y:0},
      'cropper starts centered on the largest square');
    assert.deepEqual(cropState(1200,800,2,0,9999),{zoom:2,side:400,centerX:200,centerY:600,x:0,y:400},
      'cropper zoom halves the crop and pan clamps inside the photo');
    assert.equal(cropState(800,1200,99).zoom,4,'cropper zoom caps at 400%');
    assert.equal(cropState(800,1200,0).side,800,'cropper zoom floors at 100%');
  }
  let pPhoto=basePrefs();pPhoto.profilePhoto='data:image/jpeg;base64,AAAA';
  let hPhoto=runScore(pPhoto,[marvel2]);hPhoto.renderProfileCard(hPhoto.computeStats(),[]);
  assert(hPhoto.els.profilecard.innerHTML.includes('<img src="data:image/jpeg;base64,AAAA"') &&
    hPhoto.els.profilecard.innerHTML.includes('aria-haspopup="dialog"') &&
    hPhoto.els.profilecard.innerHTML.includes('aria-label="Edit profile photo"') &&
    !hPhoto.els.profilecard.innerHTML.includes('data-profile-photo-remove') &&
    !hPhoto.els.profilecard.innerHTML.includes('data-profile-photo-crop') &&
    !hPhoto.els.profilecard.innerHTML.includes('data-profile-photo-change') &&
    !hPhoto.els.profilecard.innerHTML.includes('Crop / zoom photo') &&
    !hPhoto.els.profilecard.innerHTML.includes('Change photo') &&
    !hPhoto.els.profilecard.innerHTML.includes('Remove photo'),
    'photo edit options stay hidden until the photo itself is clicked');
  assert(card.includes('data-edit-profile aria-controls="profile-recovery"') &&
    card.includes('> Edit profile</button>') &&
    html.includes('id="profile-recovery" aria-label="Your profile"') &&
    html.includes('function openProfileRecovery()') &&
    html.includes("el.querySelector('[data-edit-profile]')"),
    'Edit profile button in Profile summary targets Profile & Recovery');
  {
    const start=html.indexOf('function openProfileRecovery()');
    const end=html.indexOf('function renderProfileCard(',start);
    assert(start>0 && end>start,'openProfileRecovery block found');
    const makeNav=(inPanel,panelHidden)=>{
      const calls=[];
      const head={focus:opts=>calls.push(['focus',opts])};
      const det={open:false,querySelector:sel=>sel==='summary'?head:null,
        scrollIntoView:opts=>calls.push(['scroll',opts])};
      const panel={hidden:panelHidden,contains:el=>inPanel&&el===det};
      const els={'profile-recovery':det,'settings-panel':panel,
        'settings-open':{click(){panel.hidden=false;calls.push(['open-settings'])}},
        'settings-close':{click(){panel.hidden=true;calls.push(['close-settings'])}}};
      const document2={getElementById:id=>els[id]||null,querySelector:()=>null};
      const fn=new Function('document',html.slice(start,end)+';return openProfileRecovery;')(document2);
      return {fn,det,panel,calls};
    };
    let nav=makeNav(true,true);nav.fn();
    assert.equal(nav.panel.hidden,false,'Edit profile opens Settings when Profile & Recovery lives there');
    assert.equal(nav.det.open,true,'Edit profile expands Profile & Recovery');
    assert(nav.calls.some(c=>c[0]==='scroll'&&c[1].block==='start'),'Edit profile scrolls Profile & Recovery into view');
    nav=makeNav(false,false);nav.fn();
    assert.equal(nav.panel.hidden,true,'Edit profile closes Settings when Profile & Recovery is on the main page');
    assert.equal(nav.det.open,true,'Edit profile expands main-page Profile & Recovery');
  }
  assert(card.indexOf('Overall Progression') < card.indexOf('>Marvel<') || card.includes('<strong>Overall Progression</strong>'),
    'Overall Progression item on Current Profile');
  assert(card.startsWith('<details class="dim" aria-label="Current Profile" open>'),
    'Current Profile starts expanded on startup');
  assert(card.includes('data-profile-subtile="davy" aria-label="Davy companion">'),
    'Davy companion tile is visible but collapsed on startup');
  assert(card.includes('data-profile-subtile="summary" aria-label="Profile summary">') &&
    card.includes('data-profile-subtile="scores" aria-label="Progression scores">'),
    'Profile summary and Progression scores also start collapsed inside the expanded profile');
  assert(html.includes('renderProfileCard._profileStartupOpen') &&
    html.includes('renderProfileCard._subtileStartupClosed') &&
    html.includes("addEventListener('pageshow'") &&
    html.includes('render();\nif(window.placeTiles)placeTiles();'),
    'startup-expanded profile is an explicit guard held through async renders and bfcache restore, not DOM wasOpen alone');
  assert(card.includes('profile-subtile profile-identity') && card.includes('profile-scores-tile') &&
    !card.includes('Category subscores') && !card.includes('Totals &amp; badges'),
    'Category subscores and Totals & badges are opt-in, absent by default');
  assert(html.includes('id="settings-profile-tiles"') && html.includes('Profile Tiles') &&
    ['summary','davy','scores'].every(id=>html.includes('data-profile-subtile-visible="'+id+'" checked')) &&
    html.includes('data-profile-subtile-visible="categories"> Category subscores') &&
    html.includes('data-profile-subtile-visible="totals"> Totals &amp; badges') &&
    html.includes('Category subscores and Totals &amp; badges are off by default; check them here to add them') &&
    html.includes('prefs.profileSubtileVisible') && html.includes('function syncProfileTileOptions') &&
    html.split('profileSubtileVisible:{categories:false,totals:false}').length-1===2 &&
    html.includes("if(typeof renderProfileCard==='function'&&renderProfileCard._profileStartupOpen)inner.open=true"),
    'Settings Profile Tiles options add Category/Totals (off by default); placeTiles keeps profile expanded');
  {
    let pTiles=basePrefs();pTiles.profileSubtileVisible={categories:true,totals:true};
    pTiles.profileSubtiles={davy:true};
    let hTiles=runScore(pTiles,[marvel2]);hTiles.renderProfileCard(hTiles.computeStats(),[]);
    const cardTiles=hTiles.els.profilecard.innerHTML;
    assert(cardTiles.includes('Category subscores') && cardTiles.includes('Totals &amp; badges') &&
      cardTiles.includes('Movies 100%') &&
      (cardTiles.match(/data-profile-subtile=/g)||[]).length===5,
      'checking Category/Totals in Settings adds both subtiles back');
    assert(cardTiles.includes('data-profile-subtile="davy" aria-label="Davy companion">'),
      'Davy stays collapsed on startup even if prefs saved him open');
    let pHide=basePrefs();pHide.profileSubtileVisible={summary:false,davy:false,scores:false,categories:true,totals:true};
    let hHide=runScore(pHide,[marvel2]);hHide.renderProfileCard(hHide.computeStats(),[]);
    const cardHide=hHide.els.profilecard.innerHTML;
    assert(!cardHide.includes('data-profile-subtile="summary"') &&
      !cardHide.includes('data-profile-subtile="davy"') &&
      !cardHide.includes('data-profile-subtile="scores"') &&
      cardHide.includes('data-profile-subtile="categories"'),
      'Profile Tiles options can hide summary, Davy, and scores too');
  }
  assert(!card.includes('data-profile-scroll') && !html.includes('profile-scroll-btn') &&
    (card.match(/data-profile-auto-dir=/g)||[]).length===2 &&
    (card.match(/data-profile-jump=/g)||[]).length===2 &&
    card.includes('data-profile-jump="home"') && card.includes('data-profile-jump="end"') &&
    card.includes('>first_page</span>') && card.includes('>last_page</span>') &&
    !card.includes('chevron_left</span> Left') && !card.includes('Right <span') &&
    card.includes('Turn on Auto-scroll') &&
    html.includes('function wireProfileScoreScroll') &&
    html.includes("querySelectorAll('[data-profile-jump]')") &&
    html.includes('.cardstats.profile-scores.auto-scrolling{scroll-snap-type:none}') &&
    html.includes("matchMedia('(hover: hover)')"),
    'icon-only arrows plus Home/End jumps; auto-scroll disables scroll-snap and gates hover-pause');
  assert((card.match(/data-profile-subtile=/g)||[]).length===3 &&
    (card.match(/class="secchev"/g)||[]).length>=4 &&
    card.includes('data-profile-subtile="summary"') && card.includes('data-profile-subtile="davy"') &&
    card.includes('data-profile-subtile="scores"') &&
    html.includes('prefs.profileSubtiles') && html.includes("addEventListener('toggle'") &&
    html.includes('renderProfileCard._davyStartupClosed'),
    'default Current Profile subtiles are collapsible with expansion arrows; Davy startup-collapsed guard present');
  // Davy companion: derived XP/stats — Mind books, Heart movies/TV,
  // Rhythm albums; nothing stored, tap reuses Davy reactions/sounds.
  const davy0=h.davyCompanion({},0,0);
  assert.deepEqual([davy0.level,davy0.title,davy0.xp,davy0.costumeId,davy0.costumeTheme],[0,'Baby Star Pup',0,'baby','Baby Davy Lullaby'],'new Davy starts Level 0 Baby Star Pup at 0 XP');
  assert(davy0.mood.includes('Sleepy') && davy0.quest.includes('Next quest:'),'sleepy Davy still offers a next quest');
  const davy1=h.davyCompanion({
    books:{done:10,runs:10,score:1000},'comic-books':{done:10,runs:10,score:1000},
    movies:{done:20,runs:20,score:2000},'tv-streaming':{done:10,runs:10,score:1000},
    albums:{done:5,runs:5,score:500}},5500,7);
  assert.deepEqual(davy1.stats.map(s=>[s.id,s.done,s.xp]),
    [['mind',20,200],['heart',30,300],['rhythm',5,50]],
    'Mind/Heart/Rhythm XP from books, movies+TV, albums');
  assert.equal(davy1.xp,557,'total XP is score/10 plus sub-item bonus');
  assert(davy1.level>0 && davy1.toNext>0 && davy1.quest.includes('grow Rhythm'),
    'level, XP-to-next, and weakest-stat quest');
  assert.equal(davy0.nextLevel,1,'next level preview is level+1');
  assert(davy0.nextLevelTitle==='Baby Star Pup' && davy0.nextTitleLevel===3 && davy0.nextTitle==='Page',
    'next title milestone previewed (Page at Level 3), title stays until then');
  // Costume ladder every 3 levels from Baby at Level 0, plus special Soda Alchemy unlocks.
  assert.deepEqual(Object.values(h.DAVY_VERSIONS).filter(v=>typeof v.unlockLevel==='number').map(v=>v.unlockLevel),
    Array.from({length:40},(_,i)=>i*3),'all 40 level costumes unlock every 3 levels, 0 to 117');
  assert.equal(h.DAVY_VERSIONS.fizzman.unlockMode,'fizz-clear','Finnegan Fizzman Davy unlocks by beating Soda Alchemy');
  assert.equal(h.DAVY_VERSIONS.cosmos.unlockMode,'fizz-shop','Dr. Cosmos Davy unlocks in Coin Shop after Soda Alchemy');
  assert.deepEqual([0,2,3,5,6,8,9,24].map(l=>h.davyStarterVersion(l)),
    ['baby','baby','page','page','squire','squire','knight','knight'],
    'starter Davy form by level: Baby 0-2, Page 3-5, Squire 6-8, Star Knight 9+');
  assert.deepEqual([davy0.starterId,davy0.nextPreviewId],['baby','baby'],
    'Level 0 wears and previews Baby Davy');
  const davy2=h.davyCompanion({},1000,0),davy5b=h.davyCompanion({},6250,0),davy8=h.davyCompanion({},16000,0);
  assert.deepEqual([davy2.level,davy2.starterId,davy2.unlockNextId,davy2.nextPreviewId,davy2.nextUnlockTheme],[2,'baby','page','page','Page Davy Trail Tune'],
    'Level 2 Baby previews Page Davy and his theme at Level 3');
  assert.deepEqual([davy5b.level,davy5b.title,davy5b.starterId,davy5b.unlockNextId,davy5b.nextPreviewId],[5,'Page','page','squire','squire'],
    'Level 5 Page previews Squire Davy at Level 6');
  assert.deepEqual([davy8.level,davy8.title,davy8.starterId,davy8.unlockNextId,davy8.nextPreviewId],[8,'Squire','squire','knight','knight'],
    'Level 8 Squire previews Star Knight Davy at Level 9');
  assert.equal(h.davyCostumeUnlocked('baby',0),true,'Baby unlocked at Level 0');
  assert.equal(h.davyCostumeUnlocked('page',2),false,'Page locked at Level 2');
  assert.equal(h.davyCostumeUnlocked('page',3),true,'Page unlocked at Level 3');
  assert.equal(h.davyCostumeUnlocked('squire',5),false,'Squire locked at Level 5');
  assert.equal(h.davyCostumeUnlocked('squire',6),true,'Squire unlocked at Level 6');
  assert.equal(h.davyCostumeUnlocked('knight',8),false,'Star Knight locked at Level 8');
  assert.equal(h.davyCostumeUnlocked('knight',9),true,'Star Knight unlocked at Level 9');
  assert.equal(h.davyCostumeUnlocked('fizzman',117,{}),false,'Fizzman locked until Soda Alchemy cleared');
  assert.equal(h.davyCostumeUnlocked('fizzman',0,{fizzAcademyCleared:true}),true,'Fizzman unlocked by clearing Soda Alchemy');
  assert.equal(h.davyCostumeUnlocked('cosmos',117,{fizzAcademyCleared:true}),false,'Cosmos locked until bought');
  assert.equal(h.davyCostumeUnlocked('cosmos',0,{shopOwnedCostumes:['cosmos']}),true,'Cosmos unlocked when owned');
  const davy4=h.davyCompanion({},4050,0);
  assert.deepEqual([davy4.level,davy4.xp,davy4.levelStartXp,davy4.levelXp,davy4.levelSpan,davy4.pct,davy4.toNext],
    [4,405,400,5,225,2.2,220],'Level 4 XP bar data: 5 of 225 XP in level, 405 total');
  // Jared-like XP lands sensibly after renumbering: 18,319 XP is
  // Level 27 (Bard just unlocked), Alchemist next at Level 30.
  const davyJared=h.davyCompanion({},183190,0);
  assert.deepEqual([davyJared.level,davyJared.title,davyJared.nextLevel,davyJared.nextLevelTitle,davyJared.nextUnlockId,davyJared.nextUnlockLevel,davyJared.nextUnlockTheme,davyJared.toNextCostumeXp],
    [27,'Legend of the Lists',28,'Legend of the Lists','alchemist',30,"Alchemist's Bubbling Waltz",25*30*30-18319],
    '18,319 XP is Level 27 Legend of the Lists, Alchemist next at 30');
  assert(html.includes('.davy-xp-fill{') && html.includes('linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%)') &&
    html.includes('class="davy-xp-track" role="progressbar"') && html.includes('XP total'),
    'Davy XP bar has its own visible RGB fill (not undefined --score-color)');
  assert(card.includes('aria-label="Current Davy"') && card.includes('Current Davy') &&
    card.indexOf('aria-label="Current Davy"') < card.indexOf('aria-label="Next level preview"') &&
    card.indexOf('aria-label="Next level preview"') < card.indexOf('data-davy-section="costumes"') &&
    card.includes('</section>') ,
    'Current Davy, next-level preview, and costumes are separate sections');
  const davy11=h.davyCompanion({},30250,0);
  assert.deepEqual([davy11.level,davy11.title,davy11.nextLevelTitle,davy11.megaUnlocksNext,davy11.megaUnlocked],
    [11,'Grand Star Knight','Mega Knight',true,false],
    'Level 11 previews Level 12 Mega Knight title and unlock');
  const davy12=h.davyCompanion({},36000,0);
  assert.deepEqual([davy12.level,davy12.title,davy12.megaUnlocksNext,davy12.megaUnlocked],
    [12,'Mega Knight',false,true],
    'Level 12 is Mega Knight and unlocks the costume');
  // Costume unlock ladder: Mega 12, Music 15, Pirate 18, King 21.
  // Level L needs 25*L^2 XP; score is XP*10.
  assert.deepEqual([davy11.unlockNextId,davy11.nextUnlockId,davy11.nextUnlockLevel],['mega','mega',12],
    'Level 11 next unlock is Mega Knight at 12');
  assert.deepEqual([davy12.nextUnlockId,davy12.nextUnlockLevel,davy12.nextUnlockLabel],
    ['music',15,'Cool Guy Music Davy'],'Level 12 previews Music unlock at 15');
  const davy15=h.davyCompanion({},56250,0);
  assert.deepEqual([davy15.level,davy15.nextUnlockId,davy15.nextUnlockLevel], [15,'pirate',18],
    'Level 15 previews Pirate unlock at 18');
  const davy18b=h.davyCompanion({},81000,0);
  assert.deepEqual([davy18b.level,davy18b.nextUnlockId,davy18b.nextUnlockLevel], [18,'king',21],
    'Level 18 previews King unlock at 21');
  const davy21=h.davyCompanion({},110250,0);
  assert.deepEqual([davy21.level,davy21.nextUnlockId,davy21.nextUnlockLevel,davy21.allCostumesUnlocked],
    [21,'explorer',24,false],'Level 21 previews Renaissance Inventor unlocking at 24');
  // Sheet costumes: 32, every 3 levels 24..117, logical story order,
  // Jared's exact names, sprite cells all used once, shared animations.
  {
    const sheet=Object.entries(h.DAVY_VERSIONS).filter(([,v])=>typeof v.sheet==='number')
      .sort((a,b)=>a[1].unlockLevel-b[1].unlockLevel);
    assert.equal(sheet.length,32,'32 sheet costumes');
    assert.deepEqual(sheet.map(([,v])=>v.unlockLevel),
      Array.from({length:32},(_,i)=>24+i*3),'new costume every 3 levels, 24 to 117');
    assert.deepEqual(sheet.map(([,v])=>v.sheet).sort((a,b)=>a-b),
      Array.from({length:32},(_,i)=>i),'every sheet cell used exactly once');
    assert.deepEqual(sheet.map(([,v])=>v.label.replace(/ Davy$/,'')),['Renaissance Inventor', 'Bard', 'Alchemist', 'Cowboy Sheriff', 'Druid', 'Gray Wizard', 'Elven Archer', 'Dwarven Blacksmith', 'Steampunk Engineer', 'Astronomer', 'Don Quixote', 'Court Jester', 'Green Wizard', 'Musketeer', 'Viking', 'Roman Centurion', 'Black Knight', 'Paladin', 'Blue Wizard', 'Pirate Captain', 'Sea Captain', 'Old Wise Man', 'Necromancer', 'Plague Doctor (Cute)', 'Red Wizard', 'Astronaut', 'Wise Middle Age King', 'Dragon Tamer', 'Sherlock Detective', 'Samurai', 'Egyptian Pharaoh', 'White Wizard'],
      'logical order humble to heroic to royal/cosmic, White Wizard last, exact names');
    assert(sheet.every(([,v])=>v.src==='assets/davy/davy-costumes-sheet.webp'&&v.theme&&v.theme!=='Star Knight Fanfare'),
      'sheet costumes each name their own theme');
    // Every costume has a unique named theme and a unique melody.
    const allCostumes=Object.entries(h.DAVY_VERSIONS);
    assert.equal(allCostumes.length,42,'42 total costumes (40 level + Fizzman + Dr. Cosmos)');
    assert.equal(new Set(allCostumes.map(([,v])=>v.theme)).size,allCostumes.length,'all 42 costume theme names are unique');
    const melodies=allCostumes.map(([id])=>JSON.stringify(h.davyThemeFor(id)));
    assert.equal(new Set(melodies).size,allCostumes.length,'all 42 costume theme melodies are unique');
    assert(allCostumes.every(([id])=>{const t=h.davyThemeFor(id);return t.notes.length>=6&&t.bass.length>=2&&t.beat>0&&t.wave}),
      'every costume theme has melody, bass, tempo, and timbre');
    assert.deepEqual(h.davySpritePos('astronaut'),{col:6,row:3,x:600/7,y:100},
      'astronaut sprite position is row 4 col 7');
    assert(h.davyArtHtml('astronaut','sk-img').includes('davy-sprite sk-img') &&
      h.davyArtHtml('astronaut').includes('background-position:'+(600/7)+'% 100%') &&
      h.davyArtHtml('baby').includes('<img'),
      'sheet art renders as sprite span sharing sk-img animations, starter art stays img');
    assert(html.includes('.anim-hop .sk-img,.anim-hop .davy-sprite') &&
      html.includes('background-size:800% 400%'),
      'same animation set applies to sprite costumes');
    assert.equal(h.davyCostumeUnlocked('explorer',23),false,'Renaissance Inventor locked at 23');
    assert.equal(h.davyCostumeUnlocked('explorer',24),true,'Renaissance Inventor unlocked at 24');
    assert.equal(h.davyCostumeUnlocked('whitewizard',116),false,'White Wizard locked at 116');
    assert.equal(h.davyCostumeUnlocked('whitewizard',117),true,'White Wizard unlocked at 117, final costume');
    assert.equal(h.davyCostumeUnlocked('astronaut',99),true,'Astronaut unlocked at 108');
    assert.equal(h.davyCostumeUnlocked('samurai',111),true,'Samurai top tier at 111');
    assert.equal(h.davyCostumeUnlocked('pharaoh',114),true,'Egyptian Pharaoh second to last at 114');
    const davy117=h.davyCompanion({},10*25*117*117,0);
    assert.deepEqual([davy117.level,davy117.allCostumesUnlocked,davy117.title],
      [117,true,'Legend Beyond the Stars'],'Level 117 reachable, all costumes unlocked');
    assert.equal(h.davyCompanion({},110250,0).toNextCostumeXp,25*24*24-11025,
      'XP to Renaissance Inventor from Level 21 XP');
    assert.deepEqual([24,39,54,69,84,99,114].map(l=>h.davyTitle(l)),
      ['Legend of the Lists','Star Legend','Cosmic Legend','Eternal Legend','Grand Legend','Living Legend','Legend Beyond the Stars'],
      'title tiers extend past Legend of the Lists');
    const btns=h.davyCostumeButtonsHtml(0);
    assert.equal((btns.match(/data-mascot-version=/g)||[]).length,42,
      'costume picker shows starter 8, 32 sheet costumes, plus Fizzman and Dr. Cosmos');
    assert(btns.includes('Unlocks Level 117') && btns.includes('White Wizard'),
      'picker names White Wizard with unlock level');
    assert(html.includes("headerImg.src=DAVY_VERSIONS.knight.src"),
      'header stays pinned to Level 9 Star Knight');
  }
  assert.equal(h.davyCostumeUnlocked('music',14),false,'Music locked at 14');
  assert.equal(h.davyCostumeUnlocked('music',15),true,'Music unlocked at 15');
  assert.equal(h.davyCostumeUnlocked('pirate',17),false,'Pirate locked at 17');
  assert.equal(h.davyCostumeUnlocked('pirate',18),true,'Pirate unlocked at 18');
  assert.equal(h.davyCostumeUnlocked('king',20),false,'King locked at 20');
  assert.equal(h.davyCostumeUnlocked('king',21),true,'King unlocked at 21');
  // Level-up celebration info: only a real increase celebrates, and a
  // multi-level jump still names the form/costume unlocked on the way.
  assert.equal(h.davyLevelUpInfo(5,{level:5,title:'Page'}),null,'same level does not celebrate');
  assert.equal(h.davyLevelUpInfo(6,{level:5,title:'Page'}),null,'dropping a level does not celebrate');
  assert.equal(h.davyLevelUpInfo(0,{level:1,title:'Baby Star Pup'}).message,
    'Congrats! You reached Level 1!','level-up from Level 0 celebrates');
  assert.deepEqual(
    (({message,unlockId,unlockText,titleChanged,themeName})=>({message,unlockId,unlockText,titleChanged,themeName}))(h.davyLevelUpInfo(2,{level:3,title:'Page'})),
    {message:'Congrats! You reached Level 3!',unlockId:'page',unlockText:'Page Davy unlocked!',titleChanged:true,themeName:'Page Davy Trail Tune'},
    'reaching Level 3 congratulates, unlocks Page Davy, new title and theme');
  assert.equal(h.davyLevelUpInfo(2,{level:4,title:'Page'}).unlockId,'page',
    'jumping Level 2 to 4 still unlocks Page Davy');
  assert.deepEqual(
    (({message,unlockId,unlockText,titleChanged,themeName})=>({message,unlockId,unlockText,titleChanged,themeName}))(h.davyLevelUpInfo(11,{level:12,title:'Mega Knight'})),
    {message:'Congrats! You reached Level 12!',unlockId:'mega',unlockText:'Mega Knight Davy costume unlocked!',titleChanged:true,themeName:'Mega Knight Anthem'},
    'reaching Level 12 congratulates and unlocks the Mega Knight costume and theme');
  assert.equal(h.davyLevelUpInfo(4,{level:5,title:'Page'}).unlockText,null,
    'plain level-up has no unlock line');
  assert(card.includes('<span class="ms" aria-hidden="true">star</span> Davy companion') &&
    !card.includes('>pets</span> Davy companion') && !html.includes('davy-star-icon'),
    'Davy companion icon is the standard Material Design 3 star, matching the other subtile icons');
  assert(card.includes('Davy companion') && card.includes('data-davy-companion') &&
    card.includes('Mind Level') && card.includes('Heart Level') && card.includes('Rhythm Level') &&
    !card.includes(' Lv ') &&
    card.includes('Intelligence / Mana') && card.includes('Stamina / Story') &&
    card.includes('Speed / Mood') && card.includes('Next quest:') &&
    card.includes('Next level preview: Level') && card.includes('data-davy-next-preview') &&
    ['baby','page','squire','knight','pirate','king','music','mega'].every(v=>card.includes('data-mascot-version="'+v+'"')) && card.includes('Level 1 · Baby Star Pup') && card.includes('Baby Davy · Theme: Baby Davy Lullaby') && card.includes('Next level preview: Level 2 · Baby Star Pup') && card.includes('Title stays Baby Star Pup') && card.includes('New title ahead: Page at Level 3') && card.includes('Next costume unlock: Page Davy at Level 3') && card.includes('theme Page Davy Trail Tune') && card.includes('Unlocks Level 3') && card.includes('Unlocks Level 6') && card.includes('Unlocks Level 9') && card.includes('Unlocks Level 12') && card.includes('Unlocks Level 15') && card.includes('Unlocks Level 18') && card.includes('Unlocks Level 21') && card.includes('data-davy-theme-play') &&
    html.includes("closest('[data-davy-companion],[data-davy-next-preview]')") && html.includes('playSelected(b)'),
    'Davy companion shows current/next title, costume and theme; tap plays costume theme');
  // Davy Drop: pool is next-in-order from started lists plus wildcards,
  // snoozed excluded, time filter and weakest-stat weighting apply.
  const dropLists=[
    {id:'sw',name:'Star Wars',dimensions:[{id:'tv',name:'TV',entries:[
      {id:'e1',title:'Ep 1',type:'tv',order:1},{id:'e2',title:'Ep 2',type:'tv',order:2},{id:'e3',title:'Ep 3',type:'tv',order:3}]}]},
    {id:'beatles',name:'Beatles',dimensions:[{id:'albums',name:'Albums',entries:[
      {id:'a1',title:'Album 1',type:'album',order:1},{id:'a2',title:'Album 2',type:'album',order:2}]}]},
    {id:'dune',name:'Dune',dimensions:[{id:'books',name:'Books',entries:[
      {id:'b1',title:'Dune',type:'book',order:1}]}]},
    {id:'off',name:'Off List',dimensions:[{id:'movies',name:'Movies',entries:[
      {id:'m1',title:'Film',type:'movie',order:1}]}]},
  ];
  const dropProg={'sw/tv/e1':1,'beatles/albums/a1':1};
  const pool=h.davyDropPool({universes:dropLists,progress:dropProg,enabled:['sw','beatles','dune'],
    weakestStat:'rhythm',timeFilter:'any',limit:12,random:()=>0});
  assert.deepEqual(pool.map(c=>c.title).sort(),['Album 2','Dune','Ep 2'],
    'pool is next unchecked per started list plus wildcard, disabled list excluded');
  assert(pool.find(c=>c.title==='Dune').wildcard && !pool.find(c=>c.title==='Ep 2').wildcard,
    'unstarted list is the wildcard');
  assert(pool.find(c=>c.title==='Album 2').weight>pool.find(c=>c.title==='Ep 2').weight,
    'weakest stat (Rhythm) weights albums higher');
  const poolShort=h.davyDropPool({universes:dropLists,progress:dropProg,enabled:['sw','beatles','dune'],
    timeFilter:'short',limit:12,random:()=>0});
  assert(!poolShort.some(c=>c.title==='Dune') && poolShort.length===2,'15 min filter drops books');
  const poolSnooze=h.davyDropPool({universes:dropLists,progress:dropProg,enabled:['sw','beatles','dune'],
    snoozed:{'sw/tv/e2':Date.now()+86400000},timeFilter:'any',limit:12,random:()=>0});
  assert(!poolSnooze.some(c=>c.title==='Ep 2'),'snoozed item excluded from pool');
  assert.deepEqual(h.davyDropFinalists({yes:[{title:'A'},{title:'B'},{title:'C'}],maybe:[]}).map(c=>c.title),
    ['B','C'],'finalists are top two Yes blocks');
  assert.deepEqual(h.davyDropFinalists({yes:[],maybe:[{title:'M'}]}).map(c=>c.title),['M'],
    'no Yes falls back to top Maybe');
  assert(html.includes('data-davy-drop-open') && html.includes("What\\'s next? Play Davy Drop") &&
    card.includes('id="davy-drop"') && html.includes('function davyDropChoose') &&
    html.includes('prefs.nextUp') && html.includes('prefs.nextSnoozed') &&
    html.includes('prefs.nextDownweighted') && html.includes('data-drop-choice="yes"'),
    'Davy Drop button, stacks, Next pin, snooze and downweight wiring');
  // Davy Battle: underwater sea-creature duels — Yes wins & builds Next
  // Choices, Maybe only = Tie, all No = Defeat; creatures also spectate.
  // Battle randomness: shuffled draw varies and avoids last battle's set.
  const battleCands=Array.from({length:16},(_,i)=>({key:'k'+i,title:'Item '+i}));
  let seed=1;const stubRand=()=>{seed=(seed*9301+49297)%233280;return seed/233280};
  const draw1=h.davyBattleDraw(battleCands,8,[],stubRand).map(c=>c.key);
  const draw2=h.davyBattleDraw(battleCands,8,draw1,stubRand).map(c=>c.key);
  assert.equal(draw1.length,8,'battle draw fills roster');
  assert(!draw2.some(k=>draw1.includes(k)),'consecutive battle draws avoid repeating the same choices');
  const draw3=h.davyBattleDraw(battleCands,8,draw2,stubRand).map(c=>c.key);
  assert(draw3.join()!==draw2.join(),'rematch draw differs from previous battle');
  assert(html.includes('davyBattlePool({universes:universes') &&
    html.includes('progression-davy-battle-recent-v1') && html.includes('DAVY_BATTLE_RECENT_MAX=100'),
    'battle draws uniform across all unchecked, recent-100 persists across reloads');
  const battle3d=readFileSync(new URL('../davy-battle-3d.html',import.meta.url),'utf8');
  assert(battle3d.includes('progression-davy-battle-recent-v1') &&
    battle3d.includes("readLS('progression-prefs-v1'") &&
    battle3d.includes('slice(-100)') && !battle3d.includes('upcoming.length < 6') &&
    battle3d.includes('battleRememberKeys(drawn.map'),
    '3D battle re-reads prefs/progress fresh, uniform all-unchecked, recent-100');
  // Simulation: 50 battles, 36 lists varied sizes, some started.
  const simSizes=[8,12,15,20,25,30,40,50,60,80,100,140,180,240,320,450];
  const simLists=Array.from({length:36},(_,ci)=>({id:'cat'+ci,name:'Cat '+ci,
    dimensions:[{id:'movies',name:'Movies',entries:Array.from(
      {length:simSizes[ci%simSizes.length]+ci},(_,ei)=>(
      {id:'e'+ei,title:'Cat '+ci+' Item '+ei,type:'movie',order:ei+1}))},
      {id:'tv',name:'TV',entries:Array.from({length:5+(ci%17)},(_,ei)=>(
      {id:'t'+ei,title:'Cat '+ci+' Show '+ei,type:'tv',order:ei+1}))}]}));
  const simProg={};
  for(let ci=0;ci<20;ci++)for(let ei=0;ei<3;ei++)simProg['cat'+ci+'/movies/e'+ei]=1;
  let simRecent=[],simPrev=null,simOverlap=0,simUnique=new Set(),simWindow=[],simRepeat5=0;
  for(let b=0;b<50;b++){
    const roster=h.davyBattlePool({universes:simLists,progress:simProg,
      enabled:simLists.map(u=>u.id),timeFilter:'any',limit:8,
      recent:simRecent,random:stubRand}).map(c=>c.key);
    assert.equal(roster.length,8,'sim battle fills roster');
    assert.equal(new Set(roster).size,8,'sim roster has no duplicates');
    if(simPrev)simOverlap+=roster.filter(k=>simPrev.includes(k)).length;
    const last5=simWindow.slice(-5).flat();
    simRepeat5+=roster.filter(k=>last5.includes(k)).length;
    roster.forEach(k=>simUnique.add(k));
    simRecent=simRecent.concat(roster).slice(-100);
    simWindow.push(roster);simPrev=roster;
  }
  console.log('battle sim: unique='+simUnique.size+'/400 avgOverlap='+
    (simOverlap/49).toFixed(2)+' repeatWithin5='+simRepeat5);
  assert(simOverlap/49<=0.5,'sim consecutive overlap averages <=0.5 (got '+(simOverlap/49).toFixed(2)+')');
  assert(simUnique.size>=370,'sim sees near-total variety over 50 battles (got '+simUnique.size+' unique)');
  assert(simRepeat5===0,'no item repeats within 5 battles (got '+simRepeat5+')');
  // Deep items beyond next-6 are reachable; checked/snoozed/disabled excluded.
  const deepPool=h.davyBattlePool({universes:simLists,progress:simProg,
    enabled:['cat35'],timeFilter:'any',limit:8,recent:[],random:stubRand});
  assert(deepPool.every(c=>c.catalogId==='cat35'),'battle pool respects enabled catalogs');
  const bChar0=h.davyBattleCharacter({weight:16},0);
  const bChar20=h.davyBattleCharacter({weight:22},20);
  assert.equal(bChar0.name,'Abyssal Reef Dart','cell 0 maps to Abyssal Reef Dart');
  assert.equal(bChar0.stars,2,'star rank reflects candidate weight');
  assert.deepEqual([bChar20.name,bChar20.stars,bChar20.row,bChar20.col],['Razor Neon Drift',3,2,0],
    'cell 20 wraps species offset to Razor Neon Drift at row 2 col 0');
  assert(h.davyBattleSpriteHtml(bChar0).includes('davy-battle-sprite') &&
    h.davyBattleSpectatorsHtml([bChar0,bChar20]).includes('davy-battle-spectators') &&
    h.davyBattleSeaSvg(true).includes('<svg'),
    'Davy Battle renders sea-creature sprites, spectators, and underwater sea background');
  assert.equal(h.davyBattleOutcome({yes:[{title:'A'}],maybe:[{title:'B'}],no:[{title:'C'}]}).result,'win',
    'selecting at least one Yes means Davy wins');
  assert.deepEqual(h.davyBattleOutcome({yes:[{title:'A'},{title:'D'}],maybe:[],no:[]}).choices.map(c=>c.title),
    ['A','D'],'Yes characters represent next choices');
  assert.equal(h.davyBattleOutcome({yes:[],maybe:[{title:'B'}],no:[{title:'C'}]}).result,'tie',
    'selecting Maybes with no Yeses results in a tie');
  assert.equal(h.davyBattleOutcome({yes:[],maybe:[],no:[{title:'C'},{title:'E'}]}).result,'defeat',
    'selecting all Nos defeats Davy');
  // Battle Team: winning recruits each distinct defeated species,
  // duplicates level up, tie/defeat recruit nobody.
  {
    const yesStacks={yes:[
      {title:'A',character:h.davyBattleCharacter(null,0)},
      {title:'B',character:h.davyBattleCharacter(null,1)},
      {title:'C',character:h.davyBattleCharacter(null,0)}],maybe:[],no:[]};
    const win1=h.davyBattleTeamAwards({},h.davyBattleOutcome(yesStacks),yesStacks,'2026-12-30T12:00:00.000Z');
    assert.equal(win1.awards.length,2,'win recruits each distinct defeated species once');
    assert(win1.awards.every(a=>a.isNew&&a.count===1),'first wins are new Level 1 teammates');
    assert.equal(h.battleTeamCollectedCount(win1.team),2,'collection count after first win');
    assert.equal(win1.team[win1.awards[0].species].firstWonAt,'2026-12-30T12:00:00.000Z','first won date stored');
    const win2=h.davyBattleTeamAwards(win1.team,{result:'win'},yesStacks,'2027-01-02T12:00:00.000Z');
    assert(win2.awards.every(a=>!a.isNew&&a.count===2),'duplicate win levels teammate up to Level 2 / x2');
    assert.equal(h.battleTeamCollectedCount(win2.team),2,'duplicate does not add a second card');
    assert.equal(win2.team[win1.awards[0].species].firstWonAt,'2026-12-30T12:00:00.000Z','first won date kept on level up');
    const loss=h.davyBattleTeamAwards(win2.team,{result:'defeat'},{yes:[],maybe:[],no:yesStacks.yes});
    assert.equal(loss.awards.length,0,'defeat recruits nobody');
    assert.deepEqual(loss.team,win2.team,'defeat leaves collection unchanged');
    const tie=h.davyBattleTeamAwards(win2.team,{result:'tie'},{yes:[],maybe:yesStacks.yes,no:[]});
    assert.equal(tie.awards.length,0,'tie recruits nobody');
    const merged=h.mergeBattleTeam(
      {clownfish:{count:3,firstWonAt:'2026-12-30T00:00:00.000Z',lastWonAt:'2027-01-01T00:00:00.000Z',cell:0}},
      {clownfish:{count:1,firstWonAt:'2026-12-29T00:00:00.000Z',lastWonAt:'2027-01-03T00:00:00.000Z',cell:20},
       crab:{count:1,firstWonAt:'2027-01-03T00:00:00.000Z',lastWonAt:'2027-01-03T00:00:00.000Z',cell:4}});
    assert.equal(merged.clownfish.count,3,'sync merge keeps max count');
    assert.equal(merged.clownfish.firstWonAt,'2026-12-29T00:00:00.000Z','sync merge keeps earliest first win');
    assert.equal(h.battleTeamCollectedCount(merged),2,'sync merge unions species');
    const teamHtml=h.battleTeamHtml(win2.team);
    assert(teamHtml.includes('Battle Team 2/36') && teamHtml.includes('Level 2') &&
      teamHtml.includes('won x2') && teamHtml.includes('First won') &&
      teamHtml.includes('davy-team-card collected') && teamHtml.includes('davy-team-card locked') &&
      teamHtml.includes('davy-battle-sprite exotic') &&
      teamHtml.includes('???') && teamHtml.includes('Not recruited yet'),
      'collection renders collected cards, locked silhouettes, exotic sprites, and 2/36 progress');
    const emptyHtml=h.battleTeamHtml({});
    assert(emptyHtml.includes('Battle Team 0/36') && emptyHtml.includes('No teammates yet') &&
      emptyHtml.includes('Win a Davy Battle'),
      'empty collection explains how to recruit');
    const exChar=h.davyBattleCharacter({weight:20},105);
    assert(exChar.species==='mantisshrimp' && exChar.sheet==='exotic' &&
      h.davyBattleSpriteHtml(exChar).includes('davy-battle-sprite exotic'),
      'exotic sea creatures (cells 100..115) resolve and render with exotic sheet');
    // 4-stage alien reef evolutions (Lv.1 original -> Lv.2 alien reef -> Lv.3 evolved -> Lv.4 apex)
    const lv1Char=h.davyBattleCharacter({weight:12},0,null,{evo:1});
    const lv2Char=h.davyBattleCharacter({weight:12},0,null,{evo:2});
    const lv3Char=h.davyBattleCharacter({weight:12},0,null,{evo:3});
    const lv4Char=h.davyBattleCharacter({weight:12},0,null,{evo:4});
    assert.deepEqual(
      [lv1Char.evoName,lv2Char.evoName,lv3Char.evoName,lv4Char.evoName],
      ['Coral Fish','Reef Dart','Plasma Dart','Solaris Fin'],
      'reef species resolve distinct names for all 4 evolution stages');
    assert(lv1Char.sheet==='lv1' && lv2Char.sheet==='classic' && lv3Char.sheet==='lv3' && lv4Char.sheet==='lv4' &&
      h.davyBattleSpriteHtml(lv1Char).includes('davy-battle-sprite lv1') &&
      h.davyBattleSpriteHtml(lv3Char).includes('davy-battle-sprite lv3') &&
      h.davyBattleSpriteHtml(lv4Char).includes('davy-battle-sprite lv4'),
      'evolution stages map to lv1/classic/lv3/lv4 sprite sheets');
    assert(win2.awards[0].evolved && win2.awards[0].prevName==='Coral Fish' && win2.awards[0].name==='Reef Dart' &&
      h.battleTeamAwardHtml(win2.awards).includes('Evolved from Coral Fish!'),
      'leveling up from Lv.1 to Lv.2 triggers evolution announcement');
    const lv4Html=h.battleTeamHtml({clownfish:{count:4,firstWonAt:'2026-12-30T00:00:00.000Z',lastWonAt:'2026-12-31T00:00:00.000Z',cell:0}});
    assert(lv4Html.includes('Solaris Fin') && lv4Html.includes('Lv.4 MAX') && lv4Html.includes('davy-battle-sprite lv4') &&
      lv4Html.includes('davy-team-evo-chain'),
      'Battle Team renders Lv.4 MAX apex evolution sprite, name, and evolution chain');
    assert(h.battleTeamAwardHtml(win1.awards).includes('New teammates won!'),'victory banner lists new teammates');
    assert(h.battleTeamAwardHtml(win2.awards).includes('Teammates leveled up!'),'duplicate victory banner says leveled up');
    assert(html.includes('data-battle-team-open') && html.includes('Battle Team ('),
      'Davy companion Battle Team button markup exists (gated by item count)');
    assert(html.includes('progression-davy-battle-team-pending-v1') &&
      html.includes('function absorbPendingBattleTeam()') &&
      html.includes('prefs.battleTeam=mergeBattleTeam(_localTeam,d.prefs.battleTeam)'),
      'main app absorbs 3D pending awards and sync-merges collection');
    assert(battle3d.includes('progression-davy-battle-team-pending-v1') &&
      battle3d.includes('function awardBattleTeam(stacks, outcome)') &&
      battle3d.includes("outcome.result !== 'win'") &&
      battle3d.includes('species: sp.id') &&
      battle3d.includes('New teammate won!') &&
      battle3d.includes('index.html#battle-team'),
      '3D win writes same pending key, banner shows, links to collection');
  }
  // Davy companion sections (Costumes / Stats & Quests / Games) are
  // collapsible, default collapsed, toggle state persists in prefs.
  {
    for (const id of ['costumes','stats','games']) {
      assert(card.includes('data-davy-section="'+id+'"'), 'Davy section present: '+id);
      assert(!card.includes('data-davy-section="'+id+'" aria-label') || !new RegExp('data-davy-section="'+id+'"[^>]* open>').test(card),
        'Davy section default collapsed: '+id);
    }
    assert(card.includes('>Costumes</span>') && card.includes('Davy Stats &amp; Quests') &&
      card.includes('>Davy Games</span>') && !card.includes('Battle Team 0/20') &&
      (card.match(/davy-section-head" aria-expanded="false"/g)||[]).length===3 &&
      (card.match(/class="secchev"/g)||[]).length>=3,
      'collapsed Davy section headers show titles, meta, chevrons, aria-expanded false');
    assert.equal(h.davySectionIsOpen({},'costumes'),false,'no stored pref means collapsed');
    assert.equal(h.davySectionIsOpen({davySections:{costumes:true}},'costumes'),true,'stored open pref opens');
    assert.equal(h.davySectionIsOpen({davySections:{costumes:false}},'costumes'),false,'stored closed pref stays collapsed');
    const pOpen=basePrefs(); pOpen.davySections={costumes:true,games:true};
    const hOpen=runScore(pOpen,[marvel2,beatles2]);
    hOpen.renderProfileCard(hOpen.computeStats(),[]);
    const cardOpen=hOpen.els.profilecard.innerHTML;
    assert(/data-davy-section="costumes"[^>]* open>/.test(cardOpen) &&
      /data-davy-section="games"[^>]* open>/.test(cardOpen) &&
      !/data-davy-section="stats"[^>]* open>/.test(cardOpen) &&
      (cardOpen.match(/davy-section-head" aria-expanded="true"/g)||[]).length===2,
      'explicitly opened Davy sections render open, others stay collapsed');
    assert(html.includes("prefs.davySections[d.getAttribute('data-davy-section')]=!!d.open") &&
      html.includes("details.davy-section>summary.davy-section-head{display:flex;align-items:center;gap:8px;min-height:44px") &&
      html.includes('davySections:{}'),
      'Davy section toggles persist to prefs with 44px headers');
  }
  assert(html.includes('data-davy-battle-open') && html.includes('Play Davy Battle') &&
    card.includes('id="davy-battle"') && html.includes('assets/battle/battle-creatures-lv2.webp') &&
    html.includes('function davyBattleChoose') &&
    html.includes('function startDavyBattleMusic') && html.includes('function stopDavyBattleMusic') &&
    html.includes('function playDavyBattleEndJingle') && html.includes('function playDavyBattleSfx') &&
    html.includes('data-battle-music-toggle') &&
    html.includes('data-battle-choice="yes"') && html.includes('data-battle-choice="maybe"') &&
    html.includes('data-battle-choice="no"') && html.includes('#davy-battle{position:fixed;inset:8px;z-index:81'),
    'Davy Battle button, sea-creature sprite sheet, battle music/SFX, overlay, and controls wired');
  // Game gating: a game shows only with enough playable items for a
  // full round (Battle/3D 8, Davy Drop 12, Glyph Drop 2 18). Below
  // threshold the button is absent entirely, no locked teaser.
  {
    const mkList=(n,extra={})=>({id:'big',name:'Big',domains:['saga-progress'],
      dimensions:[{id:'movies',name:'Movies',entries:Array.from({length:n},
        (_,i)=>({id:'e'+i,title:'Item '+i,type:'movie',order:i+1}))},
        ...(extra.dimensions||[])]});
    const gamesCard=(n,prefsExtra={})=>{
      const p={...basePrefs(),enabledCatalogs:['big'],...prefsExtra};
      const hh=runScore(p,[mkList(n)]);
      hh.renderProfileCard(hh.computeStats(),[]);
      return hh.els.profilecard.innerHTML;
    };
    // Boundaries 7/8, 11/12, 17/18.
    let gc=gamesCard(7);
    assert(!gc.includes('data-davy-battle-open') && !gc.includes('davy-battle-3d.html') &&
      !gc.includes('data-davy-drop-open') && !gc.includes('data-glyph-drop2-open') &&
      !gc.includes('data-battle-team-open') &&
      gc.includes('Please add more list items to play games'),
      '7 playable items: all games hidden, plain unlock line, no teaser');
    gc=gamesCard(8);
    assert(gc.includes('data-davy-battle-open') && gc.includes('davy-battle-3d.html') &&
      gc.includes('data-battle-team-open') && gc.includes('Battle Team (0/36)') &&
      !gc.includes('data-davy-drop-open') && !gc.includes('data-glyph-drop2-open') &&
      !gc.includes('Please add more list items to play games'),
      '8 playable items: Battle, Battle 3D, Battle Team show; Drop/Glyph hidden');
    gc=gamesCard(11);
    assert(!gc.includes('data-davy-drop-open'),'11 playable items: Davy Drop still hidden');
    gc=gamesCard(12);
    assert(gc.includes('data-davy-drop-open') && !gc.includes('data-glyph-drop2-open'),
      '12 playable items: Davy Drop shows, Glyph Drop 2 hidden');
    gc=gamesCard(17);
    assert(!gc.includes('data-glyph-drop2-open'),'17 playable items: Glyph Drop 2 still hidden');
    gc=gamesCard(18);
    assert(gc.includes('data-glyph-drop2-open') && gc.includes('data-davy-drop-open') &&
      gc.includes('data-davy-battle-open'),'18 playable items: every game shows');
    // Battle Team stays visible with a collected teammate even at 0 items.
    gc=gamesCard(0,{battleTeam:{clownfish:{count:1,firstWonAt:'2026-12-30T00:00:00.000Z',lastWonAt:'2026-12-30T00:00:00.000Z',cell:0}}});
    assert(gc.includes('data-battle-team-open') && gc.includes('Battle Team (1/36)') &&
      gc.includes('Please add more list items to play games'),
      'collected teammate keeps Battle Team visible below battle threshold');
    // Count excludes checked, snoozed, hidden-dimension, disabled-list items.
    const nowG=1700000000000;
    const gateLists=[
      {id:'a',name:'A',dimensions:[
        {id:'movies',name:'Movies',entries:[{id:'e1',title:'1'},{id:'e2',title:'2'},{id:'e3',title:'3'},{id:'e4',title:'4'}]},
        {id:'tv',name:'TV',entries:[{id:'t1',title:'T1'},{id:'t2',title:'T2'}]}]},
      {id:'off',name:'Off',dimensions:[{id:'movies',name:'Movies',entries:[{id:'m1',title:'M'}]}]},
    ];
    assert.equal(h.davyPlayableItemCount({universes:gateLists,enabled:['a'],
      progress:{'a/movies/e1':1},hiddenDimensions:{'a/tv':true},
      snoozed:{'a/movies/e2':nowG+86400000,'a/movies/e3':nowG-1000},now:nowG}),2,
      'playable count excludes checked, snoozed, hidden sublist, disabled list; expired snooze counts');
    assert.deepEqual(
      [7,8,11,12,17,18].map(n=>{const u=h.davyGamesUnlocked(n,0);
        return [u.battle,u.drop,u.glyph]}),
      [[false,false,false],[true,false,false],[true,false,false],
       [true,true,false],[true,true,false],[true,true,true]],
      'thresholds are full round sizes: battle 8, drop 12, glyph 18');
    assert(html.includes('if(typeof davyDropState!==\'undefined\'&&davyDropState)gamesUnlocked.drop=true') &&
      html.includes('if(typeof glyphDrop2State!==\'undefined\'&&glyphDrop2State)gamesUnlocked.glyph=true') &&
      html.includes('if(typeof davyBattleState!==\'undefined\'&&davyBattleState)gamesUnlocked.battle=true'),
      'open game stays shown mid-round, hides after close on next render');
  }
  // Davy Drop is block matching, not falling: near-fullscreen overlay,
  // header names the current item, blocks carry only color + shape.
  const ddStyles=Array.from({length:12},(_,i)=>h.davyDropBlockStyle(i));
  assert.equal(new Set(ddStyles.map(s=>s.color+'/'+s.shape)).size,12,
    'every block color+shape pair is unique in a 12-block round');
  assert(new Set(ddStyles.map(s=>s.color)).size>=6 && new Set(ddStyles.map(s=>s.shape)).size>=4,
    'matching uses more than RGB: 6 colors and 4 shapes, each repeating');
  assert(html.includes('#davy-drop{position:fixed;inset:8px;z-index:80') &&
    html.includes('body.davy-drop-open{overflow:hidden}') &&
    html.includes('davy-drop-head-title') && html.includes('Match this block') &&
    html.includes('data-drop-block') && html.includes('function davyDropMatch') &&
    html.includes("st.matched?'':' disabled'") &&
    !html.includes('Falling block') && !html.includes('davy-drop-lanes') &&
    !html.includes('translateY(104px)'),
    'Davy Drop opens near-fullscreen with a current-item header and matching board, no falling block');
  assert(html.includes('.davy-drop{display:flex;flex-direction:column;flex:1 0 auto;gap:10px}') &&
    html.includes('.davy-drop-board{flex:1 0 auto;') &&
    html.includes('grid-auto-rows:minmax(72px,1fr)'),
    'Davy Drop board never shrinks below its rows, so blocks cannot overlap the sort buttons');
  // Matching tone: header chip and grid twin share one flat dd-c
  // tone (no gradient reading differently at chip vs board size),
  // and the matched/disabled state must not fade the board while
  // the header stays saturated. Only sorted blocks fade.
  {
    const tones=[
      ['light red','.dd-c0{background:var(--game-r-soft);color:#2b0605}'],
      ['red','.dd-c1{background:var(--game-r);color:#ffffff}'],
      ['light green','.dd-c2{background:var(--game-g-soft);color:#04150a}'],
      ['green','.dd-c3{background:var(--game-g);color:#ffffff}'],
      ['light blue','.dd-c4{background:var(--game-b-soft);color:#04182e}'],
      ['blue','.dd-c5{background:var(--game-b);color:#ffffff}'],
      ['pale blue','.dd-c6{background:var(--game-b-pale);color:#04182e}'],
    ];
    assert(html.includes("var DAVY_BLOCK_COLORS=['"+tones.map(t=>t[0]).join("','")+"']"),
      'Davy Drop tone names match palette order');
    for(const [name,rule] of tones){
      assert(html.includes(rule),`Davy Drop ${name} is one flat tone with fixed glyph color`);
    }
    assert(!/\.dd-c\d\{background:linear-gradient/.test(html),
      'Davy Drop tones are flat, not gradients that shift with block size');
    assert(html.includes("return '<span class=\"davy-drop-chipblock dd-c'+c._ddColor") &&
      html.includes("var cls='davy-block dd-c'+b._ddColor"),
      'header chip and grid twin use the same dd-c tone class');
    const globalDisabled=html.indexOf('button:disabled,.btn:disabled{opacity:.38');
    const blockDisabled=html.indexOf('.davy-block:disabled{opacity:1;filter:none');
    const sortedFade=html.indexOf('.davy-block.sorted,.davy-block.sorted:disabled{opacity:.38');
    assert(globalDisabled!==-1 && blockDisabled>globalDisabled && sortedFade>blockDisabled,
      'matched board blocks stay full tone; only sorted blocks fade');
    assert(html.includes('.davy-block.matched{outline:4px solid var(--text);outline-offset:2px;animation:davy-pop .3s ease;z-index:1}'),
      'matched outline does not recolor the twin');
    assert(!html.includes(":root[data-theme='dark'] .dd-c") &&
      (html.match(/--game-g-soft:#7ee2a0/g)||[]).length===1,
      'Davy Drop tones are identical in light and dark themes');
    // Glyph color: the dd-c tone class is the ONLY color source.
    // A color:#fff on chipblock/mini (later in the stylesheet,
    // same specificity) overrode the dark glyph on light tones,
    // so the header chip star was white while its grid twin was
    // dark. No block surface rule may set its own color.
    for(const sel of ['.davy-block{','.davy-drop-chipblock{','.davy-drop-mini{']){
      const start=html.indexOf(sel);
      const rule=start===-1?'':html.slice(start,html.indexOf('}',start));
      assert(start!==-1 && !/(^|;)color:/.test(rule),
        `Davy Drop ${sel} sets no glyph color; dd-c tone class alone decides it`);
    }
    assert(html.includes("return '<span class=\"davy-drop-mini dd-c'+c._ddColor") &&
      html.includes("'<span class=\"davy-block dd-c'+c._ddColor+'\" aria-hidden=\"true\">'+DAVY_BLOCK_SHAPES[c._ddShape].glyph+'</span>'") &&
      html.includes("return '<span class=\"davy-drop-chipblock dd-c'+i+'\" aria-hidden=\"true\">'"),
      'stack minis, finalists and deco chips use the same dd-c tone+glyph class as header and board');
  }
  // Glyph Drop 2: falling glyphs into six decision columns.
  {
    assert(html.includes('data-glyph-drop2-open') && html.includes('Glyph Drop 2') &&
      card.includes('id="glyph-drop2"') && html.includes('function glyphDrop2Start') &&
      html.includes('data-gd2-well') && html.includes('data-gd2-left') &&
      html.includes('data-gd2-drop') && html.includes('data-gd2-pause') &&
      html.includes("ev.key==='ArrowLeft'") && html.includes("ev.key===' '") &&
      html.includes('visibilitychange') && html.includes('env(safe-area-inset-top)'),
      'Glyph Drop 2 button, overlay, touch/keyboard controls, pause on hidden tab');
    // Pool: uniform unchecked, no repeats in the 18-block round.
    const gd2Pool=h.glyphDrop2Pool({universes:simLists,progress:simProg,
      enabled:simLists.map(u=>u.id),recent:[],random:stubRand});
    assert.equal(gd2Pool.length,18,'Glyph Drop 2 round is 18 blocks');
    assert.equal(new Set(gd2Pool.map(c=>c.key)).size,18,'Glyph Drop 2 pool has no repeats');
    // Start regression: Start must reset all six columns (the old
    // 3-column reset made the 6-column render throw, dead Start).
    const gd2StartSrc=html.slice(html.indexOf('function glyphDrop2Start()'),
      html.indexOf('function glyphDrop2ArmTimer()'));
    assert(gd2StartSrc.includes('st.stacks=glyphDrop2EmptyCols();') &&
      gd2StartSrc.includes('st.sorted=glyphDrop2EmptyCols();') &&
      !gd2StartSrc.includes('notnow:[]') &&
      html.includes("if(t.closest('[data-gd2-start]')){glyphDrop2Start();return}") &&
      html.includes('st.phase=st.pool.length>=GLYPH_DROP2_ROUND?') &&
      html.includes('Please add more list items to play games'),
      'Start dropping resets six columns and starts; pool under 18 shows plain message');
    // Move clamps at the well walls.
    assert.equal(h.glyphDrop2MoveCol(1,-1),0,'move left');
    assert.equal(h.glyphDrop2MoveCol(0,-1),0,'move left clamps at Yes column');
    assert.equal(h.glyphDrop2MoveCol(5,1),5,'move right clamps at Not now column');
    assert.equal(h.glyphDrop2MoveCol(2,1),3,'move right across six columns');
    assert(html.includes("ev.key>='1'&&ev.key<='6'") && html.includes('Near future') &&
      html.includes('Snooze a week') && html.includes('Distant future') &&
      html.includes('repeat(6,minmax(0,1fr))'),'six columns, keys 1-6, phone-fit labels');
    // Speed rises by level; reduced motion is slower.
    assert(h.glyphDrop2FallMs(0,false)>h.glyphDrop2FallMs(6,false) &&
      h.glyphDrop2FallMs(6,false)>h.glyphDrop2FallMs(12,false),'fall speed increases each level');
    assert(h.glyphDrop2FallMs(12,true)>h.glyphDrop2FallMs(0,false),'reduced motion falls slower');
    // Speed choice: Slow/Medium/Fast scale the base, level still speeds up.
    assert(h.glyphDrop2FallMs(0,false,'slow')>h.glyphDrop2FallMs(0,false,'medium') &&
      h.glyphDrop2FallMs(0,false,'medium')>h.glyphDrop2FallMs(0,false,'fast'),
      'Slow falls slower than Medium slower than Fast');
    assert(h.glyphDrop2FallMs(0,false,'fast')>h.glyphDrop2FallMs(12,false,'fast') &&
      h.glyphDrop2FallMs(0,false,'slow')>h.glyphDrop2FallMs(12,false,'slow'),
      'level speed-up scales from the chosen base speed');
    assert.equal(h.glyphDrop2FallMs(0,false),h.glyphDrop2FallMs(0,false,'medium'),
      'Medium is the default speed');
    assert.equal(h.glyphDrop2FallMs(0,true),h.glyphDrop2FallMs(0,false,'slow'),
      'reduced motion defaults to Slow');
    assert(html.includes('data-gd2-speed') && html.includes('glyphDrop2SpeedHtml(st)') &&
      html.includes('prefs.glyphDrop2Speed=k') && html.includes("['slow','medium','fast']"),
      'speed selector on start and pause screens, persisted as a pref');
    // Taller well: most of the viewport, more fall rows.
    assert(/\.gd2-well\{[^}]*height:62dvh/.test(html) &&
      /\.gd2-well\{[^}]*min-height:55dvh/.test(html) &&
      html.includes('height:58dvh') && html.includes('GLYPH_DROP2_ROWS=9'),
      'falling well is at least 55-62% of viewport height with 9 fall rows');
    // Glyph bias: copies a stack top about a quarter of the time, else
    // a fresh glyph across all 7 tones x 4 shapes, never chaining one
    // glyph across the whole round (Jared's all-blue-hearts screenshot).
    const biasStacks={yes:[{_ddColor:3,_ddShape:1}],maybe:[],notnow:[]};
    let rolls=[0.1,0];const biasRand=()=>rolls.shift();
    assert.deepEqual(h.glyphDrop2Glyph(biasStacks,biasRand,[]),{color:3,shape:1},
      'glyph generation biases toward a stack top so matches are possible');
    rolls=[0.9,0.5,0.5];
    assert.deepEqual(h.glyphDrop2Glyph(biasStacks,biasRand,[]),{color:3,shape:2},
      'unbiased glyph is random across 7 tones x 4 shapes');
    rolls=[0.99,0.99];
    assert.deepEqual(h.glyphDrop2Glyph({},biasRand,[]),{color:6,shape:3},
      'pale blue tone is reachable');
    // A third identical block in a row is never dealt, even by copying.
    const chainStacks={yes:[{_ddColor:4,_ddShape:1}],near:[{_ddColor:4,_ddShape:1}],
      maybe:[{_ddColor:4,_ddShape:1}],snoozeweek:[],distant:[],notnow:[]};
    rolls=[0,0,0];
    const afterChain=h.glyphDrop2Glyph(chainStacks,biasRand,
      [{color:4,shape:1},{color:4,shape:1}]);
    assert(!(afterChain.color===4&&afterChain.shape===1),
      'no third identical glyph in a row');
    // Tone cap: a tone already at 7 of 18 cannot be copied or dealt.
    rolls=[0,0,0];
    const capped=h.glyphDrop2Glyph(chainStacks,biasRand,
      Array.from({length:7},(_,i)=>({color:4,shape:i%4})));
    assert(capped.color!==4,'no single tone dominates the round');
    assert(html.includes('st.glyphHistory.push(g)') &&
      html.includes('glyphDrop2Glyph(st.stacks,Math.random,st.glyphHistory)'),
      'spawn tracks round glyph history');
    // Regression simulation: 100 rounds, land each block in the
    // shortest column; glyphs stay varied and matches stay possible.
    let seed=123456789;
    const simRand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
    let matchable=0,spawns=0;
    for(let round=0;round<100;round++){
      const stacks={yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]};
      const sorted={yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]};
      const pool=Array.from({length:18},(_,i)=>({key:'r'+round+'-'+i,title:'T'+i}));
      const sim={pool,idx:0,stacks,sorted,score:0,matches:0,combo:0,bestCombo:0};
      const history=[];
      for(let i=0;i<18;i++){
        const g=h.glyphDrop2Glyph(stacks,simRand,history);
        history.push(g);spawns++;
        const tops=Object.values(stacks).map(a=>a[a.length-1]).filter(Boolean);
        if(tops.some(t=>t._ddColor===g.color&&t._ddShape===g.shape))matchable++;
        pool[i]._ddColor=g.color;pool[i]._ddShape=g.shape;
        const col=Object.keys(stacks).sort((a,b)=>stacks[a].length-stacks[b].length)[0];
        h.glyphDrop2Land(sim,col);
      }
      let run=1,maxRun=1;const toneCount={},pairs=new Set();
      history.forEach((g,i)=>{
        toneCount[g.color]=(toneCount[g.color]||0)+1;
        pairs.add(g.color+'/'+g.shape);
        if(i&&g.color===history[i-1].color&&g.shape===history[i-1].shape){run++;maxRun=Math.max(maxRun,run)}else run=1;
      });
      assert(maxRun<=2,'round '+round+': no run over 2 identical glyphs');
      assert(Math.max(...Object.values(toneCount))<=7,
        'round '+round+': no tone over ~40% of the round');
      assert(Object.keys(toneCount).length>=5 && pairs.size>=7,
        'round '+round+': glyphs varied across tones and shapes');
    }
    assert(matchable/spawns>0.15 && matchable/spawns<0.5,
      'matchable stack tops offered sometimes, not constantly ('+
      Math.round(100*matchable/spawns)+'%)');
    // Land, match clears both, combo multiplies, column full ends.
    const mk=(title,color,shape)=>({key:title,title,catalogId:'x',catalog:'X',dim:'D',_ddColor:color,_ddShape:shape});
    const gd2={pool:[mk('A',3,1),mk('B',3,1),mk('C',3,1),mk('D',3,1),mk('E',0,0)],
      idx:0,stacks:{yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]},sorted:{yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]},
      score:0,matches:0,combo:0,bestCombo:0};
    let ev=h.glyphDrop2Land(gd2,'yes');
    assert(!ev.matched && gd2.stacks.yes.length===1 && ev.points===10,'first land stacks for 10');
    h.glyphDrop2Land(gd2,'maybe');
    ev=h.glyphDrop2Land(gd2,'yes');
    assert(ev.matched && gd2.stacks.yes.length===0 && ev.points===100 && gd2.combo===1,
      'matching stack top clears both blocks, +100');
    ev=h.glyphDrop2Land(gd2,'maybe');
    assert(ev.matched && ev.points===200 && gd2.bestCombo===2,
      'clearing a second prepared stack straight after combos x2 for 200');
    ev=h.glyphDrop2Land(gd2,'maybe');
    assert(ev.done && gd2.combo===0,'non-match resets combo; last block ends round');
    assert.equal(h.glyphDrop2Winner(gd2.sorted).title,'C','winner is the last Yes item');
    const full={pool:Array.from({length:6},(_,i)=>mk('F'+i,i%6,i%4)),idx:0,
      stacks:{yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]},sorted:{yes:[],near:[],maybe:[],snoozeweek:[],distant:[],notnow:[]},
      score:0,matches:0,combo:0,bestCombo:0};
    let lastEv=null;for(let i=0;i<6;i++)lastEv=h.glyphDrop2Land(full,'notnow');
    assert(lastEv.columnFull && lastEv.done,'column stacked 6 high ends the round');
    // Sorting side effects: Yes pins Next, Maybe mild, Not now stronger.
    const now0=1700000000000,day=24*60*60*1000;
    const prefsGd2={};
    h.glyphDrop2ApplyChoice(prefsGd2,mk('Y',3,1),'yes',now0);
    assert.equal(prefsGd2.nextUp.title,'Y','Yes pins the item as Next');
    h.glyphDrop2ApplyChoice(prefsGd2,mk('M',5,0),'maybe',now0);
    assert.equal(prefsGd2.nextSnoozed.M,now0+day,'Maybe snoozes one day');
    assert.equal(prefsGd2.nextDownweighted.M,1,'Maybe downweights mildly');
    h.glyphDrop2ApplyChoice(prefsGd2,{...mk('Y',3,1),key:'Y'},'notnow',now0);
    assert.equal(prefsGd2.nextSnoozed.Y,now0+14*day,'Not now snoozes two weeks');
    assert.equal(prefsGd2.nextDownweighted.Y,2,'Not now downweights stronger');
    assert(!prefsGd2.nextUp,'Not now clears a stale Next pin for that item');
    // New options: Near future list, Snooze a week, Distant future.
    h.glyphDrop2ApplyChoice(prefsGd2,mk('N',1,1),'near',now0);
    assert.equal(prefsGd2.nextNearFuture[0].title,'N','Near future saves upcoming list');
    assert.equal(prefsGd2.nextSnoozed.N,now0+3*day,'Near future resurfaces in 3 days');
    h.glyphDrop2ApplyChoice(prefsGd2,mk('S',2,2),'snoozeweek',now0);
    assert.equal(prefsGd2.nextSnoozed.S,now0+7*day,'Snooze a week snoozes 7 days');
    h.glyphDrop2ApplyChoice(prefsGd2,mk('D',4,3),'distant',now0);
    assert.equal(prefsGd2.nextSnoozed.D,now0+30*day,'Distant future snoozes 30 days');
    assert.equal(prefsGd2.nextDownweighted.D,2,'Distant future downweights');
    h.glyphDrop2ApplyChoice(prefsGd2,mk('N',1,1),'yes',now0);
    assert(!prefsGd2.nextNearFuture.some(x=>x.key==='N') && prefsGd2.nextUp.title==='N',
      'Yes promotes a Near future item to Next and clears its snooze');
    assert(!prefsGd2.nextSnoozed.N,'Yes clears snooze');
    // Tone+glyph consistency: falling and stacked blocks use dd-c only.
    assert(html.includes('gd2-falling dd-c'+String.fromCharCode(39)+'+cur._ddColor') &&
      html.includes('gd2-cell dd-c'+String.fromCharCode(39)+'+item._ddColor') &&
      !/\.gd2-(falling|cell)\{[^}]*color:/.test(html),
      'Glyph Drop 2 falling/stacked blocks share Davy Drop dd-c tone+glyph, no own color');
    // Close buttons: the match confetti layer covers the whole panel,
    // so it must never intercept taps (it killed Close after a match
    // and on the summary screen). Close is handled before the state
    // gate and Escape works even if state was cleared, for every game.
    assert(/\.davy-confetti\{[^}]*pointer-events:none/.test(html),
      'confetti layer is pointer-events none so close buttons stay tappable');
    for(const [closeAttr,closeFn,stateVar] of [
      ['data-gd2-close','glyphDrop2Close','glyphDrop2State'],
      ['data-drop-close','davyDropClose','davyDropState'],
      ['data-battle-close','davyBattleClose','davyBattleState'],
      ['data-battle-team-close','battleTeamClose','davyBattleState']]){
      const closeAt=html.indexOf("if(t.closest('["+closeAttr+"]')){"+closeFn+'();return}');
      assert(closeAt>-1,closeAttr+' click is wired to '+closeFn);
      const gateAt=html.indexOf('var st='+stateVar+';if(!st)return;',closeAt);
      assert(gateAt>closeAt,closeAttr+' is handled before the '+stateVar+' gate');
    }
    assert(html.includes("ev.key==='Escape'&&(st||(glyphDrop2El()&&!glyphDrop2El().hidden))") &&
      html.includes("ev.key==='Escape'&&(st||(davyDropEl()&&!davyDropEl().hidden))") &&
      html.includes("ev.key==='Escape'&&(st||(davyBattleEl()&&!davyBattleEl().hidden))") &&
      html.includes("ev.key==='Escape'&&teamEl&&!teamEl.hidden"),
      'Escape closes the top game overlay even if its state was cleared');
    assert(html.includes("gameFocusReturn('[data-glyph-drop2-open]')") &&
      html.includes("gameFocusReturn('[data-davy-drop-open]')") &&
      html.includes("gameFocusReturn('[data-davy-battle-open]')") &&
      html.includes("gameFocusReturn('[data-battle-team-open]')"),
      'closing a game returns focus to its open button');
  }
  assert(card.includes('id="profile-score-auto"') && card.includes('Auto-scroll') &&
    card.includes('data-profile-auto-dir="-1"') && card.includes('data-profile-auto-dir="1"') &&
    card.includes('aria-label="Auto-scroll left"') && card.includes('aria-label="Auto-scroll right"') &&
    html.includes('profileScoreAutoScroll') && html.includes('profileScoreAutoDir'),
    'Progression scores have an auto-scroll toggle with left/right direction');
  // Collapsed subtile + auto-scroll prefs render back faithfully.
  let pAuto=basePrefs();pAuto.profileSubtiles={scores:false};pAuto.profileScoreAutoScroll=true;pAuto.profileScoreAutoDir=-1;
  let hAuto=runScore(pAuto,[marvel2]);hAuto.renderProfileCard(hAuto.computeStats(),[]);
  const cardAuto=hAuto.els.profilecard.innerHTML;
  assert(cardAuto.includes('data-profile-subtile="scores" aria-label="Progression scores">') &&
    cardAuto.includes('id="profile-score-auto" checked') &&
    cardAuto.includes('data-profile-auto-dir="-1" aria-pressed="true"'),
    'collapsed scores subtile and left auto-scroll restore from prefs');
  assert(card.includes('score-card overall') && card.includes('score-star') && card.includes('score-track') &&
    card.includes('score-card rgb-r') && !card.includes('--hue:'),
    'Current Profile score cards take RGB theme channels, not random hues');
  assert(html.includes('.score-star{display:inline-flex;align-items:center;margin:8px 0 0;padding:3px 10px;font-size:13px') &&
    html.includes('.chip{border-color:rgba(59,91,124,.35);color:var(--text);background:linear-gradient(135deg,rgba(255,255,255,.9)') &&
    html.includes("function starChip(score){return '<span class=\"chip score-star\">") &&
    card.includes('class="chip score-star">★') &&
    !html.includes('.score-star .score-track'),
    'star score is an outlined translucent chip pill like the Movies/Scripture scoring chips, not a thin bar');
  assert(html.includes('.profile-subtiles{display:grid;grid-template-columns:minmax(0,1fr)') &&
    html.includes('.profile-subtile{width:100%;max-width:100%;min-width:0;box-sizing:border-box;overflow:hidden') &&
    html.includes('.cardstats.profile-scores{width:100%;max-width:100%;min-width:0;box-sizing:border-box'),
    'Current Profile subtiles are width-constrained so cards cannot overflow mobile');
  // Channel classes must outrank the blue defaults on .score-card /
  // .profile-cat / .profile-total, or every card renders blue in both
  // themes (dark ink alone cycled, giving red % on a blue card).
  assert(html.includes('.score-card.rgb-r,.profile-cat.rgb-r,.profile-total.rgb-r{--score-color:var(--rgb-r)') &&
    html.includes('.score-card.rgb-g,.profile-cat.rgb-g,.profile-total.rgb-g{--score-color:var(--rgb-g)') &&
    html.includes('.score-card.rgb-b,.profile-cat.rgb-b,.profile-total.rgb-b{--score-color:var(--rgb-b)'),
    'RGB channel classes outrank blue card defaults so cards cycle red/green/blue');
  let pCycle=basePrefs();pCycle.enabledCatalogs=['marvel','beatles','bible'];
  let hCycle=runScore(pCycle,[marvel2,beatles2,bible2]);
  hCycle.renderProfileCard(hCycle.computeStats(),[]);
  const cycleCards=[...hCycle.els.profilecard.innerHTML.matchAll(/score-card (rgb-[rgb])/g)].map(m=>m[1]);
  assert.deepEqual(cycleCards.slice(0,3),['rgb-r','rgb-g','rgb-b'],
    'equal RGB sliders deal score cards red, green, blue in order');
  assert(html.includes('function applyRgbTheme()') && html.includes('--rgb-r-share') &&
    html.includes("addEventListener('change',function(){if(typeof render==='function')render();})"),
    'RGB slider proportions publish CSS shares and re-deal card channels on release');
  // Slider proportion deals channels: all-red sliders make every card red;
  // all-zero sliders make them gray.
  let pRed=basePrefs();pRed.rgbR=100;pRed.rgbG=0;pRed.rgbB=0;
  let hRed=runScore(pRed,[marvel2,beatles2]);
  hRed.renderProfileCard(hRed.computeStats(),[]);
  assert(hRed.els.profilecard.innerHTML.includes('score-card rgb-r') &&
    !hRed.els.profilecard.innerHTML.includes('score-card rgb-g') &&
    !hRed.els.profilecard.innerHTML.includes('score-card rgb-b'),
    'all-red RGB sliders make score cards red');
  let pNone=basePrefs();pNone.rgbR=0;pNone.rgbG=0;pNone.rgbB=0;
  let hNone=runScore(pNone,[marvel2]);
  hNone.renderProfileCard(hNone.computeStats(),[]);
  assert(hNone.els.profilecard.innerHTML.includes('score-card rgb-none'),
    'all-zero RGB sliders make score cards gray');
  assert(!card.includes('TV / Streaming 100%'),'excluded category subscore omitted');
  assert(card.includes('1 of 1 included'),'list subscore follows inclusion');
  // Remove for a certain list only.
  let p3 = basePrefs(); p3.scoreListOverrides={marvel:{movies:false}};
  h = runScore(p3,[marvel2,beatles2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.deepEqual([ost.total,ost.totalDone],[3,2],'per-list removal: Marvel Movies removed');
  assert.equal(h.scoreBasisNote(),'Scoring: everything \u00b7 \u22121 list exception\n\u2212Movies: Marvel','basis note names list exception');
  // Add back for a certain list when removed for all lists.
  let p4 = basePrefs(); p4.scoreExcludedCategories={movies:true}; p4.scoreListOverrides={marvel:{movies:true}};
  h = runScore(p4,[marvel2,beatles2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.equal(ost.byCategory.movies.done,1,'per-list add-back counts Marvel Movies');
  assert(h.scoreBasisNote().includes('+Movies: Marvel'),'basis note names add-back exception');
  // Exceptions group by category in plain words (Jared's profile summary):
  // one "Also counting ..." sentence instead of a tag per list.
  const mkList=(id,name,dimId,type)=>({id,name,domains:[],dimensions:[{id:dimId,name:dimId,entries:[{id:id+'-1',title:name+' item',type}]}]});
  const groupedLists=[
    mkList('blizzard','Blizzard Games','video-games','video game'),
    mkList('nintendo','Nintendo','video-games','video game'),
    mkList('board-classic','Board Games, Classic','games','board game'),
    mkList('board-modern','Board Games, Modern','games','board game'),
    mkList('bach','Bach','albums','album'),
    mkList('beatles-g','Beatles','albums','album'),
    mkList('nirvana','Nirvana','albums','album'),
    mkList('radiohead','Radiohead','albums','album'),
    mkList('u2','U2, Band','albums','album')];
  let pGrouped=basePrefs();
  pGrouped.enabledCatalogs=groupedLists.map(u=>u.id);
  for (const c of ['tv-streaming','books','comic-books','short-stories','video-games','board-games','albums','plays','places']) pGrouped.scoreExcludedCategories[c]=true;
  pGrouped.scoreListOverrides={blizzard:{'video-games':true},nintendo:{'video-games':true},
    'board-classic':{'board-games':true},'board-modern':{'board-games':true},
    bach:{albums:true},'beatles-g':{albums:true},nirvana:{albums:true},radiohead:{albums:true},u2:{albums:true}};
  assert.equal(runScore(pGrouped,groupedLists).scoreBasisNote(),
    'Scoring: Movies, Scripture \u00b7 +9 list exceptions\n+Video Games: Blizzard Games, Nintendo\n+Board Games: Classic, Modern\n+Albums / Works: Bach, Beatles, Nirvana, Radiohead, U2',
    'basis note groups add-back exceptions by category, redundant labels dropped');
  const groupedHtml=runScore(pGrouped,groupedLists).scoreBasisHtml();
  assert(groupedHtml.includes('profile-scoring-label">Scoring</span>') &&
    groupedHtml.includes('>Movies</span>') && groupedHtml.includes('>Scripture</span>') &&
    groupedHtml.includes('+9 list exceptions') && groupedHtml.includes('profile-exceptions') &&
    groupedHtml.includes('<strong>+Video Games:</strong> Blizzard Games, Nintendo') &&
    groupedHtml.includes('<strong>+Board Games:</strong> Classic, Modern') &&
    groupedHtml.includes('<strong>+Albums / Works:</strong> Bach, Beatles, Nirvana, Radiohead, U2') &&
    !groupedHtml.includes('Board Games, Classic') && !groupedHtml.includes('U2, Band'),
    'profile summary chips expand to grouped exceptions with redundant labels dropped');
  // Removals group the same way; redundant, disabled-list, and
  // category-the-list-does-not-have overrides are left out.
  let pGroupedOff=basePrefs();pGroupedOff.enabledCatalogs=['marvel','dune'];
  pGroupedOff.scoreListOverrides={marvel:{movies:false},dune:{movies:false}};
  assert.equal(runScore(pGroupedOff,[marvel2,dune2]).scoreBasisNote(),
    'Scoring: everything \u00b7 \u22122 list exceptions\n\u2212Movies: Marvel, Dune',
    'basis note groups removal exceptions by category');
  let pStale=basePrefs();pStale.enabledCatalogs=['beatles'];
  pStale.scoreExcludedCategories={scripture:true};
  pStale.scoreListOverrides={marvel:{movies:false},beatles:{albums:true,scripture:true}};
  assert.equal(runScore(pStale,[marvel2,beatles2]).scoreBasisNote(),
    'Scoring: everything except Scripture.',
    'basis note omits redundant, disabled, and not-applicable overrides');
  // Combined Movies & TV sublist splits by entry type.
  let p5 = basePrefs(); p5.enabledCatalogs=['dune']; p5.scoreExcludedCategories={'tv-streaming':true};
  h = runScore(p5,[dune2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.deepEqual([ost.total,ost.totalDone],[1,1],'combined dimension: TV excluded, movie kept');
  // Hidden sublist still excluded and dims entry present (badges guard).
  let p6 = basePrefs(); p6.hiddenDimensions={'marvel/comic-books':true};
  h = runScore(p6,[marvel2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.equal(ost.per.marvel.dims['comic-books'].total,0,'hidden sublist has zero score total, dims present');
  // Bible: entries are type "book" but sublists are Scripture; Scripture selected must include them.
  assert.equal(runScore(basePrefs(),[bible2]).scoreCategory({id:'old-testament'},{type:'book'}),'scripture','Bible book type maps to Scripture via sublist');
  let p7 = basePrefs(); p7.enabledCatalogs=['bible'];
  for (const c of ['movies','tv-streaming','books','comic-books','short-stories','video-games','board-games','albums','plays','places']) p7.scoreExcludedCategories[c]=true;
  h = runScore(p7,[bible2]);
  ost = h.computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  assert.deepEqual([ost.per.bible.total,ost.per.bible.done,ost.byCategory.scripture.total],[2,2,2],'Scripture selected includes Bible (not 0 of 0)');
  assert.equal(h.scoreBasisNote(),'Scoring: Scripture only.','basis note: Scripture only');
  // Per-saga basis: only categories that saga has. Movies+Scripture selected
  // globally -> Marvel (no Scripture, empty Books/Short Stories) is Movies only.
  let p8 = basePrefs();
  for (const c of ['tv-streaming','books','comic-books','short-stories','video-games','board-games','albums','plays','places']) p8.scoreExcludedCategories[c]=true;
  h = runScore(p8,[marvel2,bible2]);
  assert.equal(h.scoreBasisNote(),'Scoring: Movies, Scripture.','global basis keeps both selected categories');
  assert.equal(h.scoreBasisNote(marvel2),'Scoring: Movies only.','Marvel basis omits Scripture it does not have');
  assert.equal(h.scoreBasisNote(bible2),'Scoring: Scripture only.','Bible basis omits Movies it does not have');
  // Per-saga all-included lists its own categories, empty sublists omitted.
  assert.equal(runScore(basePrefs(),[marvel2]).scoreBasisNote(marvel2),
    'Scoring: Movies, TV / Streaming, Comic Books / Graphic Novels, and Video Games.','Marvel all-included lists applicable categories only');
  // Per-list override applies to that saga note; other lists' exceptions do not leak in.
  let p9 = basePrefs(); p9.scoreListOverrides={marvel:{movies:false},bible:{scripture:false}};
  assert.equal(runScore(p9,[marvel2,bible2]).scoreBasisNote(marvel2),
    'Scoring: TV / Streaming, Comic Books / Graphic Novels, and Video Games.','Marvel override removes Movies from its basis');
  assert(html.includes('scoreBasisNote(u)'),'saga page uses per-saga basis note');
}

// List Order: type a position number, rest renumber automatically.
{
  assert(html.includes('data-order-pos=') && html.includes('class="orderpos" type="number"'),
    'List Order rows have a position number input');
  assert(html.includes('the rest renumber automatically'), 'List Order explains auto-renumbering');
  const start = html.indexOf('function moveListToPosition');
  const end = html.indexOf('function renderCatalogOrder', start);
  const move = new Function(html.slice(start, end) + '; return moveListToPosition;')();
  const list = ['Star Wars','Marvel','LOTR','Bible'];
  assert.equal(move(list, 3, 2), 1, 'move Bible to position 2');
  assert.deepEqual(list, ['Star Wars','Bible','Marvel','LOTR'], 'others shift/renumber');
  assert.equal(move(list, 0, 99), 3, 'position clamps to end');
  assert.deepEqual(list, ['Bible','Marvel','LOTR','Star Wars']);
  assert.equal(move(list, 2, 0), 0, 'position clamps to start');
  assert.deepEqual(list, ['LOTR','Bible','Marvel','Star Wars']);
  assert.equal(move(list, 1, 'nope'), -1, 'invalid number rejected');
  assert.deepEqual(list, ['LOTR','Bible','Marvel','Star Wars'], 'invalid leaves order unchanged');
}

// New users start with NO lists until onboarding selects their first ones.
assert(html.includes('var current=null;'), 'no catalog selected before the user has lists');
assert(!html.includes("new users start on Star Wars"), 'Star Wars is not auto-selected for new users');
assert(!html.includes('enabledCatalogs.length<5'), 'chosen set of fewer than 5 lists stays chosen');
assert(html.includes('New account with no snapshot = no lists selected'), 'account switch to a new account starts with zero lists');
assert(html.includes("profile={name:'',city:'',region:'',storeInfo:false}"), 'anonymous profile by default');
assert(html.includes('Your catalog has no lists yet. Tap Add more to add some lists.'),
  'empty My Catalogs says no lists yet and points to Add more');
assert(!html.includes('None selected yet. Pick your first lists in onboarding above'),
  'old empty My Catalogs copy is gone');
assert(html.includes('class="tabs-empty"') && html.includes('.tabs-empty{display:flex;flex-direction:column;align-items:flex-start'),
  'empty My Catalogs stacks copy over a natural-size Add more pill');
assert(html.includes('.tabs-empty button{align-self:flex-start;flex:none;width:auto;height:auto;min-height:44px}'),
  'empty-state Add more button cannot stretch into a giant oval');
assert(html.includes('flex-wrap:nowrap;align-items:center;padding-bottom:6px'),
  'catalog pill scroller does not stretch pills to row height');
assert(!html.includes('if(!prefs.enabledCatalogs.length)prefs.enabledCatalogs=[id];'),
  'unchecking the last list in Settings stays at zero lists');
assert(!html.includes('prefs.enabledCatalogs=[match[0].id]'),
  'select-all off can reach zero lists');
{
  const start = html.indexOf('function initialEnabledCatalogs');
  const end = html.indexOf('function hasExistingLocalData', start);
  assert(start > 0 && end > start, 'initialEnabledCatalogs helper found');
  const defaults = ['star-wars', 'marvel'];
  const initial = new Function('DEFAULT_CATALOGS', html.slice(start, end) + ';return initialEnabledCatalogs;')(defaults);
  assert.deepEqual(initial(null, false), [], 'brand-new user gets zero lists');
  assert.deepEqual(initial(undefined, false), [], 'no stored set and no data gets zero lists');
  assert.deepEqual(initial([], false), [], 'stored empty set stays empty');
  assert.deepEqual(initial([], true), [], 'existing user who chose zero lists stays at zero');
  assert.deepEqual(initial(['dune'], true), ['dune'], 'existing saved lists are preserved');
  assert.deepEqual(initial(['dune'], false), ['dune'], 'stored set wins even without other data');
  assert.deepEqual(initial(null, true), defaults, 'legacy profile with data but no stored set keeps defaults');
  assert.notEqual(initial(null, true), defaults, 'legacy defaults are a copy, not the constant');
}
{
  // Onboarding finish/apply sets exactly the chosen lists from zero.
  const start = html.indexOf('function onboardingApplyLists');
  const end = html.indexOf('function onboardingDavyLevel', start);
  assert(start > 0 && end > start, 'onboardingApplyLists found');
  const prefs = { enabledCatalogs: [], catalogOrder: ['star-wars', 'dune', 'marvel'] };
  let current = null, saved = 0;
  const apply = new Function('prefs', 'onboardingSelectedIds', 'applyCatalogOrder', 'savePrefs', 'window', 'renderCatalogEnabled', 'renderCatalogOrder',
    'var current=null;' + html.slice(start, end) + ';return {apply:onboardingApplyLists,getCurrent:function(){return current}};')(
    prefs, () => ['dune', 'marvel'], () => {}, () => { saved++; }, {}, () => {}, () => {});
  assert.equal(apply.apply(), true, 'onboarding apply succeeds from zero lists');
  assert.deepEqual(prefs.enabledCatalogs, ['dune', 'marvel'], 'onboarding sets exactly the chosen lists');
  assert.deepEqual(prefs.catalogOrder, ['dune', 'marvel', 'star-wars'], 'chosen lists come first in order');
  assert.equal(apply.getCurrent(), 'dune', 'first chosen list becomes current');
  assert.equal(saved, 1, 'onboarding selection is saved');
}
// Account switch isolation: a different signed-in account (e.g. an empty
// second Google account) must not assume the previous account's state.
assert(html.includes('accountSnapshotForProfile(profileId,[_acct,_curEmail])'),
  'local state owned by another account snapshot triggers a switch');
assert(html.includes("_prevEmail.indexOf('@')>0&&_curEmail&&_prevEmail!==_curEmail"),
  'previous account email in prefs triggers a switch even if progression-account was lost');
assert(html.includes("profileId=(_snap&&_snap.profileId)?_snap.profileId:((window.crypto&&crypto.randomUUID)?crypto.randomUUID()"),
  'new account gets its own Profile ID, not the previous account one');
assert(html.includes('prefs.accountId=me.accountId||\'\';prefs.googleUser=me.email||me.name||\'\';prefs.picture=me.picture||\'\''),
  'switch writes the new account identity into prefs before reload');
assert(html.includes('function pushPrivate(){if(!_authVerified||'),
  'private pushes wait until the session account is verified against local state');
assert(html.includes('accountSnapshotForProfile(d.profileId,[_acct,_curEmail])') && html.includes('_clean.allowEmpty=true'),
  'server private data copied from another account is refused and cleaned');
// Flipping fix: duplicate profile ownership across snapshots must not
// re-trigger the switch reload, and the reload itself is one-shot.
assert(html.includes('Scan every snapshot, not just the first match') && html.includes('if(own){own.alsoOther=!!other;return own}'),
  'own snapshot wins duplicate profile ownership, no reload loop');
assert(html.includes("sessionStorage.getItem('progression-acct-switch-reload')") && html.includes('_guardSeen===window._switchGuardKey'),
  'account switch reload is one-shot per tab session');
assert(html.includes('function writeAccountSnapshot(key,snap)') && html.includes('Never replace a saved snapshot with an empty/blank copy'),
  'empty copy never overwrites a saved account snapshot');

// Profile tile starts on the main page by default (top), for new users,
// new accounts, and existing users via a one-time migration; removing
// it afterwards sticks.
assert(html.includes("DEFAULT_MAIN_TILES=['current-profile']"), 'profile tile is the default main-page tile');
assert.equal(html.split('mainTiles:DEFAULT_MAIN_TILES.slice()').length-1, 2,
  'initial prefs and account-switch fresh defaults both use the default tiles');
assert.equal(html.split("tilePositions:{'current-profile':'top'}").length-1, 2,
  'profile tile defaults to the top in both default pref sets');
{
  const start = html.indexOf('function ensureProfileTileDefault');
  const end = html.indexOf('var picker=', start);
  assert(start > 0 && end > start, 'profile tile default migration found');
  const make = new Function('prefs', 'savePrefs', html.slice(start, end) + '; return ensureProfileTileDefault;');
  let saved = 0;
  const fresh = { mainTiles: [], tilesVersion: 3 };
  make(fresh, () => saved++)();
  assert.deepEqual(fresh.mainTiles, ['current-profile'], 'existing user gets profile tile on main page');
  assert.equal(fresh.tilePositions['current-profile'], 'top', 'profile tile migrates to top');
  assert.equal(fresh.tilesVersion, 4, 'migration marks tilesVersion 4');
  assert.equal(saved, 1, 'migration saves prefs');
  // Removal after migration sticks: version 4 never re-adds it.
  fresh.mainTiles = [];
  make(fresh, () => saved++)();
  assert.deepEqual(fresh.mainTiles, [], 'removing profile tile after migration sticks');
  assert.equal(saved, 1, 'no re-save once migrated');
  // Already-chosen tiles/positions are preserved; stale tiles cleaned.
  const chosen = { mainTiles: ['my-groups', 'Your profile', 'Community'], tilePositions: { 'current-profile': 'bottom' }, tilesVersion: 2 };
  make(chosen, () => {})();
  assert.deepEqual(chosen.mainTiles, ['current-profile', 'my-groups'], 'profile added first, chosen tiles kept, stale tiles removed');
  assert.equal(chosen.tilePositions['current-profile'], 'bottom', 'chosen profile position preserved');
}

// No long dashes in UI text: static copy uses plain hyphens, and catalog/API/
// user text is normalized at render (stored data and progress keys unchanged).
assert(!html.includes('\u2014') && !html.includes('\u2013') && !html.includes('&mdash;') && !html.includes('&ndash;'),
  'no literal em/en dashes in index.html');
assert(html.includes('data-sort="az"><span class="ms" aria-hidden="true">check</span>A-Z</button>') && html.includes('data-sort="za"><span class="ms" aria-hidden="true">check</span>Z-A</button>'), 'sort labels use plain hyphens');
assert(html.includes("mood='Sleepy - check something off"), 'Davy mood uses plain hyphen');
assert(html.includes("r.artist+' - '+r.title"), 'API album titles use plain hyphen');
{
  const start = html.indexOf('function plainDashes');
  const end = html.indexOf('function pct(', start);
  assert(start > 0 && end > start, 'plainDashes/esc block found');
  const { plainDashes, esc } = new Function(html.slice(start, end) + ';return {plainDashes,esc};')();
  assert.equal(plainDashes('Music \u2014 Rock'), 'Music - Rock', 'em dash renders as hyphen');
  assert.equal(plainDashes('3\u20134 players'), '3-4 players', 'en dash renders as hyphen');
  assert.equal(esc('A \u2014 <B>'), 'A - &lt;B&gt;', 'esc normalizes dashes and still escapes HTML');
  assert.equal(plainDashes(null), '', 'plainDashes handles null');
}
assert(html.includes('o.textContent=plainDashes(d.name)'), 'domain names normalized in dropdown');

// Onboarding: tile below Current Profile for users under 5% overall,
// off switches in Settings and on the tile, combined Most popular +
// Davy's favorites / interests wizard / pick-my-own paths, detailed
// list + item marking.
assert(html.includes('<div id="profilecard"></div>\n  <div id="onboarding-tile" hidden></div>'),
  'onboarding tile sits directly below the profile tile in the page');
assert(html.includes('prof.parentNode.insertBefore(ob,prof.nextSibling)'),
  'placeTiles keeps onboarding directly below the profile tile on the main page');
assert(html.includes('id="settings-onboarding"') && html.includes('id="pref-onboarding"'),
  'onboarding can be turned off in Settings');
assert(html.includes('data-onboarding-off') && html.includes('Turn off onboarding'),
  'onboarding tile has its own turn-off checkbox');
for (const label of ['Don\\u2019t see what you like? Add your own list:',
  'data-onboarding-custom="api"', 'data-onboarding-custom="upload"',
  'onboardingCustomHtml()', "openSettingsSection(customBtn.getAttribute('data-onboarding-custom')==='api'",
  "'settings-api-list-add':'settings-upload-list'", 'No template needed:',
  "name='My Custom List'"])
  assert(html.includes(label), `onboarding custom-list prompt: ${label}`);
assert(!html.includes('Add a custom list via API (movies') &&
  !html.includes('no template needed: one item per line works'),
  'custom-list prompt text is reduced, no category list');
assert(!html.includes('+body+onboardingCustomHtml()'),
  'custom-list prompt is not tacked onto the end of every onboarding step');
assert(!html.includes('onboarding-path-own') && !html.includes('onboarding-path-main'),
  'custom-list prompt removed from the top-level Pick my own lists tile');
{
  const listsStart=html.indexOf('function onboardingListsHtml()');
  const listsEnd=html.indexOf('function onboardingDimDone',listsStart);
  const listsBody=html.slice(listsStart,listsEnd);
  assert(listsStart>0 && listsBody.includes("+onboardingCustomHtml();") &&
    listsBody.indexOf("onboardingActionsHtml('to-mark'") < listsBody.indexOf('+onboardingCustomHtml();') &&
    listsBody.lastIndexOf("onboardingActionsHtml('to-mark'") < listsBody.indexOf('+onboardingCustomHtml();'),
    'custom-list API/upload links sit at the bottom of Step 2, below the bottom Back/Next');
}
assert((html.match(/onboardingCustomHtml\(\)/g)||[]).length===2,
  'custom-list prompt renders in one place only (bottom of Step 2)');
// Progression score cards jump to that list's check-off area.
for (const label of ['data-score-catalog="\'+esc(u.id)+\'',
  'aria-label="Open \'+esc(u.name)+\' to check things off"',
  'function openScoreCatalog(id)', "current=id;viewMode='items';render()",
  "closest('[data-score-catalog]')", 'button.score-card{'])
  assert(html.includes(label), `score card click-to-list: ${label}`);

// What is this app? tile: very top for new people (Overall 2% or
// less), expandable summary description, then it moves to the Info
// section of Settings (Progress, Badges & Info) past 2%.
assert(html.includes('<div id="what-is-app-tile" hidden></div>\n  <div id="profilecard"></div>'),
  'what-is-app tile starts above the profile tile');
for (const label of ['What is this app?', 'function whatIsAppAtTop(pctValue,viewing)',
                     'function renderWhatIsApp()', "el.dataset.placement=atTop?'top':'info'",
                     "document.getElementById('settings-progress-badges-info')",
                     'topEl.insertBefore(el,topEl.firstChild)',
                     "try{if(typeof renderWhatIsApp==='function')renderWhatIsApp()}catch(e){}",
                     'Progression tracks how much of the things you love you have finished',
                     'This tile moves to Settings &gt; Progress, Badges &amp; Info once your Overall Progression passes 2%'])
  assert(html.includes(label), `what-is-app tile: ${label}`);
{
  const start = html.indexOf('function whatIsAppAtTop');
  const end = html.indexOf('function renderWhatIsApp', start);
  assert(start > 0 && end > start, 'what-is-app helper block found');
  const wia = new Function(html.slice(start, end) + ';return {whatIsAppAtTop,whatIsAppHtml};')();
  assert.equal(wia.whatIsAppAtTop(0, false), true, 'brand new user sees what-is-app at top');
  assert.equal(wia.whatIsAppAtTop(2, false), true, 'at 2% what-is-app still at top');
  assert.equal(wia.whatIsAppAtTop(2.1, false), false, 'past 2% what-is-app leaves the top');
  assert.equal(wia.whatIsAppAtTop(42, false), false, 'established user: info section only');
  assert.equal(wia.whatIsAppAtTop(0, true), false, 'viewing another profile: not at top');
  const body = wia.whatIsAppHtml();
  assert(body.includes('<details class="dim" aria-label="What is this app?">') &&
    body.includes('<summary class="sechead">') && body.includes('What is this app?</h2>'),
    'what-is-app description expands on click (details/summary)');
  for (const phrase of ['What counts as a completion?', 'Watched it, read it, listened to it, played it, visited it, finished it',
                        'No account needed'])
    assert(body.includes(phrase), `what-is-app summary covers: ${phrase}`);
  assert(!body.includes('<ul>') && body.length < 1200,
    'what-is-app summary stays short (no verbose bullet list)');
}

assert(html.includes("onboardingOff:false,onboardingDone:false"), 'onboarding on by default for new users');
// Not-showing hardening: onboarding places itself on every render and
// placeTiles re-places both new-user tiles after shuffling, so async
// pulls / tile moves cannot strand them in a hidden container. The
// Settings status line says why the tile is hidden when it is.
for (const label of ['id="onboarding-status"',
                     'profEl.parentNode.insertBefore(el,profEl.nextSibling)',
                     'topEl2.insertBefore(el,anchorEl)',
                     'Not showing: ', 'onboarding was finished on this account',
                     'the tile only shows under 5%'])
  assert(html.includes(label), `onboarding not-showing hardening: ${label}`);
{
  const ptStart=html.indexOf('function placeTiles()');
  const ptEnd=html.indexOf('window.placeTiles=placeTiles',ptStart);
  const ptBody=html.slice(ptStart,ptEnd);
  assert(ptStart>0 && ptBody.includes("try{if(typeof renderWhatIsApp==='function')renderWhatIsApp()}catch(e){}") &&
    ptBody.includes("try{if(typeof renderOnboarding==='function')renderOnboarding()}catch(e){}"),
    'placeTiles re-places what-is-app and onboarding after every shuffle');
}
// Regression (Dec 29, 2026): el.dataset=el.dataset||{} throws in real
// browsers (dataset is a read-only getter), which killed render() and
// hid BOTH new-user tiles. Stub-DOM tests missed it; a real-DOM
// (jsdom) load caught it. Never assign to .dataset itself.
assert(!/\.dataset\s*=[^=]/.test(html),
  'never assign to el.dataset itself (read-only in real browsers)');
assert(html.includes("try{if(typeof renderWhatIsApp==='function')renderWhatIsApp()}catch(e){}"),
  'a what-is-app error must not kill the rest of render');
for (const label of ['Most popular + Davy\\u2019s favorites', 'Add Davy\\u2019s favorites',
                     'What are your interests?', 'Pick my own lists',
                     'Mark what you have already done', 'Finish onboarding'])
  assert(html.includes(label), `onboarding wizard shows: ${label}`);
assert(!html.includes('data-onboarding-path="davy"'),
  'Most popular and Davy favorites are one combined path, not two cards');
assert(html.includes('data-onboarding-davy-favorites'),
  'combined path has a checkbox to toggle Davy favorites');
assert(html.includes("+' more lists handpicked by Davy</small>"),
  'Davy favorites card says N more lists handpicked by Davy');
assert(!html.includes('the rest of the default profile, outside Most popular'),
  'Davy favorites card drops the default-profile explanation');
{
  const start = html.indexOf('var ONBOARDING_PACKS=');
  const end = html.indexOf('function onboardingApplyLists', start);
  assert(start > 0 && end > start, 'onboarding packs/interests block found');
  const stubUniverses = index.universes.map(u => ({ id: u.id, name: u.id, domains: [], dimensions: [] }));
  const davyVersions = {
    baby:{src:'assets/davy/baby_davy.webp',label:'Baby Davy',short:'Baby',unlockLevel:0,stage:'Levels 0 to 2'},
    page:{src:'assets/davy/page_davy.webp',label:'Page Davy',short:'Page',unlockLevel:3,stage:'Levels 3 to 5'},
    squire:{src:'assets/davy/squire_davy.webp',label:'Squire Davy',short:'Squire',unlockLevel:6,stage:'Levels 6 to 8'},
    knight:{src:'assets/davy/star_knight_header.webp',label:'Star Knight Davy',short:'Star Knight',unlockLevel:9,stage:'Level 9'},
    mega:{src:'assets/davy/mega_knight_davy.webp',label:'Mega Knight Davy',short:'Mega Knight',unlockLevel:12},
    music:{src:'assets/davy/music_davy.webp',label:'Cool Guy Music Davy',short:'Music',unlockLevel:15},
    pirate:{src:'assets/davy/pirate_davy.webp',label:'Pirate Davy',short:'Pirate',unlockLevel:18},
    king:{src:'assets/davy/king_davy.webp',label:'King Davy',short:'King',unlockLevel:21},
    bard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:16,label:'Bard Davy',short:'Bard',unlockLevel:27},
    graywizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:1,label:'Gray Wizard Davy',short:'Gray Wizard',unlockLevel:39},
    paladin:{src:'assets/davy/davy-costumes-sheet.webp',sheet:10,label:'Paladin Davy',short:'Paladin',unlockLevel:75},
    dragontamer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:19,label:'Dragon Tamer Davy',short:'Dragon Tamer',unlockLevel:105},
    samurai:{src:'assets/davy/davy-costumes-sheet.webp',sheet:20,label:'Samurai Davy',short:'Samurai',unlockLevel:111},
    pharaoh:{src:'assets/davy/davy-costumes-sheet.webp',sheet:23,label:'Egyptian Pharaoh Davy',short:'Egyptian Pharaoh',unlockLevel:114},
    whitewizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:5,label:'White Wizard Davy',short:'White Wizard',unlockLevel:117}};
  const escStub = v => String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  const defaultsMatch = html.match(/var DEFAULT_CATALOGS=(\[[^\]]*\]);/);
  assert(defaultsMatch, 'default profile catalogs found');
  const defaultCatalogs = JSON.parse(defaultsMatch[1].replace(/'/g, '"'));
  const ob = new Function('universes','DAVY_VERSIONS','esc','DEFAULT_CATALOGS', html.slice(start, end)
    + ';return {ONBOARDING_PACKS,ONBOARDING_INTERESTS,onboardingState,onboardingEligible,onboardingDavyHtml,'
    + 'onboardingSetSelected,onboardingSelectedIds,onboardingInterestCatalogs,onboardingCandidateIds,'
    + 'onboardingDavyFavorites,onboardingDavyFavoritesState,onboardingSetDavyFavorites};')(
    stubUniverses, davyVersions, escStub, defaultCatalogs);
  // Eligibility: under 5% only, off/done/viewing hide it, active wizard stays.
  assert.equal(ob.onboardingEligible(0, false, false, false, false), true, 'brand new user gets onboarding');
  assert.equal(ob.onboardingEligible(4.9, false, false, false, false), true, 'under 5% gets onboarding');
  assert.equal(ob.onboardingEligible(5, false, false, false, false), false, 'at 5% onboarding hides');
  assert.equal(ob.onboardingEligible(42, false, false, false, false), false, 'over 5% no onboarding');
  assert.equal(ob.onboardingEligible(0, true, false, false, false), false, 'turned off hides onboarding');
  assert.equal(ob.onboardingEligible(0, false, true, false, false), false, 'finished onboarding hides');
  assert.equal(ob.onboardingEligible(0, false, false, true, false), false, 'viewing another profile hides onboarding');
  assert.equal(ob.onboardingEligible(9, false, false, false, true), true, 'open wizard does not vanish crossing 5%');
  // Every pack/interest catalog id is a real catalog.
  const known = new Set(index.universes.map(u => u.id));
  for (const pack of Object.values(ob.ONBOARDING_PACKS))
    for (const id of pack.catalogs) assert(known.has(id), `pack catalog exists: ${id}`);
  for (const it of ob.ONBOARDING_INTERESTS)
    for (const id of it.catalogs) assert(known.has(id), `interest catalog exists: ${id}`);
  assert(ob.ONBOARDING_PACKS.popular.catalogs.includes('star-wars')
    && ob.ONBOARDING_PACKS.popular.catalogs.includes('marvel'), 'popular pack leads with Star Wars and Marvel');
  assert.equal(ob.ONBOARDING_PACKS.davy, undefined, 'no separate Davy favorites pack');
  // Davy's favorites = the default profile outside Most popular.
  const favorites = ob.onboardingDavyFavorites();
  assert.deepEqual(favorites,
    defaultCatalogs.filter(id => !ob.ONBOARDING_PACKS.popular.catalogs.includes(id)),
    "Davy's favorites are the default profile lists outside Most popular");
  for (const id of ['bible', 'lds-scripture', 'blizzard', 'dc', 'star-trek', 'studio-ghibli',
                    'dune', 'narnia', 'psych', 'seinfeld', 'x-files', 'countries', 'us-states',
                    'classic-board-games', 'radiohead', 'u2', 'nirvana', 'foo-fighters', 'bach'])
    assert(favorites.includes(id), `Davy favorite from the default profile: ${id}`);
  assert(!favorites.includes('star-wars') && !favorites.includes('the-office')
    && !favorites.includes('national-parks'),
    'favorites exclude Most popular and non-default lists');
  // Interests wizard maps interests to deduped lists.
  const fromInterests = ob.onboardingInterestCatalogs({ tv: true, family: true });
  assert(fromInterests.includes('friends') && fromInterests.includes('disney') && fromInterests.includes('pixar'),
    'TV + family interests line up matching lists');
  assert.equal(fromInterests.length, new Set(fromInterests).size, 'interest lists are deduped');
  assert.deepEqual(ob.onboardingInterestCatalogs({}), [], 'no interests, no lists yet');
  // Candidate lists per path; own = every catalog (detailed level).
  ob.onboardingState.path = 'popular';
  assert.deepEqual(ob.onboardingCandidateIds(),
    ob.ONBOARDING_PACKS.popular.catalogs.concat(favorites),
    'combined path candidates are Most popular plus Davy favorites');
  // Opening the combined path: Most popular selected, favorites off;
  // the checkbox adds/removes exactly the favorites.
  ob.onboardingSetSelected(ob.ONBOARDING_PACKS.popular.catalogs);
  assert.deepEqual(ob.onboardingDavyFavoritesState(),
    { selected: 0, total: favorites.length, all: false, some: false },
    'combined path opens with Davy favorites unselected');
  assert.equal(ob.onboardingSelectedIds().length, ob.ONBOARDING_PACKS.popular.catalogs.length,
    'combined path opens with only Most popular selected');
  ob.onboardingSetDavyFavorites(true);
  assert.equal(ob.onboardingDavyFavoritesState().all, true, 'checkbox on selects all Davy favorites');
  assert.equal(ob.onboardingSelectedIds().length,
    ob.ONBOARDING_PACKS.popular.catalogs.length + favorites.length,
    'checkbox on adds favorites on top of Most popular');
  ob.onboardingState.selected[favorites[0]] = false;
  assert.equal(ob.onboardingDavyFavoritesState().some, true,
    'unchecking one favorite makes the toggle partial');
  ob.onboardingSetDavyFavorites(false);
  assert.deepEqual(ob.onboardingSelectedIds().sort(),
    ob.ONBOARDING_PACKS.popular.catalogs.slice().sort(),
    'checkbox off removes favorites and keeps Most popular');
  ob.onboardingState.path = 'own';
  assert.equal(ob.onboardingCandidateIds().length, index.universes.length, 'pick-my-own shows every list');
  // Selection keeps only real catalogs.
  ob.onboardingSetSelected(['star-wars', 'not-a-catalog', 'disney']);
  assert.deepEqual(ob.onboardingSelectedIds().sort(), ['disney', 'star-wars'], 'selection drops unknown catalogs');
  // Onboarding Davy starts as a tiny Baby starfish and animates
  // through his changing levels, growing as he goes.
  ob.onboardingState.davyAnimStart = 1000;
  const davyHtml = ob.onboardingDavyHtml(1000, true);
  for (const src of ['assets/davy/baby_davy.webp','assets/davy/page_davy.webp','assets/davy/squire_davy.webp','assets/davy/star_knight_header.webp',
                     'assets/davy/mega_knight_davy.webp','assets/davy/music_davy.webp','assets/davy/pirate_davy.webp','assets/davy/king_davy.webp'])
    assert(davyHtml.includes(src), `onboarding Davy cycles through ${src}`);
  assert(davyHtml.indexOf('assets/davy/baby_davy.webp') < davyHtml.indexOf('assets/davy/page_davy.webp')
    && davyHtml.indexOf('assets/davy/page_davy.webp') < davyHtml.indexOf('assets/davy/king_davy.webp'),
    'onboarding Davy starts as Baby and grows through the levels in order');
  assert(davyHtml.includes('--davy-scale:0.48') && davyHtml.includes('--davy-scale:1.08'),
    'onboarding Davy starts small and grows to full size');
  assert(davyHtml.includes('--davy-cycle:18s')
    && davyHtml.includes('animation-delay:0.000s') && davyHtml.includes('animation-delay:1.200s')
    && davyHtml.includes('animation-delay:16.800s'), 'each Davy form gets its own readable slot in the loop');
  for (const label of ['Level 0<br>Baby', 'Level 3<br>Page', 'Level 6<br>Squire', 'Level 9<br>Star Knight',
                       'Level 12<br>Mega Knight', 'Level 15<br>Music', 'Level 18<br>Pirate', 'Level 21<br>King',
                       'Level 27<br>Bard', 'Level 39<br>Gray Wizard', 'Level 75<br>Paladin',
                       'Level 105<br>Dragon Tamer', 'Level 111<br>Samurai', 'Level 114<br>Egyptian Pharaoh',
                       'Level 117<br>White Wizard'])
    assert(davyHtml.includes(label), `onboarding Davy label shows ${label}`);
  assert(davyHtml.indexOf('Level 21<br>King') < davyHtml.indexOf('Level 27<br>Bard')
    && davyHtml.indexOf('Level 114<br>Egyptian Pharaoh') < davyHtml.indexOf('Level 117<br>White Wizard'),
    'onboarding Davy ladder ends Pharaoh then White Wizard final');
  assert.equal((davyHtml.match(/class="davy-sprite"/g) || []).length, 7,
    'sheet costumes in onboarding use the sprite sheet');
  assert(davyHtml.includes('White Wizard at Level 117'), 'onboarding aria label names the final costume');
  // Stage text wraps under Davy on two lines instead of spilling
  // sideways into the onboarding text beside him.
  assert(davyHtml.includes('Level 6<br>Squire'),
    'onboarding Davy stage label breaks between level and name');
  assert(!davyHtml.includes('Level 6 \u00b7 Squire'),
    'onboarding Davy stage label is not one long line');
  // Re-renders keep the phase instead of restarting at Baby.
  assert(ob.onboardingDavyHtml(2200, true).includes('animation-delay:-1.200s'),
    'onboarding Davy animation phase survives re-renders');
  // Animations off / reduced motion: one static Davy, no cycle.
  const staticHtml = ob.onboardingDavyHtml(1000, false);
  assert(staticHtml.includes('is-static') && staticHtml.includes('assets/davy/baby_davy.webp')
    && staticHtml.includes('Level 0<br>Baby') && !staticHtml.includes('assets/davy/king_davy.webp'),
    'onboarding Davy is static Baby when animations are off or reduced motion');
}
assert(html.includes('@keyframes onboarding-davy-grow') && html.includes('@keyframes onboarding-davy-label'),
  'onboarding Davy level-change animation CSS present');
assert(html.includes('.onboarding-davy{margin:0;width:108px')
  && html.includes('.onboarding-davy figcaption{position:relative;height:32px')
  && html.includes('white-space:normal;overflow-wrap:break-word'),
  'onboarding Davy stage label wraps inside his column');
assert(html.includes('onboardingDavyHtml()'), 'onboarding header uses the animated Davy');
// Back / Next controls sit at both the top and bottom of each long
// onboarding step, so Jared never has to scroll the list to continue.
for (const action of ['to-mark', 'finish', 'interests-next']) {
  assert.equal((html.match(new RegExp(`onboardingActionsHtml\\('${action}'`, 'g')) || []).length, 2,
    `onboarding ${action} controls appear at top and bottom`);
}
assert(html.includes("onboardingActionsHtml('to-mark','Next: mark what I have done',!onboardingSelectedIds().length,'top')")
  && html.includes("onboardingActionsHtml('to-mark','Next: mark what I have done',!onboardingSelectedIds().length,'bottom')"),
  'lists step has Back / Next above and below the list');
assert(html.indexOf("data-onboarding-search") < html.indexOf("'top')")
  && html.indexOf("'top')") < html.indexOf('<div class="onboarding-list">'),
  'top Back / Next sits directly above the onboarding list');
assert(html.includes('el.querySelectorAll(\'[data-onboarding-action="to-mark"]\')'),
  'both Next buttons enable/disable together with list selection');
assert(html.includes('el.querySelectorAll(\'[data-onboarding-action="interests-next"]\')'),
  'both interests Next buttons enable/disable together');

// My Catalogs is one large collapsible card (like List Controls /
// My Groups) with the picker, selected catalog summary, find
// controls, and item area as sub-tiles inside it.
assert(html.includes('<details class="dim my-catalogs-card" id="my-catalogs-card" aria-label="My Catalogs" open>'),
  'My Catalogs is a collapsible card, expanded by default');
assert(html.includes('<summary class="sechead" id="lists-header" aria-expanded="true" aria-controls="my-catalogs-body">'),
  'My Catalogs header keeps the lists-header id and aria-expanded');
assert(!html.includes('<h2 id="lists-header"'), 'old loose My Catalogs heading is gone');
{
  const cardStart = html.indexOf('id="my-catalogs-card"');
  const cardEnd = html.indexOf('<div id="main-tiles"></div>', cardStart);
  const card = html.slice(cardStart, cardEnd);
  for (const label of ['aria-label="Choose a catalog"', 'id="tabs"', 'id="tabs-expand"',
                       'id="tabs-sort"', 'id="domains-btn"', 'id="tabs-position"',
                       'Add more lists in Settings',
                       'aria-label="Selected catalog"', 'id="mode-items"', 'id="mode-stats"',
                       'id="share-open"', 'id="more-open"', 'id="summary"',
                       'aria-label="Find items"', 'id="controls"', 'id="filter"', 'id="search"',
                       'id="view-simple"', 'id="view-advanced"', 'id="details-toggle"',
                       'aria-label="Catalog items"', 'id="dims"', 'id="stats-view"'])
    assert(card.includes(label), `My Catalogs card contains ${label}`);
  assert.equal((card.match(/class="catalog-subtile/g) || []).length, 4,
    'My Catalogs card has four sub-tiles');
  assert(card.indexOf('id="tabs"') < card.indexOf('id="mode-items"') &&
         card.indexOf('id="summary"') < card.indexOf('id="controls"') &&
         card.indexOf('id="controls"') < card.indexOf('id="dims"'),
    'My Catalogs sub-tiles keep the existing order');
}
for (const label of ['function expandMyCatalogs()', 'function applyMyCatalogsPref()',
                     'function syncMyCatalogsToggle()',
                     "head.setAttribute('aria-expanded',String(!!card.open))",
                     'myCatalogsOpen:true', 'prefs.myCatalogsOpen=!!card.open',
                     'applyMyCatalogsPref();\n'])
  assert(html.includes(label), `My Catalogs collapse wiring: ${label}`);
assert((html.match(/expandMyCatalogs\(\);/g) || []).length >= 4,
  'score card, onboarding finish, API add, and Davy Drop expand My Catalogs first');
assert(html.includes('.catalog-subtile:has(>#controls[hidden]){display:none}'),
  'find-items sub-tile hides itself in Stats view');
// Stats and Filter are icon-only (Jared): no visible words, but the
// names stay for screen readers and tooltips. Items keeps its word.
assert(html.includes('<button class="btn iconbtn" id="mode-stats" type="button" role="tab" aria-selected="false" aria-label="Stats" title="Stats"><span class="ms" aria-hidden="true">bar_chart</span></button>'),
  'Stats button is icon-only with aria-label and title');
assert(!html.includes('bar_chart</span> Stats</button>'),
  'visible Stats word is gone from the view switch');
assert(html.includes('checklist</span> Items</button>'),
  'Items button keeps its word');
assert(html.includes('<span class="filterwrap" id="filter-wrap" data-active="false" title="Filter"><span class="ms" aria-hidden="true">filter_alt</span><select id="filter" aria-label="Filter items" title="Filter">'),
  'filter select carries a filter icon, no visible Filter word');
assert(html.includes("filterWrap&&filterWrap.dataset)filterWrap.dataset.active=String(filter!=='all')") &&
       html.includes('.filterwrap[data-active=true] .ms{color:var(--steel)'),
  'filter icon highlights when a filter is active');
// Sort is icon-only too (Jared): a sort-icon button opening a menu,
// no visible Sort word in the closed control.
assert(html.includes('<button class="btn iconbtn" id="tabs-sort" type="button" data-active="false" aria-haspopup="menu" aria-expanded="false" aria-controls="tabs-sort-menu" aria-label="Sort lists" title="Sort lists"><span class="ms" aria-hidden="true">sort</span></button>'),
  'Sort button is icon-only with aria-label and title');
assert(!html.includes('<option value="default">Sort</option>') && !html.includes('<select id="tabs-sort"'),
  'visible Sort word / native sort select is gone');
assert(['default','az','za','most','least'].every(v=>html.includes('role="menuitemradio"')&&html.includes('data-sort="'+v+'"')),
  'sort menu offers Default, A-Z, Z-A, High to Low, Low to High as menuitemradios');
assert(html.includes("item.setAttribute('aria-checked',String(selected))") &&
       html.includes("_ts.setAttribute('aria-label','Sort lists, current: '+label)") &&
       html.includes("ev.key==='ArrowDown'") && html.includes("ev.key==='Escape'"),
  'sort menu shows current choice and supports keyboard navigation');
assert(html.includes('#tabs-sort{width:44px;height:44px;min-width:44px;min-height:44px}') &&
       html.includes('.sortmenu{position:absolute;') &&
       html.includes('max-width:calc(100vw - 32px)'),
  'sort icon is a 44px target and its menu fits phone widths');
// Current Profile (and the other main-page tiles) stay OUTSIDE the
// My Catalogs card: placeTiles anchors the top-tile container on the
// card itself. Anchoring on #lists-header (now the card summary)
// inserted the container inside the card, profile included.
assert(html.includes("var catalogsCard=document.getElementById('my-catalogs-card');"),
  'placeTiles anchors top tiles on the My Catalogs card');
assert(html.includes('catalogsCard.parentNode.insertBefore(topEl,catalogsCard)'),
  'top tiles are inserted before the My Catalogs card, not inside it');
assert(!html.includes("var anchor=document.getElementById('lists-header')"),
  'placeTiles no longer anchors on the lists-header summary');
{
  const cardStart = html.indexOf('id="my-catalogs-card"');
  const cardEnd = html.indexOf('<div id="main-tiles"></div>', cardStart);
  const card = html.slice(cardStart, cardEnd);
  for (const outside of ['id="profilecard"', 'id="what-is-app-tile"',
                         'id="onboarding-tile"', 'id="main-tiles-top"',
                         'id="main-groups"', 'aria-label="Community"',
                         'id="settings-list-controls"'])
    assert(!card.includes(outside), `${outside} is not inside the My Catalogs card`);
  assert(html.indexOf('id="what-is-app-tile"') < html.indexOf('id="profilecard"') &&
         html.indexOf('id="profilecard"') < html.indexOf('id="onboarding-tile"') &&
         html.indexOf('id="onboarding-tile"') < cardStart &&
         html.indexOf('id="main-tiles-top"') < cardStart &&
         cardEnd > cardStart,
    'static order: What is this app?, profile, onboarding, top tiles, then My Catalogs, then bottom tiles');
}

// Both "Leave all groups" buttons stay wired: Manage Groups
// (data-group-leave-all, inside #groups) and Profile & Recovery
// (data-leave-all-groups, outside #groups) share leaveAllGroups().
// PR #64 dropped the Profile & Recovery handler, leaving a dead button.
assert(html.includes('data-leave-all-groups>') &&
       html.includes("ev.target.closest('[data-leave-all-groups]')") &&
       html.includes('if(btn)leaveAllGroups(btn);'),
  'Profile & Recovery Leave all groups button has a click handler');
assert(html.includes('data-group-leave-all>Leave all groups</button>') &&
       html.includes("ev.target.closest('[data-group-leave-all]')") &&
       html.includes('if(leaveAll){leaveAllGroups(leaveAll);return}'),
  'Manage Groups Leave all groups button has a click handler');
assert(html.includes('function leaveAllGroups(btn){') &&
       html.includes("groupAction({action:'leave-all'},btn,'Left all groups.');") &&
       html.includes("'Leave all '+groupState.myGroups.length+' group(s)? You can Request to Join again later.'"),
  'leave-all confirmation and server action are shared by both buttons');

// Dark mode trial: MD3 neutral dark gray like muse.ai, blue primary,
// red/green/blue highlights only, light mode untouched.
assert(html.includes('--md-background:#0f0f0f') && html.includes('--md-surface:#171717') &&
       html.includes('--md-surface-container-low:#1c1c1c') &&
       html.includes('--md-surface-container:#232323') &&
       html.includes('--md-surface-container-high:#2c2c2c') &&
       html.includes('--md-surface-container-highest:#383838') &&
       html.includes('--md-on-surface:#f5f5f5') &&
       html.includes('--md-on-surface-variant:#bdbdbd') &&
       html.includes('--md-primary:#1e6fd9') &&
       html.includes('--md-on-primary:#ffffff') && html.includes('--md-outline:#737373') &&
       html.includes('--md-outline-variant:#3d3d3d') &&
       html.includes('--md-error:#ffb4ab'),
  'dark mode uses MD3 neutral dark gray surfaces and blue primary tokens');
assert(!html.includes('--md-background:#020712') && !html.includes('--md-surface:#040d1a') &&
       !html.includes('--md-background:#040a18') && !html.includes('--md-background:#02050a') &&
       !html.includes('--md-background:#07111f') && !html.includes('--md-surface:#0d1b2e') &&
       !html.includes('--md-on-surface-variant:#a9bccd') && !html.includes('--md-outline-variant:#243d59'),
  'previous dark-blue and navy dark palettes are gone');
assert(html.includes('--bg:#f7f1e3;--surface:#fffaf0;--surface-2:#efe4cf;--text:#10325c;--dim:#3d628c') &&
       html.includes('--accent:#3b5b7c'),
  'light mode palette is unchanged');
assert(!html.includes('--bg:#070709') && !html.includes('#4b739c'),
  'old near-black dark palette and scattered selected-state hex are gone');
assert(html.includes('--rgb-r:#ff453a;--rgb-g:#30d158;--rgb-b:#2f8cff') &&
       html.includes("color:'#ff453a'") && html.includes("color:'#30d158'") &&
       html.includes("color:'#2f8cff'") &&
       !html.includes('#ff3b30') && !html.includes('#34c759') && !html.includes('#0a84ff'),
  'RGB values are identical in light and dark mode');
assert(html.includes(":root[data-theme='dark'] .rgb-r{--score-ink:#ff6961}") &&
       html.includes(":root[data-theme='dark'] .rgb-g{--score-ink:#4ade80}") &&
       html.includes(":root[data-theme='dark'] .rgb-b{--score-ink:#4d9fff}"),
  'dark score ink is lighter true red/green/blue for contrast');
assert(html.includes(":root[data-theme='dark'] label:has(#rgb-r)>span{background:#ff453a!important}") &&
       html.includes(":root[data-theme='dark'] #rgb-g{accent-color:#30d158!important}") &&
       html.includes(":root[data-theme='dark'] .wordmark-o circle:nth-of-type(2){stroke:#2f8cff}") &&
       html.includes(":root[data-theme='dark'] .wordmark-o circle:nth-of-type(3){stroke:#30d158}") &&
       html.includes(":root[data-theme='dark'] .wordmark-o circle:nth-of-type(4){stroke:#ff453a}") &&
       html.includes("['#ff453a','#30d158','#2f8cff'"),
  'dark slider dots, wordmark, and confetti keep red/green/blue');
assert(html.includes('background:var(--md-primary-container);border-color:var(--md-primary);color:var(--md-on-primary-container)') &&
       html.includes("outline:3px solid var(--md-primary)"),
  'dark selected states and focus rings use primary tokens');
assert(html.includes('#davy-drop .davy-drop-controls [data-drop-choice=yes]{background:linear-gradient(150deg,var(--game-g),var(--game-g-deep))') &&
       html.includes('#davy-drop .davy-drop-controls [data-drop-choice=maybe]{background:linear-gradient(150deg,var(--game-b),var(--game-b-deep))') &&
       html.includes('#davy-drop .davy-drop-controls [data-drop-choice=notnow]{background:linear-gradient(150deg,var(--game-r),var(--game-r-deep))') &&
       html.includes('#davy-battle .davy-battle-controls [data-battle-choice=yes]{background:linear-gradient(150deg,var(--game-g),var(--game-g-deep))') &&
       html.includes('#davy-battle .davy-battle-controls [data-battle-choice=maybe]{background:linear-gradient(150deg,var(--game-b),var(--game-b-deep))') &&
       html.includes('#davy-battle .davy-battle-controls [data-battle-choice=no]{background:linear-gradient(150deg,var(--game-r),var(--game-r-deep))'),
  'Davy game choices are green/blue/red, identical in light and dark');
assert(!html.includes('#14b8a6') && !html.includes('#2dd4bf') && !html.includes('#5eead4') &&
       !html.includes('#fbbf24') && !html.includes('#f59e0b') && !html.includes('#fde68a') &&
       html.includes('--md-success:#30d158') && html.includes('--md-warning:#ff6961') &&
       html.includes('--md-info:#4d9fff') &&
       html.includes(":root[data-theme='dark'] .bar>i{background:linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%)}") &&
       html.includes('border-image:linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%) 1'),
  'dark highlights are red/green/blue with no turquoise or yellow theme additions');
assert(!html.includes('linear-gradient(90deg,var(--rgb-r),var(--rgb-g),var(--rgb-b))') &&
       (html.split('linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%)').length-1)===5,
  'RGB gradients stretch pure red/green/blue bands with narrow blends, not a rainbow');
assert(html.includes("header.topbar{border-bottom:2px solid transparent;border-image:linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%) 1}") &&
       html.includes('.bar>i{background:linear-gradient(90deg,var(--rgb-r) 0 30%,var(--rgb-g) 38% 62%,var(--rgb-b) 70% 100%)}') &&
       !html.includes('#334f6d 0%,#38bdf8 45%,#34d399 75%,#f472b6 100%') &&
       !html.includes('rgba(56,189,248,.55) 28%,rgba(52,211,153,.48) 50%,rgba(244,114,182,.5) 72%') &&
       !html.includes('rgba(56,189,248,.1) 50%,rgba(244,114,182,.1)'),
  'light mode header line, progress bar, and chip use red/green/blue, no cyan/pink bar gradient');
assert(html.includes("if(typeof applyRgbTheme==='function'){try{applyRgbTheme()}catch(e){}}"),
  'theme toggle repaints RGB-derived colors immediately');

// story-arc is on every Marvel comic entry, so its chip says nothing:
// hide it (data field kept), keep distinguishing formats like series.
{
  const m = html.match(/function displayFormat\(e\)\{[\s\S]*?\n\}/);
  assert(m, 'displayFormat helper present');
  const displayFormat = new Function(`${m[0]}; return displayFormat;`)();
  assert.equal(displayFormat({format:'story-arc'}), '', 'story-arc chip hidden');
  assert.equal(displayFormat({format:'Story_Arc'}), '', 'story_arc variant hidden');
  assert.equal(displayFormat({format:'story arc'}), '', 'story arc variant hidden');
  assert.equal(displayFormat({format:'series'}), 'series', 'series format still shown');
  assert.equal(displayFormat({format:'graphic-novel'}), 'graphic-novel', 'graphic-novel format still shown');
  assert.equal(displayFormat({}), '', 'no format, no chip');
  assert(!html.includes("+(e.format?' <span class=\"tag\">'+esc(e.format)+'</span>':'')"),
    'list rows no longer render raw format chip');
  assert(html.includes('var hasFormat=dim.entries.some(function(e){return !!displayFormat(e)});'),
    'Advanced Format column only appears for visible formats');
}

// Davy games fit standard phones (320-430px, short landscape) and use
// identical RGB colors in light and dark.
{
  const battle3d = readFileSync(new URL('../davy-battle-3d.html', import.meta.url), 'utf8');
  assert(html.includes('viewport-fit=cover') && battle3d.includes('viewport-fit=cover'),
    'both pages opt into safe-area insets');
  assert(!battle3d.includes('user-scalable=no') && !battle3d.includes('maximum-scale'),
    '3D page does not block pinch zoom');
  assert(html.includes('#davy-drop,#davy-battle{top:max(8px,env(safe-area-inset-top))') &&
         html.includes('max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px)') &&
         html.includes('overflow-x:hidden;-webkit-overflow-scrolling:touch'),
    'game overlays respect safe areas and dynamic viewport height with vh fallback');
  assert(html.includes('@media (max-width:430px)') && html.includes('@media (max-width:360px)') &&
         html.includes('@media (max-height:500px)') &&
         html.includes('.davy-battle-roster{grid-template-columns:minmax(0,1fr)}') &&
         html.includes('grid-template-columns:repeat(3,minmax(0,1fr))'),
    'game layouts shrink for small and short phone screens without overflow');
  assert(html.includes('.davy-battle-choicebtns .btn{min-height:44px') &&
         html.includes('.davy-drop-quit{flex:none;min-height:44px;min-width:44px}') &&
         html.includes('.davy-drop-actions .btn{min-height:44px}'),
    'game touch targets are at least 44px');
  assert(html.includes('--game-r:#ff453a') && html.includes('--game-g:#30d158') &&
         html.includes('--game-b:#2f8cff') &&
         !html.includes(":root[data-theme='dark'] .dd-c") &&
         !html.includes('DAVY_BLOCK_COLORS_DARK') &&
         html.includes("var DAVY_BLOCK_COLORS=['light red','red','light green','green','light blue','blue','pale blue']") &&
         html.includes("var colors=['#ff453a','#30d158','#2f8cff','#ff8a80','#7ee2a0','#7db4ff']"),
    'Davy blocks and confetti use one RGB palette in both themes');
  for (const hex of ['#ffd23f','#e8a400','#38bdf8','#06b6d4','#2dd4bf','#f59e0b']) {
    assert(!html.includes(hex) && !battle3d.includes(hex),
      `no yellow/turquoise game theme color ${hex} in either game page`);
  }
  assert(battle3d.includes("localStorage.getItem('progression-theme-v1')") &&
         battle3d.includes(":root[data-theme='dark']") &&
         battle3d.includes('--game-r:#ff453a') && battle3d.includes('--game-g:#30d158') &&
         battle3d.includes('--game-b:#2f8cff') &&
         battle3d.includes('.battle-btn.maybe{background:linear-gradient(150deg,var(--game-b),var(--game-b-deep))') &&
         battle3d.includes('const RGB = { r:0xff453a, g:0x30d158, b:0x2f8cff'),
    '3D arena follows app light/dark theme with identical RGB accents');
  assert(battle3d.includes('env(safe-area-inset-bottom)') &&
         battle3d.includes('max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px)') &&
         battle3d.includes('minmax(min(100%,230px),1fr)') &&
         battle3d.includes('@media (max-width:430px)') &&
         battle3d.includes('@media (max-height:500px)') &&
         battle3d.includes('-webkit-backdrop-filter:blur(10px)') &&
         battle3d.includes("window.addEventListener('orientationchange'") &&
         battle3d.includes('window.visualViewport.addEventListener'),
    '3D HUD fits small/short screens, safe areas, and orientation changes');
  // Layout math at the narrowest standard phone width (320 CSS px):
  // overlay inset 8 + padding 10 each side leaves 284px; 3 columns
  // with 8px gaps are ~89px, above the 58px block minimum at 360px.
  const inner320 = 320 - 16 - 20;
  assert(Math.floor((inner320 - 16) / 3) >= 58, '320px board columns fit block minimum');
  assert(320 - 20 >= 230, '320px 3D roster column fits modal padding');
}

// Sub-item completion dates: songs, episodes, chapters, movements, and
// contributed sub-items get First / Last / Times meta like items, and a
// completed parent no longer strikes through unchecked sub-items.
{
  const cmStart = html.indexOf('/* completion-meta-helpers:start */');
  const cmEnd = html.indexOf('/* completion-meta-helpers:end */');
  assert(cmStart >= 0 && cmEnd > cmStart, 'completion meta helpers present');
  const { completionMetaOnCheck, validMetaEdit } = new Function(
    html.slice(cmStart, cmEnd) + '; return {completionMetaOnCheck, validMetaEdit};')();
  const smStart = html.indexOf('/* sync-merge-helpers:start */');
  const smEnd = html.indexOf('/* sync-merge-helpers:end */');
  const { mergeMetaMaps } = new Function(
    html.slice(smStart, smEnd) + '; return {mergeMetaMaps};')();

  // First check of a song / episode / chapter stamps today, Times 1.
  for (const k of ['coldplay/albums/parachutes/track-1',
                   'star-wars/tv-streaming/clone-wars/s1e1',
                   'dune/books/dune/chapter-1']) {
    assert.deepEqual(completionMetaOnCheck(undefined, '2026-12-30', false),
      {times: 1, firstDate: '2026-12-30', lastDate: '2026-12-30'}, `first check stamps ${k}`);
  }
  // Existing partial meta is preserved, missing fields filled.
  assert.deepEqual(completionMetaOnCheck({firstDate: '2000-12-01'}, '2026-12-30', false),
    {firstDate: '2000-12-01', times: 1, lastDate: '2026-12-30'});
  // Recheck after uncheck counts a repeat; re-asserting a checked row
  // (select-all / season-all / sync / render) never double counts.
  const prior = {times: 2, firstDate: '2000-12-01', lastDate: '2020-01-01'};
  assert.deepEqual(completionMetaOnCheck(prior, '2026-12-30', false),
    {times: 3, firstDate: '2000-12-01', lastDate: '2026-12-30'}, 'explicit recheck increments');
  assert.deepEqual(completionMetaOnCheck(prior, '2026-12-30', true), prior, 'already-checked does not increment');
  assert.deepEqual(completionMetaOnCheck(prior, '2026-12-30', undefined), prior, 'omitted wasChecked does not increment');

  // Edit validation: Last >= First, Times >= 1 while checked, bad
  // input reverts (null), valid edits persist.
  assert.equal(validMetaEdit(prior, 'lastDate', '1999-01-01', true), null, 'Last before First rejected');
  assert.equal(validMetaEdit(prior, 'firstDate', '2021-01-01', true), null, 'First after Last rejected');
  assert.equal(validMetaEdit(prior, 'times', '0', true), null, 'Times 0 while checked rejected');
  assert.equal(validMetaEdit(prior, 'times', 'abc', true), null, 'non-numeric Times rejected');
  assert.equal(validMetaEdit(prior, 'firstDate', 'not-a-date', true), null, 'bad date rejected');
  assert.deepEqual(validMetaEdit(prior, 'times', '5', true), {...prior, times: 5}, 'valid Times edit');
  assert.deepEqual(validMetaEdit(prior, 'lastDate', '2026-12-30', true),
    {...prior, lastDate: '2026-12-30'}, 'valid Last edit');
  assert(html.includes('if(!cur){render();return} /* invalid edit reverts to stored meta */'),
    'invalid meta edit reverts in the handler');

  // Sync merge: sub-item meta unions (earliest First, latest Last, max
  // Times) and survives uncheck; server meta for an unchecked item is
  // still dropped so reset cannot resurrect it.
  const song = 'coldplay/albums/parachutes/track-1';
  const ep = 'star-wars/tv-streaming/clone-wars/s1e1';
  const album = 'coldplay/albums/parachutes';
  assert.deepEqual(
    mergeMetaMaps(
      {[song]: {times: 2, firstDate: '2000-12-01', lastDate: '2020-01-01'}},
      {[song]: {times: 3, firstDate: '2001-01-01', lastDate: '2026-12-30'},
       [ep]: {times: 1, firstDate: '2026-01-01', lastDate: '2026-01-01'},
       [album]: {times: 9}},
      []),
    {[song]: {times: 3, firstDate: '2000-12-01', lastDate: '2026-12-30'},
     [ep]: {times: 1, firstDate: '2026-01-01', lastDate: '2026-01-01'}},
    'unchecked sub-item meta merges and survives; unchecked item meta dropped');
  assert(html.includes('meta=mergeMetaMaps(meta,res.data.meta||{},progressKeyList(progress))') &&
         html.includes('meta=mergeMetaMaps(meta,d.meta||{},progressKeyList(progress))') &&
         !html.includes('Object.assign(meta,'),
    'private pulls merge meta instead of overwriting it');

  // Controls render in all three sub-item row builders (MusicBrainz /
  // Apple songs, TVmaze episodes, contributed chapters / movements /
  // sub-items), Dates mode only, keyed by the sub-item progress key.
  assert.equal((html.match(/subItemMetaHtml\(k\)/g) || []).length, 4,
    'sub-item meta controls in song, episode, and generic sub-item rows');
  assert(html.includes("if(typeof detailsMode==='undefined'||!detailsMode)return '';") &&
         html.includes('class="item-meta subitem-meta"') &&
         html.includes('data-field="firstDate"') && html.includes('.subitem-meta{'),
    'compact sub-item date controls follow the item Dates UX');
  // Checking stamps through the shared handler with the prior state.
  assert(html.includes('stampDone(k,wasChecked)') &&
         html.includes('stampDone(k,was)') &&
         html.includes('function stampDone(k,wasChecked){meta[k]=completionMetaOnCheck(meta[k],todayStr(),wasChecked)}'),
    'checkbox, select-all, and season-all stamp with wasChecked');
  // Parent complete must not strike unchecked sub-items.
  assert(html.includes('li.done>.item-main>label{color:var(--dim);text-decoration:line-through}') &&
         html.includes('details.sublist li.subitem:not(.done)>.item-main>label{color:var(--text);text-decoration:none}') &&
         html.includes('table.advtable tr.done td.titlecell>label{text-decoration:line-through}') &&
         !html.includes('li.done label{'),
    'strikethrough scoped to the checked row own label');
  // Meta store is shared, so export/import/snapshot/reset carry it.
  assert(html.includes('payload={v:2,progress:progress,meta:meta') &&
         html.includes("meta=(obj.meta&&typeof obj.meta==='object'"),
    'export/import carry the shared meta store including sub-items');
  // Profile/Davy/section headers use primary text color (white in
  // dark, dark in light), never link blue; links keep steel.
  assert(html.includes('.profile-subtile-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;min-width:0;color:var(--text)}') &&
         html.includes('.profile-subtile-head h3 .ms{color:inherit}') &&
         html.includes('details.davy-section>summary.davy-section-head{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;list-style:none;-webkit-tap-highlight-color:transparent;font-weight:800;min-width:0;color:var(--text)}') &&
         html.includes('.sechead .ms,details.setsec>summary .ms{font-size:20px;color:inherit}') &&
         html.includes('a{color:var(--steel)}'),
    'subtile/section header text and icons match primary text, links stay blue');

  // Series branches (Mandalorian feedback): grouped season entries render
  // under one series header with a parent checkbox; seasons nested and
  // visible by default like every grouped show, tap name to collapse;
  // parent is not an entry so counts are unchanged.
  assert(html.includes('function entryGroup(e)') && html.includes('function seriesGroupHeadHtml(u,dim,group,filtered)') &&
         html.includes('data-group-all=') && html.includes('data-group-toggle=') &&
         html.includes('aria-expanded=') && html.includes("data-indeterminate=\"1\""),
    'series branch header with parent checkbox, toggle, indeterminate');
  assert(html.includes("(grp&&!grpOpen?' hidden':'')") && html.includes("(grp2&&!grpOpen2?' hidden':'')") &&
         html.includes('var open=!closedSeriesGroups[gk]') &&
         html.includes('closedSeriesGroups[gk]=1'),
    'seasons nested visible by default, tap name collapses');
  assert(!html.includes('times-pill') && !html.includes('Times Complete') &&
         !html.includes('data-field="times"') && !html.includes('subItemTimesPill'),
    'no times-clicked count display anywhere (internal meta kept)');
  assert(html.includes("ev.target.closest('input[type=checkbox][data-group-all]')") &&
         html.includes('entryGroup(e)===gname') && html.includes('stampDone(k,was)'),
    'parent checkbox checks/unchecks all seasons with date stamping');
  // Grouping logic itself: explicit group field and Title Season N pattern.
  const gStart = html.indexOf('var closedSeriesGroups={};');
  const gEnd = html.indexOf('function renderDimContent');
  const { entryGroup, entrySublabel } = new Function(
    html.slice(gStart, gEnd) + '; return {entryGroup, entrySublabel};')();
  assert.equal(entryGroup({title:'The Mandalorian Season 2', group:'The Mandalorian'}), 'The Mandalorian');
  assert.equal(entryGroup({title:'Attack on Titan Season 3'}), 'Attack on Titan', 'Season N pattern groups');
  assert.equal(entryGroup({title:'Doctor Who Season 1 (2024)'}), 'Doctor Who', 'Season N with year groups');
  assert.equal(entryGroup({title:'Star Wars Rebels'}), '', 'single-entry show ungrouped');
  assert.equal(entrySublabel({title:'The Mandalorian Season 2', group:'The Mandalorian', sublabel:'Season 2'}), 'Season 2');
  assert.equal(entrySublabel({title:'Attack on Titan Season 3'}), 'Season 3');
  // Data: Mandalorian seasons are flat entries (no group/sublabel), matching other streaming entries.
  const swTv = JSON.parse(readFileSync(new URL('../data/star-wars/tv.json', import.meta.url), 'utf8'));
  const mando = swTv.entries.filter(e => e.title.startsWith('The Mandalorian Season '));
  assert.equal(mando.length, 3, 'three Mandalorian season entries present');
  assert(mando.every(e => !e.group && !e.sublabel), 'Mandalorian season entries are flat like other streaming rows');
  assert.equal(swTv.entries.filter(e => e.title === 'Star Wars Rebels').length, 1, 'Rebels one entry');

  // Free Play Games: under Progression scores, gold bronze raised-star faint-P coin balance in section header, none on game card.
  assert(html.includes('function gamesScoresHtml') &&
         html.includes('Free Play Games') && !html.includes('Games &amp; Scores') &&
         html.includes('No lists needed.') && !html.includes('Winning earns FP coins') &&
         html.includes('data-free-play-open') &&
         html.includes('<h3>Soda Alchemy</h3>') && !html.includes('Bubble Rivals') &&
         html.includes("free-play/fizz-academy/index.html") &&
         !html.includes('<p>Soda alchemy</p>') &&
         html.includes('Progress Coins for accomplishments: first clear 25, 3 stars 15, Hard clear 15, finale 100. Rounds pay Fizz Coins inside the game. Davy games pay too: Drop 20, Battle 30, Glyph 20. Repeats pay less. Daily cap 300 shared.') && !html.includes('Win a round:') && !html.includes('Win a level:') &&
         html.includes('fpBalanceHtml(p,\'fp-balance-head\')') &&
         html.includes('.fp-coin{') && html.includes('conic-gradient(from 210deg,#fff0b3') && html.includes('#96620f') && !html.includes('0 3px 0 #8a5a12') && html.includes("content:'P'") && html.includes('color:#9c6410') && html.includes('width:1.9em'),
    'Free Play Games header gold bronze raised-star faint-P coin balance, Soda Alchemy title');
  assert(html.includes('<strong>Soda Alchemy</strong>') && !html.includes('btn-label') && html.includes('aria-label="Open game in new tab"'),
    'single overlay bar Soda Alchemy, icon-only open/close');
  assert(html.includes('btn fp-play-bubble') && html.includes('.fp-play-bubble{') && html.includes('#ff4fa3') && html.includes('.fp-play-bubble{width:40px;height:40px;') && html.includes('border:none;outline:none') && !html.includes('#18c8c0') && html.includes('aria-label="Play Soda Alchemy"') && !html.includes('play_arrow</span> Play'), 'card Play smaller pink bubble, no outline, triangle icon only');
  assert(!/coming soon|future ideas|more games|future games/i.test(html),
    'no references to games not made yet in UI copy');
  {
    const fizz = readFileSync(new URL('../free-play/fizz-academy/index.html', import.meta.url), 'utf8');
    assert(!/future levels|pressure panic|constellation bottles|backstage escape|valve duet|rhythm fizz|supporting cast \(future\)|costume unlocks/i.test(fizz),
      'embedded Fizz Academy has no unmade-game references');
    assert(!fizz.includes('.embedded header.nav{display:none}') && fizz.includes('window.self !== window.top'),
      'embedded game keeps its own header bar below the slim overlay strip');
  }
  assert(html.indexOf("data-profile-subtile=\"scores\"") > 0 &&
         html.indexOf('gamesScoresHtml(typeof prefs') > html.indexOf("data-profile-subtile=\"scores\"") &&
         html.indexOf('gamesScoresHtml(typeof prefs') < html.indexOf("subtileShown('categories')"),
    'Free Play Games sits under Progression scores, before Category subscores');
  assert(html.includes('Open game in new tab') && html.includes('fp-frame-fallback'),
    'game overlay has open-in-new-tab fallback if iframe fails');
  {
    const mw = readFileSync(new URL('../functions/_middleware.js', import.meta.url), 'utf8');
    assert(mw.includes("url.pathname.startsWith('/free-play/') ? 'SAMEORIGIN' : 'DENY'"),
      'middleware frames /free-play/ same-origin, DENY elsewhere');
    const hdrs = readFileSync(new URL('../_headers', import.meta.url), 'utf8');
    assert(hdrs.includes('/free-play/*') && hdrs.includes('X-Frame-Options: SAMEORIGIN'),
      '_headers same-origin exception for /free-play/*');
  }
  assert(html.includes("ev.origin!==window.location.origin") &&
         html.includes("d.type!=='fizz-academy-win'"),
    'win postMessage accepted same-origin only');
  assert(html.includes("d.type==='fizz-academy-go-home'") && html.includes('{freePlayClose();return}'),
    'game Home pressed on its home screen closes the overlay like the Close button');
  assert(html.includes('data-free-play-close') && html.includes("ov.hidden=true"),
    'Free Play Games overlay close button');
  // Exiting the game must stop it: close unloads + removes the iframe,
  // reopen creates a fresh frame. Hiding alone left music/game running.
  assert(html.includes('function freePlayStopFrame') &&
         html.includes("fr.src='about:blank'") &&
         html.includes('fr.remove()') &&
         html.includes("doc.querySelectorAll('audio,video')") &&
         html.includes('media[i].pause()') &&
         html.includes("document.createElement('iframe')"),
    'close pauses media, blanks src, removes iframe; open recreates it');
  {
    const segStart = html.indexOf('var freePlayLoadTimer');
    const segEnd = html.indexOf("if(typeof document!=='undefined'&&document.addEventListener)", segStart);
    assert(segStart > 0 && segEnd > segStart, 'free play open/close segment found');
    let frame = null, paused = 0, focusSel = '';
    const closeBtn = { focus() {} };
    const overlay = { hidden: true, querySelector: () => closeBtn,
      appendChild(el) { frame = el; el.parentNode = overlay; } };
    const fallback = { hidden: true };
    function makeFrame() {
      return { id: '', title: '', attrs: {}, parentNode: null, onload: null,
        contentDocument: { querySelectorAll: () => [{ pause() { paused++; } }] },
        setAttribute(k, v) { this.attrs[k] = v; if (k === 'src') this.src = v; },
        getAttribute(k) { return this.attrs[k] || null; },
        removeAttribute(k) { delete this.attrs[k]; },
        remove() { if (frame === this) frame = null; this.parentNode = null; } };
    }
    frame = makeFrame(); frame.parentNode = overlay;
    const fakeDoc = {
      getElementById(id) {
        if (id === 'free-play-overlay') return overlay;
        if (id === 'free-play-frame') return frame;
        if (id === 'fp-frame-fallback') return fallback;
        return null;
      },
      createElement(tag) { assert.equal(tag, 'iframe'); return makeFrame(); }
    };
    const h = new Function('document', 'renderFreePlay', 'gameFocusReturn', 'setTimeout', 'clearTimeout',
      html.slice(segStart, segEnd) + ';return {freePlayOpen, freePlayClose};')(
      fakeDoc, () => {}, sel => { focusSel = sel; }, () => 1, () => {});
    const firstFrame = frame;
    h.freePlayOpen();
    assert.equal(overlay.hidden, false, 'overlay opens');
    assert.equal(frame.attrs.src, 'free-play/fizz-academy/index.html', 'game loads on open');
    h.freePlayClose();
    assert.equal(overlay.hidden, true, 'overlay hides on close');
    assert.equal(paused, 1, 'game media paused on close');
    assert.equal(firstFrame.src, 'about:blank', 'iframe src blanked on close');
    assert.equal(frame, null, 'iframe node removed on close, game stopped');
    assert.equal(focusSel, '[data-free-play-open]', 'focus returns to Play');
    h.freePlayOpen();
    assert(frame && frame !== firstFrame, 'reopen creates a fresh iframe');
    assert.equal(frame.attrs.src, 'free-play/fizz-academy/index.html', 'reopen loads game fresh');
    h.freePlayClose();
    assert.equal(frame, null, 'second close removes frame again');
  }
  {
    const coinShopCode = readFileSync(new URL('../src/shop/coin-shop.js', import.meta.url), 'utf8');
    assert(coinShopCode.includes('var FP_DAILY_CAP'), 'FP coin helpers found in src/shop/coin-shop.js');
    const h = new Function(coinShopCode + ';return {fpCoinsBalance,fpAwardCoins,fpAwardWinOnce,fpAwardGame,fpSpendOnce,mergeFpCoins,fpCoinsHtml,fpBalanceHtml,gamesScoresHtml,shopBuy,shopCostumePrice,coinShopHtml,shopTitleLabel,SHOP_BOOSTS,SHOP_TITLES};')();
    const fp = {};
    let r = h.fpAwardCoins(fp, 1, 3, '2026-12-31');
    assert.equal(r.awarded, 55, 'round 1 win 40 base + 3 stars x5');
    assert.equal(fp.fpCoins, 55, 'balance stored in prefs');
    r = h.fpAwardCoins(fp, 2, 2, '2026-12-31');
    assert.equal(r.awarded, 60, 'round 2 win 50 base + 2 stars x5');
    r = h.fpAwardCoins(fp, 3, 3, '2026-12-31');
    assert.equal(r.awarded, 75, 'round 3 win 60 base + 3 stars x5');
    assert.equal(fp.fpCoins, 190, 'full level of rounds with stars');
    r = h.fpAwardCoins(fp, 1, 3, '2026-12-31');
    assert.equal(r.awarded, 27, 'same round same day repeat pays half');
    assert.equal(r.repeat, true, 'repeat flagged');
    for (let i = 0; i < 30 && fp.fpCoins < 300; i++) h.fpAwardCoins(fp, (i % 3) + 1, 3, '2026-12-31');
    assert.equal(fp.fpCoins, 300, 'daily cap 300 stops awards');
    r = h.fpAwardCoins(fp, 3, 3, '2026-12-31');
    assert.equal(r.awarded, 0, 'at cap pays nothing');
    assert.equal(r.capped, true, 'capped flagged');
    {
      // Accomplishment payouts (Soda Alchemy): a first-clear event
      // run through the parent's award function pays its flat
      // amount exactly once - the execution regression for the
      // "not earning any gold" report (game meter stuck at 0).
      const ap = { fpCoins: 0, fpEarned: [], fpSeenWins: [], fpSeenSpends: [], fpSpent: 0 };
      const ev = { id: 'accomp-firstClear-1-test1', type: 'fizz-academy-win', game: 'fizz-academy', accomplishment: 'firstClear', amount: 25, level: 1, round: 0, gameLevel: 1, stars: 0, allCleared: false, score: 500 };
      const ar = h.fpAwardWinOnce(ap, ev, '2027-01-01');
      assert.equal(ar.awarded, 25, 'first clear accomplishment pays 25');
      assert.equal(ar.accomplishment, 'firstClear', 'award marked as accomplishment');
      assert.equal(ap.fpCoins, 25, 'fpCoins increases on first clear');
      assert.equal(h.fpAwardWinOnce(ap, ev, '2027-01-01'), null, 'repeat accomplishment event does not double-pay');
      assert.equal(ap.fpCoins, 25, 'balance unchanged after repeat event');
      const ar3 = h.fpAwardWinOnce(ap, { ...ev, id: 'accomp-threeStar-1-test2', accomplishment: 'threeStar', amount: 15, stars: 3 }, '2027-01-01');
      assert.equal(ar3.awarded, 15, 'three-star accomplishment pays 15');
      assert.equal(ap.fpCoins, 40, 'accomplishments stack');
      const arf = h.fpAwardWinOnce(ap, { ...ev, id: 'accomp-finale-9-test3', accomplishment: 'finale', amount: 100, gameLevel: 9, allCleared: true }, '2027-01-01');
      assert.equal(arf.awarded, 100, 'finale accomplishment pays 100');
      assert.equal(arf.unlockedFizzman, true, 'finale allCleared still unlocks Fizzman Davy');
      // 25 + 15 + 100 = 140 of the 300 daily cap used, so one
      // more 25 pays in full: the cap is a ceiling reached only
      // after 300 earned TODAY, not a silent zero.
      const ar2 = h.fpAwardWinOnce(ap, { ...ev, id: 'accomp-firstClear-2-test4', gameLevel: 2 }, '2027-01-01');
      assert.equal(ar2.awarded, 25, 'cap leaves room until 300 earned today');
      assert.equal(ap.fpCoins, 165, 'running accomplishment balance');
    }
    const dg={fpCoins:0,fpEarned:[],fpSeenWins:[]};
    let gr=h.fpAwardGame(dg,'davy-drop',20,'drop-1','2026-12-31',1000000);
    assert.equal(gr.awarded,20,'Davy Drop pays 20');
    assert.equal(h.fpAwardGame(dg,'davy-drop',20,'drop-1','2026-12-31',2000000),null,'dedupe by id');
    gr=h.fpAwardGame(dg,'davy-drop',20,'drop-2','2026-12-31',1030000);
    assert.equal(gr.awarded,0,'60s cooldown anti-farm');assert.ok(gr.cooldown);
    gr=h.fpAwardGame(dg,'davy-drop',20,'drop-3','2026-12-31',1200000);
    assert.equal(gr.awarded,10,'repeat same day half');
    gr=h.fpAwardGame(dg,'davy-battle',30,'battle-1','2026-12-31',1200000);
    assert.equal(gr.awarded,30,'Battle win 30');
    gr=h.fpAwardGame(dg,'glyph-drop2',20,'glyph-1','2026-12-31',1200000);
    assert.equal(gr.awarded,20,'Glyph pays');
    const capped={fpCoins:290,fpEarned:[{date:'2026-12-31',game:'fizz-academy',level:1,round:1,stars:0,coins:290}],fpSeenWins:[]};
    gr=h.fpAwardGame(capped,'davy-battle-3d',30,'b3d-1','2026-12-31',1200000);
    assert.equal(gr.awarded,10,'shared daily cap 300');
    assert.ok(html.includes('Davy games pay too'),'copy mentions Davy coins');
    r = h.fpAwardCoins(fp, 1, 0, '2027-01-01');
    assert.equal(r.awarded, 40, 'new day pays base again, no stars no bonus');
    const merged = h.mergeFpCoins(fp, {fpCoins: 120, fpEarned: [{date:'2026-12-31',game:'fizz-academy',level:1,round:1,stars:0,coins:20}]});
    assert.equal(merged.fpCoins, 340, 'sync merge keeps max balance, never lowers');
    assert(merged.fpEarned.length >= fp.fpEarned.length, 'sync merge unions earned log');
    assert.equal(h.fpCoinsBalance({fpCoins:-5}), 0, 'bad balance floors at zero');
    assert(h.fpCoinsHtml({fpCoins:1234}).includes('fp-coin') && h.fpCoinsHtml({fpCoins:1234}).includes('aria-label="Progress Coins: 1,234"') && h.fpCoinsHtml({fpCoins:1234}).includes('aria-hidden="true">1,234<'), 'profile summary gold bronze raised-star faint-P coin FP balance');
    {
      const gs = h.gamesScoresHtml({fpCoins: 80});
      const head = gs.slice(0, gs.indexOf('</summary>'));
      const card = gs.slice(gs.indexOf('free-play-card'), gs.indexOf('coin-shop'));
      assert(head.includes('fp-coin') && head.includes('aria-label="Progress Coins: 80"') && head.includes('aria-hidden="true">80<'), 'Free Play Games header shows gold bronze raised-star faint-P coin balance');
      assert(!card.includes('fp-coin') && !card.includes('Progress Coins:'), 'game card tile shows no coins');
    }
    assert(!html.includes('fp-balance-overlay') && !html.slice(html.indexOf('free-play-bar'), html.indexOf('fp-frame-fallback')).includes('fp-coin'),
      'overlay bar shows no coin balance (the FP number stacked against the game session purse and read as a bug); title, pop-out and close only');
    // Win-event dedupe: postMessage + localStorage queue share one id.
    const fp2 = {};
    const win = {id:'w1', type:'fizz-academy-win', level:1, round:2, stars:3};
    assert.equal(h.fpAwardWinOnce(fp2, win, '2026-12-31').awarded, 65, 'round win base plus star bonus awards once');
    assert.equal(h.fpAwardWinOnce(fp2, win, '2026-12-31'), null, 'same win id not double-counted');
    assert.equal(fp2.fpCoins, 65, 'balance unchanged after duplicate win event');
    // Accomplishments: flat Progress Coin awards through the same
    // win channel (dedupe by id, shared daily cap, sane clamp).
    const fp3 = {};
    const acc = {id:'a1', type:'fizz-academy-win', accomplishment:'firstClear', amount:25, gameLevel:3, stars:0};
    assert.equal(h.fpAwardWinOnce(fp3, acc, '2026-12-31').awarded, 25, 'first-clear accomplishment pays flat 25');
    assert.equal(h.fpAwardWinOnce(fp3, acc, '2026-12-31'), null, 'same accomplishment id not double-counted');
    assert.equal(fp3.fpCoins, 25, 'balance unchanged after duplicate accomplishment event');
    const accFin = h.fpAwardWinOnce(fp3, {id:'a2', type:'fizz-academy-win', accomplishment:'finale', amount:100, gameLevel:9, stars:3, allCleared:true}, '2026-12-31');
    assert.equal(accFin.awarded, 100, 'finale accomplishment pays flat 100');
    assert.equal(accFin.unlockedFizzman, true, 'allCleared accomplishment still unlocks Fizzman Davy');
    assert.equal(fp3.fpCoins, 125, 'accomplishment awards accumulate in the balance');
    const accCap = {fpCoins:295, fpEarned:[{date:'2026-12-31',game:'fizz-academy',level:1,round:1,stars:0,coins:295}], fpSeenWins:[]};
    assert.equal(h.fpAwardWinOnce(accCap, {id:'a3', type:'fizz-academy-win', accomplishment:'firstClear', amount:25, gameLevel:1}, '2026-12-31').awarded, 5, 'accomplishment award respects the shared daily cap');
    assert.equal(h.fpAwardWinOnce({}, {id:'a4', type:'fizz-academy-win', accomplishment:'finale', amount:9999, gameLevel:9}, '2026-12-31').awarded, 100, 'accomplishment amount clamped to the sane max');
    assert.equal(h.fpAwardWinOnce(fp2, {id:'w2', level:1, round:2, stars:3}, '2026-12-31').awarded, 32, 'new win id same round pays repeat half');
    assert.equal(h.fpAwardWinOnce(fp2, {id:'w3', level:1, round:1, stars:0}, '2026-12-31').awarded, 40, 'different round pays full');
    const spend={id:'s1',type:'fizz-academy-spend',item:'boost-freeze',amount:30};
    assert.equal(h.fpSpendOnce(fp2,spend).deducted,30,'boost spend deducts FP');
    assert.equal(h.fpSpendOnce(fp2,spend),null,'same spend id not double-counted');
    assert.equal(fp2.fpSpent,30,'spend tracked in fpSpent');
    const poor={fpCoins:10,fpSpent:5};assert.equal(h.fpSpendOnce(poor,{id:'s2',amount:50}).deducted,10,'spend floors at zero');assert.equal(poor.fpCoins,0);assert.equal(poor.fpSpent,15,'fpSpent only actual deducted');
    const fpFizz={}; assert(!h.fpAwardWinOnce(fpFizz,{id:'wf1',level:9,gameLevel:9,round:3,stars:3},'2026-12-31').unlockedFizzman&&!fpFizz.fizzAcademyCleared,'Level 9 win alone does not unlock Fizzman');
    assert.equal(h.fpAwardWinOnce(fpFizz,{id:'wf2',level:9,round:3,stars:3,allCleared:true},'2026-12-31').unlockedFizzman,true,'allCleared unlocks Fizzman');
    assert(fpFizz.fizzAcademyCleared,'fizzAcademyCleared set');
        assert(html.includes('progression-fp-pending-spends'),'pending spends queue drained');
  }
  {
    const coinShopCode = readFileSync(new URL('../src/shop/coin-shop.js', import.meta.url), 'utf8');
    const h = new Function('DAVY_VERSIONS', coinShopCode + ';return {shopBuy,shopCostumePrice,mergeFpCoins,coinShopHtml,shopTitleLabel,playerInventoryHtml,COIN_TITLES,fpLifetimeCoins,coinTitleTier,coinTitleNext,titleUnlocked,fpAwardCoins,availableTitles,profileTitleHtml};')({mega:{label:'Mega Knight Davy',unlockLevel:12},whitewizard:{label:'White Wizard Davy',unlockLevel:117}});
    assert.equal(h.shopCostumePrice('mega'),150); assert.equal(h.shopCostumePrice('whitewizard'),600);
    const p={fpCoins:1000}; assert.equal(h.shopBuy(p,'costume','mega').ok,true); assert.equal(p.fpCoins,850);
    assert.equal(h.shopBuy(p,'costume','mega').reason,'owned');
    assert.equal(h.shopBuy(p,'boost','doubleCoins').ok,true); assert.equal(p.shopBoosts.doubleCoins,1);
    assert.equal(h.shopBuy(p,'title','fizzWizard').ok,true); assert.equal(h.shopTitleLabel(p),'Fizz Wizard');
    assert.equal(h.shopBuy({fpCoins:10},'prize','goldenStraw').reason,'insufficient');
    const m=h.mergeFpCoins(p,{fpCoins:900,fpSpent:0,shopTitles:['bubbleBaron'],shopBoosts:{hintReveal:2},equippedTitle:'bubbleBaron'});
    assert(m.shopTitles.includes('fizzWizard')&&m.shopTitles.includes('bubbleBaron')&&m.shopBoosts.hintReveal===2&&m.shopOwnedCostumes.includes('mega'),'sync merge shop owned/boosts/titles');
    assert(h.playerInventoryHtml(p).includes('Player Inventory')&&h.playerInventoryHtml(p).includes('Toys')&&h.playerInventoryHtml(p).includes('Mega Knight'),'inventory costumes/boosts/toys/titles');
    const shopList=h.coinShopHtml({fpCoins:500});
    assert(shopList.includes('shop-section')&&shopList.includes('shop-list')&&shopList.includes('shop-row')&&!shopList.includes('shop-grid')&&!shopList.includes('shop-item'),'shop compact expandable lists, no cards');
    [5,10,15,20,25,30].forEach(function(pr){assert(shopList.includes('Buy '+pr),'entry item '+pr)});
    assert(shopList.includes('Paper Straw')&&shopList.includes('Level 1 toy')&&shopList.includes('Glow Ice Cube')&&shopList.includes('Level 3 toy'),'level toys entry tiers');
    assert.equal(h.shopBuy({fpCoins:5},'prize','paperStraw').ok,true,'5 coin toy buyable');
    assert.equal(h.shopBuy({fpCoins:10},'boost','bubbleHint').ok,true,'10 coin boost buyable');
    assert.equal(h.shopBuy({fpCoins:15},'title','sodaHelper').ok,true,'15 coin title buyable');
    assert(h.playerInventoryHtml({fpCoins:0,shopPrizes:['paperStraw']}).includes('shop-section'),'inventory expandable lists');
    assert((shopList.match(/class="shop-icon"/g)||[]).length>=21&&shopList.includes('<svg viewBox="0 0 32 32"'),'shop toys and boosts have rounded square svg icons');
    assert(h.playerInventoryHtml({fpCoins:0,shopPrizes:['windupDavy'],shopBoosts:{doubleCoins:1}}).includes('class="shop-icon"'),'inventory toys and boosts have icons');
    const invSub=h.playerInventoryHtml({fpCoins:0,shopPrizes:['windupDavy'],shopBoosts:{doubleCoins:1}});
    assert(invSub.includes('>inventory_2</span>')&&invSub.includes('secchev')&&invSub.includes('>chevron_right</span>')&&!invSub.includes('group-chev')&&!invSub.includes('\u25b8'),'inventory heading uses Material Symbols icon and chevron, no arrow');
    assert(invSub.includes('inventory-group')&&invSub.includes('>toys</span>')&&invSub.includes('>bolt</span>')&&invSub.includes('>badge</span>')&&invSub.includes('>checkroom</span>')&&invSub.includes('inventory-sublist')&&invSub.includes('inventory-subitem'),'inventory items nested sublist under MD3 icon headings');
    assert(invSub.includes('Toys <span class="muted">')&&invSub.includes('1 item'),'inventory heading item count like grouped seasons');
    assert(html.includes('ul.inventory-sublist{margin:2px 0 10px 1.6rem;border-left:3px solid var(--surface-2)')&&html.includes('.shop-section[open]>summary .secchev{transform:rotate(90deg)}')&&html.includes('.coin-shop>summary::-webkit-details-marker')&&html.includes('.player-inventory>summary::-webkit-details-marker'),'inventory sublist indent rail, MD3 chevron rotate, native markers hidden');
    assert(h.playerInventoryHtml({fpCoins:0,shopPrizes:['windupDavy']}).includes('data-toy-play="windupDavy"'),'owned toy tap plays animation');
    assert(html.includes('TOY_ANIMS')&&html.includes('motion-waddle')&&html.includes('davyArtHtml(davyVersion())')&&html.includes('toy-stage'),'toy animation overlay uses current costume');
    assert(html.includes('toy-particle')&&html.includes('toy-burst-word')&&html.includes('toy-ring')&&html.includes('toy-card-shake')&&html.includes("'BOOGIE!'")&&html.includes("'POOF!'")&&html.includes('p-bubble')&&html.includes('p-confetti'),'all toys have explosive particle reactions');
    assert(html.includes('function playToySound(id)')&&html.includes('playToySound(id);')&&html.includes('AudioContext'),'toy tap plays synthesized sound');
    ['paperStraw','bottleCap','bubbleWand','tinySoda','windupDavy','glowIce','goldenStraw','tinyUmbrella','discoIce','invisibleSoda','cosmosIou'].forEach(function(id){assert(html.includes("id==='"+id+"'"),'unique toy sound for '+id)});
    assert(html.includes('prefs.mascotSound===false'),'toy sounds respect sound setting');
    assert(html.includes('.shop-icon{')&&html.includes('border-radius:8px')&&html.includes('.shop-icon{flex:0 0 26px;width:26px;height:26px'),'shop icon smaller rounded square css');
    assert(h.coinShopHtml({fpCoins:500}).includes('Progress Coin Shop')&&h.coinShopHtml({fpCoins:500}).includes('Pressure Freeze'),'shop html');
    const shopMd3=h.coinShopHtml({fpCoins:500});
    assert(shopMd3.includes('>storefront</span>')&&shopMd3.includes('>toys</span>')&&shopMd3.includes('>bolt</span>')&&shopMd3.includes('>badge</span>')&&shopMd3.includes('>workspace_premium</span>')&&shopMd3.includes('>checkroom</span>')&&(shopMd3.match(/>chevron_right<\/span>/g)||[]).length>=6,'coin shop headings use Material Symbols icons and chevrons');
    // Coin titles auto-unlock by lifetime coins (balance + spent).
    assert.equal(h.COIN_TITLES[0].label,'Sip Scout'); assert.equal(h.COIN_TITLES[0].coins,0);
    assert.equal(h.COIN_TITLES[h.COIN_TITLES.length-1].label,'Supreme Sip'); assert.equal(h.COIN_TITLES[h.COIN_TITLES.length-1].coins,10000);
    assert(h.COIN_TITLES.some(x=>x.label==='Brewmaster')&&h.COIN_TITLES.some(x=>x.label==='Soda Inventor')&&h.COIN_TITLES.some(x=>x.label==='Head Soda Master'),'Brewmaster/Soda Inventor/Head Soda Master tiers');
    assert.deepEqual(h.COIN_TITLES.map(x=>[x.label,x.coins]),[['Sip Scout',0],['Fizz Finder',100],['Bubble Bandit',250],['Soda Inventor',500],['Junior Brewmaster',750],['Brewmaster',1000],['Soda Alchemist',1500],['Golden Guzzler',2000],['Carbonation Captain',2750],['Treasure Tapper',3500],['Fizz Tycoon',5000],['Grand Brewmaster',6250],['Head Soda Master',7500],['Soda Grandmaster',8750],['Supreme Sip',10000]],'coin title ladder with in-between tiers');
    assert.equal(new Set(h.COIN_TITLES.map(x=>x.id)).size,h.COIN_TITLES.length,'coin title ids unique');
    assert.equal(h.coinTitleTier({}).label,'Sip Scout','starting title at 0');
    assert.equal(h.coinTitleTier({fpCoins:120,fpSpent:400}).label,'Soda Inventor','lifetime is balance plus spent, spending keeps tier');
    assert.equal(h.coinTitleNext({fpCoins:120,fpSpent:400}).label,'Junior Brewmaster');
    assert.equal(h.coinTitleTier({fpCoins:1600}).label,'Soda Alchemist','in-between title unlocks');
    assert.equal(h.coinTitleNext({fpCoins:1600}).label,'Golden Guzzler');
    assert.equal(h.titleUnlocked({fpCoins:0,fpSpent:10000},'supremeSip'),true,'top title at 10000 lifetime');
    assert.equal(h.titleUnlocked({fpCoins:9999},'supremeSip'),false,'locked below tier');
    assert.equal(h.shopBuy({fpCoins:99999},'title','supremeSip').ok,false,'tier titles earned, not bought');
    const tp={fpCoins:10000,equippedTitle:'supremeSip'}; assert.equal(h.shopTitleLabel(tp),'Supreme Sip','equipped tier title labels profile');
    const tm=h.mergeFpCoins({fpCoins:6000,fpSpent:4000,equippedTitle:'supremeSip'},{fpCoins:10,equippedTitle:'sipScout'});
    assert.equal(tm.equippedTitle,'supremeSip','sync merge keeps equipped tier title');
    assert(h.playerInventoryHtml({fpCoins:600,shopTitles:['fizzWizard'],equippedTitle:'sodaInventor'}).includes('Soda Inventor')&&h.playerInventoryHtml({fpCoins:600,shopTitles:['fizzWizard']}).includes('Fizz Wizard')&&h.playerInventoryHtml({fpCoins:600}).includes('Next coin title'),'inventory lists tier plus bought titles with next progress');
    assert(h.coinShopHtml({fpCoins:600}).includes('Coin titles')&&h.coinShopHtml({fpCoins:600}).includes('Lifetime coins: 600')&&h.coinShopHtml({fpCoins:600}).includes('Buy titles'),'shop coin titles progress plus bought titles');
    // Profile summary title selector: dropdown only when multiple titles.
    assert.deepEqual(h.availableTitles({fpCoins:0}).map(x=>x.id),['sipScout'],'only starting title at 0 lifetime');
    assert(!h.profileTitleHtml({fpCoins:0,equippedTitle:'sipScout'}).includes('<select'),'single title stays plain text, no selector');
    assert(h.profileTitleHtml({fpCoins:0,equippedTitle:'sipScout'}).includes('Sip Scout'),'single equipped title shown');
    const multi={fpCoins:600,shopTitles:['fizzWizard'],equippedTitle:'sodaInventor'};
    assert.deepEqual(h.availableTitles(multi).map(x=>x.id),['sipScout','fizzFinder','bubbleBandit','sodaInventor','fizzWizard'],'selector lists unlocked coin plus bought titles, deduped');
    const selHtml=h.profileTitleHtml(multi);
    assert(selHtml.includes('data-profile-title-select')&&selHtml.includes('aria-label="Choose your profile title"'),'profile title selector dropdown');
    assert(selHtml.includes('<option value="sodaInventor" selected>Soda Inventor</option>'),'equipped title preselected');
    assert(selHtml.includes('<option value="fizzWizard">Fizz Wizard</option>')&&selHtml.includes('>No title</option>'),'bought title and no-title options');
    assert(!selHtml.includes('juniorBrewmaster'),'locked titles not in selector');
    assert(h.profileTitleHtml({fpCoins:600}).includes('<option value="" selected>No title</option>'),'no equipped title selects No title');
    assert(html.includes("closest('[data-profile-title-select]')")&&html.includes('titleUnlocked(prefs,_tid)'),'selector change equips instantly, locked rejected');
    const aw={fpCoins:90}; const ar=h.fpAwardCoins(aw,1,0,'2026-12-31'); assert(ar.newTitles.includes('Fizz Finder'),'award crossing tier reports new title');
  }
  assert(html.includes('prefs.fpCoins=0;prefs.fpEarned=[]') && html.includes('prefs.shopOwnedCostumes=[]') && html.includes('localStorage.removeItem(SHOP_BOOSTS_KEY)'), 'reset clears FP coins and shop');
  assert(html.includes('Progress Coin Shop') && html.includes('data-shop-buy') && html.includes('confirmDanger(\'Buy ') && html.includes('Not enough coins') && html.includes('progression-boosts') && html.includes('profile-title'), 'coin shop UI, confirm, boosts key, profile title');
  assert(html.includes('mergeFpCoins(_localFp,d.prefs)'), 'private sync merges FP coins');
  assert(html.includes('progression-fp-pending-wins') && html.includes('fpDrainPendingWins') &&
         html.includes("ev.key===FP_PENDING_KEY"),
    'new-tab wins queue in localStorage and drain into FP coins');
  {
    const fizz2 = readFileSync(new URL('../free-play/fizz-academy/index.html', import.meta.url), 'utf8');
    assert(fizz2.includes('progression-fp-pending-wins') && fizz2.includes('postMessage(winMsg'),
      'embedded game queues win and postMessages with shared id');
    assert(!fizz2.includes('reportRoundWin'),
      'game no longer reports per-round wins for Progress Coins (rounds pay Fizz Coins only)');
    assert(fizz2.includes('const PROGRESS_ACCOMPLISHMENTS = { firstClear: 25, threeStar: 15, hardClear: 15, finale: 100 }') &&
           fizz2.includes('function reportAccomplishment(kind, level, allCleared)') &&
           fizz2.includes('accomplishment: kind') && fizz2.includes('amount: amount') &&
           fizz2.includes('if (firstClear) reportAccomplishment("firstClear", level, allCleared)') &&
           fizz2.includes('if (firstThreeStar) reportAccomplishment("threeStar", level, allCleared)') &&
           fizz2.includes('if (firstHardClear) reportAccomplishment("hardClear", level, allCleared)') &&
           fizz2.includes('if (isFinale) reportAccomplishment("finale", level, allCleared)') &&
           fizz2.includes('allCleared: !!allCleared'),
      'game reports accomplishments (first clear / 3 stars / Hard clear / finale) with allCleared on the finale');
    assert(fizz2.includes('id="progressCoinCounter"') && fizz2.includes('id="progressCoinVal"') &&
           fizz2.includes('function setProgressCoinDisplay(n)') &&
           fizz2.includes('t === "progression-progress-coins"') &&
           fizz2.includes('sessionStorage.getItem("fizz-progress-coins")'),
      'game top bar has a Progress Coins meter fed by host balance pushes, last known value kept for the visit');
    assert(html.includes('function freePlaySyncProgressCoins()') &&
           html.includes("{type:'progression-progress-coins',balance:fpCoinsBalance(") &&
           html.includes('freePlaySyncProgressCoins();if(freePlayLoadTimer)') &&
           (html.match(/freePlaySyncProgressCoins\(\);/g) || []).length >= 3,
      'host pushes the Progress Coin balance on game open and after win/spend balance changes');
  }
}
