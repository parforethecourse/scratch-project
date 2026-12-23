// QA-009 (Codex, 55e29fe): every row of the report's ledger, checked against the stored card after every turn, plus the
// cases it lists as still open. Each entry of cases.json is [words, card after them, 1 if a question was asked].
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs'), cases = require('./qa009/cases.json');
const R = require('../../web/engine/reducer.js'), H = require('../../web/engine/history.js');

for (const c of cases) test(`${c.id}: ${c.turns.map(t => t[0]).join(' → ').slice(0, 110)}`, async () => {
  const out = await play(c.turns.map(t => t[0]), { pars: c.pars, settle: true });
  assert.deepEqual(out.map(x => [show(x.card), x.asked ? 1 : 0]), c.turns.map(t => t.slice(1)));
});

test('the four ways of telling the same hole end on the same card', () => {
  const last = (id) => cases.find(c => c.id === id).turns.at(-1)[1];
  for (let k = 1; k <= 7; k++) for (const mode of ['R', 'P', 'M']) assert.equal(last(mode + k), last('T' + k), `${mode}${k} and T${k}`);
});

test('in every case: no score below the strokes, and Undo walks back to the empty card', async () => {
  for (const c of cases) {
    const out = await play(c.turns.map(t => t[0]), { pars: c.pars, settle: true });
    for (const x of out) for (const h of Object.values(x.card.holeData)) if (h.score != null) assert.ok(h.score >= H.count(H.actsOf(h)), c.id);
    let card = out.at(-1).card, n = 0;
    for (const id of [...card.log].reverse()) {
      if (!card.applied[id] || card.applied[id].undone || card.applied[id].undoOf) continue;
      const r = R.undo(card, { batchId: id, undoId: 'z' + (++n), owner: 'tester', now: 2e6 });
      assert.equal(r.status, 'applied', c.id); card = r.card;
    }
    assert.equal(show(card), 'empty @1', c.id);
  }
});
