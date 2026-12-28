'use strict';
// Overnight 2026-12-28: the after-round report (web/engine/report.js) and the putting numbers (putting.js stats) on the
// rules that keep a number from being guessed. The full 18 with a hand count is in demo-page.test.cjs.
const test = require('node:test'), assert = require('node:assert/strict');
const { play } = require('./qa009/harness.cjs');
const RD = require('../../web/engine/rounds.js'), R = require('../../web/engine/reducer.js'), REP = require('../../web/engine/report.js'), P = require('../../web/engine/putting.js');
const card = async (...t) => (await play(t, { tapped: true, start: () => RD.card(R, 'tester', 'R', 'junaluska', 'White') })).at(-1).card;
const says = (r) => r.missing.map(m => m.say);

test('a hole told as "par, two putts" counts for putts and greens without its shots', async () => {
  const r = REP.round(await card('par two putts'));
  assert.deepEqual([r.total.score, r.total.par, r.putts.total, r.gir.hit, r.gir.of], [4, 4, 2, 1, 1]);
  assert.deepEqual([r.fairways.hit, r.fairways.of], [0, 0]);
  assert.deepEqual(says(r), ['Hole 1: 2 of 4 strokes not logged', 'Hole 1: putt 1 of 2 has no distance', 'Hole 1: putt 2 of 2 has no distance', 'Hole 1: no tee shot logged, so the fairway is not counted']);
});
test('a score with no putts leaves the hole out of putts and greens, and says so', async () => {
  const r = REP.round(await card('driver 250 in the fairway', 'par'));
  assert.deepEqual([r.putts.total, r.putts.holes, r.gir.of, r.gir.holes, r.fairways.hit, r.fairways.of], [null, 0, 0, 1, 1, 1]);
  assert.ok(says(r).includes('Hole 1: number of putts not known, so putts and green in regulation leave it out'));
  assert.ok(says(r).includes('Hole 1: 3 of 4 strokes not logged'));
});
test('a par 3 has no fairway, and an unscored hole is listed', async () => {
  const r = REP.round(await card('par', '7 iron 160 on the green', 'two putts'));
  assert.deepEqual([r.fairways.holes, r.through, r.total.score, r.total.par], [1, 1, 4, 4]);
  assert.ok(says(r).includes('Hole 2: no score yet')); assert.ok(!says(r).some(s => /Hole 2: .*fairway/.test(s)));
});
test('front and back nine add only the holes scored, against their own par', async () => {
  const r = REP.round(await card('par', 'bogey', 'par'));
  assert.deepEqual(r.nines.map(n => [n.scored, n.score, n.par, n.toParText]), [[3, 12, 11, '+1'], [0, null, null, '']]);
});
test('three-putts are holes whose putts are known, and their numbers', async () => {
  const r = REP.round(await card('driver 250 in the fairway', 'sand wedge 45 on the green', 'three putts', 'bogey', '7 iron 160 on the green', 'two putts', 'par'));
  assert.deepEqual([r.putts.threePutts, r.putts.total, r.putts.holes], [[1], 5, 2]);
});
test('club averages use strokes with a distance; the rest are counted beside them', async () => {
  const r = REP.round(await card('driver 250', 'par', 'seven iron', 'par', 'driver 241', 'par'));
  assert.deepEqual(r.clubs, [{ club: 'Driver', shots: 2, avg: 246, min: 241, max: 250, noDistance: 0 }, { club: '7 Iron', shots: 0, avg: null, min: null, max: null, noDistance: 1 }]);
  assert.ok(says(r).includes('Hole 2: 7 Iron has no distance'));
});
test('the rates are counts first: "2 of 5 (40%)", or none yet', () => {
  assert.equal(REP.of(2, 5), '2 of 5 (40%)'); assert.equal(REP.of(0, 0), 'none yet'); assert.equal(P.count(1, 3), '1 of 3'); assert.equal(P.count(0, 0), 'none yet');
});

test('putting: on a hole with strokes missing, the last putt logged is not taken as made', async () => {
  // Driver, a putt from 20, and a bogey: two strokes are not logged, so the 20 footer may not have gone in.
  const s = P.stats([await card('driver 250', 'putt from 20 feet', 'bogey')]);
  assert.deepEqual([s.total, s.unknownResult, s.bands.find(b => b.label === '20+ ft').tries], [1, 1, 0]);
  assert.equal(s.threePutts.holes, 0);
});
test('putting: when the strokes add up to the score, the last putt went in', async () => {
  const s = P.stats([await card('driver 250', '7 iron 160 on the green', 'missed from 20 feet', 'putt from 2 feet', 'par')]);
  const b = Object.fromEntries(s.bands.map(x => [x.label, [x.made, x.tries]]));
  assert.deepEqual([b['3 ft and in'], b['20+ ft'], s.unknownResult, s.lag.close, s.lag.tries, s.threePutts.holes], [[1, 1], [0, 1], 0, 1, 1, 1]);
  assert.equal(REP.round(await card('driver 250', '7 iron 160 on the green', 'missed from 20 feet', 'putt from 2 feet', 'par')).putts.total, 2);
});
test('putting: three-putts by first-putt distance, with every count', async () => {
  const a = await card('driver 250 in the fairway', 'sand wedge 45 on the green', 'three putts 40 feet 6 feet and 2 feet', 'bogey');
  const b = await card('driver 250 in the fairway', 'sand wedge 45 on the green', 'two putts 35 feet and 3 feet', 'par');
  const s = P.stats([a, b]), t = Object.fromEntries(s.threePutts.bands.map(x => [x.label, [x.three, x.holes, x.pct]]));
  assert.deepEqual(t['20+ ft'], [1, 2, 50]); assert.deepEqual([s.threePutts.three, s.threePutts.holes, s.threePutts.noDistance], [1, 2, 0]);
  assert.deepEqual(P.stats([a]).threePutts.bands.find(x => x.label === '20+ ft'), { label: '20+ ft', holes: 1, three: 1, pct: 100 });
});
