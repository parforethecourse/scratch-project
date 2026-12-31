'use strict';
// The practice page itself (web/engine/practice.html), run in Node with a small stand-in for the browser, as
// demo-page.test.cjs does for the round sandbox: its own <script> files and inline code, a localStorage that outlives
// a "reload", and no microphone. What this cannot check is how the page looks or sounds on a phone.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.join(__dirname, '../../web/engine'), html = fs.readFileSync(path.join(dir, 'practice.html'), 'utf8');
const { sample } = require('./practice/sc4-sample.cjs');

function page(storage) {
  const els = new Map(), make = (id) => ({ id, children: [], hidden: false, disabled: false, className: '', value: '', checked: id === 'readback', _text: '', _html: '', dataset: {},
    get textContent() { return this._text; }, set textContent(v) { this._text = String(v); },
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); const o = /<option value="([^"]*)"(?: selected)?/.exec(this._html), sel = /<option value="([^"]*)" selected/.exec(this._html); if (o) this.value = (sel || o)[1]; },
    prepend(k) { this.children.unshift(k); } });
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) els.set(id, make(id));
  const document = { getElementById: (id) => els.get(id) || null, createElement: () => make(null) };
  const win = { document, localStorage: storage, navigator: {}, setTimeout, clearTimeout, console, Date, Math, JSON, Promise, confirm: () => true };
  win.window = win; vm.createContext(win);
  for (const [, src] of html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)) vm.runInContext(fs.readFileSync(path.join(dir, src), 'utf8'), win, { filename: src });
  vm.runInContext(html.match(/<script>\n([\s\S]*?)<\/script>/)[1], win, { filename: 'practice.html inline' });
  return { win, els, api: win.__practice };
}
const memoryStorage = () => { const m = new Map(); return { m, getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

test('sets said on the page are saved, listed, survive a reload and never touch a round', async () => {
  const st = memoryStorage(); let p = page(st);
  assert.equal(p.els.get('mic').disabled, true); // no speech recognition here: typing still works
  await p.api.send('hit 20 putts from 5 feet, made 18');
  await p.api.send('Chipped 10 20\' with sandwedge, high and soft. 5/20 were within 5 ft');
  assert.equal(p.els.get('status').textContent, 'Was that 10 chips or 20?'); assert.equal(p.els.get('status').className, 'ask');
  await p.api.send('10');
  assert.match(text(p.els.get('today').innerHTML), /20 putts from 5 feet, 18 made .*10 chips from 20 feet, sand wedge, high and soft, 5 inside 5 feet/);
  assert.deepEqual([...st.m.keys()], ['scratch.practice-sets.v1']);
  p = page(st);
  assert.match(text(p.els.get('today').innerHTML), /10 chips from 20 feet/);
  await p.api.send('undo');
  assert.doesNotMatch(text(p.els.get('today').innerHTML), /10 chips/);
});
test('a launch monitor file and the sets of the same day make one summary', async () => {
  const st = memoryStorage(), p = page(st), day = today();
  p.api.addFile('export.csv', sample({ date: day }));
  await p.api.send('20 lag putts from 35 feet, 16 inside 3 feet, none went in');
  await p.api.send('12 bunker shots, 7 out, 2 inside 10 feet');
  const s = text(p.els.get('summary').innerHTML);
  for (const part of ['47 launch monitor shots and 32 chips, putts and bunker shots', 'Went well', 'Good lag putting', 'To work on', 'Getting out of the bunker',
    'Clean contact with your sand wedge', 'Try this:', 'Highs and lows', 'Longest carry', 'Your clubs', 'too scattered', 'Likely misreads', 'Shot 23, 7 iron',
    'Left out as mishits', 'Shot 18, 7 iron', 'About the monitor', 'exactly 11.1°', 'Lag putts from 35 ft', '7 of 12 out of the sand'])
    assert.ok(s.includes(part), part);
  assert.equal(p.els.get('day').value, day);
  const files = JSON.parse(st.m.get('scratch.practice-launch.v1'));
  assert.equal(files.files.length, 1); assert.deepEqual(files.files[0].days, [day]);
});
test('a summary asked for by voice draws today, and bad files get a plain reason', async () => {
  const st = memoryStorage(), p = page(st);
  await p.api.send('10 putts from 3 feet, made 10');
  await p.api.send("that's it for today");
  assert.match(text(p.els.get('summary').innerHTML), /10 chips, putts and bunker shots/);
  assert.throws(() => p.api.addFile('scores.csv', 'name,score\nBen,80\n'), /club and carry column/);
  assert.equal(st.m.get('scratch.practice-launch.v1') ?? null, null);
});
