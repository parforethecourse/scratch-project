// Design brief (Ben, 2026-12-21): an unnamed remark goes to the open hole silently; talk with no golf fact is
// ignored. Remarks are kept as notes: never strokes, never a question, never a receipt, never another hole.
const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/decide.js'), R = require('../../web/engine/reducer.js');
const { replay } = require('./replay.cjs');
const PARS = { 1: 4, 2: 4, 3: 3, 4: 5, 5: 4, 6: 4, 7: 3, 8: 4, 9: 5 };

// Different speakers, different words. Each is golf talk with no score in it.
const REMARKS = ['Right in the bunker', 'Pured it, a bit short', 'Sliced that one into the trees', 'Wind is howling into us',
  'Nice lie in the rough', 'Ugh, chunked it', 'Lipped out', 'Stuck it close to the pin', 'Ball is plugged', 'Topped it again'];
// Table talk: no golf word, no fact. Must be dropped, not filed and not asked about.
const CHATTER = ['Grab me a water', 'Did you see the game last night', 'My back is killing me', 'Hold on a sec', 'Beautiful day'];

test('golf remarks with no score are kept as notes on the open hole, silently', async () => {
  for (const r of REMARKS) {
    const { turns, card } = await replay({ pars: PARS, turns: ['Driver', r] });
    assert.equal(turns[1].kind, 'commit', r);
    // Where the last shot finished, or a missed putt, is a fact and gets a short receipt; other talk stays silent.
    if (turns[1].reason === 'remark') assert.equal(turns[1].say, null, `${r}: no receipt`);
    else if (turns[1].reason === 'kept_note') assert.equal(turns[1].say, 'Kept as a note.', r); // told beside other words (save-it.test.cjs)
    else assert.ok(['shot_result', 'recognised'].includes(turns[1].reason), r);
    assert.deepEqual(card.holeData[1].notes, [r], r);
    assert.equal(card.holeData[1].score, undefined, r); assert.equal(card.cursor, 1, r);
  }
});

test('chatter is dropped: no note, no question', async () => {
  for (const c of CHATTER) {
    const { turns, card, questions } = await replay({ pars: PARS, turns: [c] });
    assert.equal(turns[0].kind, 'read', c); assert.equal(questions.length, 0, c);
    assert.equal(card.holeData[1].notes, undefined, c);
  }
});

test('a remark about another golfer, another hole or an earlier time is never filed on the open hole', () => {
  const card = R.newCard({ owner: 't', roundId: 'R', holes: 9, pars: PARS });
  for (const t of ['He went in the bunker', 'On hole 3 I was in the bunker', 'Earlier I sliced it into the trees', 'Tomorrow I will hit the fairway'])
    assert.notEqual(P.decide(A.analyze(t), card).reason, 'remark', t);
});

test('a note is not a scoring write, survives the score, and Undo removes it', async () => {
  const card = R.newCard({ owner: 't', roundId: 'R', holes: 9, pars: PARS });
  const d = P.decide(A.analyze('In the water on the left'), card);
  assert.equal(d.reason, 'remark'); assert.equal(P.writesScore(d), false);
  const { card: after } = await replay({ pars: PARS, turns: ['Hit 7 iron', 'In the water on the left', 'Bogey'] });
  assert.equal(after.holeData[1].score, 5); assert.deepEqual(after.holeData[1].notes, ['In the water on the left']);
  assert.equal(after.cursor, 2);
  const fresh = R.newCard({ owner: 't', roundId: 'R', holes: 9, pars: PARS });
  const n = P.decide(A.analyze('Into the fairway bunker'), fresh), events = R.toEvents(n.changes);
  const res = R.apply(fresh, { batchId: 'b1', owner: 't', roundId: 'R', events, before: R.beforeImage(fresh, events), cursorBefore: 1 }, { now: 1 });
  assert.equal(res.status, 'applied'); assert.deepEqual(res.card.holeData[1].notes, ['Into the fairway bunker']);
  const u = R.undo(res.card, { batchId: 'b1', undoId: 'u1', owner: 't', now: 2 });
  assert.equal((u.card.holeData[1].notes || []).length, 0);
});

test('club with a remark keeps the club and the note in one save', async () => {
  const { card } = await replay({ pars: PARS, turns: ['Driver into the trees on the right'] });
  assert.deepEqual(card.holeData[1].shots.map(s => s.club), ['Driver']);
  assert.deepEqual(card.holeData[1].notes, ['Driver into the trees on the right']);
});
