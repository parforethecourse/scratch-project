// QA-007 (Codex, qa/007-design-brief @78f6d16): the 24 reproduction sequences as stored-state tests.
// Each asserts the REQUIRED behaviour from docs/QA-007.md, checked on the stored card after the whole sequence.
// Rows still failing on the current engine are marked todo: they are the acceptance gate for the four-layer
// rebuild (docs/Architecture-QA-007.md) and must all pass, without todo, before live scoring.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../../web/engine/reducer.js'), S = require('../../web/engine/store.js'), E = require('../../web/engine/engine.js');

async function run(turns, { cursor = 1, init = () => {} } = {}) {
  const owner = 'tester', roundId = 'R', store = S.memoryStore();
  const card = R.newCard({ owner, roundId, holes: 9, cursor, pars: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, 4])) });
  init(card); store.put(card);
  let t = 100000;
  const e = E.createEngine({ owner, roundId, store, now: () => t, requireArmedPrompt: true });
  const log = [];
  for (const turn of turns) {
    t += 4000;
    const r = await e.handle({ owner, roundId, id: String(t), channel: 'speech', startedAt: t, promptId: e.pending?.id, ...(typeof turn === 'string' ? { text: turn } : turn) });
    if (r.promptId) e.armPrompt(r.promptId);
    log.push(r);
  }
  return { card: await store.load(owner, roundId), log };
}
const d = 'I hit my driver', i = 'I hit my nine iron', b = 'I made a bogey', u = { channel: 'undo' };
const seed = n => c => { for (let h = 1; h <= n; h++) c.holeData[h].score = 4; };
const clubs = (c, h) => c.holeData[h].shots.map(s => s.club + (s.mulligan ? '*' : ''));
const allClubs = (c, club) => Object.values(c.holeData).flatMap(h => h.shots).filter(s => s.club === club).length;
const asked = log => log.filter(r => r.kind === 'confirm' || /^ask/.test(r.kind)).length;
const noScoreWrite = c => Object.values(c.holeData).every(h => h.score == null && !h.shots.length && h.putts == null && h.chips == null);

