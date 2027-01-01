// Soda Alchemy (embedded Free Play game) feature checks:
// - Sort menu: 4 orders (color / reverse color / A-Z / Z-A) x 3 fills
//   (row / column / diagonal) = 12 combos, remappable sort hotkey,
//   chosen sort survives scramble levels.
// - Easy-mode recipe slot display toggle: icon only / letter only / both.
// - Big coin wins stream coin-by-coin into the bank, counting up with
//   a chime per landed coin.
// - The Progression hooks stay intact and single: one coin spend
//   hook, the allCleared win report, the embedded header hide, and
//   the signed-in flavor/recipe request form (kinds flavor/recipe).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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

// The 12 combos are true permutations of the 20-ingredient shelf.
{
  const lines = fizz.split('\n');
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
    assert.equal(s.length, 20, o.id + '/' + f.id + ' has 20 slots');
    assert.equal(new Set(s).size, 20, o.id + '/' + f.id + ' is a permutation');
  }
}

// Easy-mode slot display toggle.
for (const d of ['icon', 'letter', 'both']) {
  assert(fizz.includes(`data-display="${d}"`), 'slot display option ' + d);
}
assert(fizz.includes('let slotDisplay = "both"') && fizz.includes('function setSlotDisplay(display)'),
  'slot display state + setter');
assert(fizz.includes('const showIcon = easyMode && slotDisplay !== "letter"') &&
       fizz.includes('const showLetter = !easyMode || slotDisplay !== "icon"'),
  'updateSlots honors icon / letter / both, Hard stays letter only');

// Coin streaming on big wins.
assert(fizz.includes('const count = Math.min(36, Math.max(10, Math.round(amount / 2)))'),
  'stream size scales with the award');
assert(fizz.includes('const stagger = amount >= 50 ? 95 : 70'), 'coins leave one by one over a few seconds');
assert(fizz.includes('setCoinDisplay(from + Math.round(amount * (landed + 1) / count))'),
  'bank counts up as each coin lands');
assert(fizz.includes('beep(880 + landed * 28'), 'chime per landed coin, rising pitch');

// Progression hooks preserved, exactly once.
assert.equal(fizz.split('fizz-academy-spend').length - 1, 1, 'single coin spend hook');
assert(fizz.includes('allCleared: !!allCleared'), 'allCleared win report kept');
assert(fizz.includes('.embedded header.nav{display:none}'), 'embedded header hide kept');
assert(fizz.includes('data-req-kind="flavor"') && fizz.includes('data-req-kind="recipe"'),
  'request form kinds flavor/recipe kept');
assert(!fizz.includes('"soda-flavor"') && !fizz.includes('"soda-recipe"'),
  'no staged request-kind contract reintroduced');

console.log('game sort/display/coin-stream tests OK');
