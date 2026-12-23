// Handoff 003 acceptance cases (docs/QA-003-Cases.json) run end to end through the voice engine:
// capture -> analyze -> decide -> confirmation -> reducer -> store -> receipt.
const test = require('node:test'), assert = require('node:assert/strict');
const { goAhead } = require('./spoken.cjs');
const { createEngine } = require('../../web/engine/engine.js');
const S = require('../../web/engine/store.js'), R = require('../../web/engine/reducer.js');
const { qa003Card, T0 } = require('./fixtures.cjs');
const CASES = require('../../docs/QA-003-Cases.json').cases;

function rig({ card = qa003Card(), proposer = null, aiEnabled = !!proposer } = {}) {
  const store = S.memoryStore();
  store.put(card);
  let t = T0, n = 0, calls = 0;
  const wrapped = proposer ? async (x) => { calls++; return proposer(x); } : null;
  const engine = createEngine({ store, owner: card.owner, roundId: card.roundId, now: () => t, newId: () => `p${++n}`, proposer: wrapped, aiEnabled });
  let seq = 0;
  const say = (text, extra = {}) => engine.handle({ id: `c${++seq}`, owner: card.owner, roundId: card.roundId, channel: 'speech', text, startedAt: t, promptId: engine.pending?.id ?? null, ...extra });
  return { store, engine, say, tick: (ms) => { t += ms; }, card: () => store.load(card.owner, card.roundId), calls: () => calls };
}
const scores = (c) => Object.fromEntries(Object.entries(c.holeData).filter(([, h]) => h.score != null).map(([k, h]) => [k, h.score]));
const BASE = { 1: 4, 2: 4, 3: 4, 4: 4 };
const caseOf = id => CASES.find(c => c.id === id);
const providerSays = (reply) => async () => reply;
const bogeyOn5 = providerSays({ kind: 'report', speaker: 'self', result: { relative: 1, quote: 'Bogey' } });

test('H003-01 clear current result saves and advances once', async () => {
  const r = rig(), o = await r.say(caseOf('H003-01').turn);
  assert.equal(o.kind, 'commit');
  const c = await r.card();
  assert.deepEqual(scores(c), { ...BASE, 5: 5 }); assert.equal(c.cursor, 6);
  assert.match(o.say, /Bogey, 5 on hole 5\. Saved\. Now on hole 6\./);
});

test('H003-02 and H003-10 questions and other golfers never write', async () => {
  for (const id of ['H003-02', 'H003-10']) {
    const r = rig(), before = await r.card(), o = await r.say(caseOf(id).turn);
    assert.equal(o.kind, 'read', id); assert.deepEqual(await r.card(), before, id);
  }
});

test('H003-03 numbered correction writes the named hole; the provider is never asked', async () => {
  const r = rig({ proposer: bogeyOn5 }), o = await r.say(caseOf('H003-03').turn);
  assert.equal(o.kind, 'commit');
  const c = await r.card();
  assert.deepEqual(scores(c), { ...BASE, 3: 5 }); assert.equal(c.cursor, 5); assert.equal(r.calls(), 0);
});

test('H003-04, 05, 16, 26 unclear targets ask which hole, with no write and no provider call', async () => {
  for (const id of ['H003-04', 'H003-05', 'H003-16', 'H003-26']) {
    const r = rig({ proposer: bogeyOn5 }), before = await r.card(), o = await r.say(caseOf(id).turn);
    assert.equal(o.kind, 'ask_target', id); assert.deepEqual(await r.card(), before, id); assert.equal(r.calls(), 0, id);
  }
});

test('H003-06 club number is equipment: shot saved on 5, no score, no advance', async () => {
  const r = rig(), o = await r.say(goAhead(caseOf('H003-06').turn));
  assert.equal(o.kind, 'commit');
  const c = await r.card();
  assert.deepEqual(c.holeData[5].shots, [{ club: '7 Iron', total: 150, unit: 'yd' }]);
  assert.equal(c.holeData[5].score, undefined); assert.equal(c.cursor, 5);
});

test('H003-07 streak is a count, not hole 2', async () => {
  const r = rig({ proposer: providerSays({ kind: 'report', speaker: 'self', result: { relative: 1, quote: 'Bogey' } }) });
  await r.say(goAhead(caseOf('H003-07').turn));
  const c = await r.card();
  assert.deepEqual(scores(c), { ...BASE, 5: 5 }); assert.equal(c.cursor, 6); assert.equal(r.calls(), 0);
});

