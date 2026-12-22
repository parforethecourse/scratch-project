// QA-006 hole lifecycle (Codex review of 9ebeddc). One rule in the reducer decides where unnamed input may go:
// only the open cursor hole. A hole closes when it gets a score or a result waiting for its par, and closing the
// cursor hole moves play to the next open hole in the same save. Every writer (speech, manual form, AI proposal,
// answers, Undo) goes through it.
const test = require('node:test'), assert = require('node:assert/strict');
const fc = require('fast-check');
const R = require('../../web/engine/reducer.js'), H = require('../../web/engine/history.js'), S = require('../../web/engine/store.js'), E = require('../../web/engine/engine.js');

const PARS = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, 4]));
const owner = 'test', roundId = 'r', auth = { kind: 'open_hole' };
let made = 0;
const act = (type, o = {}) => ({ id: `a${++made}`, type, status: 'counted', at: 1, src: { c: 't', q: '' }, ...o });

// Codex's executable negative contract, with the closed state expressed as this schema's `closed: true`.
for (const event of [
  { type: 'WriteActs', acts: [act('swing', { club: '7 Iron' }), act('swing', { club: 'Driver' })] }, { type: 'WriteActs', acts: [act('swing', { club: '7 Iron' }), act('putt')] },
  { type: 'CorrectResult', strokes: 5 }, { type: 'WriteActs', acts: [] }, { type: 'RecordResult', strokes: 5 }, { type: 'PendingResult', relative: 1 }
]) test('unnamed edit of a closed hole is rejected whole: ' + event.type, () => {
  const card = R.newCard({ owner, roundId, holes: 9, cursor: 2 });
  Object.assign(card.holeData[1], { closed: true, shots: [{ club: '7 Iron' }] });
  if (!['PendingResult', 'RecordResult'].includes(event.type)) card.holeData[1].score = 4;
  const before = structuredClone(card);
  const events = [{ type: 'WriteActs', hole: 2, acts: [act('swing', { club: 'Driver' })], auth }, { ...event, hole: 1, auth }];
  const result = R.apply(card, { owner, roundId, batchId: 'b', cursorBefore: 2, events, before: R.beforeImage(card, events) });
  assert.deepEqual(card, before);
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason, 'closed_hole');
});

test('an explicit edit of hole 1 with hole 2 open changes only hole 1 and leaves 2 open', () => {
  const card = R.newCard({ owner, roundId, holes: 9, cursor: 2, pars: PARS });
  card.holeData[1].score = 4;
  const events = R.toEvents([{ hole: 1, strokes: 5, replace: true, auth: { kind: 'spoken_hole', quote: 'hole 1' } }]);
  const res = R.apply(card, { owner, roundId, batchId: 'x', cursorBefore: 2, events, before: R.beforeImage(card, events) });
  assert.equal(res.status, 'applied');
  assert.equal(res.card.holeData[1].score, 5); assert.equal(res.card.cursor, 2); assert.equal(R.isClosed(res.card.holeData[2]), false);
});

test('a stale tab (open hole moved since capture), a wrong owner and a failing later event change nothing', () => {
  const card = R.newCard({ owner, roundId, holes: 9, cursor: 2, pars: PARS });
  card.holeData[1].score = 4;
  const ev = R.toEvents([{ hole: 2, acts: [act('swing', { club: 'Driver' })], current: true }]);
  assert.equal(R.apply(card, { owner, roundId, batchId: 's', cursorBefore: 1, events: ev, before: R.beforeImage(card, ev) }).status, 'conflict');
  assert.equal(R.apply(card, { owner: 'other', roundId, batchId: 'o', cursorBefore: 2, events: ev, before: R.beforeImage(card, ev) }).reason, 'owner');
  const bad = [...ev, { type: 'WriteActs', hole: 2, acts: [act('jump')], auth }];
  const res = R.apply(card, { owner, roundId, batchId: 'f', cursorBefore: 2, events: bad, before: R.beforeImage(card, bad) });
  assert.equal(res.status, 'rejected'); assert.deepEqual(card.holeData[2].shots, []);
});

