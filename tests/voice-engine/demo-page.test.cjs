'use strict';
// Overnight 2026-12-28: the sandbox page itself (web/engine/demo.html), run in Node with a small stand-in for the
// browser: its own <script> files and its own inline code, a localStorage that outlives a "reload", and no microphone.
// A full 18 at Lake Junaluska is typed in, the page is reloaded after the tee shot on hole 8, and every number in the
// after-round report and the putting tables is compared with a count done by hand (written out below, hole by hole).
// What this cannot check is how the page looks on a phone: layout needs a real browser.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.join(__dirname, '../../web/engine'), html = fs.readFileSync(path.join(dir, 'demo.html'), 'utf8');
const ROUND = require('./overnight/junaluska-round.json');

/** Just enough of a page: elements by id, created elements, text and HTML. */
function page(storage) {
  const els = new Map(), make = (id) => {
    const e = { id, tagName: 'DIV', children: [], hidden: false, disabled: false, className: '', value: '', _text: '', _html: '', style: {},
      get textContent() { return this._text + this.children.map(c => typeof c === 'string' ? c : c.textContent).join(''); }, set textContent(v) { this._text = String(v); this.children = []; this._html = ''; },
      get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); this._text = ''; this.children = []; const o = /<option value="([^"]*)"/.exec(this._html); if (o) this.value = o[1]; }, // a select shows its first option
      append(...k) { this.children.push(...k); }, appendChild(k) { this.children.push(k); return k; }, prepend(...k) { this.children.unshift(...k); }, click() { if (this.onclick) this.onclick(); } };
    return e;
  };
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) els.set(id, make(id));
  const document = { getElementById: (id) => els.get(id) || null, createElement: (t) => Object.assign(make(null), { tagName: t.toUpperCase() }) };
  const win = { document, localStorage: storage, navigator: {}, location: { pathname: '/scratch-project/engine/demo.html' }, setTimeout, clearTimeout, console, URL, Blob, Date, Math, JSON, Promise };
  win.window = win; vm.createContext(win);
  for (const [, src] of html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)) vm.runInContext(fs.readFileSync(path.join(dir, src), 'utf8'), win, { filename: src });
  vm.runInContext(html.match(/<script>\n([\s\S]*?)<\/script>/)[1], win, { filename: 'demo.html inline' });
  return { win, els, demo: () => win.__voiceDemo };
}
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null }; };
const settle = () => new Promise(r => setTimeout(r, 15));
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

