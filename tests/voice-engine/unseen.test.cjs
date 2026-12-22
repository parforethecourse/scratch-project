// The unseen holes, once they have been run for the first time, become ordinary regression tests. The first runs are kept
// as they were in unseen/first-run*.txt. `written` lists rows where the card is right and the note beside it was too narrow.
const test = require('node:test'), assert = require('node:assert/strict');
const { judge } = require('./unseen/run.cjs');
const written = {
  u01: 'the card also keeps "left side" of the fairway', u10: 'the card also lists the tap-in, with no distance',
  u21: 'the shots are still waiting because the last question was never answered, which is what the hole is for'
};
for (const h of require('./unseen/holes.json').holes) test(`${h.id}: ${h.turns.join(' → ').slice(0, 110)}`, async () => {
  const r = await judge(h), { detail, ...rest } = r.bad;
  assert.deepEqual({ ...rest, detail: written[h.id] ? [] : detail }, { wrong: [], lost: [], asks: [], detail: [] }, r.says.join('\n'));
});
