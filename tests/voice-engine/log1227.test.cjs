'use strict';
// Ben's phone log of 2026-12-27 and what he asked for after it: clearing a hole, and words the phone wrote down wrong.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs');
const { clearing } = require('../../web/engine/hearing.js');
const run = async (...t) => { const out = await play(t, { tapped: true }); return [show(out.at(-1).card), out.at(-1).result.say, out]; };
const ends = async (want, ...t) => assert.equal((await run(...t))[0], want, t.join(' > '));

test('the open hole is cleared at once, by every wording and spelling, and undo puts it back', async () => {
  for (const t of ['clear strokes', 'Clear my strokes', 'clear that hole', 'clear this hole', 'clear the hole', 'clear hole 1', 'clear all my strokes on hole one', 'erase those shots', 'delete all my strokes',
    'reset this hole', 'clean that whole', 'clear strokes and clear that hole', 'can you clear my strokes please', 'remove my strokes from hole one', 'clear my strokes from hold won', 'clear everything on this hole'])
    await ends('empty @1', 'driver 240', '7 iron 150', t);
  const [, say] = await run('driver 240', '7 iron 150', 'clear my strokes');
  assert.equal(say, 'Cleared hole 1: Driver 240 and 7 Iron 150. Say undo to put them back.');
  await ends('1 Driver 240, 7 Iron 150 @1', 'driver 240', '7 iron 150', 'clear my strokes', 'undo');
  await ends('1 5 Iron 180 @1', 'driver 240', 'clear my strokes', '5 iron 180');
});
test("Ben's words on the third hole, as the phone wrote them", async () => {
  const third = ['par on hole 1', 'par on hole 2', '5 iron, 9 iron and chipped on'];
  await ends('1 score 4 + 2 score 4 @3', ...third, 'Clear my strokes from all three');
  const [card, say] = await run(...third, "I haven't had a shot yet on all three");
  assert.match(say, /^Clear 5 Iron, 9 Iron and chip from hole 3\?$/); assert.match(card, /3 5 Iron, 9 Iron, C1/);
  await ends('1 score 4 + 2 score 4 @3', ...third, 'those were not strokes at all', 'yes');
  await ends('1 score 4 + 2 score 4 + 3 score 4 @4', 'par on hole 1', 'par on hole 2', 'All right I made a bogey on all three');
});
test('"I haven\'t had a shot yet on hole 2" never answers "which hole was the par on?"', async () => {
  assert.equal((await run('par', 'par', "I haven't had a shot yet on hole 2"))[0], '1 score 4 @2');
});
test('a finished hole is cleared only after a yes, reopens, and can be undone', async () => {
  const one = ['driver 240', '7 iron 150', 'two putts', 'par'];
  const [card, say] = await run(...one, 'clear that hole');
  assert.equal(say, 'Clear Driver 240, 7 Iron 150 and 2 putts, and the score of 4 from hole 1?'); assert.match(card, /score 4 @2/);
  await ends('empty @1', ...one, 'clear that hole', 'yes');
  await ends('empty @1', ...one, 'driver 230', 'clear hole one', 'yes', 'driver 250', 'clear hole 1', 'clear hole 2');
  assert.equal((await run(...one, 'clear hole 1', 'no'))[1], 'Okay, nothing cleared.');
  await ends('1 Driver 240, 7 Iron 150, P2, score 4 @2', ...one, 'clear hole 1', 'yes', 'undo');
  await ends('1 score 4 @2', ...one, 'clear my strokes from hole 1', 'yes');
  await ends('1 Driver 240, 7 Iron 150, P2, score 4 @2', ...one, 'driver 230', 'clear my strokes');
});
test('clearing works while a question is open', async () => {
  await ends('empty @1', '5 iron 185', '5 iron', 'clear my strokes');
  await ends('empty @1', '5 iron', '9 iron', 'chipped on', '5 iron', 'clear that hole');
});
test('nothing is cleared by a sentence that only sounds like it, or without knowing the hole', async () => {
  for (const t of ["don't clear my strokes", 'cleared the water', 'I cleared the trees by a hole', 'did you clear my strokes', 'hit it clean', 'clean strokes', 'he should clear that hole', 'clear the bunker', 'nice clean shots', 'delete that hole'])
    assert.equal(clearing(t), null, t);
  await ends('1 Driver 240 @1', 'driver 240', 'clear hole 14');
  await ends('1 Driver 240 @1', 'driver 240', 'clear holes 1 and 2');
  assert.equal((await run('clear my strokes'))[1], 'There are no strokes on hole 1.');
});
test('a stale clear, spoken on the hole before, clears nothing', async () => {
  const E = require('../../web/engine/engine.js'), R = require('../../web/engine/reducer.js'), S = require('../../web/engine/store.js');
  const store = S.memoryStore(); store.put(R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars: { 1: 4, 2: 4 } }));
  let t = 1e6; const e = E.createEngine({ store, owner: 'o', roundId: 'R', now: () => t += 1000 }), say = (id, text, cur) => e.handle({ id, owner: 'o', roundId: 'R', channel: 'speech', tapped: true, text, startedAt: t, cursorAtCapture: cur });
  await say('a', 'par', 1); await say('b', 'driver 230', 2);
  assert.equal((await say('c', 'clear my strokes', 1)).reason, 'clear_which');
  assert.equal(show(await store.load('o', 'R')), '1 score 4 + 2 Driver 230 @2');
});
test('words the phone got wrong, by their place in the sentence', async () => {
  await ends('1 3 Wood 192 @1', 'I hit my three blood 192 yards');
  await ends('1 3 Wood @1', 'Three wood off the tea');
  await ends('1 Driver 240, 9 Iron 130, P1 [from=30 made=false] @1', 'driver 240', '9 iron 130', 'I miss my first put about 30 feet');
  await ends('1 C1 [lie=green] @1', 'I chipped on to the green I have 15 foot feet for a birdie');
  await ends('1 9 Iron 140 @1', 'I hit my five iron Never mind I hit my Nine iron 140 yard yards');
  for (const t of ['I have five good words', 'my butt hurts']) await ends('1 Driver 240 @1', 'driver 240', t);
});
test('a guess is always read back, never saved on its own', async () => {
  for (const [t, want] of [['99 135', '9 Iron 135 on hole 1?'], ['If I have three wood 192', '3 Wood 192 on hole 1?']]) {
    const [card, say] = await run(t); assert.equal(card, 'empty @1'); assert.equal(say, want);
  }
  await ends('1 3 Wood 192 @1', 'If I have three wood 192', 'Yes three would');
  await ends('empty @1', '99 135', 'no');
});
test("the phone's second choice is asked about when its first makes no sense, and only then", async () => {
  const E = require('../../web/engine/engine.js'), R = require('../../web/engine/reducer.js'), S = require('../../web/engine/store.js');
  const once = async (text, alternatives, more = {}) => { const store = S.memoryStore(); store.put(R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars: { 1: 4 } }));
    const r = await E.createEngine({ store, owner: 'o', roundId: 'R' }).handle({ id: 'a', owner: 'o', roundId: 'R', channel: 'speech', tapped: true, text, alternatives, startedAt: Date.now(), ...more }); return [r.kind, r.say, show(await store.load('o', 'R'))]; };
  assert.deepEqual(await once('evan I earned won fifty', ['seven iron 150']), ['confirm', '7 Iron 150 on hole 1?', 'empty @1']);
  assert.equal((await once('driver 240', ['driver 214']))[2], '1 Driver 240 @1');
  assert.equal((await once('my partner made birdie', ['I made birdie']))[0], 'read');
  assert.equal((await once('evan I earned won fifty', ['seven iron 150'], { tapped: false }))[0], 'read');
});
test('a yes may carry the putts, and a recap is not hit twice', async () => {
  await ends('1 Driver, 7 Iron, C1, P2, score 5 @2', 'driver', '7 iron', 'chipped', 'bogey I think', 'Yes two pots');
  await ends('1 5 Iron 185, 9 Iron 140, C1 @1', '5 iron 185', '9 iron 140', 'chipped', "I hit my five iron my nine iron and then I chipped on that's only three");
});
test('the whole log, with every question heard out: hole 2 is right and nothing lands on hole 3', async () => {
  const { turns } = require('./log1227/ben.json'), upTo = turns.findIndex(x => x.heard === 'Par');
  const out = await play(turns.slice(0, upTo).map(x => x.heard), { tapped: true });
  assert.equal(show(out.at(-1).card).replace(/^1 .*? \+ /, ''), '2 5 Iron 185, 9 Iron 140, C1 [lie=green], P1 [made=true], score 4 @3');
});
