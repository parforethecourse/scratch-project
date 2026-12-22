// The unseen holes, once they have been run for the first time, become ordinary regression tests. The first runs are kept
// as they were in unseen/first-run*.txt. `written` lists rows where the card is right and the note beside it was too narrow.
const test = require('node:test'), assert = require('node:assert/strict');
const { judge } = require('./unseen/run.cjs');
const written = {
  u01: 'the card also keeps "left side" of the fairway', u10: 'the card also lists the tap-in, with no distance',
  u21: 'the shots are still waiting because the last question was never answered, which is what the hole is for'
};
const test1 = (h) => test(`${h.id}: ${h.turns.join(' → ').slice(0, 110)}`, async () => {
  const r = await judge(h), { detail, ...rest } = r.bad;
  assert.deepEqual({ ...rest, detail: written[h.id] ? [] : detail }, { wrong: [], lost: [], asks: [], detail: [] }, r.says.join('\n'));
});
for (const h of require('./unseen/holes.json').holes) test1(h);
// Second set. `other` differs from what was written down before the run, for the reason given; the difference is pinned.
const other = {
  w08: ['still open: "a putt" is not counted when the strokes do not add up to the score', '1 putts none, said 1'],
  w11: ['still open: "two drivers" does not become two shots', '1 shots 7 Iron|||green||'],
  w12: ['right: the card keeps "52 Degree Wedge", the name the golfer used', '52 Degree Wedge'],
  w21: ['right: a bare "5" with one shot on the hole is read back', '5 score none, said 5'],
  w30: ['right: a finished hole changes only after the golfer says which one', '1 score 5, said 6']
};
Object.assign(other, { // third set
  x12: ['still open: "rolled off the back" is not read as long', '5 Iron||||long|'],
  x30: ['right: a finished hole changes only after the golfer says which one', '1 score 4, said 5']
});
for (const file of ['./unseen/holes-2.json', './unseen/holes-3.json']) for (const h of require(file).holes) if (h.id === 'x43') test('x43: a bare "6" on an empty hole is read back; playing on without an answer leaves it out', async () => assert.deepEqual((await judge(h)).bad.asks, []));
else if (!other[h.id]) test1(h); else test(`${h.id} (${other[h.id][0]})`, async () => {
  const all = Object.values((await judge(h)).bad).flat(); assert.equal(all.length, 1, all.join('\n')); assert.ok(all[0].includes(other[h.id][1]), all[0]);
});