test('a full 18 at Lake Junaluska, reloaded on hole 8, adds up to a count done by hand', async () => {
  const storage = memoryStorage();
  let p = page(storage); await settle();
  await p.demo().begin('junaluska', 'White', 1); await settle();
  let reloaded = false;
  for (const turn of ROUND.holes.flat()) {
    if (turn === 'reload') { p = page(storage); await settle(); reloaded = true; assert.match(p.els.get('status').textContent, /Your round is still here/); assert.match(p.els.get('now').textContent, /^Hole 8 · par 4 · 327 yards/); continue; }
    await p.demo().send(turn, Date.now()); await settle();
  }
  assert.ok(reloaded);
  // The page scores a hole from its strokes (Ben, 2026-12-28), so 18 was already saved as a 4 when "bogey" was said: the page asks, and the Yes button answers.
  assert.match(p.els.get('report').innerHTML, /70 \(\+2\)/); assert.equal(p.els.get('yesno').hidden, false);
  p.win.speechSynthesis = { cancel() {} }; p.els.get('yes').onclick(); delete p.win.speechSynthesis; await settle();
  const report = text(p.els.get('report').innerHTML), putting = text(p.els.get('putting').innerHTML);

  // ---- by hand. Pars (GolfPass, GolfLink): 4 3 4 5 3 4 5 4 3 | 4 3 5 3 4 3 4 3 4 = 35 + 33 = 68.
  // Scores: 4 3 4 6 4 3 6 4 4 = 38 (+3) | 4 2 6 3 4 3 3 3 5 = 33 (E). Total 71, +3.
  assert.match(report, /^After-round report 71 \(\+3\) Through 18 holes, par 68 for those holes/);
  assert.match(report, /Front nine 38 on par 35 \(\+3\)/); assert.match(report, /Back nine 33 on par 33 \(E\)/);
  // Fairways: par 4s and 5s are holes 1 3 4 6 7 8 10 12 14 16 18 (11). Tee shots: fairway on 1 4 6 8 10 12 14 (7);
  // rough on 3 and 16, trees on 7; no finish said on 18, so it is not counted: 7 of 10.
  assert.match(report, /Fairways 7 of 10 \(70%\) 1 not counted/);
  // Greens, score minus putts against par minus 2: yes on 1 2 4 6 8 9 10 11 12 14 15 16 17 (13), no on 3 5 7 13 18.
  assert.match(report, /Greens in reg\. 13 of 18 \(72%\)/);
  // Putts: 2 2 1 3 2 1 2 2 3 = 18 | 2 1 3 1 2 2 1 2 2 = 16. 34 on 18 holes, 1.9 a hole. Three-putts on 4, 9 and 12.
  assert.match(report, /Putts 34 on 18 holes \(1\.9 a hole\)/); assert.match(report, /Three-putts 3 of 18 holes \(holes 4, 9, 12\)/);
  // Clubs. Driver 250 240 255 260 230 245 250 240 250 255 = 2475 / 10 = 247.5, shown 248. 3 Wood 210 200 220 = 210.
  // 7 Iron 160 120 165 = 148.3. Pitching Wedge 120 105 115 = 113.3. 8 Iron 140 80 = 110. Gap Wedge 80 94 = 87.
  // Sand Wedge 45 60 = 52.5, shown 53, and one with no distance (out of the bunker on 5). Lob Wedge 30 30.
  for (const [club, avg, n, range] of [['Driver', 248, 10, '230–260'], ['3 Wood', 210, 3, '200–220'], ['5 Iron', 173, 2, '170–175'], ['6 Iron', 150, 1, ''], ['7 Iron', 148, 3, '120–165'], ['Pitching Wedge', 113, 3, '105–120'],
    ['8 Iron', 110, 2, '80–140'], ['9 Iron', 110, 1, ''], ['Wedge', 100, 1, ''], ['Gap Wedge', 87, 2, '80–94'], ['Lob Wedge', 30, 2, '']])
    assert.ok(report.includes(`${club} ${avg} yd ${n}${range ? ' ' + range : ''}`), `${club} ${avg} ${n}`);
  assert.ok(report.includes('Sand Wedge 53 yd 2 +1 with no distance 45–60'));
  // Missing: putts with no distance on 1 (tap-in), 5 (tap-in), 7 (2), 9 (3), 10 (2), 15 (2), 18 (2) = 13; the sand wedge
  // on 5; hole 18 scored 5 with 4 strokes logged; the drive on 18 with no finish.
  assert.match(report, /Missing \(16\) , to fill in:/);
  for (const m of ['Hole 1: putt 2 of 2 has no distance', 'Hole 5: Sand Wedge has no distance', 'Hole 9: putt 3 of 3 has no distance', 'Hole 18: 1 of 5 strokes not logged', 'Hole 18: where the Driver finished was not said, so the fairway is not counted'])
    assert.ok(report.includes(m), m);

  // ---- putting, this round. Putts with a distance and a result, and what was left (said, or the next putt's distance):
  // 3 ft and in: 3 2 2 1 2 3, all made: 6 of 6. 4-5: 4 missed (left 1), 5 made: 1 of 2. 6-7: 6 made, 6 missed (left 2): 1 of 2.
  // 8-10: 8 made, 10 missed (left 4): 1 of 2. 11-19: 12 missed (left not known), 15 made, 18 missed (left 2): 1 of 3.
  // 20+: 25 missed (left not known), 30 (3), 40 (6), 20 (2) missed, 20 made, 35 missed (3): 1 of 6, 3.5 ft left on average.
  const here = putting.slice(0, putting.indexOf('Putting, all'));
  assert.match(here, /3 ft and in 6 of 6 100%/); assert.match(here, /4-5 ft 1 of 2 50% 1 ft/); assert.match(here, /6-7 ft 1 of 2 50% 2 ft/);
  assert.match(here, /8-10 ft 1 of 2 50% 4 ft/); assert.match(here, /11-19 ft 1 of 3 33% 2 ft/); assert.match(here, /20\+ ft 1 of 6 17% 3\.5 ft/);
  // Lags from 20 ft with a known finish: 30 (3), 40 (6), 20 (2), 20 (in), 35 (3): 4 of 5 within 3 ft. The 25 has no finish.
  assert.match(here, /Lag putts \(20 ft and up\): 4 of 5 finished within 3 ft \(80%\), 3\.5 ft left on average when missed/);
  // Three-putts by first putt: 20+ is 25 30 40* 20 20 35 (1 of 6); 11-19 is 12 15 18 (0 of 3); 8-10 is 8 10* (1 of 2);
  // 6-7 is 6 (0 of 1); 4-5 is 5 (0 of 1). No first-putt distance on 7, 9, 10, 15, 18 (5 holes). *three-putted.
  assert.match(here, /20\+ ft 1 of 6 holes 17%/); assert.match(here, /11-19 ft 0 of 3 holes 0%/); assert.match(here, /8-10 ft 1 of 2 holes 50%/);
  assert.match(here, /6-7 ft 0 of 1 holes 0%/); assert.match(here, /4-5 ft 0 of 1 holes 0%/); assert.match(here, /3 ft and in none yet/);
  assert.match(here, /5 holes with no first-putt distance left out/); assert.match(here, /Of 34 putts, 13 had no distance/);
  // All rounds: this is the only real round on the phone, so the numbers are the same.
  assert.match(putting, /Putting, all 1 round on this phone/);
  const tables = (t) => t.replace(/^.*?(?=From Made)/, '').trim();
  assert.equal(tables(putting.slice(putting.indexOf('Putting, all'))), tables(here));
});

test('a second round is kept apart: this round and all rounds differ, and practice never joins them', async () => {
  const storage = memoryStorage(); const p = page(storage); await settle();
  await p.demo().begin('junaluska', 'White', 1); await settle();
  for (const t of ['driver 250 in the fairway', 'sand wedge 45 on the green', 'missed from 30 feet', 'made the 3 footer', 'par']) { await p.demo().send(t, Date.now()); await settle(); }
  await p.demo().begin('junaluska', 'White', 1); await settle();
  for (const t of ['driver 250 in the fairway', 'sand wedge 45 on the green', 'missed from 30 feet', 'missed from 3 feet', 'tapped in', 'bogey']) { await p.demo().send(t, Date.now()); await settle(); }
  const putting = text(p.els.get('putting').innerHTML), here = putting.slice(0, putting.indexOf('Putting, all')), all = putting.slice(putting.indexOf('Putting, all'));
  assert.match(here, /3 ft and in 0 of 1 /); assert.match(all, /all 2 rounds/); assert.match(all, /3 ft and in 1 of 2 50%/); assert.match(all, /20\+ ft 0 of 2 0% 3 ft/);
  assert.match(here, /20\+ ft 1 of 1 holes 100%/); assert.match(all, /20\+ ft 1 of 2 holes 50%/);
  assert.match(text(p.els.get('report').innerHTML), /^After-round report 5 \(\+1\) Through 1 hole/);
});