test('H003-08 unfamiliar phrasing: a proposal that cannot quote the golfer is ignored; quiet mode stays silent', async () => {
  const r = rig({ proposer: bogeyOn5 }), before = await r.card(), o = await r.say(caseOf('H003-08').turn);
  assert.equal(o.kind, 'read'); assert.equal(o.say, null); assert.equal(o.decision.proposalRejected, 'quote_not_found');
  assert.deepEqual(await r.card(), before); assert.equal(r.calls(), 1);
});

test('H003-08 (revised policy) a proposal that quotes the golfer is read back, then saved only on yes', async () => {
  const r = rig({ proposer: providerSays({ kind: 'report', speaker: 'self', result: { relative: 1, quote: 'A square' } }) });
  const o = await r.say(caseOf('H003-08').turn);
  assert.equal(o.kind, 'confirm'); assert.equal(o.say, 'Bogey, 5 on hole 5?');
  assert.deepEqual(scores(await r.card()), BASE);
  r.tick(2000);
  const y = await r.say('Yes');
  assert.equal(y.kind, 'commit'); assert.equal(y.reason, 'confirmed'); assert.equal(y.say, 'Bogey, 5 on hole 5. Saved. Now on hole 6.');
  assert.deepEqual(scores(await r.card()), { ...BASE, 5: 5 });
});

test('H003-09 personal ace saves 1 with 0 putts', async () => {
  const r = rig(); await r.say(caseOf('H003-09').turn);
  const c = await r.card();
  assert.equal(c.holeData[5].score, 1); assert.equal(c.holeData[5].putts, 0); assert.equal(c.cursor, 6);
});

test('H003-11..13 narrated hole: recount excludes the retracted driver; early yes rejected; yes with number saves', async () => {
  const r = rig();
  const o = await r.say(caseOf('H003-11').turn);
  assert.equal(o.kind, 'confirm'); assert.equal(o.decision.changes[0].strokes, 6); assert.equal(o.decision.requireNumber, true);
  assert.deepEqual(o.decision.changes[0].shots.map(s => s.club), ['3 Wood', '6 Iron']);
  // H003-12: captured before the prompt existed.
  const early = await r.engine.handle({ id: 'early', owner: 'synthetic-A', roundId: 'R', channel: 'speech', text: 'Yes, six', startedAt: T0 - 1, promptId: null });
  assert.equal(early.kind, 'reject'); assert.deepEqual(scores(await r.card()), BASE);
  // The narration carries remarks, so the read-back must finish playing before a yes counts (QA-005).
  r.engine.armPrompt(o.promptId ?? r.engine.pending.id);
  // A bare yes is not enough for an inferred total.
  r.tick(1500);
  const bare = await r.say('Yes');
  assert.equal(bare.kind, 'confirm'); assert.deepEqual(scores(await r.card()), BASE);
  r.engine.armPrompt(bare.promptId ?? r.engine.pending.id);
  // H003-13
  r.tick(1500);
  const yes = await r.say('Yes, six');
  assert.equal(yes.receipt.local, 'saved');
  const c = await r.card();
  assert.deepEqual(scores(c), { ...BASE, 5: 6 }); assert.equal(c.cursor, 6);
  assert.deepEqual(c.holeData[5].shots.map(s => s.club), ['3 Wood', '6 Iron']);
  assert.equal(c.holeData[5].chips, 1); assert.equal(c.holeData[5].putts, 3);
});

test('H003-14 stale version: another tab changed hole 3 after capture -> conflict, nothing overwritten', async () => {
  const r = rig();
  const load = r.store.load;
  r.store.load = async (...a) => { const c = await load(...a); r.store.load = load; const other = await load(...a); other.holeData[3].score = 6; r.store.put(other); return c; };
  const o = await r.say(caseOf('H003-14').turn);
  assert.equal(o.kind, 'conflict');
  assert.equal((await r.card()).holeData[3].score, 6);
});

test('H003-15 no known par keeps the relative result pending, no score; the hole closes and play moves on (QA-006)', async () => {
  const card = qa003Card(); card.holeData[5].par = null;
  const r = rig({ card }), o = await r.say(caseOf('H003-15').turn);
  assert.equal(o.kind, 'pending_par');
  const c = await r.card();
  assert.deepEqual(c.holeData[5].pending, { relative: 1 }); assert.equal(c.holeData[5].score, undefined); assert.equal(c.cursor, 6);
});

test('H003-17 manual edit while offline: device saved, account pending', async () => {
  const r = rig();
  const o = await r.engine.handle({ id: 'm1', owner: 'synthetic-A', roundId: 'R', channel: 'manual', hole: 5, fields: { score: 5 }, startedAt: T0, before: { par: 4, shots: [] } });
  assert.equal(o.receipt.local, 'saved'); assert.equal(o.receipt.account, 'pending');
  assert.equal((await r.card()).holeData[5].score, 5);
});