test('property: unnamed input only ever lands on the open cursor hole; play never sits on a closed hole', () => {
  const step = fc.oneof(
    fc.record({ t: fc.constant('shot'), hole: fc.integer({ min: 1, max: 9 }) }),
    fc.record({ t: fc.constant('score'), hole: fc.integer({ min: 1, max: 9 }), strokes: fc.integer({ min: 2, max: 8 }), named: fc.boolean() }),
    fc.record({ t: fc.constant('undo') })
  );
  fc.assert(fc.property(fc.array(step, { maxLength: 40 }), (acts) => {
    let card = R.newCard({ owner, roundId, holes: 9, pars: PARS }); let i = 0; const done = [];
    for (const a of acts) {
      i++;
      if (a.t === 'undo') {
        if (!done.length) continue;
        const res = R.undo(card, { batchId: done.pop(), undoId: 'u' + i, owner, now: 1 });
        if (res.status === 'applied') card = res.card;
        continue;
      }
      const ch = a.t === 'shot' ? { hole: a.hole, acts: [...H.actsOf(card.holeData[a.hole]), act('swing', { club: '7 Iron' })], current: true }
        : { hole: a.hole, strokes: a.strokes, current: !a.named, replace: card.holeData[a.hole].score != null, ...(a.named ? { auth: { kind: 'spoken_hole', quote: `hole ${a.hole}` } } : {}) };
      const ev = R.toEvents([ch]);
      const res = R.apply(card, { owner, roundId, batchId: 'b' + i, cursorBefore: card.cursor, events: ev, before: R.beforeImage(card, ev) }, { now: 1 });
      const unnamed = ev.every(e => e.auth && e.auth.kind === 'open_hole');
      if (unnamed && (a.hole !== card.cursor || R.isClosed(card.holeData[a.hole]) || card.complete)) assert.notEqual(res.status, 'applied', JSON.stringify(a));
      if (res.status === 'applied') { card = res.card; done.push('b' + i); }
      assert.equal(R.invariant(card), null);
      if (!card.complete) assert.equal(R.isClosed(card.holeData[card.cursor]), false, 'cursor on a closed hole');
    }
  }), { seed: Number(process.env.FC_SEED || 20261221), numRuns: Number(process.env.FC_RUNS || 2000) });
});

// The stored-state reproductions from the review, each with the outcome it requires.
async function run(turns, { cursor = 1, init = () => {} } = {}) {
  const store = S.memoryStore(), card = R.newCard({ owner, roundId, holes: 9, cursor, pars: PARS });
  init(card); store.put(card);
  let t = 100000;
  const e = E.createEngine({ owner, roundId, store, now: () => t });
  const log = [];
  for (const turn of turns) {
    t += 1000;
    const r = await e.handle({ owner, roundId, id: String(t), channel: 'speech', startedAt: t, promptId: e.pending?.id, ...(typeof turn === 'string' ? { text: turn } : turn) });
    if (r.promptId) e.armPrompt(r.promptId);
    log.push(r);
  }
  return { card: await store.load(owner, roundId), log };
}
const D = 'I hit my driver', B = 'I made a bogey', I = 'I hit my nine iron';

test('QA-006: after the last hole, unnamed input is not written and the round is complete', async () => {
  // Holes 1-8 played: play order starts at the starting hole and wraps (shotgun starts), so they must be scored.
  const { card, log } = await run([B, D], { cursor: 9, init: c => { for (let h = 1; h <= 8; h++) c.holeData[h].score = 4; } });
  assert.equal(card.complete, true); assert.deepEqual(card.holeData[9].shots, []);
  assert.equal(log[1].reason, 'round_complete');
});

test('QA-006: closing a hole skips holes already scored', async () => {
  const { card } = await run([B, D], { init: c => { c.holeData[2].score = 4; } });
  assert.equal(card.cursor, 3); assert.deepEqual(card.holeData[1].shots, []); assert.deepEqual(card.holeData[3].shots, [{ club: 'Driver' }]);
});

