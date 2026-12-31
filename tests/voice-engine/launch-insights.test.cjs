'use strict';
// Launch monitor upload and the practice summary (web/engine/launch-insights.js), on a made-up SC4 Pro export.
// Ben's real export is never committed: it is personal data and the repo is public.
const test = require('node:test'), assert = require('node:assert/strict');
const LI = require('../../web/engine/launch-insights.js'), { sample, HEADER } = require('./practice/sc4-sample.cjs');
const csv = sample(), r = LI.analyze(csv);
const byNo = (no) => r.misreads.concat(r.setAside).find(s => s.no === String(no));

test('the SC4 Pro file is read: the average row is skipped, "--" is not measured, R and L are signs', () => {
  assert.equal(r.count, 47); // 47 shots, the avg row left out
  const shots = LI.read(csv).shots;
  assert.ok(!shots.some(s => s.no === 'avg'));
  assert.equal(shots.filter(s => s.launch == null).length, 5);
  assert.ok(shots.every(s => s.direction > 0 && s.direction <= 11.1));
  const has = LI.read(csv).has; assert.ok(has.total && has.clubSpeed && has.direction);
  assert.deepEqual(r.clubs.map(c => c.name), ['Driver', '7 iron', 'Pitching wedge', 'Sand wedge']);
});
test('misreads are kept apart from mishits', () => {
  assert.deepEqual(r.misreads.map(s => s.no).sort(), ['23', '30', '7']);
  assert.match(byNo(7).why, /shorter than the carry/);
  assert.match(byNo(23).why, /club speed was probably read too low/);
  assert.match(byNo(30).why, /recorded twice/);
  // The thin 7 iron and the fat wedge came at normal swing speed: mishits, left out of yardages, not called misreads.
  assert.deepEqual(r.setAside.map(s => [s.no, s.kind]), [['18', 'short'], ['33', 'short']]);
});
test('typical yardages leave out mishits and misreads; a scattered club gets no yardage', () => {
  const c = Object.fromEntries(r.clubs.map(x => [x.key, x]));
  assert.ok(Math.abs(c.DR.carry - 225) < 8, c.DR.carry);
  assert.ok(Math.abs(c['7i'].carry - 140) < 5, c['7i'].carry);
  assert.ok(Math.abs(c.PW.carry - 112) < 5, c.PW.carry);
  assert.equal(c.SW.scattered, true); assert.equal(c.SW.carry, null);
  assert.ok(r.workOn.some(w => w.id === 'contact' && /sand wedge/.test(w.title)));
});
test('the launch direction limit and the aim are called out, and side numbers are not used for advice', () => {
  assert.ok(r.notes.some(n => /exactly 11.1° off line/.test(n)));
  assert.ok(r.notes.some(n => /aimed left/.test(n)));
  assert.equal(r.direction.trusted, false);
  assert.ok(!r.workOn.some(w => w.id === 'direction'));
});
test('highs and lows', () => {
  const { highs, lows } = LI.highsLows(r);
  assert.match(highs[0], /^Longest carry: \d+ yards with your driver/);
  assert.ok(lows.some(l => /sand wedge was too scattered/.test(l)));
  assert.ok(lows.some(l => /2 shots looked like mishits/.test(l)));
  assert.ok(lows.some(l => /3 readings looked wrong/.test(l)));
});
test('files that are not an SC4 Pro export get a plain reason', () => {
  assert.throws(() => LI.analyze(''), /empty/);
  assert.throws(() => LI.analyze('PK\u0003\u0004junk'), /not a CSV/);
  assert.throws(() => LI.analyze('name,score\nBen,80\n'), /club and carry column/);
  assert.throws(() => LI.analyze(HEADER + '\navg, , , ,1,1,1,1,1,1,1,1,1,1,1,1,1,1\n'), /no shots/);
  assert.throws(() => LI.analyze(csv, { date: '2027-01-01' }), /no shots from 2027-01-01/);
  assert.deepEqual(LI.fileDays(csv), ['2026-12-29']);
});

