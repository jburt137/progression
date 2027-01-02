// HUD layout pins for Davy Battle 3D Free Play (free-play/davy-battle-3d/index.html).
//
// Jared's asks (Jan 1, 2027):
//  1. The Surge button moves to the BOTTOM of the battle control stack
//     (below Dodge/Block/specials) as a slim strip - star, label and pips
//     inline - instead of a tall 4th battle button in the attacks row.
//  2. The in-battle top bar carries NO text pills: the zone/wave pill and
//     the points pill are gone; only the icon buttons and the shell-count
//     pill stay. Zone/wave/points now show in the Menu (setup modal) as a
//     "Current run" status line while a run is live.
//  3. A battle starts locked in the right place: startRun() calls
//     resetBattleView(), restoring the load-time camera framing and
//     scrolling the game view back to the top, so no drift/rotation from
//     exploring a previous run leaks into the next battle.
//
// Source assertions plus a vm execution of the shipped resetBattleView()
// against stub camera/euler/window, in the style of battle-3d-data.test.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../free-play/davy-battle-3d/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// --- 1. Top bar: icons + shell count only -----------------------------------
assert.ok(!html.includes('id="hud-zone"'), 'zone/wave text pill is still in the top bar');
assert.ok(!html.includes('id="hud-points"'), 'points text pill is still in the top bar');
assert.ok(!/hudZone|hudPoints/.test(html), 'JS still references the removed top-bar pills');

const hudTopStart = html.indexOf('<div class="hud-top">');
const hudTopEnd = html.indexOf('</div>', html.indexOf('id="btn-menu"'));
assert.ok(hudTopStart >= 0 && hudTopEnd > hudTopStart, 'hud-top block not found');
const hudTop = html.slice(hudTopStart, hudTopEnd);
assert.ok(hudTop.includes('id="hud-dollars"'), 'shell-count pill missing from the top bar');
for (const id of ['btn-compendium', 'btn-songs', 'btn-music', 'btn-menu']) {
  assert.ok(hudTop.includes(`id="${id}"`), `top-bar icon button ${id} missing`);
}
assert.ok(!hudTop.includes('Wave'), 'wave text still floats in the top bar');

// Zone/wave/points live in the Menu now, as a run-status line.
assert.ok(html.includes('id="menu-run-status"'), 'Menu run-status line missing from the setup modal');
assert.ok(html.includes('const runStatus = (run && run.phase === \'playing\')'),
  'run status is not captured from the live run in renderSetupModal');

// --- 2. Surge: slim bar at the bottom of the control stack ------------------
const idxMind = html.indexOf('id="btn-mind"');
const idxTactical = html.indexOf('id="tactical-row"');
const idxPerks = html.indexOf('id="perks-strip"');
const idxSurge = html.indexOf('id="btn-surge"');
assert.ok(idxMind >= 0 && idxTactical > idxMind && idxPerks > idxTactical,
  'battle control stack order changed unexpectedly');
assert.ok(idxSurge > idxPerks,
  'Surge button is not below the Dodge/Block/specials row (bottom of the stack)');

const surgeTag = html.slice(html.lastIndexOf('<button', idxSurge), html.indexOf('>', idxSurge) + 1);
assert.ok(surgeTag.includes('class="surge-bar"'), 'Surge button does not use the slim surge-bar class');
assert.ok(!surgeTag.includes('battle-btn'), 'Surge button still carries the tall battle-btn class');

assert.ok(/\.battle-actions\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/.test(html),
  'attacks row is not a clean 3-column grid (Surge slot still reserved)');
const surgeCss = html.match(/\.surge-bar\s*\{[^}]*\}/);
assert.ok(surgeCss, '.surge-bar CSS rule missing');
const minH = Number((surgeCss[0].match(/min-height:\s*(\d+)px/) || [])[1]);
assert.ok(minH >= 30 && minH <= 40, `surge-bar min-height ${minH}px is not a slim-but-tappable strip`);
assert.ok(/\.surge-bar\.ready\s*\{/.test(html), 'surge-bar ready pulse style missing');
assert.ok(html.includes('surge-bar-pips') && html.includes('surgePips'),
  'surge bar does not render its charge pips inline');

// --- 3. Battle start locks the view in place --------------------------------
function extractFn(src, name) {
  const m = new RegExp(`([ \\t]*)function ${name}\\(`).exec(src);
  assert.ok(m, 'function ' + name + ' not found');
  const indent = m[1];
  const start = m.index + indent.length;
  const end = src.indexOf('\n' + indent + '}\n', start);
  assert.ok(end >= 0, 'end of function ' + name + ' not found');
  return src.slice(start, end + indent.length + 3);
}
const startRunSrc = extractFn(html, 'startRun');
assert.ok(startRunSrc.includes('resetBattleView();'), 'startRun does not reset the battle view');
const resetSrc = extractFn(html, 'resetBattleView');
assert.ok(resetSrc.includes('window.scrollTo(0, 0)'), 'resetBattleView does not re-anchor the scroll position');
assert.ok(resetSrc.includes('camera.position.set(0, 3.1,'),
  'resetBattleView does not restore the standard camera position');

// Execute the shipped reset with a dirtied camera and prove it re-locks.
function runReset(innerWidth, innerHeight) {
  const scrollCalls = [];
  const sandbox = {
    yaw: 2.4, pitch: 0.31, shakeTime: 0.22,
    euler: { args: null, set(p, y, r, o) { this.args = [p, y, r, o]; } },
    camera: {
      pos: null,
      position: { set(x, y, z) { sandbox.camera.pos = [x, y, z]; } },
      quaternion: { fromEuler: null, setFromEuler(e) { this.fromEuler = e; } },
    },
    window: {
      innerWidth, innerHeight,
      scrollTo(x, y) { scrollCalls.push([x, y]); },
    },
  };
  sandbox.window.scrollTo = sandbox.window.scrollTo.bind(sandbox.window);
  vm.createContext(sandbox);
  vm.runInContext(resetSrc + '\nresetBattleView();', sandbox);
  return { sandbox, scrollCalls };
}

const land = runReset(900, 500); // landscape
assert.deepEqual(land.sandbox.camera.pos, [0, 3.1, 10.6], 'landscape start framing not restored');
assert.equal(land.sandbox.yaw, 0, 'yaw not reset');
assert.equal(land.sandbox.pitch, -0.1, 'pitch not reset');
assert.equal(land.sandbox.shakeTime, 0, 'camera shake not cleared');
assert.deepEqual(land.sandbox.euler.args, [-0.1, 0, 0, 'YXZ'], 'camera orientation not re-locked');
assert.deepEqual(land.scrollCalls, [[0, 0]], 'game view not scrolled back to the top');

const port = runReset(400, 800); // portrait phones start farther back
assert.deepEqual(port.sandbox.camera.pos, [0, 3.1, 12.4], 'portrait start framing not restored');
assert.deepEqual(port.scrollCalls, [[0, 0]], 'portrait: game view not scrolled back to the top');

console.log('PASS battle-3d-fp-hud: slim bottom Surge bar, icon+shells top bar, battle start re-locks camera/scroll');