test('H003-18 storage full: no change, no success message, nothing queued for sync', async () => {
  const r = rig(); r.store.failNext(1);
  const before = await r.card();
  const o = await r.engine.handle({ id: 'm2', owner: 'synthetic-A', roundId: 'R', channel: 'manual', hole: 5, fields: { score: 5 }, startedAt: T0 });
  assert.equal(o.kind, 'local_failed'); assert.doesNotMatch(o.say, /saved\./i);
  assert.deepEqual(await r.card(), before);
});

test('H003-19 repeated callback: identical batch is a replay with no second effect', async () => {
  const r = rig();
  const cap = { id: 'same', owner: 'synthetic-A', roundId: 'R', channel: 'speech', text: 'I made a bogey', startedAt: T0 };
  await r.engine.handle(cap);
  const after = await r.card();
  // The same capture delivered again is re-read against the new card: hole 6 is now current,
  // so it is a different batch. The batch ID is bound to the capture, so the reducer refuses it.
  const again = await r.engine.handle(cap);
  assert.ok(['replay', 'reject'].includes(again.kind), again.kind);
  const c = await r.card();
  assert.equal(c.cursor, after.cursor); assert.deepEqual(scores(c), scores(after));
  // An exact replay of the stored batch is a no-op replay.
  const batch = { batchId: 'b:same', owner: 'synthetic-A', roundId: 'R', events: R.toEvents([{ hole: 5, strokes: 5, current: true }]), before: { 5: { par: 4, shots: [] } } };
  assert.equal(R.apply(c, batch, { now: T0 }).status, 'replay');
});

test('H003-20 a reused ID with changed content is rejected', () => {
  let c = qa003Card();
  const b = (strokes) => ({ batchId: 'x', owner: c.owner, roundId: 'R', events: [{ type: 'RecordResult', hole: 6, strokes, auth: { kind: 'spoken_hole', quote: 'hole 6' } }], before: { 6: { par: 4, shots: [] } } });
  c = R.apply(c, b(5), { now: T0 }).card;
  assert.deepEqual(R.apply(c, b(6), { now: T0 }), { status: 'rejected', reason: 'id_reuse' });
});

test('H003-21 late response for another owner is rejected without touching either card', async () => {
  const r = rig(), before = await r.card();
  const o = await r.engine.handle({ id: 'z', owner: 'synthetic-B', roundId: 'R', channel: 'speech', text: 'I made a bogey', startedAt: T0 });
  assert.equal(o.kind, 'reject'); assert.equal(o.say, null);
  assert.deepEqual(await r.card(), before); assert.equal(await r.store.load('synthetic-B', 'R'), null);
});

test('H003-22 a result after the round closed is rejected', async () => {
  const card = qa003Card(); card.expiresAt = T0 - 1;
  const r = rig({ card }), o = await r.say('I made a bogey');
  assert.equal(o.kind, 'reject'); assert.equal((await r.card()).holeData[5].score, undefined);
});

test('H003-23 account acknowledgement with matching owner and digest confirms without replay', () => {
  let c = qa003Card();
  c = R.apply(c, { batchId: 'k', owner: c.owner, roundId: 'R', events: [{ type: 'RecordResult', hole: 5, strokes: 5, auth: { kind: 'open_hole' } }], before: { 5: { par: 4, shots: [] } } }, { now: T0 }).card;
  const ok = R.reconcile(c, { owner: c.owner, roundId: 'R', digest: R.cardDigest(c), revision: 7, version: c.version });
  assert.equal(ok.status, 'confirmed'); assert.deepEqual(ok.card.sync, { pending: [], confirmed: { revision: 7, digest: R.cardDigest(c) } });
  assert.deepEqual(ok.card.holeData, c.holeData);
  assert.equal(R.reconcile(c, { owner: c.owner, roundId: 'R', digest: 'other', revision: 8, version: c.version }).status, 'conflict');
});

test('H003-24 Undo is blocked when a later edit changed the same hole', async () => {
  const r = rig();
  await r.say('Change three to a bogey');
  await r.engine.handle({ id: 'm3', owner: 'synthetic-A', roundId: 'R', channel: 'manual', hole: 3, fields: { score: 6 }, startedAt: T0 });
  const c = await r.card();
  const u = await r.engine.handle({ id: 'u1', owner: 'synthetic-A', roundId: 'R', channel: 'undo', batchId: c.log[0], startedAt: T0 });
  assert.equal(u.kind, 'conflict'); assert.equal((await r.card()).holeData[3].score, 6);
  // Undo of the later edit works and restores exactly what it replaced.
  const u2 = await r.engine.handle({ id: 'u2', owner: 'synthetic-A', roundId: 'R', channel: 'undo', startedAt: T0 });
  assert.equal(u2.reason, 'undo'); assert.equal((await r.card()).holeData[3].score, 5);
});

