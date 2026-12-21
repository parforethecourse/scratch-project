// Shot-order model: shots go on the current hole unless the club order says a hole was finished unreported.
const test = require('node:test'), assert = require('node:assert/strict');
const SEQ = require('../../web/engine/sequence.js');
const { replay } = require('./replay.cjs');

test('clubs order from long to short, putter last; unknown clubs have no carry', () => {
  const order = ['Driver', '3 Wood', '5 Wood', '4 Hybrid', '4 Iron', '6 Iron', '9 Iron', 'Pitching Wedge', 'Sand Wedge', 'Lob Wedge', 'Putter'];
  for (let i = 1; i < order.length; i++) assert.ok(SEQ.carry(order[i - 1]) > SEQ.carry(order[i]), `${order[i - 1]} > ${order[i]}`);
  assert.equal(SEQ.carry('Banana'), null);
  assert.equal(SEQ.carry('14 Iron'), null);
});

test('only a clearly longer club, or a full club after putts, breaks the order', () => {
  const hole = (clubs, putts = null) => ({ shots: clubs.map(club => ({ club })), putts });
  assert.equal(SEQ.breaks(hole([]), 'Driver'), null, 'first shot');
  assert.equal(SEQ.breaks(hole(['Driver']), 'Driver'), null, 're-tee after a lost ball');
  assert.equal(SEQ.breaks(hole(['Driver', '6 Iron']), 'Wedge'), null, 'normal order');
  assert.equal(SEQ.breaks(hole(['8 Iron']), '7 Iron'), null, 'one club longer still fits a hole');
  assert.equal(SEQ.breaks(hole(['Driver', '6 Iron']), 'Driver').reason, 'longer_club');
  assert.equal(SEQ.breaks(hole(['5 Iron']), '2 Iron').reason, 'longer_club');
  assert.equal(SEQ.breaks(hole(['Driver'], 2), 'Driver').reason, 'after_putts');
  assert.equal(SEQ.breaks(hole([], 2), 'Putter'), null, 'putter after putts');
  assert.equal(SEQ.breaks(hole(['Driver', '6 Iron']), 'Banana'), null, 'unknown club never asks');
});

const PARS = { 1: 4, 2: 4, 3: 3, 4: 5, 5: 4, 6: 4, 7: 3, 8: 4, 9: 5 };
const scores = c => Object.fromEntries(Object.entries(c.holeData).filter(([, h]) => h.score != null).map(([h, d]) => [h, d.score]));

test('a non-answer to the shot-order question saves nothing on either hole and the talk is heard fresh', async () => {
  const { card, turns } = await replay({ pars: PARS, turns: ['Hit my driver 250', 'Hit 6 iron on the green', 'Hit my driver 300', 'Man it is hot out here'] });
  assert.equal(turns[2].kind, 'ask_sequence');
  assert.deepEqual(scores(card), {});
  assert.equal(card.cursor, 1);
  assert.deepEqual(card.holeData[1].shots.map(s => s.club), ['Driver', '6 Iron']);
  assert.deepEqual(card.holeData[2].shots, []);
});

test('"no" then no score leaves the open hole open and the held shot unsaved', async () => {
  const { card } = await replay({ pars: PARS, turns: ['Hit 6 iron', 'Driver 280', 'No', 'whatever'] });
  assert.deepEqual(scores(card), {});
  assert.equal(card.cursor, 1);
  assert.deepEqual(card.holeData[1].shots.map(s => s.club), ['6 Iron']);
  assert.deepEqual(card.holeData[2].shots, []);
});

test('a score in the report itself never asks about shot order', async () => {
  const { turns, card } = await replay({ pars: PARS, turns: ['Hit a wedge', 'Driver then made par'] });
  assert.ok(turns.every(t => t.kind === 'commit'));
  assert.equal(card.holeData[1].score, 4);
});

// Ben: the examples are illustrations, not fixed phrases. Each wording below must work.
const EIGHT = ['Driver', 'Hit 9 iron', 'Hit wedge', 'Hit sand wedge', 'Hit lob wedge', 'Hit sand wedge', 'Hit lob wedge'];

test('the pick-up check varies its words and understands "keep going" in any wording', async () => {
  const lines = new Set();
  for (const keep of ['Yes keep tracking', 'keep counting', 'still on it', 'yeah, carry on', "I'm still on this hole", 'yep, not done yet', 'continue']) {
    const { turns, card } = await replay({ pars: PARS, turns: [...EIGHT, 'Hit lob wedge', keep, 'Hit sand wedge'] });
    const q = turns[EIGHT.length];
    assert.equal(q.reason, 'too_many', keep); lines.add(q.say);
    // QA-006: the eighth shot is saved before the question, so "keep counting" only acknowledges.
    assert.equal(turns[EIGHT.length].kind, 'ask_sequence', keep);
    assert.equal(turns[EIGHT.length + 1].reason, 'keep_counting', keep);
    assert.equal(turns[EIGHT.length + 2].kind, 'commit', `${keep}: no second pick-up question on the same hole`);
    assert.equal(card.holeData[1].shots.length, 9, keep);
  }
  for (let v = 0; v < 8; v++) lines.add(require('../../web/engine/sequence.js').pickUpLine(8, 1, v));
  assert.ok(lines.size >= 3, 'the joke line varies');
});

test('"those were on the next hole" in any wording moves that many shots forward', async () => {
  for (const [said, n] of [['No sorry, the last two were on the next hole', 2], ['those last couple were on the next hole', 2],
    ['the last shot was on the next one', 1], ['two of those were on the next hole', 2], ['nope, last 3 were the next hole', 3],
    ['the previous one was on the next tee', 1], ['no, I already moved on', 0]]) {
    const { turns, card } = await replay({ pars: PARS, turns: [...EIGHT, 'Hit lob wedge', said, 'Made a 9'] });
    assert.equal(turns[EIGHT.length + 1].kind, 'ask_result', said);
    assert.equal(card.holeData[1].score, 9, said);
    // The eighth shot was saved on 1 before the question; the moved ones leave 1 in the same save as its score.
    assert.equal(card.holeData[1].shots.length, 8 - n, said);
    assert.equal(card.holeData[2].shots.length, n, said);
    assert.equal(card.cursor, 2, said);
  }
});
