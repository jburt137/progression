// Soda Alchemy (embedded Free Play game) feature checks:
// - Sort menu: 4 orders (color / reverse color / A-Z / Z-A) x 3 fills
//   (row / column / diagonal) = 12 combos, remappable sort hotkey,
//   chosen sort survives scramble levels.
// - Easy-mode recipe slot display toggle: icon only / letter only / both.
// - Recipe slot tap indicator: a segmented ring around the slot
//   circle, one arc per required tap, on a single scheme for
//   every flavor (mid gray #8d99a8 waiting, warm rich green
//   #2ed573 poured - green means that tap is done); the ring sits fully
//   OUTSIDE the disc (outset ::before, mask band beyond the disc
//   edge) and the icon is sized as a fraction of the slot, so
//   segments never touch the icon; the disc interior fills with
//   the slot's own liquid color as it pours and is fully liquid
//   on completion; mystery slots wear the same gray/green
//   segments and fill mystery purple inside. The only glow is
//   the completed slot's slight white-green halo; the sort
//   button in the recipe head is icon-only (current sort lives
//   on its tooltip).
// - Current-bottle focus: the live 3D vial is spotlit and swells
//   slightly while the camera dollies toward it, warm sparkles
//   twinkle around it (still under reduced motion), its flavor's
//   2D icon hangs below it as a badge ("?" while hidden), the
//   bottle lighting rig is refined (pale key, true back rims,
//   frontal plate fill), and in Easy mode the 3D bottle and the
//   recipe slots are tap targets pouring through pickIngredient.
// - Recipe head text priority: drink name first, level line
//   second, the Now Playing song label last (it caps at 32% and
//   ellipsizes first, never starving the name into "Ber...").
// - Peach vs Orange plate glyphs: Peach gets a cleft crease, a
//   squatter silhouette, a left-leaning leaf and a pinker blush
//   liquid color; Orange gets peel dimples and a navel dot.
// - Combo ranks: pun-parody titles (Star Pour Wars, Lord of the
//   Fizz, ...) escalate every 3 combo points under the combo
//   count. TEXT ONLY: never spoken, voiced or sound-effected.
// - Play press: no UA tap-highlight square on any button; the
//   play icon's :active state stays the circular pink bubble, and
//   the round header buttons share the treatment.
// - Nameplates: the duel-meter name plates (Finnegan turquoise,
//   Cosmos pink) are bigger and heavier, the star is spaced off
//   the name, and the plate never truncates at phone widths.
// - Brew counts: each "N / T brews" pill sits in its own row
//   below its racer's progress bar, on that racer's side, so the
//   two pills never overlap in the middle on phones.
// - Phone-width flavor names use the stepped-down font (.51/.48rem)
//   so long names fit with the soft-hyphen wrapping.
// - Big coin wins stream coin-by-coin into the bank, counting up with
//   a chime per landed coin.
// - Fizz Coins: the purse is its own currency (the Progress Coin
//   design in pink, F stamped), shown in the top bar and paid by
//   wins; boosts spend Fizz first (local only), and Progress Coins
//   are the player-chosen backup (tray toggle = automatic, otherwise
//   a confirm dialog) through the single spend hook, never both.
// - The Progression hooks stay intact and single: one coin spend
//   hook, the allCleared win report, the game's own header staying
//   visible when embedded in the Progression overlay (real bar below
//   the host's slim strip), and
//   the signed-in flavor/recipe request form (kinds flavor/recipe).
// - v35 flavor port: surprise/seasonal flavors (licorice, pumpkin,
//   ginger ale, maple) on the shelf, dark/neutral pours and Grape
//   owning the shelf ends, grape/root beer at recipe starts or ends,
//   and the four new surprise recipes.
// - Mobile default: on touch devices (coarse pointer, no hover)
//   recipe slots default to icon only instead of letter only; the
//   desktop default stays letter only, and a manual Icon/Letter/
//   Both pick wins over either default for the visit.
// - v36 port: recipe slots default to letter only (no icons unless
//   the player picks Icon or Both), ingredient/slot/hotkey icons are
//   larger on dark badges with a thin blue outline (both badges
//   were later removed at Jared's word - the recipe slots' first,
//   then the shelf's once the icons had their own light-gray
//   outlines - see the no-blue-badge pins below), and the 3D stage
//   gains pipework into the vials plus a livelier Core (halo, energy
//   rings, orbiting fizz orbs, pressure light).
// - v37 port: the hero play bubble and word merge into ONE combined
//   button each - Game keeps the play triangle inside the button,
//   Story gets a book/read icon instead of a play triangle - and the
//   combined buttons are flatter (less blown out: 2px border, small
//   drop shadow, no separate gloss bubble).
// - v38 port: the pink play icon sits INSIDE the combined Game
//   button as a small pink disc (.cta-play-disc), toned down - muted
//   pink gradient, small soft highlight, no glossy blow-out or glow.
// - v39 port: the vial pipework goes heavy industrial (Gas Works /
//   reactor style, just the pipes): weathered rust-brown steel
//   straight runs, hard 90-degree elbows and bolted flange rings,
//   a riser + overhead run + gooseneck drop into a cross main that
//   links the row, the fizz line strapped alongside, and a thick
//   angled radial inlet. The old curved brass feed tube is gone.
// - v42 port: core pressure leaves the bottom of the stage and
//   becomes a vertical side bar around the recipe area (.recipe-zone
//   > .pressure-side > .ps-track > .ps-fill#pressureFill in the level
//   template, and the pressure JS sets the fill's HEIGHT, not its
//   width); the recipe card is squeezed smaller (title, slots,
//   padding) while the flavor buttons keep their size; flavor icons
//   and words are left-justified; and the Core is rebuilt as a
//   reactor: a bundle of dark rods dives into the top of the core
//   through a collar plate, thick pale radial pipes angle into a
//   flat circular base plate, side feed pipes, a knot of glowing
//   orbs in the heart, a hot inner plasma ring and a swirling
//   vortex bowl sheet.
// - v43 port: the stage layout is matched to Jared's reference
//   shot - the rival portraits become tall flanking cards pinned to
//   the left/right edges (top/bottom anchored, aspect-ratio off,
//   superseding the v42 floor rule), the bottle row tightens into a
//   centred cluster (spacing 2.3 / span 11.2, clear of the
//   portraits), and the Core shrinks and lowers to sit centred
//   behind the bottle row (planet + rig at y 2.7, scale 0.82,
//   superseding the v42 move to 4.55 / 1.24), with the stageLoop
//   bob base moved to match.
// - v44 port: the flanking cards drop lower and shrink a touch
//   (top 20% -> 28%, bottom 15% -> 11%, width max 178px -> 152px;
//   small-screen 19%/13% -> 27%/11%, max 104px -> 92px) for clear
//   headroom above them, the vials sit a bit lower (baseY -0.5/-1.5
//   -> -0.62/-1.62, camera lookAt 0.72 -> 0.86), and the Core loses
//   most of its rings: planet rings and the remaining plasma rings
//   go thin and translucent, coreRing4/coreRing6 are deleted
//   (coreRings is now [coreRing3, coreRing5]), and a wispy nebula
//   mist (makeCoreNebulaTexture, 9 tinted sprite puffs registered
//   as coreNebula, breathing/thickening in stageLoop) wraps the
//   heart instead.
// - v45 port: the recipe zone gets a second squeeze - the recipe
//   name and the level line are each held to ONE line (nowrap +
//   ellipsis, full text kept on a title tooltip set by
//   renderRecipe; the mystery clue moves inline, clue first, so
//   the ellipsis cuts the tail and never the clue), the sequence
//   circles shrink again (slot max-width 40px -> 32px, mobile
//   36px -> 29px; slot icon 25px -> 22px), the pressure column
//   slims (single-row tag, track min-height 64px -> 30px), and
//   the card chrome tightens (padding 5px 9px 4px, sort/restart
//   28px), superseding the v42 first-pass values.
// - v40 port: the glass reads clearly (mid-grey alpha base, bright
//   silhouette edges, stronger streaks/ticks, near-opaque edge
//   material); heavy side pipeworks run off both stage edges behind
//   the character portraits (asymmetric towers, mains, drain, big
//   side valves); the vials are slightly unique (per-vial tint /
//   height / girth / fill / label / glow tables); the portraits stop
//   wobbling repetitively (long-cycle faceIdle drift, mostly still);
//   speech comes much less often (banter at 26s then 36-54s, quips
//   12% and at most one per 14s); and the liquids look fizzy (own
//   scrolling bubble texture per vial, streaming bubbles, sparkle
//   motes, a breathing foam head).
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const fizz = readFileSync(new URL('../free-play/fizz-academy/index.html', import.meta.url), 'utf8');

// Sort menu markup and logic.
for (const o of ['color', 'revcolor', 'az', 'za']) {
  assert(fizz.includes(`data-sort-order="${o}"`), 'sort order option ' + o);
}
for (const f of ['row', 'column', 'diagonal']) {
  assert(fizz.includes(`data-sort-fill="${f}"`), 'sort fill option ' + f);
}
assert(fizz.includes('id="sortMenu"') && fizz.includes('id="sortResetBtn"'), 'sort menu + reset present');
assert(fizz.includes('const SORT_CYCLE = SORT_FILLS.flatMap'), 'hotkey cycles all 12 order x fill presets');
assert(fizz.includes('{ id: "sort",  label: "Sort flavors (cycle)"'), 'sort is a remappable hotkey action');
assert(fizz.includes('action.id === "sort") cycleShelfSort()'), 'sort hotkey dispatches the cycle');
assert(fizz.includes('cfg.shuffleShelf && !shelfSort.chosen'), 'chosen sort survives scramble levels');
assert(fizz.includes('function sortedShelfIds(order, fill)'), 'generalized order x fill sort');

// The 12 combos are true permutations of the 24-ingredient shelf.
{
  const lines = fizz.split(/\r?\n/);
  const grab = (marker, endTest) => {
    const i = lines.findIndex(l => l.includes(marker));
    assert(i >= 0, 'found ' + marker);
    const out = [lines[i]];
    let j = i + 1;
    while (!endTest(lines[j])) { out.push(lines[j]); j++; }
    out.push(lines[j]);
    return out.join('\n');
  };
  const src = [
    grab('const FLAVORS = [', l => l.trim() === '];'),
    grab('const ADDINS = [', l => l.trim() === '];'),
    'const ALL_INGREDIENTS = FLAVORS.concat(ADDINS);',
    'const flavorById = id => ALL_INGREDIENTS.find(f => f.id === id);',
    grab('const SHELF_ORDER = [', l => l.trim() === '];'),
    grab('const SORT_ORDERS = [', l => l.trim() === '];'),
    grab('const SORT_FILLS = [', l => l.trim() === '];'),
    grab('function sortBaseIds(order) {', l => l === '}'),
    grab('function sortedShelfIds(order, fill) {', l => l === '}')
  ].join('\n');
  const { sortedShelfIds, SORT_ORDERS, SORT_FILLS } = new Function(
    src + '; return { sortedShelfIds, SORT_ORDERS, SORT_FILLS };')();
  assert.equal(SORT_ORDERS.length * SORT_FILLS.length, 12, '12 sort combos');
  for (const o of SORT_ORDERS) for (const f of SORT_FILLS) {
    const s = sortedShelfIds(o.id, f.id);
    assert.equal(s.length, 24, o.id + '/' + f.id + ' has 24 slots');
    assert.equal(new Set(s).size, 24, o.id + '/' + f.id + ' is a permutation');
  }
}

// Easy-mode slot display toggle.
for (const d of ['icon', 'letter', 'both']) {
  assert(fizz.includes(`data-display="${d}"`), 'slot display option ' + d);
}
assert(fizz.includes('const slotDisplayDefault = () => hasKeyboardPointer() ? "letter" : "icon"') &&
       fizz.includes('let slotDisplay = slotDisplayDefault()') &&
       fizz.includes('function setSlotDisplay(display)'),
  'slot display state + setter (device default: letter on keyboard pointers, icon on touch)');
assert(fizz.includes('slotDisplayPick = display') &&
       fizz.includes('slotDisplay = slotDisplayPick || slotDisplayDefault()'),
  'a manual slot display pick wins over the device default for the visit');
assert(fizz.includes('const showIcon = easyMode && slotDisplay !== "letter"') &&
       fizz.includes('const showLetter = !easyMode || slotDisplay !== "icon"'),
  'updateSlots honors icon / letter / both, Hard stays letter only');

// Slot tap rings are segmented again: one arc per required tap
// on a single scheme for every flavor (light gray waiting,
// bright near-white green poured - green = that tap is done),
// painted by the ::before rim mask from the --ring conic-
// gradient. The disc interior fills with the slot's own liquid
// color; a completed slot is solid liquid. The pink segment
// scale, the fill-circle and complementary-ring systems stay out.
assert(fizz.includes('function tapRing(taps, done)') &&
       fizz.includes('const SEG_WAIT = "#8d99a8"') &&
       fizz.includes('const SEG_POURED = "#2ed573"') &&
       fizz.includes('const SLOT_MYSTERY_FILL = "#7c3aed"') &&
       fizz.includes('.seq-slot::before{') &&
       fizz.includes('background:var(--ring,transparent);') &&
       fizz.includes('--ring:${tapRing(taps, taps)}') &&
       fizz.includes('--ring:${tapRing(taps, l1.tapsDone)}') &&
       fizz.includes('--ring:${tapRing(taps, 0)}') &&
       fizz.includes('const ring = tapRing(taps, i === l1.stepIdx ? l1.tapsDone : 0);') &&
       !fizz.includes('const SEG_WAIT = "#e0218a"') &&
       !fizz.includes('const SEG_POURED = "#ff4fa8"') &&
       !fizz.includes('function slotFillBg') &&
       !fizz.includes('function ringColorsFor') &&
       !fizz.includes('SLOT_TRACK') &&
       !fizz.includes('SLOT_DONE'),
  'slot rims: segmented tap rings (mid gray waiting, warm green poured) via tapRing + rim mask');
// The ring can never touch the icon: ::before is OUTSET past the
// disc edge (negative inset, mask band starting beyond the disc
// radius), and the icon badge is sized as a fraction of the slot
// via container-query units instead of fixed pixels that spilled
// over the ring at phone widths.
assert(fizz.includes('.seq-slot::before{inset:-5px}') &&
       fizz.includes('.seq-slots.many .seq-slot::before{inset:-4px;') &&
       fizz.includes('.seq-slots.xmany .seq-slot::before{inset:-4px;') &&
       !fizz.includes('.seq-slot::before{inset:0}') &&
       fizz.includes('container-type:inline-size') &&
       fizz.includes('width:74%; height:auto; aspect-ratio:1') &&
       fizz.includes('font-size:44cqw') &&
       fizz.includes('.seq-slots.icon-only .slot-icon{font-size:2rem; font-size:52cqw; width:86%; height:auto}') &&
       !fizz.includes('.seq-slots.icon-only .slot-icon{font-size:1.55rem; width:34px') &&
       !fizz.includes('.slot-icon{font-size:1.3rem; line-height:1; width:28px; height:28px'),
  'slot geometry: ring outset beyond the disc, icon sized as a slot fraction (no overlap at any width)');
// Bigger recipe-bar icons (Jared: flavor icons can be bigger on
// recipe bar): the glyph fills more of the disc at every count
// and size - 44cqw base, 40/37cqw as recipes grow, 52cqw when
// the icon rides alone - with the small-screen overrides stepped
// to match, so long recipes on phones keep the bigger icons too.
// The shelf buttons keep their own separate .ing-icon sizing.
assert(fizz.includes('.slot-icon{font-size:1.65rem; font-size:44cqw; line-height:1; width:74%; height:auto; aspect-ratio:1; flex:none;') &&
       fizz.includes('.seq-slots.many .slot-icon{font-size:1.45rem; font-size:40cqw; width:70%; height:auto}') &&
       fizz.includes('.seq-slots.xmany .slot-icon{font-size:1.28rem; font-size:37cqw; width:68%; height:auto}') &&
       fizz.includes('.seq-slots.many.icon-only .slot-icon{font-size:1.7rem; font-size:52cqw; width:86%; height:auto}') &&
       fizz.includes('.seq-slots.xmany.icon-only .slot-icon{font-size:1.5rem; font-size:52cqw; width:86%; height:auto}') &&
       fizz.includes('.seq-slots.many .slot-icon{font-size:1.3rem; font-size:40cqw; width:70%; height:auto}') &&
       fizz.includes('.seq-slots.xmany .slot-icon{font-size:1.15rem; font-size:37cqw; width:68%; height:auto}') &&
       !fizz.includes('font-size:33cqw') && !fizz.includes('font-size:39cqw') &&
       !fizz.includes('font-size:30cqw') && !fizz.includes('font-size:28cqw'),
  'recipe bar icons: noticeably bigger at every slot count, icon-only mode and small screens; old smaller sizes gone');
assert(fizz.includes('.ingredient .ing-icon{font-size:1.35rem; line-height:1; flex:none; position:relative;') &&
       fizz.includes('.ingredient .ing-icon{font-size:1.15rem; width:26px; height:26px}'),
  'scope: shelf button icons keep their own separate size rules, unchanged');
// Glow: ONLY the completed slot, a slight white-green halo
// outside it in the poured segments' green. The active slot
// keeps the scale pulse and no glow; the old pink drop-shadow
// stays gone.
assert(fizz.includes('.seq-slot.next{animation:slotPulse .7s ease-in-out infinite}') &&
       fizz.includes('.seq-slot.filled{color:#fff; text-shadow:1px 1px 0 rgba(0,0,0,.45); transform:scale(1.08);') &&
       fizz.includes('box-shadow:inset 0 3px 7px rgba(0,0,0,.35), 0 0 10px 2px rgba(46,213,115,.45), 0 0 24px 5px rgba(46,213,115,.15)') &&
       !fizz.includes('drop-shadow(0 0 6px rgba(255,79,168,.85))'),
  'glow: completed slot only, slight white-green halo; active slot pulses by scale with no glow');