test('H003-25 unclear replacement of an occupied hole is read back first', async () => {
  const r = rig(), o = await r.say(caseOf('H003-25').turn);
  assert.equal(o.kind, 'confirm'); assert.deepEqual(o.decision.changes.map(c => [c.hole, c.strokes]), [[3, 3]]);
  assert.equal(o.say, 'Birdie, 3 on hole 3 instead of 4?');
  r.tick(1000); await r.say('Yes');
  const c = await r.card();
  assert.equal(c.holeData[3].score, 3); assert.equal(c.cursor, 5);
});

test('H003-27 AI off: local grammar saves with zero provider calls', async () => {
  const r = rig({ proposer: bogeyOn5, aiEnabled: false });
  await r.say('I made a bogey'); await r.say('A square on the card for this hole');
  assert.equal(r.calls(), 0); assert.equal((await r.card()).holeData[5].score, 5);
});

test('H003-28 final hole saves without wrapping', async () => {
  const card = qa003Card(); for (let h = 5; h <= 8; h++) card.holeData[h].score = 4; card.cursor = 9;
  const r = rig({ card }); await r.say('I made par');
  const c = await r.card(); assert.equal(c.holeData[9].score, 4); assert.equal(c.cursor, 9);
});

test('Every QA-003 case id is covered above', () => {
  const src = require('node:fs').readFileSync(__filename, 'utf8');
  for (const c of CASES) assert.ok(src.includes(c.id), c.id);
});

// ------------------------------------------------------------ spoken conversation

test('hedged report: read back, bare yes saves after the prompt', async () => {
  const r = rig(), o = await r.say('I think I made par');
  assert.equal(o.kind, 'confirm'); assert.equal(o.say, 'Par, 4 on hole 5?');
  r.tick(800); const y = await r.say('yeah');
  assert.ok(y.receipt); const c = await r.card(); assert.equal(c.holeData[5].score, 4); assert.equal(c.cursor, 6);
});

test('no, then the real result, saves the real result on the hole that was read back', async () => {
  const r = rig(); await r.say('I made birdie on three');
  r.tick(800); const o = await r.say('No, it was a six');
  // QA-008 A4/B8: "no" revoked the first read-back, so the new value is read back once more; a yes saves it.
  assert.equal(o.kind, 'confirm'); assert.equal(o.say, 'Double bogey, 6 on hole 3 instead of 4?');
  assert.equal((await r.card()).holeData[3].score, 4, 'unchanged until the yes');
  r.tick(800); const y = await r.say('Yes');
  assert.equal(y.kind, 'commit'); assert.equal((await r.card()).holeData[3].score, 6);
});

// QA-007 01: "no" ends the read-back and every authority it carried; nothing is asked again.
test('no on its own cancels without another question', async () => {
  const r = rig(); await r.say('I think I made par');
  r.tick(800); const o = await r.say('No');
  assert.equal(o.kind, 'read'); assert.equal(o.say, 'Okay, not saved.');
  assert.equal((await r.card()).holeData[5].score, undefined);
  r.tick(800); const a = await r.say('I made a five');
  assert.equal(a.kind, 'commit'); assert.equal((await r.card()).holeData[5].score, 5);
});

test('which-hole question answered by voice', async () => {
  const r = rig(); const o = await r.say('Earlier I made a bogey save it');
  assert.equal(o.say, 'Which hole was the bogey on?');
  r.tick(800); const a = await r.say('three');
  assert.equal(a.kind, 'commit'); assert.equal((await r.card()).holeData[3].score, 5);
});

test('a yes after the 90 second window does nothing', async () => {
  const r = rig(); await r.say('I think I made par');
  r.tick(91000); const y = await r.say('yes');
  assert.equal(y.kind, 'reject'); assert.equal((await r.card()).holeData[5].score, undefined);
});

test('a new statement while a question is pending is handled as a new statement', async () => {
  const r = rig(); await r.say('I think I made par');
  r.tick(800); await r.say('I made a bogey');
  assert.equal((await r.card()).holeData[5].score, 5);
});

test('a provider reply that arrives after the card changed is dropped', async () => {
  let release;
  const gate = new Promise(res => { release = res; });
  const r = rig({ proposer: async () => { await gate; return { kind: 'report', speaker: 'self', result: { relative: 1, quote: 'A square' } }; } });
  const pending = r.say('A square on the card for this hole');
  // Another tab saves hole 5 while the model is thinking.
  const c = await r.card(); c.holeData[5].score = 6; c.version++; r.store.put(c);
  release();
  const o = await pending;
  assert.equal(o.kind, 'read'); assert.equal((await r.card()).holeData[5].score, 6);
});