// ---------- the session summary, with chip, putt and bunker sets ----------
const set = (o) => ({ id: 'x' + Math.random(), date: '2026-12-29', unit: 'ft', success: null, distance: null, radius: null, ...o });
const SETS = [
  set({ kind: 'Putting', attempts: 20, success: 18, distance: 5 }),
  set({ kind: 'Putting', attempts: 20, success: 16, distance: 35, radius: 3, holed: 0 }),
  set({ kind: 'Putting', attempts: 10, success: 2, distance: 10 }),
  set({ kind: 'Chipping', attempts: 15, success: 4, distance: 12, unit: 'yd', radius: 6, club: 'GW', holed: 1 }),
  set({ kind: 'Bunker', attempts: 12, success: 2, radius: 10, out: 7 }),
  set({ kind: 'Putting', attempts: 6, success: 6, distance: 3, date: '2026-12-28' })
];
test('lag putts are judged as lag putting, not as makes', () => {
  const g = LI.groupSets([SETS[1]])[0];
  assert.equal(g.lag, true); assert.equal(g.label, 'Lag putts from 35 ft');
  assert.match(g.result, /^16 of 20 inside 3 ft \(80%\), 0 of 20 holed$/);
  assert.equal(g.verdict, 'good'); assert.equal(g.mark, null);
});
test('bunker success is inside the radius, and getting out is its own count', () => {
  const g = LI.groupSets([SETS[4]])[0];
  assert.match(g.result, /2 of 12 inside 10 ft \(17%\), 7 of 12 out of the sand/);
  assert.equal(g.verdict, 'work'); // 58% out of the sand
});
test('made putts are compared with published tour rates; chips with holed and inside counts', () => {
  const [five, , ten] = LI.groupSets(SETS.slice(0, 3));
  assert.equal(five.verdict, 'good'); assert.match(five.mark, /about 81%/);
  assert.equal(ten.verdict, 'work');
  const chip = LI.groupSets([SETS[3]])[0];
  assert.equal(chip.label, 'Chips from 12 yd, gap wedge'); assert.match(chip.result, /4 of 15 inside 6 ft \(27%\), 1 of 15 holed/);
  assert.equal(LI.groupSets([SETS[5]])[0].note, 'Only 6 with a result, so not judged yet. Ten or more makes a fair read.');
});
test('one summary per session: that day only, good, bad, what to improve, and a spoken version', () => {
  const s = LI.session({ csv, sets: SETS, date: '2026-12-29' });
  assert.deepEqual(s.days, ['2026-12-29']);
  assert.equal(s.sets.reduce((a, g) => a + g.attempts, 0), 77); // the 28th's set is not in it
  assert.ok(s.good.some(x => x.title === 'Good putting') && s.good.some(x => x.title === 'Good lag putting'));
  for (const t of ['Clean contact with your sand wedge', 'Making more putts', 'Chipping it closer', 'Getting out of the bunker']) assert.ok(s.bad.some(x => x.title === t), t);
  assert.equal(s.bad.length, s.improve.length); assert.ok(s.improve.every(x => x.tryThis));
  assert.match(s.spoken, /^Practice summary\. 47 launch monitor shots and 77 chips, putts and bunker shots\. Went well: .+ Work on: .+/);
  const sets = LI.session({ sets: SETS, date: '2026-12-28' });
  assert.equal(sets.launch, null); assert.equal(sets.sets.length, 1);
  assert.throws(() => LI.session({ sets: [], date: '2026-12-01' }), /nothing recorded/);
});
test('a set that breaks the record is left out of the summary, not counted wrong', () => {
  const bad = [set({ kind: 'Putting', attempts: 10, success: 12 }), set({ kind: 'Chipping', attempts: 0 }), set({ kind: 'Range', attempts: 5 }), set({ kind: 'Bunker', attempts: 5, out: 6 })];
  assert.throws(() => LI.session({ sets: bad, date: '2026-12-29' }), /nothing recorded/);
});
