const test = require('node:test');
const { goAhead } = require('./spoken.cjs');
const assert = require('node:assert/strict');
const { createEngine } = require('../../web/engine/engine.js');
const { memoryStore } = require('../../web/engine/store.js');
const { decodeProposal } = require('../../web/engine/proposal.js');
const { qa003Card, T0 } = require('./fixtures.cjs');

async function conversation(first, second, options = {}) {
  const card = qa003Card(), store = memoryStore();
  store.put(card);
  const { owner, roundId } = card;
  let t = T0;
  const engine = createEngine({ store, owner, roundId, now: () => t });
  const say = (id, text, extra) => engine.handle({ id, text, owner, roundId, channel: 'speech',
    startedAt: t, promptId: engine.pending?.id, ...extra });
  // Quiet mode: a first utterance with no result may be ignored silently instead of prompting.
  const prompt = await say('a', first);
  assert.ok(prompt.promptId || (prompt.kind === 'read' && (prompt.say == null || prompt.reason === 'not_moved')), first);
  t += 1000;
  if (options.edit) {
    card.version++;
    card.holeData[2].score = 6;
    store.put(card);
  }
  const result = await say('b', second, options.capture);
  const after = await store.load(owner, roundId);
  if (!options.save) assert.deepEqual(after, card, second);
  return { result, after };
}

test('a conflicting or qualified response cannot approve a score', async () => {
  for (const reply of ['yes but do not save', 'yes, birdie'])
    await conversation('I think I made bogey', reply);
  // "No" ends the read-back; a hole and score the golfer then names are their own report (QA-008 A3, B6, B16).
  const named = await conversation('I think I made bogey', 'no, hole 7 was par', { save: true });
  assert.equal(named.after.holeData[7].score, 4); assert.equal(named.after.holeData[5].score, undefined); assert.equal(named.after.cursor, 5);
  // Strokes told are kept at once; only the counted score waits for the answer.
  const { after } = await conversation('I hit driver then six iron, chipped and three putted', 'yes, hole six', { save: true });
  assert.equal(after.holeData[5].score, undefined); assert.equal(after.holeData[6].score, undefined); assert.equal(after.cursor, 5);
  assert.deepEqual(after.holeData[5].shots.map(s => s.club), ['Driver', '6 Iron']);
});

test('a spoken yes requires a later capture and unchanged card version', async () => {
  for (const startedAt of [undefined, NaN, T0, T0 + 2000])
    await conversation('I think I made bogey', 'yes', { capture: { startedAt } });
  const { result } = await conversation('I think I made bogey', 'yes', { edit: true });
  assert.equal(result.kind, 'conflict');
});

test('a lookup cannot supply a hole for a previous score', async () => {
  const { result } = await conversation('Earlier I made a bogey', 'what did I score on hole 3?');
  assert.equal(result.kind, 'read');
});

test('a new report owns both the result and its target', async () => {
  for (const [first, next, hole, score] of [
    ['Earlier I made a bogey', 'par on hole 7', 7, 4],
    ['Hole seven', 'I made birdie on hole eight', 8, 3]
  ]) {
    const { after } = await conversation(first, next, { save: true });
    for (let h = 1; h <= 9; h++)
      assert.equal(after.holeData[h].score, h === hole ? score : qa003Card().holeData[h].score);
  }
});

test('quoted evidence must have the proposed role and value', () => {
  const decode = (text, fields) => decodeProposal({ kind: 'report', speaker: 'self', ...fields }, text, { par: 4 }).ok;
  assert.equal(decode('I scored six', { result: { strokes: 6, quote: 'six' } }), true);
  assert.equal(decode('two putts', { result: { strokes: 2, quote: 'two' } }), false);
  assert.equal(decode('A square', { result: { strokes: 7, quote: 'A square' } }), false);
  assert.equal(decode('A square, two putts', {
    result: { relative: 1, quote: 'A square' }, putts: { value: 4, quote: 'two putts' }
  }), false);
});

test('an unresolved target stays unresolved when only a result follows', async () => {
  for (const first of ['The par 4 we just played', 'the hole we came from', 'Earlier I made bogey', 'hole 19']) {
    const { result } = await conversation(first, 'bogey');
    assert.equal(result.kind, 'ask_target');
  }
});

test('review cases through the store, including all holes and negative before-images', async () => {
  const rows = require('./phrases-extra.json').filter(r => ['003', '004', '005'].includes(r.review));
  assert.ok(rows.length >= 35);
  const failures = [];
  for (const row of rows) {
    const card = qa003Card(), store = memoryStore();
    store.put(card);
    const { owner, roundId } = card;
    const engine = createEngine({ store, owner, roundId, now: () => T0 });
    await engine.handle({ id: 'a', owner, roundId, channel: 'speech', text: row.expect === 'no_write' ? row.say : goAhead(row.say), startedAt: T0 });
    const after = await store.load(owner, roundId);
    if (row.expect === 'no_write') {
      // Strokes that disagree with the score told with them wait on the open hole. Nothing is counted and no score is set.
      const settled = (c) => Object.values(c.holeData).map(h => [h.score, h.shots, h.putts, h.chips, h.penalties, h.notes]);
      if (!require('node:util').isDeepStrictEqual(settled(after), settled(card))) failures.push(row.say);
    } else {
      for (let h = 1; h <= card.holes; h++) {
        const expected = h === row.hole ? row.strokes : card.holeData[h].score;
        if (after.holeData[h].score !== expected) failures.push(row.say + ' on ' + h);
      }
    }
  }
  assert.deepEqual(failures, []);
});
