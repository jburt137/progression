// Regression test for the empty "Overall progression score" settings panel.
//
// Bug (prod 0.1.19 / dev before this fix): renderOverallScoreControls() in
// index.html referenced an undefined variable `isOverride` in the per-list
// row label:
//     (isOverride?' · this list only':'')
// The variable defined on the line above is named `over`. For any profile
// with at least one enabled list that has entries, evaluating that ternary
// threw `ReferenceError: isOverride is not defined` while the HTML string
// was being built, before el.innerHTML was ever assigned - so the panel
// rendered its static explanatory text and an empty controls container.
// The older tests only string-matched the source, so they could not see a
// runtime-only ReferenceError. This test EXECUTES the real function.
//
// How: it extracts the actual shipped code (the SCORE_* tables and the
// scoring/render functions, verbatim from index.html) and runs
// renderOverallScoreControls() in a vm context against a stub DOM, one
// enabled universe with entries, and a prefs.scoreListOverrides entry.
// It asserts the call does not throw, that #overall-score-controls ends
// up non-empty, and that the per-list override row carries the
// "this list only" label (the exact expression that used to throw).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// The bug must be gone from the source, and the fixed expression present.
assert.ok(!html.includes('isOverride'),
  'index.html still references the undefined variable isOverride');
assert.ok(html.includes("over&&typeof over[c.id]==='boolean'?'"),
  'fixed override expression not found in renderOverallScoreControls');

// --- Verbatim extraction helpers -------------------------------------------
// Multi-line top-level functions in index.html end with a line that is
// exactly "}". One-line functions are extracted whole-line.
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
// The three SCORE_* tables sit between "var SCORE_CATEGORIES=" and
// "function scoreCategory(".
const scoreTables = (() => {
  const a = html.indexOf('var SCORE_CATEGORIES=');
  const b = html.indexOf('function scoreCategory(');
  assert.ok(a >= 0 && b > a, 'SCORE_* tables not found');
  return html.slice(a, b);
})();

const code = [
  scoreTables,
  extractLine(html, 'function dimEnabled('),
  extractFn(html, 'scoreCategory'),
  extractFn(html, 'scoreCategoryName'),
  extractFn(html, 'scoreCategories'),
  extractFn(html, 'scoreCategoryIncluded'),
  extractLine(html, 'function plainDashes('),
  extractLine(html, 'function esc('),
  'var overallScoreOpenLists={};',
  extractFn(html, 'scoreCountsByList'),
  extractFn(html, 'renderOverallScoreControls'),
].join('\n');

// --- Stub DOM + data ---------------------------------------------------------
const controlsEl = {
  innerHTML: '',
  dataset: {},
  querySelectorAll() { return []; },
};
const context = {
  console,
  document: {
    getElementById(id) { return id === 'overall-score-controls' ? controlsEl : null; },
  },
  // One enabled universe ("list") with entries in the Movies category.
  universes: [{
    id: 'test-list',
    name: 'Test List',
    dimensions: [{
      id: 'movies',
      name: 'Movies',
      entries: [
        { id: 'e1', type: 'movie', name: 'First Film' },
        { id: 'e2', type: 'movie', name: 'Second Film' },
      ],
    }],
  }],
  prefs: {
    enabledCatalogs: ['test-list'],
    // Category excluded globally, but this list has a boolean override
    // adding it back - exactly the state the "this list only" label
    // exists for, and the state that used to hit the throwing ternary.
    scoreExcludedCategories: { movies: true },
    scoreListOverrides: { 'test-list': { movies: true } },
  },
  // Display-only inputs to the summary line; stubbed so the test stays
  // focused on the controls rendering path.
  computeStats() { return { pct: 50, totalDone: 1, total: 2, score: 100 }; },
  scoreBasisNote() { return 'stub basis'; },
};
vm.createContext(context);
vm.runInContext(code, context, { filename: 'index-extracted.js' });
assert.equal(typeof context.renderOverallScoreControls, 'function',
  'renderOverallScoreControls was not defined by the extracted code');

// --- Execute -----------------------------------------------------------------
assert.doesNotThrow(() => context.renderOverallScoreControls(),
  'renderOverallScoreControls threw (the isOverride ReferenceError is back?)');

assert.ok(controlsEl.innerHTML.length > 0,
  '#overall-score-controls ended up empty');
assert.ok(controlsEl.innerHTML.includes('id="overall-score-summary"'),
  'summary line missing from rendered controls');
assert.ok(controlsEl.innerHTML.includes('data-score-list="test-list"'),
  'per-list override row for the enabled list is missing');
assert.ok(controlsEl.innerHTML.includes('this list only'),
  'override row is missing the "this list only" label');

console.log('overall-score-controls.test.mjs: PASS');
