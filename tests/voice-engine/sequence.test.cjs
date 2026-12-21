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
  assert.equal(SEQ.breaks(hole(['Driver']), 'Driver').reason, 'same_club', 'Ben: same club twice asks about a mulligan');
  assert.equal(SEQ.breaks(hole(['Putter']), 'Putter'), null, 'putter twice is normal');
  assert.equal(SEQ.breaks({ shots: [{ club: 'Driver', mulligan: true }] }, '9 Iron'), null, 'after a mulligan the order goes on');
  assert.equal(SEQ.breaks(hole(['Driver', '6 Iron']), 'Wedge'), null, 'normal order');
  assert.equal(SEQ.breaks(hole(['8 Iron']), '7 Iron'), null, 'one club longer still fits a hole');
  assert.equal(SEQ.breaks(hole(['Lob Wedge']), 'Gap Wedge'), null, 'wedges swap freely');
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

// Brief: the question is "Are you on hole 2? What did you finish with on hole 1?", so "no" means same hole.
test('"no" to "are you on the next hole" keeps the shot on the open hole', async () => {
  const { turns, card } = await replay({ pars: PARS, turns: ['Hit 6 iron', 'Driver 280', 'No', 'whatever'] });
  assert.match(turns[1].say, /Are you on hole 2\?.*hole 1\?/);
  assert.deepEqual(scores(card), {});
  assert.equal(card.cursor, 1);
  assert.deepEqual(card.holeData[1].shots.map(s => s.club), ['6 Iron', 'Driver']);
  assert.deepEqual(card.holeData[2].shots, []);
});

test('"yes" then no score leaves the open hole open and the held shot unsaved', async () => {
  const { card } = await replay({ pars: PARS, turns: ['Hit 6 iron', 'Driver 280', 'Yes', 'whatever'] });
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
const EIGHTH = 'Hit gap wedge';

test('the pick-up check varies its words and understands "keep going" in any wording', async () => {
  const lines = new Set();
  for (const keep of ['Yes keep tracking', 'keep counting', 'still on it', 'yeah, carry on', "I'm still on this hole", 'yep, not done yet', 'continue']) {
    const { turns, card } = await replay({ pars: PARS, turns: [...EIGHT, EIGHTH, keep, 'Hit sand wedge'] });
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
    const { turns, card } = await replay({ pars: PARS, turns: [...EIGHT, EIGHTH, said, 'Made a 9'] });
    assert.equal(turns[EIGHT.length + 1].kind, 'ask_result', said);
    assert.equal(card.holeData[1].score, 9, said);
    // The eighth shot was saved on 1 before the question; the moved ones leave 1 in the same save as its score.
    assert.equal(card.holeData[1].shots.length, 8 - n, said);
    assert.equal(card.holeData[2].shots.length, n, said);
    assert.equal(card.cursor, 2, said);
  }
});

test('mulligan answers work in the golfer\'s own words; gross counts mulligans, net leaves them out', async () => {
  const R = require('../../web/engine/reducer.js');
  for (const [said, mull] of [['yes', true], ['yeah that was a mulligan', true], ['breakfast ball', true], ["that one doesn't count", true],
    ['mully', true], ['no', false], ['no it counts', false], ['that was a re-tee, out of bounds', false], ['lost ball', false], ['yes it counts', false]]) {
    const { card, turns } = await replay({ pars: PARS, turns: ['Hit my driver', 'Driver again', said] });
    assert.equal(turns[1].reason, 'same_club', said);
    assert.deepEqual(card.holeData[1].shots.map(s => !!s.mulligan), [false, mull], said);
  }
  const putter = await replay({ pars: PARS, turns: ['Hit 9 iron', 'Two putts', 'Made a 4'] });
  assert.equal(putter.turns.filter(t => t.kind === 'ask_sequence').length, 0);
  const { card } = await replay({ pars: PARS, turns: ['Hit my driver', 'Driver again', 'mulligan', 'Made a 4', 'Took a mulligan with the driver', 'Made a 5'] });
  assert.deepEqual(R.totals(card), { holes: 2, net: 9, gross: 11, mulligans: 2 });
  // Brief: gross and net per hole as well as for the round.
  assert.deepEqual(R.holeTotals(card.holeData[1]), { net: 4, gross: 5, mulligans: 1 });
  assert.deepEqual(R.holeTotals(card.holeData[2]), { net: 5, gross: 6, mulligans: 1 });
  assert.equal(R.holeTotals(card.holeData[3]), null);
});