const CASES = [
  // 01 Context rule: "no" cancels the prompt's authority; a new shot goes to the open hole.
  ['01a reject a correction, then driver goes to hole 2', [b, 'I made par on hole one', 'no', d], {}, c => {
    assert.equal(c.holeData[1].score, 5); assert.deepEqual(clubs(c, 1), []); assert.deepEqual(clubs(c, 2), ['Driver']); }],
  ['01b same after the round is complete: driver goes nowhere', [b, 'I made par on hole nine', 'no', d], { cursor: 9, init: seed(8) }, c => {
    assert.equal(c.holeData[9].score, 5); assert.equal(allClubs(c, 'Driver'), 0); assert.equal(c.complete, true); }],
  // 02 Context rule: a named result during a shot-order question goes to the named hole; never infer the previous score.
  ['02a bogey on hole two during the next-hole question', [i, d, 'I made a bogey on hole two'], {}, c => {
    assert.equal(c.holeData[2].score, 5); assert.equal(c.holeData[1].score, undefined); assert.equal(allClubs(c, 'Driver'), 1); }],
  ['02b bogey on hole three with 2 already scored', [i, d, 'I made a bogey on hole three'], { init: c => { c.holeData[2].score = 4; } }, c => {
    assert.equal(c.holeData[3].score, 5); assert.equal(c.holeData[1].score, undefined); assert.equal(allClubs(c, 'Driver'), 1); }],
  ['02c driver, two putts, driver, birdie on 2', [d, 'Two putts', d, 'I made a birdie on hole two'], {}, c => {
    assert.equal(c.holeData[2].score, 3); assert.equal(c.holeData[1].score, undefined); }],
  // 03 Context rule: a capture from before the hole closed never becomes a pending shot on the new hole.
  ['03 delayed driver captured on hole 1 after it closed', [b, i, { text: d, cursorAtCapture: 1 }, 'no'], {}, c => {
    assert.deepEqual(clubs(c, 1), []); assert.deepEqual(clubs(c, 2), ['9 Iron']); }],
  // 04 Context rule: targeted Undo recomputes the playable hole and completion.
  ['04 undo a pre-score of 9 after 8 completes the card', ['I made a bogey on hole nine', b, { channel: 'undo', batchId: 'b:104000' }, d], { cursor: 8, init: seed(7) }, c => {
    assert.equal(c.holeData[9].score, undefined); assert.equal(c.complete, false); assert.deepEqual(clubs(c, 9), ['Driver']); }],
  // 05 Vocabulary: third-party and collective subjects.
  ...['The group ahead made par', 'The man ahead made par', 'My team got a bogey'].map(s => [`05 ${s}`, [s], {}, c => assert.ok(noScoreWrite(c))]),
  // 06 Context rule: historical, ability and hypothetical content.
  ...['I made par that round', 'I made par the first time I played here', 'I can make par'].map(s => [`06 ${s}`, [s], {}, c => assert.ok(noScoreWrite(c))]),
  // 07 Context rule: owning equipment is not a swing.
  ...['I bought a new driver', 'I lost my driver'].map(s => [`07 ${s}`, [s], {}, c => assert.ok(noScoreWrite(c))]),
  ['07 bought a driver after hitting one: no question, one shot', [d, 'I bought a new driver'], {}, (c, log) => {
    assert.deepEqual(clubs(c, 1), ['Driver']); assert.equal(asked(log), 0); }],
  // 08 Speech slip: a sound match alone gives no authority when the everyday meaning fits.
  ...['I got a pear', 'I got a pair', 'I got a buggy for the day', 'I got a bird', 'I have 3 would you like one'].map(s => [`08 ${s}`, [s], {}, c => assert.ok(noScoreWrite(c))]),
  // 09 Context rule: confirmations need an explicit yes.
  ['09 "right" does not confirm a hedged par', ['I think I made par', 'right'], {}, c => assert.equal(c.holeData[1].score, undefined)],
  // 10 Context rule: polarity and replay bound to one shot.
  ['10a "not a mulligan" keeps the shot counted', [d, d, 'not a mulligan', b], {}, c => {
    assert.deepEqual(clubs(c, 1), ['Driver', 'Driver']); assert.deepEqual(R.totals(c), { holes: 1, net: 5, gross: 5, mulligans: 0 }); }],
  ['10b "no breakfast ball, it counts"', [d, d, 'no breakfast ball, it counts', b], {}, c => assert.equal(R.totals(c).mulligans, 0)],
  ['10c "right" does not mark a mulligan', [d, d, 'right', b], {}, c => assert.equal(R.totals(c).mulligans, 0)],
  ['10d one mulligan in a sentence with three clubs', ['I hit driver then took a mulligan with driver then hit my seven iron', b], {}, c => {
    assert.deepEqual(clubs(c, 1), ['Driver', 'Driver*', '7 Iron']); assert.deepEqual(R.totals(c), { holes: 1, net: 5, gross: 6, mulligans: 1 }); }],
  // 11 Context rule: each stroke counted once.
  ['11a two chips are two chips', ['I chipped', 'I chipped'], {}, c => assert.equal(c.holeData[1].chips, 2)],
  ['11b two putter swings are two putts, no question', ['I hit my putter', 'I hit my putter'], {}, (c, log) => {
    assert.equal(c.holeData[1].putts, 2); assert.equal(asked(log), 0); }],
  ['11c a clubless chip counts toward the par+4 check', ['I chipped'], { init: c => { c.holeData[1].shots = Array.from({ length: 7 }, () => ({ club: '9 Iron' })); } }, (c, log) => {
    assert.equal(log[0].reason, 'too_many'); }],
  // Positive controls from QA-007 (pass today; must keep passing).
  ['control breakfast ball', [d, d, 'breakfast ball', b], {}, c => assert.deepEqual(R.totals(c), { holes: 1, net: 5, gross: 6, mulligans: 1 })],
  ['control re-tee counts', [d, d, 'I had to re-tee', b], {}, c => assert.deepEqual(R.totals(c), { holes: 1, net: 5, gross: 5, mulligans: 0 })],
  ['control undo score and replay, rescore', [d, d, 'breakfast ball', b, u, u, b], {}, c => assert.deepEqual(R.totals(c), { holes: 1, net: 5, gross: 5, mulligans: 0 })]
];

for (const [name, turns, opts, check] of CASES) {
  test(name, async (t) => {
    const { card, log } = await run(turns, opts);
    try { check(card, log); }
    catch (e) { if (KNOWN_FAILING.has(name.split(' ')[0])) t.todo(`QA-007 open: ${e.message.split('\n')[0]}`); else throw e; }
  });
}
// Finding groups that fail today. Remove each as the rebuild fixes it; an unexpected failure elsewhere still fails.
const KNOWN_FAILING = new Set(['01a', '01b', '02a', '02b', '02c', '03', '04', '05', '06', '07', '08', '09', '10a', '10b', '10c', '10d', '11a', '11b', '11c']);
