'use strict';
// Ben, 2026-12-31: "It won't let me clear the log. It shows existing data." The two sandbox pages are run in Node with a
// small stand-in for the browser and a storage that outlives a reload. Every clear button must empty what is on the
// page as well as what is stored, and must not take anything it did not say.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.join(__dirname, '../web/engine'), { sample } = require('./sc4-sample.cjs');
function page(file, storage) {
  const html = fs.readFileSync(path.join(dir, file), 'utf8'), els = new Map();
  const make = (id) => ({ id, children: [], hidden: false, disabled: false, checked: false, className: '', value: '', _text: '', _html: '', dataset: {}, style: {},
    get textContent() { return this._text + this.children.map(c => typeof c === 'string' ? c : c.textContent).join(' '); }, set textContent(v) { this._text = String(v); this._html = ''; this.children = []; },
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); this._text = ''; this.children = []; const o = /<option value="([^"]*)" selected/.exec(v) || /<option value="([^"]*)"/.exec(v); if (o) this.value = o[1]; },
    append(...k) { this.children.push(...k); }, appendChild(k) { this.children.push(k); return k; }, prepend(...k) { this.children.unshift(...k); } });
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) els.set(id, make(id));
  const win = { document: { getElementById: (id) => els.get(id) || null, createElement: () => make(null) }, localStorage: storage, navigator: {}, location: { pathname: '/' + file }, setTimeout, clearTimeout, console, URL, Blob, confirm: () => true };
  win.window = win; vm.createContext(win);
  for (const [, src] of html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)) vm.runInContext(fs.readFileSync(path.join(dir, src), 'utf8'), win, { filename: src });
  vm.runInContext(html.match(/<script>\n([\s\S]*?)<\/script>/)[1], win, { filename: file });
  return { win, $: (id) => els.get(id) };
}
const memory = () => { const m = new Map(); return { m, getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null }; };
const settle = () => new Promise(r => setTimeout(r, 15));
const LOG = 'scratch.voice-engine.sandbox-log', ROUNDS = 'scratch.voice-engine.sandbox-rounds', rounds = (s) => JSON.parse(s.getItem(ROUNDS)).rounds;
async function played(storage) {
  const p = page('demo.html', storage); await settle();
  await p.win.__voiceDemo.begin('junaluska', 'White', 1);
  await p.win.__voiceDemo.send('I made a bogey', Date.now()); await settle();
  assert.match(p.$('log').textContent, /I made a bogey/); assert.match(p.$('stats').textContent, /1 things said/);
  assert.match(p.$('report').innerHTML, /5 \(\+1\)/);
  return p;
}
test('Clear log empties the log on the page and the stored one, says so, and keeps the round', async () => {
  const s = memory(), p = await played(s), before = rounds(s).length;
  p.$('clearlog').onclick();
  assert.equal(p.$('log').textContent, ''); assert.equal(p.$('stats').textContent, ''); assert.equal(s.getItem(LOG), null);
  assert.match(p.$('status').textContent, /Log cleared/);
  assert.equal(rounds(s).length, before); assert.match(p.$('report').innerHTML, /5 \(\+1\)/);
});
test('Clear everything needs two taps, then no earlier data comes back after a reload', async () => {
  const s = memory(), p = await played(s), n = rounds(s).length;
  s.setItem('scratch-project-v1', 'app data'); s.setItem('scratch.practice-sets.v1', 'practice data');
  await p.$('clearall').onclick();
  assert.match(p.$('clearall').textContent, new RegExp(`delete ${n} round`)); assert.equal(rounds(s).length, n); assert.ok(s.getItem(LOG));
  await p.$('clearall').onclick(); await settle();
  for (const q of [p, page('demo.html', s)]) {
    await settle();
    assert.equal(q.$('log').textContent, ''); assert.equal(q.$('stats').textContent, '');
    assert.match(q.$('report').innerHTML, /Nothing scored yet/); assert.match(q.$('now').textContent, /Hole 1 .*Practice/s);
  }
  assert.equal(Object.keys(JSON.parse(s.getItem('scratch.voice-engine.v1:sandbox'))).length, 1);
  assert.equal(rounds(s).length, 1); assert.equal(s.getItem(LOG), null);
  assert.equal(s.getItem('scratch-project-v1'), 'app data'); assert.equal(s.getItem('scratch.practice-sets.v1'), 'practice data');
});
test('Practice: Clear log empties the page only; Delete this day takes that day and nothing else', async () => {
  const s = memory(), key = 'scratch.practice-sets.v1'; let p = page('practice.html', s);
  await p.win.__practice.send('hit 20 putts from 5 feet, made 18');
  const saved = JSON.parse(s.getItem(key)); saved.sets.push({ ...saved.sets[0], id: 'older', date: '2026-01-02' }); s.setItem(key, JSON.stringify(saved));
  p = page('practice.html', s); p.win.__practice.addFile('old.csv', sample({ date: '2026-01-02' }));
  await p.win.__practice.send('hit 10 putts from 3 feet, made 10');
  assert.match(p.$('log').textContent, /10 putts/);
  p.$('clearlog').onclick(); assert.equal(p.$('log').textContent, ''); assert.equal(JSON.parse(s.getItem(key)).sets.length, 3);
  p.$('day').value = '2026-01-02';
  p.$('clearday').onclick(); assert.equal(JSON.parse(s.getItem(key)).sets.length, 3);
  p.$('clearday').onclick();
  assert.deepEqual(JSON.parse(s.getItem(key)).sets.map(x => x.attempts), [20, 10]);
  assert.equal(JSON.parse(s.getItem('scratch.practice-launch.v1')).files.length, 0);
  assert.doesNotMatch(p.$('day').innerHTML, /2026-01-02/);
});
