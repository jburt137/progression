import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      id,
      value: id === 'filter' ? 'all' : '',
      textContent: '',
      innerHTML: '',
      checked: false,
      disabled: false,
      style: {},
      listeners: {},
      addEventListener(type, handler) { this.listeners[type] = handler; },
      appendChild() {},
      remove() {},
      click() {},
      setAttribute() {},
      getAttribute() { return 'light'; }
    });
  }
  return elements.get(id);
}
const storage = new Map();
const context = {
  console,
  localStorage: {
    getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, String(value))
  },
  document: {
    documentElement: element('html'),
    body: element('body'),
    getElementById: element,
    createElement: () => element('created'),
    querySelectorAll: () => []
  },
  location: { protocol: 'file:' },
  crypto: globalThis.crypto,
  Blob: globalThis.Blob,
  URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
  fetch: async () => { throw new Error('backend unavailable'); },
  FileReader: class {},
  setTimeout,
  btoa,
  atob
};
context.window = context;
context.window.location = context.location;
context.window.crypto = globalThis.crypto;
context.addEventListener = () => {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8'), context);

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const m of html.matchAll(/<script src="(src\/[^"]+)"><\/script>/g)) {
  vm.runInContext(fs.readFileSync(new URL('../' + m[1], import.meta.url), 'utf8'), context);
}
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
// The first inline script only chooses the pre-paint theme; run the app script.
vm.runInContext(scripts[1], context);

const people = element('people').innerHTML;
assert.match(element('people-status').textContent, /bundled demo people/);
for (const name of ['Demo Bookwyrm', 'Demo Kent Completionist', 'Demo Galaxy Reader']) {
  assert.match(people, new RegExp(name));
}
assert.equal((people.match(/class="demotag">Demo/g) || []).length, 3);
assert.match(people, /4.4%/); // Demo Bookwyrm: 108 of 2482 entries.
assert.match(people, /Marvel/);
assert.match(people, /badges earned/);

// Proposal forms populate from catalogs; download generation and the
// unconfigured-backend fallback message work without a server.
assert.match(element('proposal-item-catalog').innerHTML, /Marvel/);
assert.match(element('proposal-item-dimension').innerHTML, /Movies/); // first catalog is Star Wars by default order
element('proposal-item-title').value = 'Example Movie';
element('proposal-item-download').listeners.click.call(element('proposal-item-download'));
assert.equal(element('proposal-item-msg').textContent, 'Proposal JSON downloaded.');
element('proposal-item-submit').listeners.click.call(element('proposal-item-submit'));
await new Promise(resolve => setTimeout(resolve, 0));
assert.match(element('proposal-item-msg').textContent, /Backend not configured yet/);
assert.match(element('proposal-item-msg').textContent, /Download the proposal JSON/);

console.log('people fallback rendering tests OK');