test('QA-006: the manual form and an unknown par close the hole like a spoken score', async () => {
  const m = await run([{ channel: 'manual', hole: 1, fields: { score: 4 } }, D]);
  assert.equal(m.card.cursor, 2); assert.deepEqual(m.card.holeData[2].shots, [{ club: 'Driver' }]);
  const p = await run([B, D], { init: c => { c.holeData[1].par = null; } });
  assert.deepEqual(p.card.holeData[1].pending, { relative: 1 }); assert.equal(p.card.holeData[1].score, undefined);
  assert.equal(p.card.cursor, 2); assert.deepEqual(p.card.holeData[2].shots, [{ club: 'Driver' }]);
});

test('QA-006: shots in one sentence are checked in order', async () => {
  const { card, log } = await run(['I hit my nine iron and then my driver']);
  assert.equal(log[0].kind, 'ask_sequence'); assert.deepEqual(card.holeData[1].shots, [{ club: '9 Iron' }]);
});

test('QA-006: a score for another named hole during the question is never redirected', async () => {
  const { card } = await run([I, D, 'I made a bogey on hole seven']);
  assert.equal(card.holeData[7].score, 5); assert.equal(card.holeData[1].score, undefined); assert.equal(card.cursor, 1);
});

test('QA-006: close-and-advance with the held shot is one save, and one Undo restores both holes and the cursor', async () => {
  const { card, log } = await run([I, D, 'next hole', B]);
  assert.equal(card.holeData[1].score, 5); assert.deepEqual(card.holeData[2].shots, [{ club: 'Driver' }]); assert.equal(card.cursor, 2);
  assert.equal(log[3].receipt.batchId, `b:${100000 + 4000}`);
  const u = await run([I, D, 'next hole', B, { channel: 'undo' }]);
  assert.equal(u.card.holeData[1].score, undefined); assert.deepEqual(u.card.holeData[2].shots, []); assert.equal(u.card.cursor, 1);
  assert.deepEqual(u.card.holeData[1].shots, [{ club: '9 Iron' }]);
});

test('QA-006: a hole mentioned earlier is only a hint: a score for another hole is read back, not saved', async () => {
  const { card, log } = await run(['Hole seven', B]);
  assert.equal(log[1].kind, 'confirm'); assert.equal(card.holeData[7].score, undefined);
  const yes = await run(['Hole seven', B, 'yes']);
  assert.equal(yes.card.holeData[7].score, 5); assert.equal(yes.card.cursor, 1, 'a named edit never moves play');
});

test('QA-006: the par + 4 shot is saved before the check, and putts count toward it', async () => {
  const ALT = n => Array.from({ length: n }, (_, i) => ({ club: i % 2 ? 'Wedge' : '9 Iron' }));
  const shots = c => { c.holeData[1].shots = ALT(7); };
  const a = await run(['I hit my sand wedge'], { init: shots });
  assert.equal(a.log[0].reason, 'too_many'); assert.equal(a.card.holeData[1].shots.length, 8);
  const p = await run(['I two putted'], { init: c => { c.holeData[1].shots = ALT(6); } });
  assert.equal(p.log[0].reason, 'too_many'); assert.equal(p.card.holeData[1].putts, 2);
});

test('QA-006: Undo of a correction to an earlier hole does not move play back', async () => {
  const { card } = await run(['Change hole three to bogey', B, { channel: 'undo', batchId: 'b:101000' }, D], { cursor: 5, init: c => { for (let h = 1; h <= 4; h++) c.holeData[h].score = 4; } });
  assert.equal(card.holeData[3].score, 4); assert.equal(card.holeData[5].score, 5); assert.equal(card.cursor, 6);
  assert.deepEqual(card.holeData[6].shots, [{ club: 'Driver' }]); assert.deepEqual(card.holeData[5].shots, []);
});
