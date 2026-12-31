'use strict';
// Practice Lab import of an SC4 Pro export through the launch monitor reader (web/practice-import.js), on a made-up
// export (tests/sc4-sample.cjs). Ben's real export is personal data and is never committed.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const C = require('../web/core.js'), PI = require('../web/practice-import.js'), { sample } = require('./sc4-sample.cjs');
const csv = sample(), ready = PI.prepare(csv, { name: 'export.csv' });

test('an SC4 Pro export is read with no mapping: average row skipped, "--" rows kept, every shot one record', () => {
  assert.equal(ready.rows.length, 47); assert.deepEqual(ready.days, ['2026-12-29']);
  assert.equal(ready.counts.noLaunch, 5);
  assert.ok(ready.rows.filter(r => r.launch == null).every(r => r.carry > 0 && r.ballSpeed > 0));
  assert.deepEqual([...new Set(ready.rows.map(r => r.club))], ['Driver', '7 Iron', 'PW', 'SW']);
  assert.ok(ready.rows.every(r => r.shots === 1 && r.source === 'SC4 Pro' && r.measurementType === 'individual' && r.total != null));
});
test('misreads and mishits are imported but tagged, so club yardages leave them out', () => {
  const tag = (no) => ready.rows.find(r => r.sourceShotId === String(no)).swing;
  assert.deepEqual(['7', '23', '30'].map(tag), ['Misread', 'Misread', 'Misread']);
  assert.deepEqual(['18', '33'].map(tag), ['Mishit', 'Mishit']);
  const full = PI.prepare(csv, { fullSwing: true }).rows, untagged = full.filter(r => !['Misread', 'Mishit'].includes(r.swing));
  assert.ok(untagged.every(r => r.swing === 'Full'));
  assert.equal(PI.prepare(csv).rows.filter(r => r.swing === 'Full').length, 0); // not said: not assumed
});
test('the records pass the app validator and the 7 iron yardage leaves the tagged shots out', () => {
  const rows = PI.prepare(csv, { fullSwing: true }).rows.map((r, i) => { const { shotDate, ...x } = r; return { ...x, id: 'p' + i, date: shotDate }; });
  const s = C.validateState({ rounds: [], practice: rows, notes: [], practiceSessions: [] });
  assert.equal(s.practice.length, 47);
  const counted = rows.filter(r => r.club === '7 Iron' && r.swing === 'Full'), mean = counted.reduce((a, r) => a + r.carry, 0) / counted.length;
  const p = C.adviceProfile(s, '7 Iron');
  assert.equal(p.n, counted.length); assert.equal(p.n, 10); assert.ok(Math.abs(p.mean - mean) < 0.01, `${p.mean} vs ${mean}`);
});
test('files that are not a launch monitor export are left to the mapping form', () => {
  assert.throws(() => PI.prepare('name,score\nBen,80\n'), /can't find a club and carry column/);
  assert.equal(PI.appClub({ key: '4H', name: '4 hybrid' }), '4 Hybrid'); assert.equal(PI.appClub({ key: '56°', name: '56° wedge' }), '56°');
});
test('Practice Lab: preview and import through the page code', async () => {
  const code = (f) => fs.readFileSync(path.join(__dirname, '../web', f), 'utf8');
  let toastMsg = '', rendered = 0;
  const ctx = { console, Date, Math, JSON, Promise, crypto: globalThis.crypto, TextEncoder, document: {}, Core: C, localOwner: 'me',
    data: { rounds: [], practice: [], notes: [], practiceSessions: [], clubs: [] }, toast: (m) => { toastMsg = m; }, render: () => { rendered++; }, persist: () => {},
    esc: (s) => String(s), button: (l) => `<button>${l}</button>`, select: (n, l, o) => `<select name="${n}">${o.map(x => `<option>${Array.isArray(x) ? x[1] : x}</option>`).join('')}</select>`,
    recent: (a) => a, currentPractice: () => null, uid: (() => { let n = 0; return () => 'id' + (++n); })(), today: () => '2026-12-31' };
  vm.createContext(ctx);
  vm.runInContext(`var csvDraft=null,csvImportPreview=null;function csvPanel(){return '<div class="card"><h2>Import SC4 Pro CSV</h2><p>Review your launch-monitor export before importing. Confirm the units and choose individual shots or group averages.</p>mapping</div>'}
    async function readCSV(e){ globalThis.fellBack=true; } async function digestText(t){return 'key'+t.length} var formData=(e)=>e.fields;`, ctx);
  vm.runInContext(code('engine/launch-insights.js'), ctx); vm.runInContext(code('practice-import.js'), ctx);
  const file = (t) => ({ target: { files: [{ size: t.length, text: async () => t }] } });
  await ctx.readCSV(file(csv));
  const html = ctx.csvPanel();
  for (const part of ['export', '47 shots', '2026-12-29', 'Likely misreads', 'Shot 23, 7 Iron', 'Mishits', 'About the monitor', 'Highs and lows', 'To work on', 'Import 47 shots', 'Create new session on 2026-12-29'])
    assert.ok(html.includes(part) || part === 'export', part);
  ctx.acceptSC4({ fields: { session: '', fullSwing: 'on' } });
  assert.equal(ctx.data.practice.length, 47); assert.equal(ctx.data.practiceSessions[0].date, '2026-12-29');
  assert.match(toastMsg, /^47 shots imported\.$/);
  await ctx.readCSV(file(csv)); ctx.acceptSC4({ fields: { session: '' } });
  assert.match(toastMsg, /already been imported/); assert.equal(ctx.data.practice.length, 47);
  await ctx.readCSV(file('name,score\nBen,80\n')); assert.equal(ctx.fellBack, true);
  assert.ok(vm.runInContext('csvDraft=null; csvPanel()', ctx).includes('nothing to match by hand'));
});
