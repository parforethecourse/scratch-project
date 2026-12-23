// A score told twice. "Two putts for the bogey", then "five for me" must not put a 5 on a hole nobody has played.
// The rule is about the card and the clock, not the words: same score, nothing hit on the new hole, no time to play it.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs');
const { createEngine } = require('../../web/engine/engine.js'), R = require('../../web/engine/reducer.js'), S = require('../../web/engine/store.js');
const run = (line, o) => play(line.split(' -> '), o);
const last = async (line, o) => { const out = await run(line, o); return { card: show(out.at(-1).card), asked: out.at(-1).asked, say: out.at(-1).result.say }; };

// Many ways of saying each score, first and second time. Holes 1 and 2 are par 4s, or a 5 and a 3.
const WAYS = { 4: ['par', 'I made par', 'made a four', 'four for me', 'two putts for par', 'I parred it', 'put me down for a four', 'driver, 9 iron, two putts, par'],
  5: ['bogey', 'I made a five', 'five for me', 'two putts for the bogey', 'took a bogey', 'bogeyed it', 'I shot five', 'scored a five'],
  3: ['birdie', 'I made a three', 'one putt for birdie', 'three for me'] };
for (const [score, ways] of Object.entries(WAYS)) test(`a ${score} told twice in any words stays on one hole`, async () => {
  for (const a of ways) for (const b of ways) {
    const r = await run(`${a} -> ${b}`), c = r[1].card;
    assert.equal(r[0].card.holeData[1].score, Number(score), a);
    assert.equal(c.holeData[2].score, undefined, `${a} -> ${b}: ${show(c)}`); assert.equal(c.cursor, 2);
    assert.ok(r[1].result.say, `${a} -> ${b}: silent`);
  }
});

const CASES = [
  ['the reported case', 'driver 231 -> 6 iron 170 -> sand wedge -> two putts for the bogey -> five for me -> hole one', '1 Driver 231, 6 Iron 170, Sand Wedge, P2, score 5 @2'],
  ['the answer may be the new hole', 'bogey -> bogey -> hole two', '1 score 5 + 2 score 5 @3'],
  ['or that it was the last one', 'par -> par -> the last one', '1 score 4 @2'],
  ['details told with the repeat are kept', 'par -> two putts for par -> hole one', '1 P2, score 4 @2'],
  ['late putts, then the score again', 'par -> two putts -> par -> hole one', '1 P2, score 4 @2'],
  ['the whole hole told after its putts', 'two putts for par -> driver, 9 iron, two putts, par -> hole one', '1 Driver, 9 Iron, P2, score 4 @2'],
  ['but a chip before more play stays its own stroke', 'I chipped -> sand wedge, chipped, one putt', '1 Sand Wedge, C2, P1 @1'],
  ['playing on drops the repeat', 'par -> par -> driver', '1 score 4 + 2 Driver @2'],
  ['a score is counted against the par of the hole it repeats', 'par -> par', '1 score 5 @2', { pars: { 1: 5, 2: 3 } }],
  // not repeats: no question
  ['a different score', 'par -> bogey', '1 score 4 + 2 score 5 @3'],
  ['the new hole was played', 'par -> driver -> par', '1 score 4 + 2 Driver, score 4 @3'],
  ['the new hole is named', 'par -> par on two', '1 score 4 + 2 score 4 @3'],
  ['"again" says it is another one', 'par -> par again', '1 score 4 + 2 score 4 @3'],
  ['so does "another"', 'par -> another par', '1 score 4 + 2 score 4 @3'],
  ['two whole holes with other clubs', 'driver 7 iron two putts par -> driver 8 iron two putts par', '1 Driver, 7 Iron, P2, score 4 + 2 Driver, 8 Iron, P2, score 4 @3']
];
for (const [name, line, want, o] of CASES) test(`repeated score: ${name}`, async () => { const r = await last(line, o); assert.equal(r.card, want, r.say); });
test('repeated score: the question names both holes', async () => { const r = await last('two putts for the bogey -> five for me'); assert.equal(r.say, 'Which hole was the 5 on? Hole 1 or hole 2?'); });

test('repeated score: with time to play a hole in between, the same score is saved with no question', async () => {
  const pars = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4])), store = S.memoryStore(); store.put(R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars }));
  let t = 1e6; const e = createEngine({ store, owner: 'o', roundId: 'R', now: () => t }), say = (id, text) => e.handle({ id, owner: 'o', roundId: 'R', channel: 'speech', text, startedAt: t, promptId: null });
  for (let h = 1; h <= 9; h++) { const r = await say('c' + h, 'par'); assert.equal(r.kind, 'commit', `hole ${h}`); t += 6 * 60000; }
  assert.equal(Object.values((await store.load('o', 'R')).holeData).filter(h => h.score === 4).length, 9);
});