// Play button press bug (Jared): the round pink Play button showed
// a BLUE SQUARE when pressed - the UA tap highlight paints the
// square button box. No button keeps the default highlight, and
// the play icon's :active re-pins the circular pink bubble paint;
// the round header buttons (music, home) get the same treatment.
assert(fizz.includes('button{-webkit-tap-highlight-color:transparent}') &&
       fizz.includes('button.play-icon:active{transform:translateY(3px);') &&
       fizz.includes('border-radius:50%; overflow:hidden; -webkit-tap-highlight-color:transparent;') &&
       /button\.play-icon:active\{[^}]*radial-gradient\(circle at 50% 58%, #ff9fd0/.test(fizz) &&
       /\.icon-btn\{[^}]*overflow:hidden; -webkit-tap-highlight-color:transparent/.test(fizz),
  'play press: no tap-highlight square; :active stays the pink circle (header round buttons too)');
// Nameplate legibility (Jared: make Finnegan easier to read): the
// duel-meter name plates get bigger/heavier type, the star gets
// breathing room via word-spacing, the plate never truncates (as
// the integrated bar's end segment it keeps its natural width and
// the track yields), and the phone size stops shrinking to .64rem.
assert(fizz.includes('.duel-meter .m-name{font-size:1.08rem; font-weight:800; letter-spacing:.12em; line-height:1;') &&
       fizz.includes('word-spacing:.22em') &&
       fizz.includes('.duel-meter .m-bar>.m-name{flex:none; overflow:visible; text-overflow:clip}') &&
       fizz.includes('.duel-meter .m-name{font-size:.8rem; letter-spacing:.07em; word-spacing:.18em; padding:4px 8px}') &&
       !fizz.includes('.duel-meter .m-name{font-size:.64rem'),
  'nameplates: bigger, heavier, star spaced, never truncated, readable on phones');
// Finnegan's nameplate (Jared: it should be TURQUOISE - this
// supersedes the near-black plate tried in the previous batch):
// the bright cyan-turquoise of his original plate / the game's
// turquoise accent, with the game's own dark-on-turquoise text
// (#04323a, as on .btn.teal) so it stays easy to read. Cosmos's
// plate is unchanged. Size/weight/spacing pins above stay.
assert(fizz.includes('.duel-meter .m-name.finn{color:#04323a;') &&
       fizz.includes('background:linear-gradient(180deg,#7ff5ea,#1fd8d2)') &&
       !fizz.includes('.duel-meter .m-name.finn{color:#f4f8f9') &&
       !fizz.includes('background:linear-gradient(180deg,#16282e,#04090b)') &&
       fizz.includes('.duel-meter .m-name.cosmos{color:#fff;'),
  'finnegan plate: dark text on turquoise, cosmos plate untouched');
// Brew bars (Jared: combine player name and bar into one thing):
// each racer's name plate, progress bar and "N / T brews" count
// are ONE integrated pill (.m-bar) - name segment first, the fill
// running through the middle, the count as the far-end segment.
// Cosmos's bar is row-reversed so her name stays at her (right)
// edge. This supersedes the split layouts (stacked plate/bar/
// pill, then the count in its own row under the bar). The counts
// and fills still update by the same ids, STUNNED suffix and all.
assert(fizz.includes('<div class="m-bar">') &&
       fizz.includes('<span class="m-num" id="finnBrewNum">0 / 2 brews</span>') &&
       fizz.includes('<span class="m-num" id="cosmosBrewNum">0 / 2 brews</span>') &&
       !fizz.includes('<div class="m-count">') &&
       !fizz.includes('<div class="m-label">') &&
       fizz.includes('.duel-meter .m-bar{display:flex; align-items:stretch; min-height:30px;') &&
       fizz.includes('.duel-meter .m-bar .m-track{flex:1 1 auto; min-width:0; height:auto; margin-top:0;') &&
       fizz.includes('.duel-meter.cosmos .m-bar{flex-direction:row-reverse}') &&
       fizz.indexOf('class="m-name finn"') < fizz.indexOf('id="finnBrewFill"') &&
       fizz.indexOf('id="finnBrewFill"') < fizz.indexOf('id="finnBrewNum"') &&
       fizz.indexOf('class="m-name cosmos"') < fizz.indexOf('id="cosmosBrewFill"') &&
       fizz.indexOf('id="cosmosBrewFill"') < fizz.indexOf('id="cosmosBrewNum"'),
  'brew bars: name + fill + count in one .m-bar pill per racer, cosmos mirrored, same update ids');
// Completion rings in the main area too (Jared): the same
// segmented tap ring rides OUTSIDE the shelf buttons' icons
// for every flavor in the current recipe, fed by tapRing() via
// shelfRingFor, refreshed per tap from updateSlots, and strictly
// pointer-events:none so the ring never blocks an Easy-mode tap
// (the whole button pours, as before). Hidden recipes (mystery /
// memorized) get NO shelf rings: a ring would name a hidden
// flavor and leak its tap count.
assert(fizz.includes('function shelfRingFor(id)') &&
       fizz.includes('function updateShelfRings()') &&
       fizz.includes('if (l1.recipe.mystery || l1.recipeHidden) return null;') &&
       fizz.includes('ing-icon ${ring ? "ringed" : ""}"') &&
       fizz.includes('--ring:${tapRing(ring.taps, ring.done)}') &&
       /\.ingredient \.ing-icon\.ringed::before\{[^}]*pointer-events:none/.test(fizz) &&
       /\.ingredient \.ing-icon\.ringed::before\{[^}]*background:var\(--ring,transparent\)/.test(fizz) &&
       fizz.includes('classList.toggle("ringed", !!ring)'),
  'shelf rings: same tapRing segments on in-recipe flavor buttons, pointer-events none, none while hidden');
{
  // Execute shelfRingFor against stub state: the ring describes
  // the flavor's current slot (poured count live), moves to its
  // next call, reads full once every call is poured, stays off
  // flavors outside the recipe, and vanishes while hidden.
  const src = fizz.slice(fizz.indexOf('function shelfRingFor'), fizz.indexOf('function renderShelf'));
  const load = (l1, tapsFor) => eval(src + '; shelfRingFor');
  const tapsStub = (id, idx) => (idx != null ? cur.recipe.taps[idx] : 1);
  let cur = { recipe: { seq: ['ice', 'cola', 'ice'], taps: [1, 3, 2] }, stepIdx: 1, tapsDone: 2, recipeHidden: false };
  let ringFor = load(cur, tapsStub);
  assert(JSON.stringify(ringFor('cola')) === JSON.stringify({ taps: 3, done: 2 }),
    'shelf ring: current flavor shows its slot taps and live pour count');
  assert(JSON.stringify(ringFor('ice')) === JSON.stringify({ taps: 2, done: 0 }),
    'shelf ring: a flavor called again later rings its next slot, unfilled');
  assert(ringFor('mint') === null, 'shelf ring: flavors outside the recipe get no ring');
  cur = { recipe: { seq: ['ice', 'cola', 'ice'], taps: [1, 3, 2] }, stepIdx: 3, tapsDone: 0, recipeHidden: false };
  ringFor = load(cur, tapsStub);
  assert(JSON.stringify(ringFor('cola')) === JSON.stringify({ taps: 3, done: 3 }),
    'shelf ring: fully poured flavor reads a full ring');
  cur = { recipe: { seq: ['cola'], taps: [3], mystery: true }, stepIdx: 0, tapsDone: 1, recipeHidden: false };
  ringFor = load(cur, tapsStub);
  assert(ringFor('cola') === null, 'shelf ring: mystery recipes put no ring on any button (no flavor leak)');
  cur = { recipe: { seq: ['cola'], taps: [3] }, stepIdx: 0, tapsDone: 1, recipeHidden: true };
  ringFor = load(cur, tapsStub);
  assert(ringFor('cola') === null, 'shelf ring: memorized (hidden) recipes put no ring on any button');
}
// Pumpkin label (Jared's screenshot: PUMPKI / N, no hyphen): the
// 7-letter single-word names get soft hyphens AND the long-name
// smaller font, so they fit on one line and any forced break
// lands on the soft hyphen with its glyph showing.
assert(fizz.includes('pumpkin: "Pump\\u00ADkin"') &&
       fizz.includes('coconut: "Coco\\u00ADnut"') &&
       fizz.includes('vanilla: "Van\\u00ADilla"') &&
       fizz.includes('!f.name.includes(" ") && f.name.length >= 7'),
  'pumpkin break: soft hyphen in Pumpkin/Coconut/Vanilla, 7+ letter single words take the smaller name font');
// The disc interior fills with the liquid color, not pink: a
// partial pour is a rising liquid gradient over the neutral disc,
// a finished slot is solid liquid color.
assert(fizz.includes('style="background:${f.color};--ring:${tapRing(taps, taps)};') &&
       fizz.includes('background:linear-gradient(to top,${f.color} ${pct}%,var(--card2) ${pct}%)') &&
       fizz.includes('background:linear-gradient(to top,${SLOT_MYSTERY_FILL} ${pct}%,#3a2f73 ${pct}%)'),
  'slot interiors fill with the liquid color (mystery purple inside mystery slots)');
{
  // Run the game's own helper: the ring is a conic-gradient whose
  // arcs are exactly the two segment colors - SEG_POURED (green)
  // for poured taps, SEG_WAIT (gray) for the rest - whatever the
  // tap count.
  const fnStart = fizz.indexOf('const SEG_WAIT');
  const fnEnd = fizz.indexOf('/* readable name ink');
  const { tapRing, SEG_WAIT, SEG_POURED, SLOT_MYSTERY_FILL } =
    eval(fizz.slice(fnStart, fnEnd) + '; ({ tapRing, SEG_WAIT, SEG_POURED, SLOT_MYSTERY_FILL })');
  assert(SEG_WAIT === '#8d99a8', 'waiting segments are mid gray #8d99a8');
  assert(SEG_POURED === '#2ed573', 'poured segments are the warm rich green #2ed573');
  assert(SLOT_MYSTERY_FILL === '#7c3aed', 'mystery interior fill is the mystery purple #7c3aed');
  const count = (s, sub) => s.split(sub).length - 1;
  for (const taps of [1, 2, 3, 5, 7]) {
    for (let done = 0; done <= taps; done++) {
      const ring = tapRing(taps, done);
      assert(ring.startsWith('conic-gradient(from -90deg,'),
        'ring is a conic-gradient for ' + done + '/' + taps);
      assert(count(ring, SEG_POURED) === done,
        'ring has ' + done + ' green (done) segments at ' + done + '/' + taps);
      assert(count(ring, SEG_WAIT) === taps - done,
        'ring has ' + (taps - done) + ' gray (waiting) segments at ' + done + '/' + taps);
    }
  }
  assert(tapRing(4, 1).startsWith('conic-gradient(from -90deg,#2ed573 8deg 82deg,'),
    'first arc of a 4-tap ring is the poured segment (16deg gaps)');
}
// Sort button in the recipe head is icon-only: no sort-name words,
// no visible hotkey tag; the current sort still names itself on
// the button's tooltip and aria-label, and Q still cycles.
assert(fizz.includes('aria-label="Sort flavors" title="Sort flavors">⇅</button>') &&
       !fizz.includes('id="sortLabel"') &&
       !fizz.includes('id="sortKeyTag"') &&
       fizz.includes('btn.title = "Sort flavors: " + sortLabel()') &&
       fizz.includes('btn.setAttribute("aria-label", "Sort flavors, currently " + sortLabel()'),
  'sort button: icon-only in the recipe head, current sort on tooltip/aria-label');

// Phone-width flavor names sit one size smaller so long names fit
// with the soft-hyphen wrapping instead of breaking mid-letter.
assert(fizz.includes('.ingredient .ing-name{font-size:.51rem}') &&
       fizz.includes('.ingredient .ing-name.long-name{font-size:.48rem}') &&
       !fizz.includes('.ingredient .ing-name{font-size:.57rem}'),
  'mobile flavor name font stepped down (.57/.53 -> .51/.48rem)');

// Current-bottle focus: the live vial is highlighted (warm focus
// spot walked over it + a slight swell), the camera dollies toward
// it, and the flavor's 2D icon floats in front of it as a badge
// that never names a hidden flavor.
assert(fizz.includes('const focusLight = new THREE.SpotLight(0xffe9c4, 0, 26, 0.5, 0.9, 1.4)') &&
       fizz.includes('focusLight.intensity = 150 * STAGE.focusAmt') &&
       fizz.includes('STAGE.focusX += (fp.x - STAGE.focusX) * fk'),
  'bottle focus: warm focus spot eases over the live vial');
assert(fizz.includes('tank.group.scale.setScalar((tank.scale || 1) * (1 + 0.055 * tank.focusS))') &&
       fizz.includes('(STAGE.camZ || 11.5) - STAGE.zoom * 2.4 - fAmt * 1.9'),
  'bottle focus: live vial swells slightly, camera dollies in gently');
assert(fizz.includes('id="stageNow"') && fizz.includes('class="stage-now-icon"') &&
       fizz.includes('function updateStageNowBadge()') &&
       fizz.includes('.stage-now{position:absolute;') && fizz.includes('.stage-now.show{display:flex}') &&
       fizz.includes('el.querySelector(".stage-now-icon").innerHTML = "<span class=\\"flav-glyph\\">" + (hidden ? "?" : iconFor(id)) + "</span>"') &&
       fizz.includes('el.querySelector(".stage-now-name").textContent = hidden ? "Mystery mix" : flavorById(id).name'),
  'bottle focus: 2D icon badge overlays the live bottle, "?" while the flavor is hidden');
// The badge hangs BELOW the bottle now: the projection anchors
// at the bottle's base (no more topY + 0.8 above the cap) and the
// CSS translate drops the chip under that anchor instead of
// lifting it above.
assert(fizz.includes('v.set(p.x, p.y + 0.12 * (tank.scale || 1), p.z).project(STAGE.camera)') &&
       !fizz.includes('(tank.topY || 3.2) + 0.8') &&
       fizz.includes('transform:translate(-50%,22%)') &&
       !fizz.includes('transform:translate(-50%,-118%)'),
  'bottle focus: the 2D badge hangs below the bottle (base anchor + downward translate)');
// Current-bottle sparkles: a warm point shell registered on
// STAGE, walked to the focus point each frame, twinkling via a
// sin pulse - and under reduced motion the twinkle term is a
// constant (visible but still), with no spin.
assert(fizz.includes('const focusSparkles = new THREE.Points(focusSparkGeo') &&
       fizz.includes('focusLight, focusSparkles, sideValves,') &&
       fizz.includes('sp.position.set(STAGE.focusX, STAGE.focusY, STAGE.focusZ)') &&
       fizz.includes('const tw = REDUCED_MOTION ? 0.55 : 0.55 + 0.45 * Math.sin(t * 3.1);') &&
       fizz.includes('sp.material.opacity = 0.85 * STAGE.focusAmt * tw;') &&
       fizz.includes('if (!REDUCED_MOTION) sp.rotation.y = t * 0.5;') &&
       fizz.includes('if (STAGE.focusSparkles) STAGE.focusSparkles.visible = false;'),
  'bottle focus: warm sparkles twinkle around the live bottle, static under reduced motion, hidden on exit');
// Recipe text below the flavors (Jared correction): the drink
// name, the level line and the Now Playing label now sit in the
// .recipes-below card under the flavor grid, stacked as blocks,
// and the text WRAPS in full - the one-line squeeze rules and
// the Now Playing 32% cap that governed the old in-bar head are
// overridden for that card, so nothing ellipsizes there.
assert(fizz.includes('.recipes-below .recipe-name{display:block;') &&
       fizz.includes('.recipes-below .recipe-sub{display:block;') &&
       fizz.includes('.recipes-below .now-playing{display:block; margin-top:2px; max-width:none; flex:none;') &&
       (fizz.match(/white-space:normal; overflow:visible; text-overflow:clip/g) || []).length >= 3,
  'recipe text below flavors: name, level line and song label wrap in full - no ellipsis in the below-flavors card');
// Recipe slot icons: NO blue badge (Jared: dont put blue icons
// around fruit in recipe bar). The .slot-icon base rule carries
// no border, no badge background, no badge shadow - the fruit
// sits directly in the slot disc, and the tap segment rim stays
// the only ring on the slot. The shelf followed later (Jared:
// "no blue circles around the flavors now we have the
// outlines"): with the light-gray readability halo on every
// glyph, the shelf .ing-icon badge is gone too - no blue border,
// no dark badge disc, the icon sits directly on the flavor
// button like the recipe slots do. The shelf completion rings
// are a separate element and stay. Scope: the stage-now badge
// and the hotkey panel badge are SEPARATE rules (same styling,
// different elements) and keep theirs; Jared named the shelf.
{
  const siStart = fizz.indexOf('.slot-icon{font-size:1.65rem');
  const slotIconRule = fizz.slice(siStart, fizz.indexOf('.slot-sub{', siStart));
  assert(siStart >= 0 && slotIconRule.length > 0 &&
         !slotIconRule.includes('#4fc3f7') && !slotIconRule.includes('rgba(4,32,54,.92)') &&
         !slotIconRule.includes('border:') && !slotIconRule.includes('box-shadow:'),
    'recipe slots: slot icon has no blue badge - no border, badge background or badge shadow');
  const iiStart = fizz.indexOf('.ingredient .ing-icon{');
  const ingIconRule = fizz.slice(iiStart, fizz.indexOf('.ingredient .ing-icon.ringed::before', iiStart));
  assert(iiStart >= 0 && ingIconRule.length > 0 &&
         !ingIconRule.includes('#4fc3f7') && !ingIconRule.includes('rgba(4,32,54,.92)') &&
         !ingIconRule.includes('border:') && !ingIconRule.includes('box-shadow:') &&
         fizz.includes('<span class="flav-glyph">${iconFor(id)}</span>'),
    'shelf flavors: shelf icon has no blue badge - no border, badge background or badge shadow, the halo carries readability');
  const snStart = fizz.indexOf('.stage-now-icon{');
  const stageNowRule = fizz.slice(snStart, fizz.indexOf('}', snStart));
  assert(snStart >= 0 && stageNowRule.includes('border:1.5px solid #4fc3f7'),
    'scope: stage-now badge is a separate rule and keeps its own styling (Jared named the flavors shelf)');
}
// Readability halo (Jared: "thin off white outline on all soda
// flavor icons will help with readability. Licorice is very dark
// hard to read both the icon and letters"): a thin soft light-gray
// drop-shadow stack hugs each flavor GLYPH's own silhouette -
// not a badge, not a ring, no filled background, no blue. The
// slot icon carries it directly; on the other surfaces (shelf
// icon, stage-now badge, hotkey panel) the glyph is wrapped in
// .flav-glyph so the halo hugs the glyph itself.
// The letters get the same idea as a hairline light-gray stroke:
// the slot's .slot-sub, the shelf .ing-name (its hotkey tag
// inherits the stroke), and the stage-now flavor name.
{
  const haloStart = fizz.indexOf('.slot-icon, .flav-glyph{filter:');
  const haloRule = fizz.slice(haloStart, fizz.indexOf('}', haloStart));
  assert(haloStart >= 0 &&
         (haloRule.match(/drop-shadow\(/g) || []).length === 8 &&
         haloRule.includes('rgba(198,206,214,.55)') &&
         haloRule.includes('drop-shadow(.6px 0 0') &&
         !haloRule.includes('#ffffff') && !haloRule.includes('#fff)') &&
         !haloRule.includes('background') && !haloRule.includes('border'),
    'readability halo: thin light-gray drop-shadow outline on .slot-icon and .flav-glyph, no badge fill or ring');
  assert(fizz.includes('<span class="flav-glyph">${iconFor(id)}</span></span><span class="ing-name') &&
         fizz.includes('<span class="hotkey-icon" aria-hidden="true"><span class="flav-glyph">${a.icon}</span></span>') &&
         fizz.includes('el.querySelector(".stage-now-icon").innerHTML = "<span class=\\"flav-glyph\\">" + (hidden ? "?" : iconFor(id)) + "</span>"'),
    'readability halo: glyph wrapped in .flav-glyph on the shelf, hotkey panel and stage-now badge');
  const subRule = fizz.slice(fizz.indexOf('\n  .slot-sub{'), fizz.indexOf('.seq-slots.many .slot-sub{'));
  assert(subRule.includes('-webkit-text-stroke:.3px rgba(198,206,214,.6)') && subRule.includes('paint-order:stroke fill'),
    'readability letters: slot letter carries the hairline light-gray stroke');
  assert(fizz.includes('.ingredient .ing-name{font-size:.78rem; line-height:1.05;\n    -webkit-text-stroke:.25px rgba(198,206,214,.6); paint-order:stroke fill}') &&
         fizz.includes('-webkit-text-stroke:.25px rgba(198,206,214,.6); paint-order:stroke fill}\n  .stage-now.mystery'),
    'readability letters: shelf name and stage-now name carry the hairline light-gray stroke');
}
// Desktop letters and icon outlines (Jared): on desktop
// viewports the flavor letters run LARGER with a clearly
// visible light-gray outline (the shelf name keeps its .8px
// light-gray stroke), and the flavor ICONS - shelf glyphs,
// recipe slot glyphs, and the slot letter when it stands in
// as the slot's glyph - get a DUAL outline: a THICK dark
// gray ring (#343b49, 1.6px drop-shadow offsets) hugging
// the glyph, with a THIN light gray ring (3px offsets)
// outside it. drop-shadow follows the glyph's own alpha
// silhouette, so the stack works on emoji glyphs exactly
// as on letter glyphs; the dark shadows are listed first
// (painted on top), the light ones after (painted under,
// reaching further out), which is what makes the order
// read glyph -> dark ring -> light ring. The slot letter's
// old single light stroke is zeroed in this block so no
// light line sits between the glyph and its dark ring.
// Phones keep the current sizes and hairlines. All of it
// lives in the one final min-width:561px block.
{
  const desk = fizz.slice(fizz.indexOf('@media(min-width:561px)'));
  const glyphRule = desk.slice(desk.indexOf('.slot-icon, .flav-glyph{filter:'), desk.indexOf('.ingredient .ing-icon{'));
  assert(glyphRule.includes('drop-shadow(1.6px 0 0 #343b49)') &&
         glyphRule.includes('drop-shadow(3px 0 0 rgba(198,206,214,.95))') &&
         glyphRule.indexOf('#343b49') < glyphRule.indexOf('drop-shadow(3px 0 0 rgba(198,206,214,.95))') &&
         (glyphRule.match(/drop-shadow\(/g) || []).length === 16 &&
         !desk.includes('drop-shadow(1px 0 0 rgba(198,206,214,.85))') &&
         desk.includes('.ingredient .ing-icon{font-size:1.7rem; width:34px; height:34px}') &&
         desk.includes('.ingredient .ing-name{font-size:.95rem;') &&
         desk.includes('-webkit-text-stroke:.8px rgba(198,206,214,.85); paint-order:stroke fill}\n    .ingredient .ing-name.long-name{font-size:.84rem}'),
    'desktop icons: shelf glyph bigger (1.7rem) with the dual outline - thick dark gray ring (1.6px, #343b49) listed before the thin light gray ring (3px) - and the shelf name bigger (.95rem) with its .8px light-gray stroke; the old single light halo is gone from the desktop block');
  assert(desk.includes('.seq-slot{max-width:38px}') &&
         desk.includes('.slot-icon{width:66%; font-size:1.9rem; font-size:50cqw}') &&
         desk.includes('.slot-sub{font-size:.84rem; -webkit-text-stroke-width:0; filter:') &&
         desk.includes('.seq-slots.letter-only .slot-sub{font-size:1.08rem}') &&
         (desk.match(/drop-shadow\(/g) || []).length === 32,
    'desktop icons: recipe slot glyph scales up (50cqw on a 38px disc) with the dual outline, slot letters run larger (.84rem, 1.08rem letter-only) wearing the same dual stack instead of the old stroke (32 drop-shadows in the block: 16 on the glyphs, 16 on the slot letter)');
}
// Integrated layout (Jared): the recipe card docks onto the
// stage - the stage's bottom margin is zeroed inside
// #levelMount, its bottom corners square off, and the card
// drops its top border and top corners so the stage's bottom
// border is the one shared frame line - no gap, no double
// border. (The card now holds the slot circles only; see the
// corrected-layout block below - the docking itself is
// unchanged.)
assert(fizz.includes('#levelMount .duel-stage{margin-bottom:0; border-bottom-left-radius:0; border-bottom-right-radius:0}') &&
       fizz.includes('.recipe-zone .recipe-card{border-top:none; border-top-left-radius:0; border-top-right-radius:0}'),
  'integrated layout: recipe card docked flush to the stage (slot circles only)');
// Corrected layout (Jared, after the thin-bar build moved too
// much into the scroll area: "no, the recipe circles only
// integrated with the stage!! everything else below the
// flavors. Move this flavor text and the icons down below
// flavors together... make sure the text wraps"): the slot
// circles are back in the card docked to the stage, and that
// stage unit holds ONLY the circles - no text, no buttons, no
// thin text strip. The drink text block (name, level line,
// Now Playing), the mystery clue and the four icon buttons sit
// together in the .recipes-below card in the scroll area,
// BELOW the flavor grid and below the Game Boosts tray (Jared:
// boosts above the recipe details and options). The page footer
// tagline stays removed.
assert(!fizz.includes('progress is kept for this visit') && !fizz.includes('<footer'),
  'corrected layout: the Soda Alchemy footer tagline stays removed, its space goes to the game');
{
  const stageUnit = fizz.slice(fizz.indexOf('id="recipeCard"'), fizz.indexOf('class="game-scroll"'));
  assert(stageUnit.includes('id="seqSlots"') &&
         !stageUnit.includes('id="recipeName"') && !stageUnit.includes('id="recipeSub"') &&
         !stageUnit.includes('id="nowPlaying"') && !stageUnit.includes('id="mysteryClue"') &&
         !stageUnit.includes('id="shelfSortBtn"') && !stageUnit.includes('id="songNextBtn"') &&
         !stageUnit.includes('id="hotkeysBtnGame"') && !stageUnit.includes('id="restartRoundBtn"') &&
         !stageUnit.includes('id="sortMenu"'),
    'corrected layout: the stage unit holds only the recipe slot circles - no text, no buttons, no strip');
}
assert(fizz.indexOf('id="seqSlots"') < fizz.indexOf('class="game-scroll"') &&
       fizz.indexOf('class="game-scroll"') < fizz.indexOf('id="ingredients"') &&
       fizz.indexOf('id="ingredients"') < fizz.indexOf('class="boost-tray"') &&
       fizz.indexOf('class="boost-tray"') < fizz.indexOf('id="recipesBelow"') &&
       fizz.indexOf('id="recipesBelow"') < fizz.indexOf('id="recipeName"') &&
       fizz.indexOf('id="recipeName"') < fizz.indexOf('id="recipeSub"') &&
       fizz.indexOf('id="recipeSub"') < fizz.indexOf('id="nowPlaying"') &&
       fizz.indexOf('id="nowPlaying"') < fizz.indexOf('id="mysteryClue"') &&
       fizz.indexOf('id="mysteryClue"') < fizz.indexOf('id="shelfSortBtn"') &&
       fizz.indexOf('id="shelfSortBtn"') < fizz.indexOf('id="sortMenu"'),
  'corrected layout: slots docked with the stage; scroll order is flavor grid, then Game Boosts, then the text + clue + icon buttons section');
assert(fizz.includes('#recipeCard .seq-slots{margin-top:0}') &&
       fizz.includes('.recipes-below .sort-menu{top:auto; bottom:44px; right:8px}'),
  'corrected layout: slots sit flush in the docked card; sort popover anchors up from the below-flavors section');
// Peach vs Orange, told apart in the drawn plate glyphs and the
// liquid color: Peach wears its cleft crease, a squatter
// silhouette, a leaf leaning the opposite way, and a pinker
// blush pour color; Orange is dotted with peel dimples and
// finished with a navel dot at its base.
{
  const glyphs = fizz.slice(fizz.indexOf('const PLATE_GLYPHS'), fizz.indexOf('function drawNameplate'));
  const orangeGlyph = glyphs.slice(glyphs.indexOf('orange(g, s)'), glyphs.indexOf('blueraspberry(g, s)'));
  const peachGlyph = glyphs.slice(glyphs.indexOf('peach(g, s)'), glyphs.indexOf('watermelon(g, s)'));
  assert(orangeGlyph.includes('peel dimples') && orangeGlyph.includes('// navel') &&
         orangeGlyph.includes('[-0.5, 0.35]') && orangeGlyph.includes('pCircle(g, 0, s * 0.84, s * 0.1)'),
    'plate glyphs: Orange has peel dimples and a navel dot');
  assert(peachGlyph.includes('cleft crease') && peachGlyph.includes('quadraticCurveTo(s * 0.2, s * 0.05, 0, s * 0.66)') &&
         peachGlyph.includes('pLeaf(g, -s * 0.12, -s * 0.58, s * 0.52, -0.5)'),
    'plate glyphs: Peach has the cleft crease and the opposite-leaning leaf');
  assert(fizz.includes('{ id: "peach",   name: "Peach",               color: "#ff9e86"') &&
         fizz.includes('{ id: "orange",  name: "Orange",              color: "#f97316"'),
    'flavor colors: Peach pours a pinker blush (#ff9e86) than Orange (#f97316)');
}
// Combo rank titles: the pun-parody pool escalates under the
// combo count - a new rank every 3 combo points from combo 2,
// capped at the top rank. TEXT ONLY (Jared: dont change the
// audio): the whole combo-rank code path contains no voice line,
// no voice playback and no sfx call.
assert(fizz.includes('id="comboRank"') && fizz.includes('const COMBO_RANKS = [') &&
       fizz.includes('rankEl.textContent = rank;'),
  'combo ranks: rank element in the combo display, written by updateCombo');
{
  const rankStart = fizz.indexOf('const COMBO_RANKS');
  const rankSlice = fizz.slice(rankStart, fizz.indexOf('function updateRace'));
  assert(!rankSlice.includes('sayLine') && !rankSlice.includes('playVoiceLine') && !rankSlice.includes('sfx.'),
    'combo ranks: text only - no voice lines, voice playback or sfx in the rank code path');
  const { COMBO_RANKS, comboRankFor } =
    eval(fizz.slice(rankStart, fizz.indexOf('function comboMult')) + '; ({ COMBO_RANKS, comboRankFor })');
  assert.deepEqual(COMBO_RANKS, [
    'Star Pour Wars', 'Lord of the Fizz', 'Lord of the Rizz', 'Harry Popper',
    'The Fizzfather', 'Jurassic Pop', 'Pop Fiction', 'The Empire Strikes Fizz',
    'Fizz and the Furious', 'The Great Fizzby', 'Game of Cones', 'Breaking Bubbles',
    'The Walking Fizz', 'Soda Wars', 'Captain Fizzman: Civil Pour',
  ], 'combo ranks: the 15 pun-parody titles, in escalation order');
  assert(comboRankFor(0) === '' && comboRankFor(1) === '', 'no rank below combo 2');
  assert(comboRankFor(2) === 'Star Pour Wars' && comboRankFor(4) === 'Star Pour Wars', 'rank 1 covers combo 2-4');
  assert(comboRankFor(5) === 'Lord of the Fizz' && comboRankFor(8) === 'Lord of the Rizz',
    'a new rank every 3 combo points');
  assert(comboRankFor(44) === 'Captain Fizzman: Civil Pour' && comboRankFor(120) === 'Captain Fizzman: Civil Pour',
    'the top rank caps and holds');
}
// Easy-mode tap targets: the 3D bottle and the recipe slots pour
// through pickIngredient, exactly like the flavor buttons; Hard
// mode keeps both display-only.
assert(fizz.includes('function onStagePointerDown(e)') &&
       fizz.includes('if (difficultyMode !== "easy" || gamePaused) return;') &&
       fizz.includes('STAGE.raycaster.intersectObjects(STAGE.tankGroup.children, true)') &&
       fizz.includes('g.userData.tankIndex = i;') &&
       fizz.includes('renderer.domElement.addEventListener("pointerdown", onStagePointerDown)'),
  'easy taps: raycast bottle taps bound once on the canvas, Easy mode only');
assert(fizz.includes('data-slot="${i}"') &&
       fizz.includes('slotsEl.classList.toggle("easy-tap", easyMode)') &&
       fizz.includes('.seq-slots.easy-tap .seq-slot{cursor:pointer}') &&
       fizz.includes('const slot = e.target.closest(".seq-slot");') &&
       fizz.includes('const id = l1.recipe.seq[Number(slot.dataset.slot)];'),
  'easy taps: recipe slots carry their index, pointer in Easy, click pours via pickIngredient');
assert.equal(fizz.split('pickIngredient(id, document.querySelector(`#ingredients [data-ing="${id}"]`))').length - 1, 2,
  'bottle and slot taps route through pickIngredient with the flavor button as the anim target');
assert(fizz.includes('const ingBtn = document.querySelector(`#ingredients [data-ing="${id}"]`);') &&
       fizz.includes('else pickIngredient(id, ingBtn);'),
  'hotkey taps route through pickIngredient with the same flavor button (unless the space shows a boost offer - see the offer pins)');
// Refined bottle lighting: pale key with a tightened shadow
// camera, true back rims (pink + teal), a frontal plate fill, a
// tamer environment, and sharper glass clearcoat.
assert(fizz.includes('new THREE.SpotLight(0xd8f7ee, 330, 42, 0.62, 0.55, 1.6)') &&
       fizz.includes('keyLight.shadow.camera.near = 4; keyLight.shadow.camera.far = 30;') &&
       fizz.includes('keyLight.shadow.normalBias = 0.02;') &&
       fizz.includes('rimLight.position.set(6.5, 8, -5.5)') &&
       fizz.includes('const rimTeal = new THREE.SpotLight(0x2dd4d2, 170, 42, 0.6, 0.7, 1.6)') &&
       fizz.includes('const frontFill = new THREE.DirectionalLight(0xcfe8ff, 0.55)') &&
       fizz.includes('scene.environmentIntensity = 0.85') &&
       fizz.includes('renderer.toneMappingExposure = 1.15') &&
       fizz.includes('clearcoatRoughness: 0.06') && fizz.includes('envMapIntensity: 1.35'),
  'lighting: pale key + tight shadow camera, back rims, frontal fill, tamer env, sharper glass');

// Coin streaming on big wins.
assert(fizz.includes('const count = Math.min(36, Math.max(10, Math.round(amount / 2)))'),
  'stream size scales with the award');
assert(fizz.includes('const stagger = amount >= 50 ? 95 : 70'), 'coins leave one by one over a few seconds');
assert(fizz.includes('setCoinDisplay(from + Math.round(amount * (landed + 1) / count))'),
  'bank counts up as each coin lands');
assert(fizz.includes('beep(880 + landed * 28'), 'chime per landed coin, rising pitch');

// Fizz Coins (Jared, Jan 1 2027): the purse is its own currency -
// the Progress Coin cartoon design recolored pink with an F - shown
// in the top bar (the header counter IS the purse display, in the
// coin spot of the mobile header too) and credited by every win.
// Boosts pay Fizz first (local only, no parent spend event); short
// on Fizz, Progress Coins are the backup via the tray toggle
// (automatic) or the confirm dialog, through the single spend hook.
assert(fizz.includes('.coin-disc.fizz-coin,.coin-fly.fizz-coin,.mini-coin.fizz-coin{') &&
       fizz.includes('#ff7fbe') && fizz.includes('border-color:#9c1159'),
  'fizz coin: same coin design as the P coin, pink palette override');
assert(fizz.includes('<span class="coin-disc fizz-coin" aria-hidden="true" title="Fizz Coin">F</span><span id="coinVal">'),
  'top bar purse shows the pink F coin in the coin counter');
assert(fizz.includes('counter.setAttribute("aria-label", "Fizz Coins: " + n)'),
  'counter aria-label names Fizz Coins');
assert(fizz.includes('plus.textContent = "+" + amount + " Fizz Coins"') &&
       fizz.includes('coin.className = "coin-fly fizz-coin"') && fizz.includes('coin.textContent = "F"'),
  'win earnings fly pink F coins and pop as Fizz Coins');
assert(fizz.includes('el.className = "grand-piece " + (isCoin ? "coin-rain fizz-coin" : "confetti")'),
  'finale rain coins are Fizz Coins too');
{
  const fizzSpend = fizz.slice(fizz.indexOf('function spendFizzCoins'), fizz.indexOf('function spendProgressCoins'));
  assert(fizzSpend.includes('l1.coins -= boost.cost') && fizzSpend.includes('setCoinDisplay(l1.coins)') &&
         !fizzSpend.includes('reportBoostSpend'),
    'fizz-first: purse deduction is local only, no parent spend event');
  const progSpend = fizz.slice(fizz.indexOf('function spendProgressCoins'), fizz.indexOf('function boostDenied'));
  assert(progSpend.includes('if (!reportBoostSpend(boost)) return false') &&
         !progSpend.includes('l1.coins -='),
    'progress fallback: single spend hook, purse untouched (never both currencies)');
}
assert.equal(fizz.split('reportBoostSpend(boost)').length - 1, 2,
  'reportBoostSpend defined once and called once (inside spendProgressCoins)');
assert.equal(fizz.split('spendFizzCoins(boost, btn)').length - 1, 2,
  'fizz spend defined once, called once from useBoost');
assert.equal(fizz.split('spendProgressCoins(').length - 1, 3,
  'progress spend defined once, called from useBoost (toggle) and the confirm dialog only');
{
  const ub = fizz.slice(fizz.indexOf('function useBoost'), fizz.indexOf('function openPayConfirm'));
  assert(ub.indexOf('l1.coins >= boost.cost') > -1 &&
         ub.indexOf('l1.coins >= boost.cost') < ub.indexOf('if (payWithProgress)') &&
         ub.indexOf('if (payWithProgress)') < ub.indexOf('openPayConfirm(boost, btn)'),
    'useBoost order: Fizz first, then toggle auto-pay, then confirm dialog');
  assert(ub.includes('applyBoost(boost, btn)'), 'a settled payment applies the boost');
}
assert(fizz.includes('let payWithProgress = false') && fizz.includes('id="payProgressToggle"') &&
       fizz.includes('payTgl.checked = payWithProgress') &&
       fizz.includes('payWithProgress = payTgl.checked'),
  'pay-with-Progress toggle: session state, re-applied and rebound per level');
assert(fizz.includes('id="payConfirmOverlay"') && fizz.includes('id="payConfirmText"') &&
       fizz.includes('"Not enough Fizz Coins. Pay " + boost.cost +') &&
       fizz.includes('" Progress Coins for " + boost.name + "?"') &&
       fizz.includes('id="payConfirmYes"') && fizz.includes('id="payConfirmNo"'),
  'confirm dialog: names the price in Progress Coins and the boost, Pay / Cancel');
assert(fizz.includes('Fizz Coins first · Progress Coins as backup'),
  'boost tray note states the payment order');
assert(fizz.includes('aria-label="Game boosts: pay Fizz Coins first, Progress Coins as backup"'),
  'boost tray aria-label matches the flow');

// Progress Coins meter + accomplishments (Jared, Jan 1 2027):
// the top bar shows BOTH coins - the pink Fizz purse the game owns
// and a bronze Progress meter whose balance belongs to the host.
// Rounds pay Fizz only; Progress Coins come from accomplishments,
// once per visit each, through the same deduped win channel.
assert(fizz.includes('id="progressCoinCounter"') && fizz.includes('id="progressCoinVal"') &&
       fizz.includes('<span class="coin-disc" aria-hidden="true" title="Progress Coin">P</span>'),
  'top bar: bronze Progress Coins meter beside the Fizz purse');
assert(fizz.includes('function setProgressCoinDisplay(n)') &&
       fizz.includes('counter.setAttribute("aria-label", "Progress Coins: " + progressCoinsKnown.toLocaleString())') &&
       fizz.includes('sessionStorage.getItem("fizz-progress-coins")') &&
       fizz.includes('t === "progression-progress-coins" && typeof e.data.balance === "number"'),
  'progress meter: host balance pushes update it, last known value kept in sessionStorage for the visit');
assert(fizz.includes('const PROGRESS_ACCOMPLISHMENTS = { firstClear: 25, threeStar: 15, hardClear: 15, finale: 100 }') &&
       fizz.includes('const paidAccomplishments = new Set()') &&
       fizz.includes('const hardClearedLevels = new Set()') &&
       fizz.includes('function reportAccomplishment(kind, level, allCleared)') &&
       fizz.includes('accomplishment: kind') && fizz.includes('amount: amount') &&
       fizz.includes('"accomp-" + kind + "-" + level + "-"'),
  'accomplishments: one tunable table, per-visit paid set, distinct dedupe ids per accomplishment');
{
  const rw = fizz.slice(fizz.indexOf('function roundWon()'), fizz.indexOf('function roundLost()'));
  assert(!fizz.includes('reportRoundWin') && !rw.includes('fizz-academy-win') &&
         rw.includes('if (firstClear) reportAccomplishment("firstClear", level, allCleared)') &&
         rw.includes('if (firstThreeStar) reportAccomplishment("threeStar", level, allCleared)') &&
         rw.includes('if (firstHardClear) reportAccomplishment("hardClear", level, allCleared)') &&
         rw.includes('if (isFinale) reportAccomplishment("finale", level, allCleared)') &&
         rw.includes('awardCoins(coinsEarned + championBonus)'),
    'round wins pay Fizz Coins only; Progress Coins fire once per accomplishment (first clear / 3 stars / Hard clear / finale)');
}
assert(fizz.includes('function showProgressAward(amount)') &&
       fizz.includes('plus.innerHTML = \'<span class="coin-disc" aria-hidden="true">P</span>+\' + amount + " Progress Coins"'),
  'accomplishment payout pops "+N Progress Coins" in bronze at the Progress meter');

// Voice & bubble pacing (Jared: voice responses less frequent,
// more space between, less cutoffs; bubbles less frequent too).
// All four knobs are named constants; a playing clip is never
// interrupted by the next line; ambient banter is gated while
// informational bubbles (denials, hints, warnings, win/lose,
// story) carry no ambient flag and always show.
assert(fizz.includes('const VOICE_LINE_CHANCE = 0.25') &&
       fizz.includes('const VOICE_MIN_GAP_MS = 25000') &&
       fizz.includes('const BANTER_BUBBLE_CHANCE = 0.4') &&
       fizz.includes('const BANTER_GAP_MIN_MS = 75000') &&
       fizz.includes('const BANTER_GAP_SPAN_MS = 45000') &&
       fizz.includes('function voiceGapAllows()'),
  'pacing: frequency, gap and bubble knobs are named tunable constants (breathe-more pass: voice 0.25 / 25s gap, banter every 75-120s)');
{
  const pv = fizz.slice(fizz.indexOf('function playVoiceLine'), fizz.indexOf('function stopAllSounds'));
  assert(pv.includes('if (!exclusive && isVoiceSpeaking()) return false') &&
         pv.indexOf('if (!exclusive && isVoiceSpeaking()) return false') < pv.indexOf('stopAllVoices(!exclusive)'),
    'no cutoffs: a non-story line never interrupts a playing clip; story (exclusive) still takes over');
  const em = fizz.slice(fizz.indexOf('function emote('), fizz.indexOf('function exchange('));
  assert(em.includes('if (opts.ambient && !opts.paced) {') &&
         em.includes('if (Math.random() >= BANTER_BUBBLE_CHANCE) return false;') &&
         em.includes('tryVoice = voiceGapAllows() && Math.random() < VOICE_LINE_CHANCE') &&
         em.includes('if (spoke) lastVoiceAt = Date.now()') &&
         em.includes('if (text && !isVoiceSpeaking()) hideBubble(other)'),
    'emote: ambient bubbles pass the global gate, then roll the bubble chance; ambient voice rolls chance + min gap; voiced lines stamp the gap clock');
  const ex = fizz.slice(fizz.indexOf('function exchange('), fizz.indexOf('function setDuelLine'));
  assert(ex.includes('if (Math.random() >= BANTER_BUBBLE_CHANCE) return false') &&
         ex.includes('pairVoice = voiceGapAllows() && Math.random() < VOICE_LINE_CHANCE') &&
         ex.includes('voiceOn: pairVoice'),
    'exchange: an ambient pair rolls once for bubbles and once for voice, so pairs never half-show or half-speak');
}
assert((fizz.match(/ambient: true/g) || []).length >= 6 &&
       fizz.includes('(isMystery || finMatchPoint) ? {} : { ambient: true }') &&
       fizz.includes('cosMatchPt ? {} : { ambient: true }'),
  'ambient split: idle banter, quips, combo/scramble/stun-wake/decay/recovery and routine brew exchanges are thinned; mystery reveal + match points stay beats');
assert(fizz.includes('function exitGame()') && fizz.includes('stopMusic(); stopAllSounds(); stopStage();') &&
       fizz.includes('if (line.who === "fiz" || line.who === "cosmos") playVoiceLine(line.who, line.text, true)'),
  'true stops intact: exit/hide teardown stops all audio at once; story lines still play exclusive');

// Progression hooks preserved, exactly once.
assert.equal(fizz.split('fizz-academy-spend').length - 1, 1, 'single coin spend hook');
assert(fizz.includes('allCleared: !!allCleared'), 'allCleared win report kept');
assert(!fizz.includes('.embedded header.nav{display:none}') && !fizz.includes('classList.add("embedded")'),
  'embedded header stays visible in the overlay, real bar below the host strip');
assert(fizz.includes('id="coinCounter"') && fizz.includes('headerIsHidden()'),
  'coin flights target the game counter, top-edge fallback only if a host hides the header');
assert(fizz.includes('data-req-kind="flavor"') && fizz.includes('data-req-kind="recipe"'),
  'request form kinds flavor/recipe kept');
assert(!fizz.includes('"soda-flavor"') && !fizz.includes('"soda-recipe"'),
  'no staged request-kind contract reintroduced');

// Home button two-step navigation: during a level it quits to the
// game's home/story screen; pressed there it exits to Progression
// home (fizz-academy-go-home to a framed host, app root when
// standalone) and wears the red/green/blue exit ring on that screen.
assert.equal(fizz.split('type: "fizz-academy-go-home"').length - 1, 1, 'single go-home message post');
assert(fizz.includes('function goToProgressionHome()'), 'go-home exit function present');
assert(fizz.includes('window.location.href = "/"'), 'standalone go-home falls back to the app root');
assert(fizz.includes('classList.toggle("home-exit", homeExit)') && fizz.includes('#exitLevelBtn.home-exit'),
  'home button gets the RGB exit ring while the home screen shows');

// v35 flavor port.
for (const id of ['licorice', 'pumpkin', 'gingerale', 'maple']) {
  assert(fizz.includes(`{ id: "${id}",`), 'flavor defined: ' + id);
  assert(fizz.includes(`${id}: "`), 'icon defined: ' + id);
}
assert(fizz.includes('const SHELF_KEYS = "slgmczeauyvkobdrnpwixjft"'),
  'hotkeys extended in ingredient order (X licorice, J pumpkin, F ginger ale, T maple)');
// Hotkey default de-collision: T belongs to Maple and F to Ginger
// Ale, so Taunt defaults to Space and Fizz Shield to 4 (boosts are
// 1/2/3/4), and no two default keys collide.
assert(fizz.includes('def: " ", group: "Actions"'), 'taunt defaults to Space, not T');
assert(!fizz.includes('def: "t", group: "Actions"'), 'taunt no longer defaults to T');
assert(fizz.includes('cooldown: 0,  key: "4"'), 'fizz shield defaults to key 4');
assert(!fizz.includes('key: "f"'), 'no boost defaults to F (ginger ale owns it)');
assert(fizz.includes('keys 1 2 3 4'), 'boost tray note lists keys 1 2 3 4');
{
  const shelfKeys = fizz.match(/const SHELF_KEYS = "([^"]+)"/)[1];
  const all = [...shelfKeys, '1', '2', '3', '4', 'h', ' ', 'q'];
  assert.equal(new Set(all).size, all.length, 'no two default hotkeys collide');
}
{
  const m = fizz.match(/const SHELF_ORDER = \[([\s\S]*?)\];/);
  assert(m, 'SHELF_ORDER found');
  const ids = [...m[1].matchAll(/"([a-z]+)"/g)].map(x => x[1]);
  assert.equal(ids.length, 24, 'shelf order lists all 24 ingredients');
  assert.deepEqual(ids.slice(0, 5), ['licorice', 'rootbeer', 'cola', 'coconut', 'maple'],
    'dark/neutral end first');
  assert.equal(ids[ids.length - 1], 'grape', 'grape last on the end');
}
for (const name of ['Licorice Pumpkin Surprise', 'Pumpkin Patch Surprise',
                    'Licorice Midnight Twist', 'Ginger Maple Meltdown']) {
  assert(fizz.includes(name), 'new recipe present: ' + name);
}
assert(fizz.includes('RECIPE("Berry Glacier Pop", ["ice", "blueraspberry", "licorice", "acv", "lemon", "cream", "grape"])'),
  'grape at the end of Berry Glacier Pop, licorice + acv front-loaded for the early levels');
assert(fizz.includes('RECIPE("Eclipse Prime", ["grape", "cream", "mint", "vanilla", "ice", "cherry", "coconut", "lime", "strawberry", "orange", "rootbeer"]'),
  'root beer moved to the end of Eclipse Prime, ice mid-recipe (not first)');
assert(fizz.includes('rows = Math.ceil(base.length / cols)'), 'sort fills use dynamic rows for 24');

// Rare flavors early (Jared, Jan 1 2027): the rare pours are
// front-loaded in the recipe sequences, so even the short Level 1-3
// cuts of pool 0 serve them, and no early recipe is all-basic.
{
  const block = fizz.slice(fizz.indexOf('const L1_ROUNDS'), fizz.indexOf('let l1 = null'));
  const RECIPE = (name, seq, effect, effectText) => ({ name, seq });
  const pools = eval(block.replace('const L1_ROUNDS =', '').replace(/;\s*$/, ''));
  const BASIC = new Set(['strawberry', 'lemon', 'grape', 'cola', 'cream', 'cherry',
    'orange', 'peach', 'watermelon', 'pineapple', 'ice', 'vanilla']);
  const seenL1 = new Set();
  for (const r of pools[0].recipes) {
    r.seq.slice(0, 5).forEach(f => seenL1.add(f));
    assert(r.seq.slice(0, 5).some(f => !BASIC.has(f)),
      'pool 0 recipe opens with a rare/specialty flavor: ' + r.name);
  }
  assert.equal(seenL1.size, 24, 'all 24 flavors appear within the first 5 slots of pool 0 (Level 1 cuts)');
  for (const rare of ['licorice', 'maple', 'pickle', 'gingerale', 'acv'])
    assert(pools[0].recipes.filter(r => r.seq.slice(0, 5).includes(rare)).length >= 2,
      rare + ' is front-loaded in at least two pool 0 recipes');
  for (const p of pools)
    for (const r of p.recipes)
      assert.equal(new Set(r.seq).size, r.seq.length, 'no duplicate flavor inside a recipe: ' + r.name);
}

// Generative soda-shop music (ported pattern from Davy Battle 3D,
// PR #96): a seeded engine with a 12-mood catalog replaces the four
// fixed MUSIC_THEMES loops.
assert(!fizz.includes('const MUSIC_THEMES'), 'fixed MUSIC_THEMES loops replaced by the generative engine');
assert(fizz.includes('const SODA_SONGS = [') && fizz.includes('function composeMusicTrack') &&
       fizz.includes('function musicFamilyWanted') && fizz.includes('function noteMusicLevel'),
  'generative engine: catalog, composer, context families, per-level seeding');
for (const song of ['Bubbly Pop Parade', 'Sweet Shop Swing', 'Tangy Citrus Funk', 'Midnight Cola Blues',
                    'Cotton Candy Dream', 'Fizzy Fountain Rag', 'Root Beer Saloon', 'Peach Sorbet Waltz',
                    'Pickle Brine Curiosity', 'Licorice Shadow Waltz', 'Cosmos Duel Overture', 'Meltdown Reactor Rush'])
  assert(fizz.includes(song), 'soda-shop mood in catalog: ' + song);
assert(fizz.includes('id="nowPlaying"') && fizz.includes('id="songNextBtn"') && fizz.includes('function cycleSongPref'),
  'now playing label + next-song control in the recipe head');
assert(fizz.includes('l1.recipe.mystery') && fizz.includes('MUSIC.intensity >= 0.8'),
  'mystery phase and high pressure switch music families');

// v37 port: hero buttons combined, flatter, Story reads.
assert(fizz.includes('class="btn teal cta-combo" id="playBtn"') &&
       fizz.includes('<span>Game</span>'), 'v37: one combined Game button with the play icon inside');
assert(fizz.includes('class="btn cta-combo" id="startBtn" title="Read the story"') &&
       fizz.includes('<span class="cta-label">Story</span>'), 'v37: one combined Story button');
assert(fizz.includes('M22 4h-6a4 4 0 0 0-4 4v13'), 'v37: Story button carries a book/read icon, not a play triangle');
assert(fizz.includes('.btn.cta-combo{display:inline-flex') &&
       fizz.includes('box-shadow:0 2px 0 var(--edge)'), 'v37: combined buttons are flatter, less blown out');
assert(!fizz.includes('cta-pair') && !fizz.includes('id="gameBtn"') && !fizz.includes('id="storyPlayBtn"'),
  'v37: separate play bubbles and word buttons are gone');
assert(fizz.includes('$("#startBtn .cta-label").textContent = "Story"') &&
       fizz.includes('"Read the story"'), 'v37: story label stays just Story, titled Read the story');
assert(fizz.includes('$("#playBtn").addEventListener') && fizz.includes('$("#startBtn").addEventListener'),
  'v37: combined buttons are the wired ones');

// v38 port: pink play disc inside the Game button, toned down.
assert(fizz.includes('<span class="cta-play-disc"><svg viewBox="0 0 24 24"') &&
       fizz.includes('id="playBtn"'), 'v38: Game button carries the pink play disc inside it');
assert(fizz.includes('.cta-play-disc{') && fizz.includes('width:24px; height:24px; border-radius:50%'),
  'v38: play disc is a small round disc');
assert(fizz.includes('#f282b6 0%, #e7549f 55%, #c9337f 100%'), 'v38: disc uses the muted pink gradient');
assert(fizz.includes('.cta-play-disc svg{width:11px; height:11px'), 'v38: play triangle sits small inside the disc');

// v36 port: icon badges, pipework, livelier Core. (The blue
// badges were later removed from both the recipe slots and the
// shelf .ing-icon - pinned by the no-blue-badge asserts above.)
assert(fizz.includes('.ingredient .ing-icon{font-size:1.35rem'), 'v36: ingredient icons larger');
assert(fizz.includes('function pipeSeg(a, b, r, mat)') && fizz.includes('function pipeElbow(center, u, v, R, r, mat)') &&
       fizz.includes('function pipeFlange(pos, dir, r)'),
  'v39: pipework is built from straight runs, hard elbows and flange rings');
assert(fizz.includes('const pipeMetal = new THREE.MeshStandardMaterial({ color: 0x8a4a24') &&
       fizz.includes('const pipeDark = new THREE.MeshStandardMaterial({ color: 0x5c2e13'),
  'v39: weathered rust-brown industrial steel');
assert(fizz.includes('// riser') && fizz.includes('// overhead run') && fizz.includes('// gooseneck drop') &&
       fizz.includes('// cross main along X, teeing off the drop'),
  'v39: riser, overhead run, gooseneck drop and cross main per vial');
assert(fizz.includes('const glow1 = pipeSeg') && fizz.includes('const glow2 = pipeElbow') && fizz.includes('const glow3 = pipeSeg'),
  'v39: fizz line strapped alongside the riser and overhead run');
assert(fizz.includes('const inA = V3(1.42 * inletSide, topY - 0.08, 0), inB = V3(0.82 * rF * inletSide, topY - 0.62, 0)'),
  'v39+v40+v41: thick angled radial inlet plugs into the flask shoulder, side varies per vial');
assert(!fizz.includes('pipeCurve'),
  'v39: the old curved brass feed tube is gone (CatmullRom returns in v41 only for filigree ribs)');
assert(fizz.includes('tank.valve') && fizz.includes('tank.glowMat'), 'v36: valve wheels and fizz lines animate');
assert(fizz.includes('const coreHalo') && fizz.includes('const coreOrbit') && fizz.includes('const coreLight'),
  'v36: the Core has a halo, orbiting fizz orbs and its own light');
assert(fizz.includes('coreRings: [coreRing3, coreRing5]') &&
       !fizz.includes('coreRing4') && !fizz.includes('coreRing6'),
  'v36+v41, thinned by v44: only two faint tilted rings remain on the Core (ring stack deleted)');

// v40 port: clearer glass.
assert(fizz.includes('g.fillStyle = "rgb(88,88,88)"') && !fizz.includes('rgb(18,18,18)'),
  'v40: glass alpha base is a readable mid-grey, not near-black');
assert(fizz.includes('bright silhouette edges'), 'v40: glass keeps a crisp bright outline');
assert(fizz.includes('opacity: 0.92, clearcoat: 1, envMapIntensity: 1.9'),
  'v40: glass edge material is near-opaque and reflective');

// v40 port: side pipeworks behind the characters.
assert(fizz.includes('const buildSide = (dir, towerX, towerTop, mainY, lowY, towerR)') &&
       fizz.includes('buildSide(-1, 7.6, 8.6, 5.9, 1.15, 0.3)') &&
       fizz.includes('buildSide(1, 8.1, 9.4, 6.4, 0.75, 0.34)'),
  'v40: side plant built on both edges, right tower taller (not a mirror)');
assert(fizz.includes('// low main behind the portraits') && fizz.includes('// diagonal drain off the corner'),
  'v40: low main passes behind the portraits, drain drops off each corner');
assert(fizz.includes('sideValves') && fizz.includes('scene.add(sidePipes)'),
  'v40: side pipes and their big valve wheels join the stage');

// v40 port: slightly unique vials.
assert(fizz.includes('const VIAL_TINTS = [') && fizz.includes('const VIAL_H = [') &&
       fizz.includes('const VIAL_R = [') && fizz.includes('const VIAL_FILL = [') &&
       fizz.includes('const VIAL_LABEL = [') && fizz.includes('const VIAL_GLOW = ['),
  'v40: per-vial tint/height/girth/fill/label/glow tables');
assert(fizz.includes('const hF = VIAL_H[i % VIAL_H.length], rF = VIAL_R[i % VIAL_R.length]'),
  'v40: each vial takes its own dimensions from the tables');

// v40 port: calmer portraits, speech less often.
assert(fizz.includes('@keyframes faceIdle{') && fizz.includes('animation:faceIdle 11s ease-in-out infinite') &&
       !fizz.includes('faceBob'), 'v40: repetitive portrait bob replaced by a long still idle drift');
assert(fizz.includes('banterAt: Date.now() + 26000') && fizz.includes('now + BANTER_GAP_MIN_MS + Math.random() * BANTER_GAP_SPAN_MS'),
  'v40: ambient banter starts at 26s; the repeat cycle is the tunable BANTER_GAP constants (75-120s after the breathe-more pass)');
assert(fizz.includes('Math.random() < 0.12') && fizz.includes('lastQuipAt'),
  'v40: correct-tap quips are rarer and rate-limited');

// v40 port: fizzy viscous liquids (foam head + dual-size rising bubbles + sparkles).
assert(fizz.includes('const foamDisc = new THREE.Mesh(new THREE.CircleGeometry(0.8 * rF, 40), foamMat)') &&
       fizz.includes('const foamRing = new THREE.Mesh(new THREE.TorusGeometry(0.75 * rF, 0.062, 10, 48), foamMat)'),
  'v40: a frothy foam head (disc + meniscus ring) rides each liquid');
assert(fizz.includes('advect(tank.bubbles, 0.36 * prof.bubbleSpeed, 0.05)') &&
       fizz.includes('advect(tank.bigBubbles, 0.2 * prof.bubbleSpeed, 0.035)') &&
       fizz.includes('advect(tank.sparkles, 0.11 * Math.max(0.6, prof.swirl), 0.03)'),
  'v40: dual-size bubbles stream up and sparkle motes shimmer through the liquid');
assert(fizz.includes('tank.liquidTex.offset.y'), 'v40: each vial scrolls its own fizz texture');


// v41 port: ornate potion bottles (lathe flask, filigree cage, stopper).
assert(fizz.includes('const PROFILE = [[0.03, 0], [0.55, 0.005]') &&
       fizz.includes('const bottlePts = (rScale, yBase) => PROFILE.map('),
  'v41: bottle body is a lathe-turned flask profile (bottlePts/PROFILE)');
assert(fizz.includes('new THREE.LatheGeometry(bottlePts(1, 0.46), 48)'),
  'v41: glass and liquid are LatheGeometry over the bottle profile');
assert(fizz.includes('// --- the brass filigree cage from the reference flasks') &&
       fizz.includes('new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribPts), 32, 0.028, 8), antiqueBrass)'),
  'v41: brass filigree cage ribs climb the bottle silhouette');
assert(fizz.includes('const bellyRing = new THREE.Mesh(new THREE.TorusGeometry(profileR(0.3)') &&
       fizz.includes('const sash = new THREE.Mesh(new THREE.TorusGeometry(profileR(0.6)'),
  'v41: filigree belly ring and diagonal sash band wrap the flask');
assert(fizz.includes('// stopper dome in one of three styles, cycling down the row') &&
       fizz.includes('const capStyle = i % 3;') &&
       fizz.includes('// neck collar + the domed brass stopper from the reference:'),
  'v41: domed brass stopper in three cycling styles on a neck collar');

// v41 port: fusion Core redesign.
assert(fizz.includes('function makePlasmaTexture()') && fizz.includes('makePlasmaTexture'),
  'v41: swirling plasma texture for the fusion Core disc');
assert(fizz.includes('// --- THE CORE, rebuilt as a fusion core') &&
       fizz.includes('coreRing3'),
  'v41, ring stack thinned by v44: Core rebuilt as a fusion core (coreRing6 deleted in v44, asserted above)');
assert(fizz.includes('STAGE.plasmaTexture.offset.x'),
  'v41: plasma disc texture scrolls in the stage loop');

// v41 port: Antigravity PR #87 random taps, 7 on all levels.
assert((fizz.match(/maxTaps: 7,/g) || []).length === 9,
  'v41: maxTaps is 7 on all nine levels');
assert(fizz.includes('function rollRecipeTaps(seq, maxTaps)') &&
       fizz.includes('[1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 7]'),
  'v41: rollRecipeTaps rolls from the weighted 1-7 pool');
assert(fizz.includes('!taps.some(n => n >= 4)') &&
       fizz.includes('l1.recipe.taps = rollRecipeTaps(l1.recipe.seq, cfg.maxTaps)'),
  'v41: every brew forces a 4-7 slot when none rolled and stores rolls on the recipe');
assert(fizz.includes('const tapsFor = (id, idx) => {') &&
       fizz.includes('const taps = id === current ? tapsFor(id, l1.stepIdx) : tapsFor(id)') &&
       fizz.includes('const needed = tapsFor(expected, l1.stepIdx)'),
  'v41: tapsFor is slot-index-aware at the shelf and picking call sites');
assert(fizz.includes('{ id: "cola",       name: "Cola",       color: "#8a4b2a", taps: 6 }') &&
       fizz.includes('{ id: "cream",      name: "Cream Soda", color: "#f3e3c2", taps: 7, short: "Cr" }') &&
       fizz.includes('{ id: "rootbeer", name: "Root Beer",          color: "#4a2c17", taps: 7, short: "RB" }') &&
       fizz.includes('{ id: "pickle",  name: "Pickle",              color: "#558b2f", taps: 6, short: "Pi" }'),
  'v41: raised fixed tap fallbacks (cola 6, cream 7, root beer 7, pickle 6)');

// Horizontal .pressure-stage overlay on the 3D duel stage (supersedes .pressure-side).
assert(!fizz.includes('<div class="pressure-wrap">') && !fizz.includes('<div class="pressure-side">'),
  'pressure: old bottom pressure-wrap and vertical pressure-side markup are gone');
assert(fizz.includes('<div class="recipe-zone">') &&
       fizz.includes('<div class="pressure-stage">') &&
       fizz.includes('<div class="ps-track" role="img" aria-label="Core pressure gauge: fills across as pressure climbs"><div class="ps-fill" id="pressureFill" style="width:${cfg.startPressure}%"></div></div>') &&
       fizz.includes('<span class="p-num" id="pressureNum">'),
  'pressure: level template has horizontal .pressure-stage gauge (ps-track + ps-fill#pressureFill + p-num) overlaid on the stage');
// CSS for the horizontal stage overlay and the squeezed recipe card.
assert(fizz.includes('.recipe-zone{display:flex; gap:8px; align-items:stretch; margin-bottom:12px}') &&
       fizz.includes('.pressure-stage{') &&
       fizz.includes('.ps-fill{position:absolute; left:0; top:0; bottom:0; width:20%;') &&
       fizz.includes('.ps-fill.hot{background:'),
  'pressure: .pressure-stage CSS (horizontal left-anchored ps-fill, hot state)');
// The stage pressure pill keeps getting wider at Jared's word:
// first pass 330/220px caps, then ~25% wider (412/275), now
// another clear step up (500/330), same height and style.
assert(fizz.includes('width:min(500px, calc(100% - 180px)); min-width:220px;') &&
       fizz.includes('width:min(330px, calc(100% - 110px)); min-width:170px;') &&
       !fizz.includes('width:min(412px, calc(100% - 220px))') &&
       !fizz.includes('width:min(275px, calc(100% - 140px))') &&
       !fizz.includes('width:min(330px, calc(100% - 250px))') &&
       !fizz.includes('width:min(220px, calc(100% - 178px))'),
  'pressure: .pressure-stage widened again (500px desktop cap, 330px small-screen cap)');
assert(fizz.includes('.recipe-card{padding:5px 9px 4px}') &&
       fizz.includes('.recipe-card .recipe-name{font-size:clamp(.94rem,3.3vw,1.16rem); line-height:1.05;') &&
       fizz.includes('.seq-slot{max-width:32px}'),
  'v42+v45: recipe card squeezed (tighter padding, smaller title, narrower slots; v45 values supersede the v42 first pass)');
// The pressure JS drives the horizontal fill width from l1.pressure.
assert(fizz.includes('fill.style.width = l1.pressure + "%";') &&
       !fizz.includes('fill.style.height = l1.pressure'),
  'pressure: pressure JS updates the horizontal fill width from l1.pressure, not the height');
assert(fizz.includes('fill.classList.toggle("hot", l1.pressure > 68)') &&
       fizz.includes('num.textContent = Math.round(l1.pressure) + "%"'),
  'v42: pressure JS still toggles the hot state and the percent number');
// Flavor icons and words left-justified for consistency.
assert(fizz.includes('display:flex; align-items:center; justify-content:flex-start; text-align:left; gap:5px;') &&
       !fizz.includes('justify-content:center; text-align:center; gap:5px;'),
  'v42: flavor buttons are left-justified (icon + word), not centered');

// v42 port: Core reactor rebuild (tubes/rods into the core).
assert(fizz.includes('// --- reactor rig (the reactor photo)') &&
       fizz.includes('const coreRig = new THREE.Group();') &&
       fizz.includes('rigPipe(RV(0, 8.2, 0), RV(0, 1.7, 0), 0.13, rodDark); // thick centre rod, straight into the heart'),
  'v42: reactor rig with a rod bundle and a thick centre rod diving into the core');
assert(fizz.includes('const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.16, 36), rodDark);') &&
       fizz.includes('const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.3, 0.3, 56), paleSteel);'),
  'v42: collar plate the rods pass through, and the flat circular base plate under the core');
assert(fizz.includes('rigPipe(RV(ca * 4.5, -4.4, sa * 4.5), RV(ca * 2.5, -3.2, sa * 2.5), 0.33, paleSteel);') &&
       fizz.includes('rigPipe(RV(side * 6.6, -0.9, -0.8), RV(side * 2.5, -0.4, -0.3), 0.26, paleSteel);'),
  'v42: thick radial pipes angle into the base plate and feed pipes angle into the shell sides');
assert(fizz.includes('const coreOrbs = new THREE.Group();') &&
       fizz.includes('const coreRingInner = new THREE.Mesh(') &&
       fizz.includes('const coreBowl = new THREE.Mesh(') &&
       fizz.includes('new THREE.RingGeometry(0.85, 3.0, 72, 1)'),
  'v42: orb cluster in the heart, hot inner plasma ring, and the vortex bowl sheet');
assert(fizz.includes('coreOrbs, coreRingInner, coreBowl, coreArrows, coreRig, corePlateGlow,') &&
       fizz.includes('if (STAGE.coreRig) STAGE.coreRig.position.y = STAGE.planet.position.y;'),
  'v42: reactor parts are registered on STAGE and the rig bobs with the core in stageLoop');
assert(fizz.includes('new THREE.SphereGeometry(0.98, 40, 28)'),
  'v42: bigger fusion heart (the v42 planet move/scale is superseded by v43 below)');

// v43 port: stage layout matched to Jared's reference shot.
// The rival portraits flank the stage as tall cards: pinned to the
// edges and spanning the middle band via top/bottom anchors, with
// the fixed aspect-ratio off so the art crops with object-fit.
assert(fizz.includes('/* ===== Stage layout, matched to the reference shot =====') &&
       fizz.includes('height:auto; aspect-ratio:auto;') &&
       !fizz.includes('top:20%; bottom:15%; height:auto; aspect-ratio:auto;') &&
       !fizz.includes('width:clamp(118px,20%,178px);'),
  'v43, lowered/shrunk by v44: portraits are flanking cards (top/bottom anchored, aspect-ratio off; v43 sizes superseded below)');
// The Core sits smaller and lower, centred behind the bottle row,
// and the reactor rig moves/scales with it (supersedes v42 4.55/1.24).
assert(fizz.includes('planet.position.set(0, 2.7, -6.9); planet.scale.setScalar(0.82);') &&
       fizz.includes('coreRig.position.set(0, 2.7, -6.9); coreRig.scale.setScalar(0.82);') &&
       !fizz.includes('planet.position.set(0, 4.55, -6.9); planet.scale.setScalar(1.24);') &&
       !fizz.includes('coreRig.position.set(0, 4.55, -6.9); coreRig.scale.setScalar(1.24);'),
  'v43: Core and rig lowered to y 2.7 and scaled 0.82, centred behind the bottle row');
// The stageLoop bob base follows the lowered planet.
assert(fizz.includes('STAGE.planet.position.y = 2.7 + Math.sin(t * 0.5) * 0.16;') &&
       !fizz.includes('STAGE.planet.position.y = 4.55 + Math.sin(t * 0.5) * 0.16;'),
  'v43: stageLoop planet bob base is 2.7, matching the lowered Core');
// The bottle row tightens into a centred cluster, clear of the
// flanking portraits (was spacing 2.45 over a span of 11.8).
assert(fizz.includes('const spacing = Math.min(2.3, 11.2 / perRow);') &&
       fizz.includes('const scale = Math.min(1, spacing / 2.3);') &&
       !fizz.includes('const spacing = Math.min(2.45, 11.8 / perRow);'),
  'v43: bottle row spacing tightened to 2.3 over a span of 11.2 (centred cluster)');

// v44 port: cards lower and a bit smaller, with headroom above.
// (supersedes the v43 top/width values asserted above)
assert(fizz.includes('top:28%; bottom:11%; height:auto; aspect-ratio:auto;') &&
       fizz.includes('width:clamp(102px,17%,152px);') &&
       fizz.includes('.face-cut{top:27%; bottom:11%; width:clamp(74px,20%,92px)}'),
  'v44: portrait cards pushed down (top 28%) and shrunk (max 152px; 92px small-screen), headroom above');
// v44 port: the vials sit a bit lower and the camera framing drops
// with them (lookAt raised to 0.86, camera height 2.32). The 0.86
// framing is now the BASE of the bottle-focus blend: stageLoop's
// lookAt eases from (0, 0.86) toward the live bottle (see the focus
// assertions below), so the old literal lookAt line is gone.
assert(fizz.includes('const baseY = row ? -0.62 : -1.62;') &&
       !fizz.includes('const baseY = row ? -0.5 : -1.5;') &&
       fizz.includes('const lookY = 0.86 + ((STAGE.focusY || 0) + 1.55 - 0.86) * fAmt * 0.55;') &&
       fizz.includes('STAGE.camera.lookAt(fX * 0.72, lookY, 0);'),
  'v44: vial rows lowered to -0.62 / -1.62 and the camera framing follows (0.86 is the focus blend base)');
// v44 port: fewer rings around the Core - the planet's own rings go
// thin and translucent, and the disc/inner rings fade back too.
assert(fizz.includes('new THREE.TorusGeometry(4.1, 0.055, 14, 128)') &&
       fizz.includes('new THREE.TorusGeometry(3.52, 0.022, 10, 128)') &&
       fizz.includes('new THREE.TorusGeometry(2.62, 0.07, 12, 128)') &&
       fizz.includes('new THREE.TorusGeometry(1.48, 0.09, 14, 96)'),
  'v44: planet, disc and inner rings thinned (0.055 / 0.022 / 0.07 / 0.09 tubes)');
// v44 port: a nebula mist wraps the Core instead of the ring stack:
// a wispy painted puff texture, nine tinted sprite puffs in a
// coreNebula group registered on STAGE, breathing in stageLoop.
assert(fizz.includes('function makeCoreNebulaTexture()') &&
       fizz.includes('const coreNebula = new THREE.Group();') &&
       fizz.includes('puff.userData.nebula = { baseOpacity: op, baseScale: ns, phase: ni * 1.37, x: nx, y: ny };') &&
       fizz.includes('coreNebula,') &&
       fizz.includes('nebula mist: the puff cloud drifts'),
  'v44: nebula mist around the Core (texture, 9 puffs, STAGE registration, stageLoop breathing)');

// Recipe text tooltips: renderRecipe parks the full drink name
// and level line on the elements' title tooltips. (The v45
// one-line ellipsis those tooltips used to back up is gone from
// the text's current home - the below-flavors card wraps the
// text in full; see the wrap pin near the top of this file.)
assert(fizz.includes('$("#recipeName").title = rec.name;') &&
       fizz.includes('$("#recipeSub").title = "Level " + r.level + " · first to " + r.target +'),
  'recipe text: full name and level line stay on the title tooltips (and wrap in full below the flavors)');
// The mystery clue keeps its own line - no <br> split - and its
// full text on the tooltip. It rides in the below-flavors card
// with the recipe text block now; the sub line there keeps the
// plain level line even mid-mystery.
assert(fizz.includes('clueEl.textContent = "Clue: " + rec.clue;') &&
       fizz.includes('clueEl.title = "Clue: " + rec.clue;') &&
       fizz.includes('$("#recipesBelow").classList.toggle("mystery", !!rec.mystery)') &&
       !fizz.includes('</span><br>'),
  'mystery clue: own line in the below-flavors text card, full text on its title');
// v45 port: sequence circles and card chrome shrink again, and the
// pressure column slims (single-row tag, short track minimum).
assert(fizz.includes('.slot-icon{width:74%; height:auto; font-size:1.3rem; font-size:44cqw}') &&
       fizz.includes('.seq-slots{margin-top:3px; padding:1px 2px 2px; gap:4px}') &&
       fizz.includes('.sort-btn{width:28px; height:28px; min-height:28px; padding:0; font-size:.95rem}') &&
       fizz.includes('.restart-btn{width:28px; height:28px; min-height:28px; font-size:.95rem}') &&
       fizz.includes('.ps-track{position:relative; flex:1 1 auto; height:15px; min-width:60px;') &&
       fizz.includes('.pressure-stage .ps-tag{display:flex; flex-direction:row; align-items:center; gap:3px; flex:none;'),
  'v45: smaller slots/buttons and horizontal pressure-stage track (15px tall, one-row tag); slot icon since converted to slot-fraction sizing by the non-overlap geometry pass');
// v45 port: small screens follow (narrower slots, slimmer track,
// and the recipe head hotkey tag hides to save height).
assert(fizz.includes('.seq-slot{max-width:29px}') &&
       fizz.includes('.ps-track{height:12px; min-width:40px}') &&
       fizz.includes('.recipe-head .hotkey-tag{display:none}'),
  'v45: small-screen squeeze (29px slots, 12px track height, hotkey tag hidden)');

// Fizzite spectator cards (Jared): no standing crowd - a
// Fizzite's card pops in once in a while, swapping into a
// character's own face-cut slot with a synth bleep (cheer) or
// bloop (boo) and its line in that slot's speech bubble, then
// swaps back out. Boos always take Cosmos's slot; cheers take
// either. The swapped character's tap action pauses meanwhile.
assert(fizz.includes('const SPECTATOR_GAP_MIN_MS = 20000') &&
       fizz.includes('const SPECTATOR_GAP_SPAN_MS = 15000') &&
       fizz.includes('const SPECTATOR_CHIME_CHANCE = 0.9') &&
       fizz.includes('const SPECTATOR_HOLD_MS = 3800') &&
       fizz.includes('const SPECTATOR_RETRY_MS = 5000') &&
       fizz.includes('spectatorAt: Date.now() + 12000 + Math.random() * 13000'),
  'spectators: pacing knobs are named constants at the moderate end Jared asked for (a chime every ~20-35s of active play at 0.9 chance, first chime ~12-25s into a level, busy-stage retry 5s)');
assert(!fizz.includes('{ name: "Pip"') && !fizz.includes('{ name: "Bloop"') &&
       !fizz.includes('{ name: "Zuzu"') && !fizz.includes('{ name: "Glim"') &&
       !fizz.includes('{ name: "Sunny"') && !fizz.includes('tuft:'),
  'spectators: the five soda-creature fans and their tuft art are fully removed, no dead references');
assert(fizz.includes('const FIZZITES = [') &&
       fizz.includes('{ name: "Mimi", gender: "female"') &&
       fizz.includes('{ name: "Ren", gender: "male"') &&
       fizz.includes('{ name: "Hana", gender: "female"') &&
       fizz.includes('function fizzitePortrait(fz)') &&
       fizz.includes('art: "assets/fizzite-mimi.webp"') &&
       fizz.includes('art: "assets/fizzite-ren.webp"') &&
       fizz.includes('art: "assets/fizzite-hana.webp"') &&
       !fizz.includes('function fizziteSvg') && !fizz.includes('fz.style ===') && !fizz.includes('fz.prop ==='),
  'spectators: three anime-human Fizzite fans (Mimi and Hana female, Ren male) as drawn in the reference illustration, one portrait crop each - the old SVG artist is gone');
{
  const asset = p => new URL('../free-play/fizz-academy/' + p, import.meta.url);
  assert(fizz.includes('const FIZZITE_SCENE = "assets/fizzite-fans-fest.webp"') &&
         existsSync(asset('assets/fizzite-fans-fest.webp')) &&
         existsSync(asset('assets/fizzite-mimi.webp')) &&
         existsSync(asset('assets/fizzite-ren.webp')) &&
         existsSync(asset('assets/fizzite-hana.webp')) &&
         statSync(asset('assets/fizzite-fans-fest.webp')).size < 400000,
    'fizzite art: the reference scene and the three portrait crops ship as game assets, the scene kept web-sized');
  const ch = fizz.slice(fizz.indexOf('function fizziteChime()'), fizz.indexOf('/* ----- leaving / hiding'));
  assert(ch.includes('card.querySelector(".fz-art").innerHTML = fizzitePortrait(fz);') &&
         fizz.includes('.fizzite-card .fz-art img{') && fizz.includes('object-fit:cover'),
    'fizzite art: the jump-in card fills its art box with the fan\'s reference portrait crop');
}
assert(fizz.includes('"Go Fizzman!"') && fizz.includes('"Fizzman! Fizzman!"') &&
       fizz.includes('"Boo, Dr Cosmos!"') && fizz.includes('"Booo, Cosmos!"') &&
       fizz.includes('const FIZZITE_CHEERS = [') && fizz.includes('const FIZZITE_BOOS = ['),
  'spectators: cheer and boo line pools present');
assert((fizz.match(/class="fizzite-card flip-back"/g) || []).length === 2 &&
       (fizz.match(/class="flip-inner"/g) || []).length === 2 &&
       (fizz.match(/class="flip-front"/g) || []).length === 2 &&
       fizz.includes('.face-cut{perspective:720px}') &&
       fizz.includes('.flip-inner{position:absolute; inset:0; transform-style:preserve-3d;') &&
       fizz.includes('.face-cut.flipped .flip-inner{transform:rotateY(180deg)}') &&
       fizz.includes('backface-visibility:hidden; -webkit-backface-visibility:hidden'),
  'spectators: the only fan appearance is the flip - one flipper per face slot, character portrait on the front, fan card pre-rotated on the back, hidden until the slot flips');
{
  const ch = fizz.slice(fizz.indexOf('function fizziteBleep'), fizz.indexOf('/* ----- leaving / hiding'));
  assert(ch.includes('function fizziteBleep()') && ch.includes('function fizziteBloop()') &&
         ch.includes('if (cheer) fizziteBleep(); else fizziteBloop();') &&
         ch.includes('showBubble(side, line, SPECTATOR_HOLD_MS - 300)') &&
         ch.includes('face.classList.add("fizzite-in", "flipped")') &&
         !ch.includes('playVoiceLine') && !ch.includes('SODA_VOICE_MANIFEST'),
    'spectators: chime is synth bleep/bloop + the slot bubble only - never routed through the voice clips');
  assert(ch.includes('const side = cheer ? (Math.random() < 0.5 ? "finn" : "cosmos") : "cosmos";'),
    'spectators: boos always swap into Cosmos\'s own slot; cheers take either slot');
  assert(ch.includes('function clearFizziteSwap()') &&
         ch.includes('face.classList.remove("fizzite-in", "flipped");') &&
         ch.includes('if (bubble && bubble.textContent === fizziteLine) hideBubble(fizziteSide);'),
    'spectators: swap clears cleanly (the card flips back) and only hides the bubble if it still shows the chime line');
}
assert(fizz.includes('l1.spectatorAt = now + SPECTATOR_GAP_MIN_MS + Math.random() * SPECTATOR_GAP_SPAN_MS') &&
       fizz.includes('!isVoiceSpeaking() && !replyTimer') &&
       fizz.includes('Math.random() < SPECTATOR_CHIME_CHANCE) fizziteChime();'),
  'spectators: scheduler lives in tickDuel, gated on a quiet stage (no voice, no dialogue reply, no bubble up)');
assert(fizz.includes('else if (!stageQuiet) l1.spectatorAt = now + SPECTATOR_RETRY_MS;') &&
       !fizz.slice(fizz.indexOf('function fizziteChime()'), fizz.indexOf('/* ----- leaving / hiding')).includes('ambientTalkAllows'),
  'spectators: a busy stage retries in 5s instead of burning a whole gap (fans actually show up), and the chime channel never consults the ambient talk gate, so the gate cannot starve the fans');
{
  // The clock the gates are read against (the fan-flip
  // no-show bug): stageLoop is the requestAnimationFrame
  // callback, so the `now` it forwards to tickDuel is a
  // DOMHighResTimeStamp (ms since the page's time origin),
  // while l1.spectatorAt / l1.banterAt are stamped with
  // Date.now() (epoch ms) in initLevel1, emote, resumeGame
  // and shiftGameTimers. tickDuel must re-stamp `now` from
  // the wall clock before any gate comparison, or the
  // spectator gate compares thousands against trillions
  // and can never open - the execution test below drives
  // exactly that pairing.
  const tick = fizz.slice(fizz.indexOf('function tickDuel(dt, now) {'), fizz.indexOf('/* ----- level flow -----'));
  assert(tick.includes('now = Date.now();') &&
         tick.indexOf('now = Date.now();') < tick.indexOf('now > (l1.spectatorAt') &&
         fizz.includes('requestAnimationFrame(stageLoop)') &&
         fizz.includes('try { tickDuel(dt, now); }'),
    'spectators: tickDuel re-stamps its rAF timestamp with Date.now() before the Date-stamped gates (spectatorAt/banterAt) are read, so the gates can actually open');
}
{
  const ex = fizz.slice(fizz.indexOf('function exitGame()'), fizz.indexOf('function pauseGame()'));
  const pa = fizz.slice(fizz.indexOf('function pauseGame()'), fizz.indexOf('function resumeGame()'));
  assert(ex.includes('clearFizziteSwap();') && pa.includes('clearFizziteSwap();') &&
         fizz.includes('if (fizziteSide === "finn") return;') &&
         fizz.includes('if (fizziteSide === "cosmos") return;'),
    'spectators: swap cancels on exit and on hide/pause; hint and taunt taps pause while their slot is swapped');
}

// Global ambient talk gate (Jared: "they are still talking way
// too often" - per-trigger chances were not enough because every
// pour/brew/combo is an event). ONE shared cooldown caps ALL
// ambient talk at one event per AMBIENT_TALK_GAP_MS across every
// trigger; a closed gate drops the line, never queues it.
// Essential beats carry no ambient flag and never consult it.
assert(fizz.includes('const AMBIENT_TALK_GAP_MS = 40000') &&
       fizz.includes('function ambientTalkAllows()') &&
       fizz.includes('let lastAmbientTalkAt = 0'),
  'ambient gate: one named constant, one shared clock');
{
  const em = fizz.slice(fizz.indexOf('function emote('), fizz.indexOf('function exchange('));
  assert(em.includes('if (!ambientTalkAllows()) return false;') &&
         em.includes('lastAmbientTalkAt = Date.now();'),
    'emote: standalone ambient lines pass the gate (dropped while closed), then stamp it shut');
  const ex = fizz.slice(fizz.indexOf('function exchange('), fizz.indexOf('function setDuelLine'));
  assert(ex.includes('if (!ambientTalkAllows()) return false;') &&
         ex.includes('lastAmbientTalkAt = Date.now();'),
    'exchange: ambient pairs pass the gate once as a pair, before any other roll');
  assert((fizz.match(/ambientTalkAllows\(\)/g) || []).length === 3,
    'ambient gate: exactly three uses - the definition plus the emote and exchange checks; essential paths never consult it');
  const fz = fizz.slice(fizz.indexOf('function fizzFrenzy()'), fizz.indexOf('function roundWon()'));
  assert(fz.includes('{ lowPriority: true, ambient: true }'),
    'ambient split: the Fizz Frenzy callout is ambient like the other combo exchanges (its effects still always land)');
}

// Empty-space boost offers (Jared): a shelf space whose flavor
// is fully poured for the current recipe (the .used dim state)
// temporarily offers a boost in that space - only while the
// player can actually pay - and buying runs the exact useBoost
// flow. The tray below is untouched; offers pin to spaces.
assert(fizz.includes('.ingredient.boost-offer') &&
       fizz.includes('.ingredient.boost-offer.vent') && fizz.includes('.ingredient.boost-offer.stun') &&
       fizz.includes('.ingredient.boost-offer.surge') && fizz.includes('.ingredient.boost-offer.shield') &&
       fizz.includes('.ingredient .offer-cost'),
  'boost offers: offered spaces restyle per boost (tray colors) with a cost row, never flavor-styled');
assert(fizz.includes('function shelfSpaceUsedUp(id)') &&
       fizz.includes('seq.slice(0, l1.stepIdx).includes(id) && !seq.slice(l1.stepIdx).includes(id)'),
  'boost offers: the empty state is the shelf used-up state (poured earlier, not needed again this recipe)');
assert(fizz.includes('function boostOfferable(b)') &&
       fizz.includes('l1.coins >= b.cost || progressCoinsKnown >= b.cost'),
  'boost offers: affordability gate - an offer exists only when Fizz Coins cover it, or Progress Coins could via the toggle/confirm flow');
assert(fizz.includes('function refreshShelfOffers()') &&
       fizz.includes('function clearShelfOffer(btn)') &&
       fizz.includes('const shelfOfferSaved = new WeakMap()') &&
       fizz.includes('function shelfOfferFor(pos, prevShownId)') &&
       fizz.includes('BOOSTS[(pos + k) % BOOSTS.length]'),
  'boost offers: offers pin to spaces (one assigned boost per space position); clearing restores the exact flavor button from its snapshot');
assert(fizz.includes('if (b.dataset.offerBoost) {') &&
       fizz.includes('icon.classList.remove("ringed");'),
  'boost offers: an offered space never wears a shelf completion ring');
{
  const rs = fizz.slice(fizz.indexOf('function renderShelf()'), fizz.indexOf('function updateSlots()'));
  assert(rs.includes('if (b.dataset.offerBoost) useBoost(b.dataset.offerBoost, b);'),
    'boost offers: tapping an offered space buys the shown boost through the exact useBoost flow');
  assert(fizz.includes('if (ingBtn && ingBtn.dataset.offerBoost) useBoost(ingBtn.dataset.offerBoost, ingBtn);'),
    'boost offers: a flavor hotkey on an offered space buys the shown boost too - it can never pour a hidden flavor');
  // The offer tile SHOWS the covered flavor's letter (Jared):
  // paintShelfOffer reads the flavor's current key, wears it
  // as the same (X) hotkey tag the flavor itself wears, names
  // it in title/aria, and records it in offerKey so a mid-offer
  // remap repaints the tile; clearing the offer drops the key
  // and the flavor key pours again (the routes above check
  // offerBoost, which clearShelfOffer deletes).
  const po = fizz.slice(fizz.indexOf('function paintShelfOffer('), fizz.indexOf('function clearShelfOffer('));
  assert(po.includes('const key = hotkeyMap["ing-" + btn.dataset.ing];') &&
         po.includes('btn.dataset.offerKey = key || "";') &&
         po.includes("' <span class=\"hotkey-tag\" aria-hidden=\"true\">(' + hotkeyLabelHtml(key) + \")</span>\"") &&
         po.includes('" or press " + hotkeyLabel(key)'),
    'boost offers: the offer tile wears the covered flavor\'s letter as its hotkey tag and names the key in its title, so the player can see which key buys it');
  const rso2 = fizz.slice(fizz.indexOf('function refreshShelfOffers()'), fizz.indexOf('function renderShelf()'));
  assert(rso2.includes('btn.dataset.offerKey !== (hotkeyMap["ing-" + btn.dataset.ing] || "")') &&
         fizz.includes('delete btn.dataset.offerKey;'),
    'boost offers: refresh repaints a shown offer when the covered flavor\'s key is remapped, and clearing the offer removes the recorded key with the boost');
  const ra = fizz.slice(fizz.indexOf('function reportAccomplishment('), fizz.indexOf('function levelComplete('));
  assert(ra.indexOf('sendFpWinMessage({') >= 0 && ra.indexOf('sendFpWinMessage({') < ra.indexOf('showProgressAward(amount)'),
    'accomplishment payout: the payout message is sent before the decorative bronze pop, so decoration can never eat the send');
}

// Offer variety (Jared): the first version rotated forward from a
// space's position to the first payable boost, so when Bubble Vent
// was the only affordable boost every empty space offered Vent.
// Now each space has ONE assigned boost (position mod 4) and offers
// exactly that boost when it is offerable - no substitution - and
// the only forward step is the variety nudge away from repeating
// the previous shown offer.
{
  const sof = fizz.slice(fizz.indexOf('function shelfOfferFor(pos, prevShownId)'),
                         fizz.indexOf('function paintShelfOffer('));
  assert(sof.includes('const assigned = BOOSTS[pos % BOOSTS.length];') &&
         sof.includes('if (!boostOfferable(assigned)) return null;') &&
         sof.includes('if (assigned.id !== prevShownId) return assigned;'),
    'boost offers: a space offers its one assigned boost (position mod 4) and stays plain empty when that boost is not offerable - no substitution cascade');
  assert(!sof.includes('for (let k = 0;'),
    'boost offers: the old scan-from-zero cascade (first offerable boost wins) is gone from shelfOfferFor');
  assert(sof.includes('for (let k = 1; k < BOOSTS.length; k++)') &&
         sof.includes('if (b.id !== prevShownId && boostOfferable(b)) return b;'),
    'boost offers: the only forward step is the variety nudge - next offerable boost that differs from the previous shown offer');
  const rso = fizz.slice(fizz.indexOf('function refreshShelfOffers()'),
                         fizz.indexOf('function renderShelf()'));
  assert(rso.includes('let lastShownId = null;') &&
         rso.includes('shelfOfferFor(pos, lastShownId)') &&
         rso.includes('lastShownId = boost.id;'),
    'boost offers: refresh threads the previous shown offer through the spaces so the nudge can keep shown offers varied');
  // execution: run the real shelfOfferFor against stub boost sets
  const loadOffer = (offerableIds) => {
    const BOOSTS = [{ id: 'vent' }, { id: 'stun' }, { id: 'surge' }, { id: 'shield' }];
    const boostOfferable = (b) => offerableIds.includes(b.id);
    return eval(sof + '; shelfOfferFor');
  };
  // walk a shelf the way refreshShelfOffers does, threading prev
  const walk = (offerFor, emptied) => {
    const shown = [];
    let prev = null;
    for (let pos = 0; pos < emptied.length; pos++) {
      if (!emptied[pos]) continue;
      const b = offerFor(pos, prev);
      if (b) { shown.push(b.id); prev = b.id; }
    }
    return shown;
  };
  const all = loadOffer(['vent', 'stun', 'surge', 'shield']);
  assert(walk(all, [true, true, true, true]).join(',') === 'vent,stun,surge,shield',
    'boost offers: with everything offerable, four emptied spaces show all four boosts, one each');
  assert(walk(all, [true, false, false, false, true]).join(',') === 'vent,stun',
    'boost offers: a fifth space assigned the same boost as the previous shown offer nudges forward to a different boost');
  const ventOnly = loadOffer(['vent']);
  assert(walk(ventOnly, [true, true, true, true]).join(',') === 'vent',
    'boost offers: when only Bubble Vent is payable, only its assigned space offers it - the other spaces stay empty instead of all showing Vent');
  const ventStun = loadOffer(['vent', 'stun']);
  assert(walk(ventStun, [true, true, true, true]).join(',') === 'vent,stun',
    'boost offers: unpayable assigned boosts (Surge, Shield) leave their spaces empty rather than falling back to a cheaper boost');
}

// Top-bar next song + energetic songs (Jared): the skip lives
// in the top bar's music cluster too, sharing cycleSongPref with
// the recipe-details skip; four new energy moods are appended
// in their own family so seeded picks from the existing family
// pools never move.
assert(fizz.includes('id="songNextBtnTop"') &&
       fizz.includes('getElementById("songNextBtnTop")') &&
       (fizz.match(/cycleSongPref\(\); sfx\.pick\(\);/g) || []).length === 2 &&
       fizz.includes('#songNextBtnTop{order:3}'),
  'next song: top-bar skip beside the sound toggle, one shared action for both skip buttons, mobile order keeps home far right');
{
  const songs = fizz.slice(fizz.indexOf('const SODA_SONGS = ['), fizz.indexOf('];', fizz.indexOf('const SODA_SONGS = [')));
  const ids = [...songs.matchAll(/id: "([^"]+)"/g)].map(m => m[1]);
  assert(ids.length === 16, 'songs: sixteen moods now (was twelve)');
  assert(ids.indexOf('meltdown-rush') === 11 && ids.slice(12).join(',') === 'turbo-fizz,sparkle-sprint,rocket-pop,bubble-dance',
    'songs: the four energetic moods are appended at the end; existing order untouched');
  assert((songs.match(/family: "energy"/g) || []).length === 4 &&
         fizz.includes('if (MUSIC.intensity >= 0.5) return "energy";'),
    'songs: energy is its own family (existing seeded pools unchanged); Auto asks for it at mid pressure');
}

// Fizzite flip (Jared, final word on the fans): no parade and
// no jump-in - the duel slot's card FLIPS over to the fan card
// on its back, holds with a gold ring, and flips back. The
// cheer/boo line is printed ON the fan card in its bottom
// strip, below the portrait, never over the face - and the
// speech bubbles originate from the speaker (beside their
// own card, tail pointing back at it), so they never cover
// a face either. The duel meters live outside the face-cut
// and stay untouched.
assert(!fizz.includes('fzJumpIn') && !fizz.includes('fzHop') &&
       fizz.includes('.face-cut.fizzite-in{cursor:default; z-index:8;') &&
       fizz.includes('box-shadow:0 16px 32px rgba(0,0,0,.62), 0 0 0 3px rgba(255,233,61,.9)') &&
       fizz.includes('.face-cut.flipped .flip-inner{transform:rotateY(180deg)}') &&
       fizz.includes('@media (prefers-reduced-motion: reduce)') &&
       fizz.includes('.flip-front,.fizzite-card{transition:opacity .25s ease}'),
  'fizzite flip: the swap is a rotateY card flip with a gold ring on the slot; reduced motion crossfades instead; the old jump-in animation is gone');
assert(fizz.includes('.speech{') &&
       fizz.includes('position:absolute; top:58%; z-index:8; max-width:42%') &&
       fizz.includes('.speech.finn{left:calc(16px + clamp(74px,20%,92px))') &&
       fizz.includes('.speech.cosmos{right:calc(16px + clamp(74px,20%,92px))') &&
       fizz.includes('.speech.finn::after{left:-10px; border-left:3px solid #171321; border-bottom:3px solid #171321}') &&
       fizz.includes('.speech.cosmos::after{right:-10px; border-top:3px solid #171321; border-right:3px solid #171321}') &&
       fizz.includes('.speech{max-width:44%}') &&
       !fizz.includes('bottom:58px; left:50%') && !fizz.includes('.speech{bottom:104px}'),
  'speech bubbles: originate from the speaker - each bubble hangs beside its own speaker\'s card (phone card metrics in the base rules), vertically centred on the card (top:58%), width-capped before the far card, with the tail on the card side (Finn: left tail, left+bottom borders; Cosmos: right tail, top+right borders) pointing back at the speaker; the old centre anchor and the desktop bottom raise are gone');
{
  // Desktop bubble placement: the final min-width:561px block
  // re-anchors the same speaker-side offsets to the desktop
  // card (width clamp(102px,17%,152px)) and caps the width
  // at 40%, so on desktop the bubble still starts beyond the
  // speaker's card, stops before the far card, and - centred
  // at 58% of the stage height - stays far above the Core
  // gauge (.pressure-stage, top edge ~46px off the floor).
  const desk = fizz.slice(fizz.indexOf('@media(min-width:561px)'));
  assert(desk.includes('.speech{max-width:40%}') &&
         desk.includes('.speech.finn{left:calc(18px + clamp(102px,17%,152px))}') &&
         desk.includes('.speech.cosmos{right:calc(18px + clamp(102px,17%,152px))}') &&
         fizz.indexOf('.speech.finn{left:calc(18px') > fizz.indexOf('.speech{max-width:44%}'),
    'speech bubbles: desktop offsets re-anchored to the desktop card in the final min-width:561px block, after the phone rules, so the speaker-side placement wins on desktop only');
}
assert(fizz.includes('.fizzite-card .fz-line{') &&
       fizz.includes('font-size:1.02rem; line-height:1.15; color:#171321') &&
       fizz.includes('-webkit-line-clamp:2') &&
       fizz.includes('.fizzite-card .fz-line:empty{display:none}') &&
       (fizz.match(/class="fz-line"><\/div>/g) || []).length === 2,
  'fizzite flip: one on-card line strip per face slot, below the portrait in the card grid, clamped to two lines so it can never eat the portrait zone, hidden while empty');
{
  const ch = fizz.slice(fizz.indexOf('function fizziteBleep'), fizz.indexOf('/* ----- leaving / hiding'));
  assert(ch.includes('card.querySelector(".fz-line").textContent = captionsVisible() ? line : "";') &&
         ch.includes('if (lineEl) lineEl.textContent = "";'),
    'fizzite prominence: the chime writes its line onto the card (art + name only in Voice-only caption mode) and the swap-out clears it');
}

// Fizzites in the manga (Jared): crowd panels ADDED to the
// intro and outro - existing story lines untouched. Reworked
// after his phone screenshot of the first version (fans tiny
// in one squeezed wide panel, all the text crushed into one
// giant vertical bubble): a crowd line now renders a SEQUENCE
// - the full fest illustration alone in a wide panel (no text
// over the art), a close-up panel per fan from their portrait
// crop, the fan's name in a caption strip BELOW their panel,
// short shout bubbles in the gutters between panels (outside
// every panel box), prop detail panels for variety, and the
// crowd narration as a normal horizontal caption box. Art
// keeps the manga grayscale + screentone treatment.
assert((fizz.match(/who: "fizzites"/g) || []).length === 2 &&
       fizz.includes('"GO FIZZMAN! BOO, COSMOS!') && fizz.includes('"FIZZMAN! FIZZMAN!') &&
       fizz.includes('Mimi, Ren and Hana'),
  'manga fizzites: one crowd line added to the intro and one to the outro, naming the three human fans');
assert(fizz.includes('Festival morning. The Bubble Planet fountain isn\'t flat') &&
       fizz.includes('The fountain settles into a happy fizz, the crowd cheers for both rivals'),
  'manga fizzites: the original opening and closing story lines are still there verbatim');
assert(fizz.includes('fanLines: ["Go Fizzman!", "Boo, Cosmos!", null]') &&
       fizz.includes('caption: "The Fizzite fans are bouncing in the stands — Mimi, Ren and Hana — half cheering for Finnegan, and half just hoping something explodes."') &&
       fizz.includes('fanLines: ["Fizzman! Fizzman!", "Booo — wait, Cosmos helped save the core too?", "Yay Cosmos!"]') &&
       fizz.includes('caption: "In the end the Fizzites cheer for everybody. Even the bendy straw."'),
  'manga fizzites: the crowd text is split into short per-fan shout bubbles plus a horizontal narration caption, wording kept from the original lines');
assert(fizz.includes('if (line.who === "fizzites")') &&
       fizz.includes('seq.className = "fz-sequence"') &&
       fizz.includes('class="panel wide fz-scene-panel"') &&
       fizz.includes('aria-label="The three Fizzite fans') &&
       fizz.includes('src="${FIZZITE_SCENE}"') &&
       fizz.includes('class="panel fz-fan-panel"') && fizz.includes('src="${fz.art}"') &&
       fizz.includes('class="fz-name-strip"') && fizz.includes('${fz.name}') &&
       fizz.includes('class="fz-gutter"') && fizz.includes('line.fanLines[i]') &&
       fizz.includes('class="caption-box fz-caption"') && fizz.includes('${line.caption}') &&
       !fizz.includes('class="fz-crowd"') && !fizz.includes('class="fz-names"') && !fizz.includes('fizzite-panel'),
  'manga fizzites: a crowd line renders a panel sequence - the fest scene alone with no text over it, a close-up panel per fan, name strips below the panels, shout bubbles in the gutters, narration as a caption box; the old squeezed single panel is gone');
assert(fizz.includes('src: "assets/fizzite-sign.webp"') &&
       fizz.includes('src: "assets/fizzite-horn.webp"') &&
       fizz.includes('src: "assets/fizzite-flag.webp"') &&
       fizz.includes('class="panel wide fz-detail-panel"') && fizz.includes('(line.details || [])') &&
       existsSync(new URL('../free-play/fizz-academy/assets/fizzite-sign.webp', import.meta.url)) &&
       existsSync(new URL('../free-play/fizz-academy/assets/fizzite-horn.webp', import.meta.url)) &&
       existsSync(new URL('../free-play/fizz-academy/assets/fizzite-flag.webp', import.meta.url)),
  'manga fizzites: prop detail crops (Mimi\'s sign, Ren\'s horn, Hana\'s flag) ship as assets and render as variety panels in the sequence');
assert(fizz.includes('.fz-sequence{display:grid; gap:12px}') &&
       fizz.includes('.panel.fz-scene-panel{grid-template-columns:1fr; min-height:0}') &&
       fizz.includes('.panel.fz-fan-panel{grid-template-columns:1fr; min-height:0}') &&
       fizz.includes('.fz-name-strip{') && fizz.includes('.fz-gutter{') &&
       fizz.includes('.fz-gutter .bubble::before,.fz-gutter .bubble::after{display:none}') &&
       fizz.includes('filter:grayscale(1) contrast(1.12)') &&
       !fizz.includes('@keyframes fzCrowdBob') && !fizz.includes('.fz-crowd{'),
  'manga fizzites: sequence layout with the art toned to the manga black-and-white; names and bubbles live outside the panel boxes');

// No parade, no intro, anywhere (Jared, final word: "I dont
// want them to parade, I want them to pop up their cards" -
// the fans are never introduced by a parade or a separate
// card area; the only fan appearance is the flip swap in the
// two duel slots, pinned above). The home-screen parade went
// first and the in-game intro band followed it: no element,
// styles, timers, hooks or boot/level calls may remain.
assert(!fizz.includes('fanParade') && !fizz.includes('FAN_PARADE') &&
       !fizz.includes('.fan-parade') && !fizz.includes('parade-card') &&
       !fizz.includes('parade-scene') && !fizz.includes('parade-banner') &&
       !fizz.includes('queueFanParade') &&
       !fizz.includes('fanIntro') && !fizz.includes('FanIntro') &&
       !fizz.includes('FAN_INTRO') && !fizz.includes('.fan-intro') &&
       !fizz.includes('intro-card') && !fizz.includes('introBob') &&
       !fizz.includes('Meet your Fizzite fans'),
  'no parade, no intro: neither fan sequence exists anywhere - no identifiers, elements, styles, timers or hooks remain');
{
  const boot = fizz.slice(fizz.indexOf('/* ---------------- init ---------------- */'));
  assert(boot.includes('showView("home");') && !boot.includes('FanIntro'),
    'no parade, no intro: boot shows the home view and queues nothing');
  const lv = fizz.slice(fizz.indexOf('function launchLevel('), fizz.indexOf('/* Home button, two steps.'));
  assert(lv.includes('initLevel1(selectedLevel, carry);') && !lv.includes('FanIntro'),
    'no parade, no intro: launchLevel only builds the level - nothing queues a fan appearance');
}

// Fan cards: the portrait must actually SHOW (Jared's
// screenshot of the swapped cards: a dark gradient and a
// name plate, the portrait hidden). Root cause: the card
// was a fixed-height flex column whose line pill and name
// plate wrapped tall and squeezed the portrait zone to a
// sliver, and what little showed sat under a darkening
// gradient over a dark arena backdrop. The flip-back card
// is now a grid (portrait zone, line strip, name plate)
// with the portrait as a plain cover photo over a bright
// fan-accent frame - no backdrop art, no dark overlay -
// the line clamped to two lines and the face framed high.
// The manga panels keep their grayscale treatment - this
// is only about the color fan cards.
assert(fizz.includes('.fizzite-card{') &&
       fizz.includes('transform:rotateY(180deg);') &&
       fizz.includes('display:grid; grid-template-rows:minmax(0,1fr) auto auto;') &&
       fizz.includes('background:linear-gradient(180deg,var(--fz-hi,#ffedc2),var(--fz-body,#ffb03a) 58%,var(--fz-deep,#e07b00))') &&
       !fizz.includes('url("assets/key-visual.webp") center 24%/cover no-repeat') &&
       !fizz.includes('url("assets/fizzite-fans-fest.webp")'),
  'fan cards: bright fan-accent frame, no dark backdrop art layered behind or over the portrait');
assert(fizz.includes('.fizzite-card .fz-art{position:relative; min-height:0; width:100%; background:#241a52}') &&
       fizz.includes('.fizzite-card .fz-art img{position:absolute; inset:0; width:100%; height:100%; display:block;') &&
       fizz.includes('object-fit:cover; object-position:center 14%') &&
       fizz.includes('.fizzite-card .fz-line{') && fizz.includes('margin:6px 1px 0') &&
       fizz.includes('.fizzite-card .fz-name{') && fizz.includes('border-top:2px solid var(--fz-body,#ffb03a)') &&
       fizz.includes('.face-cut .fizzite-card .fz-line{font-size:.72rem') &&
       fizz.includes('.face-cut .fizzite-card .fz-name{font-size:.72rem'),
  'fan cards: the portrait fills the grid zone outright (cover, face framed high); the line and the name plate sit in their own strips below it, compact in the small face-cut');

// Captions option (Jared): a three-state option in the bottom
// options row - Both / Voice / Text - gated centrally in
// playVoiceLine and showBubble, persisted like the shelf sort.
assert(fizz.includes('const CAPTIONS_KEY = "fizz-academy-captions-v1"') &&
       fizz.includes('let captionMode = "both"') &&
       fizz.includes('localStorage.setItem(CAPTIONS_KEY, mode)') &&
       fizz.includes('function setCaptionMode(mode)'),
  'captions: three-state mode, default Both, persisted in localStorage under its own key');
assert((fizz.match(/class="mode-btn caption-btn" data-captions=/g) || []).length === 3 &&
       fizz.includes('data-captions="both"') && fizz.includes('data-captions="voice"') &&
       fizz.includes('data-captions="text"') && fizz.includes('💬 Captions'),
  'captions: Both / Voice / Text segmented control in the bottom options row');
{
  const pv = fizz.slice(fizz.indexOf('function playVoiceLine'), fizz.indexOf('function stopAllSounds'));
  assert(pv.includes('if (!voiceAudible()) return false;'),
    'captions: Text only mutes every voice clip at the one central gate in playVoiceLine');
  const sb = fizz.slice(fizz.indexOf('function showBubble'), fizz.indexOf('function showBadge'));
  assert(sb.includes('if (!captionsVisible()) return;'),
    'captions: Voice only hides every speech bubble at the one central gate in showBubble');
  let captionMode = 'both';
  const gates = eval(fizz.slice(fizz.indexOf('const captionsVisible ='), fizz.indexOf('function syncCaptionButtons')) +
    '; ({ captionsVisible, voiceAudible })');
  assert(gates.captionsVisible() === true && gates.voiceAudible() === true,
    'captions: Both shows bubbles and plays voice');
  captionMode = 'voice';
  assert(gates.captionsVisible() === false && gates.voiceAudible() === true,
    'captions: Voice only hides bubbles, keeps voice');
  captionMode = 'text';
  assert(gates.captionsVisible() === true && gates.voiceAudible() === false,
    'captions: Text only shows bubbles, mutes voice');
}

// Screen-shake damper (Jared: "shake the screen a bit less
// when frequent"): one central strength call in explodeFX -
// isolated shakes full, a burst steps down, a shake inside
// the min gap is dropped; the 3D camera shake scales by the
// same strength.
assert(fizz.includes('function shakeAmount(big)') &&
       fizz.includes('const amt = shakeAmount(big);') &&
       fizz.includes('.duel-stage.shake-sm{animation:stageShakeSm .3s ease}') &&
       fizz.includes('@keyframes stageShakeSm') &&
       fizz.includes('0.22 * power * shakeScaleNow'),
  'shake damper: central strength function, a weaker sm class for damped shakes, camera shake scaled to match');
{
  const realNow = Date.now;
  let fakeNow = 1000000;
  Date.now = () => fakeNow;
  const shakeAmount = eval(fizz.slice(fizz.indexOf('let shakeTimes = []'), fizz.indexOf('function explodeFX')) +
    '; shakeAmount');
  assert(shakeAmount(true) === 1, 'shake damper: an isolated shake is full strength');
  fakeNow += 100;
  assert(shakeAmount(true) === 0, 'shake damper: a shake inside the 220ms min gap is dropped');
  fakeNow += 300;
  assert(shakeAmount(false) === 0.55, 'shake damper: the second shake in the window steps down');
  fakeNow += 300;
  assert(shakeAmount(false) === 0.3, 'shake damper: the third shake in the window steps down again');
  fakeNow += 300;
  assert(shakeAmount(true) === 0.3, 'shake damper: the fourth and later shakes sit at the floor');
  fakeNow += 5000;
  assert(shakeAmount(true) === 1, 'shake damper: after a quiet gap the strength resets to full');
  Date.now = realNow;
}

// Sound variety (Jared: more fx than just the crack/snap):
// distinct synths for pour / correct pick / combo rank / wrong
// pick / boost buy / surge, mapped at the event sites; win and
// lose keep their own jingles.
assert(fizz.includes('glug:') && fizz.includes('fizzPop:') && fizz.includes('sparkle:') &&
       fizz.includes('thud:') && fizz.includes('whoosh:') && fizz.includes('coin:'),
  'sfx variety: glug, fizzPop, sparkle, thud, whoosh and coin synths join the kit');
{
  const pick = fizz.slice(fizz.indexOf('function pickIngredient'), fizz.indexOf('function wrongPick'));
  assert(pick.includes('sfx.glug(l1.tapsDone)') && pick.includes('sfx.fizzPop();') &&
         pick.includes('if (comboRankFor(l1.combo) && comboRankFor(l1.combo) !== rankBeforePour) sfx.sparkle();') &&
         !pick.includes('sfx.pop()') && !pick.includes('sfx.splash'),
    'sfx variety: pours glug, a landed ingredient fizz-pops, a new combo rank sparkles - no crack/snap left in pickIngredient');
  const fx = fizz.slice(fizz.indexOf('function explodeFX'), fizz.indexOf('/* Combo rank titles'));
  assert(fx.includes('else if (kind === "bad") { sfx.thud(); }') && !fx.includes('sfx.pop()'),
    'sfx variety: a wrong pick thuds through explodeFX instead of popping');
  const ab = fizz.slice(fizz.indexOf('function applyBoost'), fizz.indexOf('function later(fn, ms)'));
  assert(ab.includes('sfx.coin();') && ab.includes('sfx.whoosh();'),
    'sfx variety: every boost purchase dings the coin in applyBoost, and Glove Surge whooshes');
}

// Fizzite flip, EXECUTED (the no-show regression): the whole
// chime -> flip path runs for real - the shipped face-cut
// markup parsed into a minimal DOM, the shipped fizziteChime /
// clearFizziteSwap and the shipped tickDuel spectator gate
// extracted and driven the way stageLoop drives them: `now`
// arrives as a requestAnimationFrame timestamp (small, ms
// since the page's time origin) while l1.spectatorAt is
// stamped with Date.now() (epoch ms), exactly as initLevel1
// stamps it. On the pre-fix code the gate compared those two
// clocks directly and could never open: this test's "gate
// opens" scenarios failed with no flip and no bleep, which is
// what Jared saw (and heard) on desktop. The pins below lock
// the fixed behavior: gate shut before the moment, gate opens
// on a quiet stage, the target card flips with the fan's
// portrait on its back face, the hold flips it back, a busy
// stage retries in 5s instead of burning the gap, and boos
// route to Cosmos's slot.
{
  class FzEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = []; this.parent = null;
      this.attrs = {}; this.dataset = {}; this._text = '';
      this.style = { setProperty: () => {} };
      const self = this;
      this.classList = {
        _set: new Set(),
        add(...cs) { cs.forEach(c => this._set.add(c)); },
        remove(...cs) { cs.forEach(c => this._set.delete(c)); },
        contains(c) { return this._set.has(c); },
        toggle(c, force) { const w = force === undefined ? !this._set.has(c) : !!force; w ? this._set.add(c) : this._set.delete(c); return w; },
      };
      Object.defineProperty(this, 'className', {
        get() { return [...self.classList._set].join(' '); },
        set(v) { self.classList._set = new Set(String(v).split(/\s+/).filter(Boolean)); },
      });
      Object.defineProperty(this, 'textContent', {
        get() { return self._text + self.children.map(c => c.textContent).join(''); },
        set(v) { self._text = String(v); self.children = []; },
      });
      Object.defineProperty(this, 'innerHTML', {
        get() { return self._html || ''; },
        set(v) { self._html = String(v); self.children = fzParse(String(v), self); self._text = ''; },
      });
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    querySelectorAll(sel) {
      const out = [];
      const walk = el => { for (const c of el.children) { if (fzMatches(c, sel)) out.push(c); walk(c); } };
      walk(this); return out;
    }
  }
  function fzMatches(el, sel) {
    sel = sel.trim();
    if (sel.startsWith('#')) return el.attrs.id === sel.slice(1);
    if (sel.startsWith('.')) return sel.slice(1).split('.').every(c => el.classList.contains(c));
    return el.tagName === sel.toUpperCase();
  }
  function fzParse(html, parent) {
    const stack = [parent];
    const tokenRe = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z-]+(?:\s*=\s*"[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
    let m; const VOID = new Set(['IMG', 'BR', 'INPUT', 'HR']);
    while ((m = tokenRe.exec(html))) {
      if (m[5] !== undefined) { const t = new FzEl('#text'); t._text = m[5]; t.parent = stack[stack.length - 1]; stack[stack.length - 1].children.push(t); continue; }
      const [, closing, tag, attrStr, selfClose] = m;
      if (closing) { if (stack.length > 1) stack.pop(); continue; }
      const el = new FzEl(tag);
      const attrRe = /([a-zA-Z-]+)(?:\s*=\s*"([^"]*)")?/g; let a;
      while ((a = attrRe.exec(attrStr || ''))) el.attrs[a[1]] = a[2] ?? '';
      if (el.attrs.class) el.className = el.attrs.class;
      el.parent = stack[stack.length - 1];
      stack[stack.length - 1].children.push(el);
      if (!selfClose && !VOID.has(el.tagName)) stack.push(el);
    }
    return parent.children;
  }
  const fzFragment = idAttr => {
    const start = fizz.indexOf(`id="${idAttr}"`);
    const divStart = fizz.lastIndexOf('<div class="face-cut', start);
    let depth = 0, end = -1;
    const re = /<div\b|<\/div>/g; re.lastIndex = divStart; let mm;
    while ((mm = re.exec(fizz))) {
      if (mm[0] === '<div') depth++;
      else { depth--; if (depth === 0) { end = re.lastIndex; break; } }
    }
    return fizz.slice(divStart, end);
  };
  const fzRoot = new FzEl('#document');
  const fzView = new FzEl('div'); fzView.attrs.id = 'view-game'; fzView.parent = fzRoot; fzRoot.children.push(fzView);
  const fzStage = new FzEl('div'); fzStage.attrs.id = 'duelStage'; fzStage.parent = fzRoot; fzRoot.children.push(fzStage);
  const fragFinn = fzFragment('face-finn')
    .replace('${ART.fiz}', 'assets/finn-face.png')
    .replace(/\$\{hotkeyMap\.hint \? "\(" \+ hotkeyLabelHtml\(hotkeyMap\.hint\) \+ "\)" : ""\}/, '(H)');
  const fragCosmos = fzFragment('face-cosmos')
    .replace('${ART.cosmos}', 'assets/cosmos-face.png')
    .replace(/\$\{hotkeyMap\.taunt \? "\(" \+ hotkeyLabelHtml\(hotkeyMap\.taunt\) \+ "\)" : ""\}/, '(Space)');
  assert(!fragFinn.includes('${') && !fragCosmos.includes('${'), 'flip execution: face-cut fragments fully substituted');
  for (const frag of [fragFinn, fragCosmos]) {
    const holder = new FzEl('div'); holder.innerHTML = frag;
    const face = holder.children.find(c => c.tagName === 'DIV');
    face.parent = fzStage; fzStage.children.push(face);
  }
  for (const who of ['finn', 'cosmos']) {
    const sp = new FzEl('div'); sp.attrs.id = 'speech-' + who; sp.className = 'speech ' + who;
    sp.parent = fzStage; fzStage.children.push(sp);
  }
  const fzDummy = new FzEl('div');
  const fzDocument = {
    hidden: false,
    querySelector: sel => fzRoot.querySelector(sel) || fzDummy,
    querySelectorAll: sel => fzRoot.querySelectorAll(sel),
  };
  const chimeSrc = fizz.slice(fizz.indexOf('const SPECTATOR_GAP_MIN_MS'), fizz.indexOf('/* ----- leaving / hiding'));
  const tickSrc = fizz.slice(fizz.indexOf('function tickDuel(dt, now) {'), fizz.indexOf('/* ----- level flow -----'));
  const banterConsts = fizz.match(/const BANTER_GAP_MIN_MS = \d+;\nconst BANTER_GAP_SPAN_MS = \d+;/)[0];
  let fzWall = 1798000000000; // epoch ms - the domain Date.now() stamps in
  let fzRandQueue = [];
  const fzTimers = [], fzBeeps = [];
  const fzL1 = {};
  const fzSandbox = {
    document: fzDocument,
    $: (s, r) => (r || fzDocument).querySelector(s),
    Date: { now: () => fzWall },
    Math: Object.assign(Object.create(Math), { random: () => (fzRandQueue.length ? fzRandQueue.shift() : 0) }),
    setTimeout: (fn, ms) => { fzTimers.push({ fn, ms }); return fzTimers.length; },
    clearTimeout: id => { if (fzTimers[id - 1]) fzTimers[id - 1] = null; },
    beep: (...a) => fzBeeps.push(a),
    captionsVisible: () => true,
    showBubble: (who, text) => { const el = fzDocument.querySelector('#speech-' + who); if (el) { el.textContent = text; el.classList.add('show'); } },
    hideBubble: who => { const el = fzDocument.querySelector('#speech-' + who); if (el) el.classList.remove('show'); },
    levelCfg: () => ({ rise: 0, cosmosInterval: 99999, target: 2, comboWindow: 3000, hideAfter: false, intensityCap: 0.5 }),
    meltdown: () => { throw new Error('meltdown must not fire at pressure 10'); },
    PRESSURE_LINES: [],
    emote: () => true, exchange: () => true, pickLine: () => '',
    sfx: { heart() {}, klaxon() {} },
    cosmosBrew: () => {}, updateCombo: () => {}, updateBoosts: () => {}, updateRace: () => {},
    isVoiceSpeaking: () => false,
    replyTimer: null, currentLevel: 1, hotkeysOpen: false, payConfirmOpen: false,
    MUSIC: {}, stopStage: () => {}, stopMusic: () => {},
    l1: fzL1,
  };
  const fzApi = new Function(...Object.keys(fzSandbox),
    chimeSrc + '\n' + banterConsts + '\n' + tickSrc +
    '; return { tickDuel, FIZZITES, getSide: () => fizziteSide };')(...Object.values(fzSandbox));
  const fzLevel = () => Object.assign(fzL1, {
    exited: false, roundDone: false, inputLock: false, pressure: 10,
    brews: 0, cosmosBrews: 0, cosmosProgress: 0, stun: 0, wasStunned: false,
    combo: 0, comboTimer: 0, recipe: null, recipeHidden: false, hideTimer: 0,
    warned: {}, boostUiAt: 0,
    banterAt: fzWall + 1e9, // banter gate shut: not what this test drives
    spectatorAt: fzWall + 12000 + 6000, // stamped exactly as initLevel1 stamps it
  });
  const faceFinn = fzDocument.querySelector('#face-finn');
  const faceCosmos = fzDocument.querySelector('#face-cosmos');
  const fireTimers = () => { fzTimers.splice(0).forEach(t => { if (t) t.fn(); }); };

  // Gate shut: wall clock has not reached the first chime yet.
  fzLevel();
  fzRandQueue = [0, 0, 0, 0, 0, 0];
  fzApi.tickDuel(0.016, 60000); // rAF-domain now, as stageLoop passes it
  assert(fzApi.getSide() === null && !faceFinn.classList.contains('flipped') && !faceCosmos.classList.contains('flipped'),
    'flip execution: no chime before the first spectator moment arrives');

  // Gate opens on a quiet stage once the wall clock passes
  // spectatorAt - even though the `now` argument stays in the
  // rAF domain (120000 << spectatorAt). This is the scenario
  // that failed on the pre-fix clock mix-up.
  fzWall += 20000;
  fzRandQueue = [0, 0, 0.4, 0.4, 0, 0]; // re-arm, chance, cheer, Finn's slot, fan 0, line 0
  fzApi.tickDuel(0.016, 120000);
  assert(fzApi.getSide() === 'finn' && faceFinn.classList.contains('flipped') && faceFinn.classList.contains('fizzite-in') &&
         !faceCosmos.classList.contains('flipped'),
    'flip execution: the spectator gate opens on wall-clock time and flips the target card (rAF-domain now argument)');
  {
    const back = faceFinn.querySelector('.fizzite-card');
    const fan = fzApi.FIZZITES[0];
    assert(back && back.querySelector('.fz-art').innerHTML.includes(fan.art) &&
           back.querySelector('.fz-name').textContent === fan.name.toUpperCase() + ' · FIZZITE FAN' &&
           back.querySelector('.fz-line').textContent.length > 0 &&
           faceFinn.querySelector('.flip-inner') && faceFinn.querySelector('.flip-front'),
      'flip execution: the flipped card\'s back face is the fan card, populated with that fan\'s portrait, name and line, inside the flipper over the character front');
  }
  assert(fzBeeps.length >= 2, 'flip execution: the cheer bleep sounds with the flip');
  fireTimers();
  assert(fzApi.getSide() === null && !faceFinn.classList.contains('flipped'),
    'flip execution: the hold timer flips the card back and clears the swap');

  // Busy stage: a bubble is up, so the beat retries in 5s
  // instead of chiming or burning the whole gap.
  fzLevel();
  fzL1.spectatorAt = fzWall - 1; // the moment is already due
  fzDocument.querySelector('#speech-finn').classList.add('show');
  const wallAtBusyTick = fzWall;
  fzRandQueue = [0]; // the re-arm roll only
  fzApi.tickDuel(0.016, 130000);
  assert(fzApi.getSide() === null && fzL1.spectatorAt === wallAtBusyTick + 5000,
    'flip execution: a busy stage retries the chime in 5s (SPECTATOR_RETRY_MS), it does not fire into the bubble');
  fzDocument.querySelector('#speech-finn').classList.remove('show');
  fzWall += 5001;
  fzRandQueue = [0, 0, 0.4, 0.4, 0, 0];
  fzApi.tickDuel(0.016, 135000);
  assert(fzApi.getSide() === 'finn' && faceFinn.classList.contains('flipped'),
    'flip execution: the retried beat lands the chime once the stage is quiet again');
  fireTimers();

  // Boos route to Cosmos's slot, with the bloop.
  fzLevel();
  fzL1.spectatorAt = fzWall - 1;
  const beepsBefore = fzBeeps.length;
  fzRandQueue = [0, 0, 0.9, 0.99, 0]; // re-arm, chance, boo roll, fan 2 (Hana), line 0
  fzApi.tickDuel(0.016, 140000);
  assert(fzApi.getSide() === 'cosmos' && faceCosmos.classList.contains('flipped') && !faceFinn.classList.contains('flipped') &&
         faceCosmos.querySelector('.fizzite-card').querySelector('.fz-name').textContent.startsWith('HANA') &&
         fzBeeps.length > beepsBefore,
    'flip execution: a boo flips Cosmos\'s card (never Finnegan\'s) and bloops');
  fireTimers();
}

console.log('game sort/display/coin-stream tests OK');
