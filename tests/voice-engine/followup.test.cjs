// Follow-up to Codex's review (docs/Voice-Engine-Review.md): open items H003-14, 19, 21-23 and the
// hands-free reply window. Each test is the regression guard for one root cause, not one sentence.
const test = require('node:test'), assert = require('node:assert/strict');
const { createEngine } = require('../../web/engine/engine.js');
const S = require('../../web/engine/store.js'), R = require('../../web/engine/reducer.js');
const { qa003Card, T0 } = require('./fixtures.cjs');

function rig({ card = qa003Card(), proposer = null, isCurrent, requireArmedPrompt } = {}) {
  const store = S.memoryStore(); store.put(card);
  let t = T0, n = 0, calls = 0;
  const engine = createEngine({ store, owner: card.owner, roundId: card.roundId, now: () => t, newId: () => `p${++n}`, aiEnabled: !!proposer,
    proposer: proposer ? async (x) => { calls++; return proposer(x); } : null, isCurrent, requireArmedPrompt });
  let seq = 0;
  const cap = (text, extra = {}) => ({ id: `c${++seq}`, owner: card.owner, roundId: card.roundId, channel: 'speech', text, startedAt: t, promptId: engine.pending?.id ?? null, ...extra });
  return { store, engine, cap, say: (text, extra) => engine.handle(cap(text, extra)), tick: ms => { t += ms; }, card: () => store.load(card.owner, card.roundId), calls: () => calls };
}

test('H003-23: missing, old, unrelated or mismatched acknowledgements never clear pending sync', () => {
  let c = qa003Card();
  c = R.apply(c, { batchId: 'k', owner: c.owner, roundId: 'R', events: [{ type: 'RecordResult', hole: 5, strokes: 5, auth: { kind: 'open_hole' } }], before: { 5: { par: 4, shots: [] } } }, { now: T0 }).card;
  const good = { owner: c.owner, roundId: 'R', digest: R.cardDigest(c), revision: 3, version: c.version };
  assert.equal(R.reconcile(c, { ...good, revision: undefined }).reason, 'missing_revision');
  assert.equal(R.reconcile(c, { ...good, owner: 'someone-else' }).reason, 'owner');
  assert.equal(R.reconcile(c, { ...good, roundId: 'other' }).reason, 'owner');
  assert.equal(R.reconcile(c, { ...good, version: c.version - 1 }).status, 'conflict');
  const ok = R.reconcile(c, good);
  assert.equal(ok.status, 'confirmed');
  assert.equal(R.reconcile(ok.card, { ...good, revision: 3 }).reason, 'stale_ack');
  assert.equal(R.reconcile(ok.card, { ...good, revision: 2 }).reason, 'stale_ack');
});

test('H003-19: a repeated capture is answered once, with no second parse, provider call or advance', async () => {
  const r = rig({ proposer: async () => ({ kind: 'report', speaker: 'self', result: { relative: 1, quote: 'A square' } }) });
  const c1 = r.cap('A square on the card for this hole');
  await r.engine.handle(c1);
  assert.equal(r.calls(), 1);
  assert.equal((await r.engine.handle(c1)).reason, 'duplicate_capture');
  assert.equal(r.calls(), 1);
  const c2 = r.cap('I made a bogey');
  await r.engine.handle(c2); const after = await r.card();
  assert.equal((await r.engine.handle(c2)).reason, 'duplicate_capture');
  assert.deepEqual(await r.card(), after);
});

test('H003-19: dedupe survives an app restart because the batch ID is stored with the card', async () => {
  const r = rig(); const c = r.cap('I made a bogey'); await r.engine.handle(c);
  const fresh = createEngine({ store: r.store, owner: 'synthetic-A', roundId: 'R', now: () => T0 });
  assert.equal((await fresh.handle(c)).reason, 'duplicate_capture');
});

test('H003-14: "this hole" binds to the hole current when the golfer started speaking', async () => {
  const r = rig();
  // Golfer starts speaking on hole 5; before the transcript arrives, a manual edit advances to 6.
  const c = r.cap('I made a bogey', { cursorAtCapture: 5 });
  const card = await r.card(); card.cursor = 6; card.version++; r.store.put(card);
  const o = await r.engine.handle(c);
  assert.equal(o.kind, 'ask_target'); assert.equal(o.say, 'Which hole was that on? Hole 5 or hole 6?');
  assert.equal((await r.card()).holeData[5].score, undefined);
  r.tick(500); const a = await r.say('five');
  assert.equal(a.kind, 'commit'); assert.equal((await r.card()).holeData[5].score, 5);
});

test('H003-21/22: sign-out or round switch during a delayed model reply stops everything', async () => {
  let live = true, release;
  const gate = new Promise(res => { release = res; });
  const r = rig({ isCurrent: () => live, proposer: async () => { await gate; return { kind: 'report', speaker: 'self', result: { relative: 1, quote: 'A square' } }; } });
  const p = r.say('A square on the card for this hole');
  live = false; release();
  const o = await p;
  assert.equal(o.kind, 'reject'); assert.equal(o.reason, 'session_changed'); assert.equal(o.say, null);
  assert.equal(r.engine.pending, null);
});

test('H003-21: a session that ends between decision and write writes nothing and says nothing', async () => {
  let live = true;
  const r = rig({ isCurrent: () => live });
  const load = r.store.load; r.store.load = async (...a) => { const c = await load(...a); live = false; return c; };
  const o = await r.say('I made a bogey');
  assert.equal(o.say, null); assert.equal((await load('synthetic-A', 'R')).holeData[5].score, undefined);
});

test('hands-free: speech captured while the question is still playing cannot answer it', async () => {
  const r = rig({ requireArmedPrompt: true });
  const q = await r.say('I think I made par');
  r.tick(300);
  // The golfer (or the speaker echo) says yes before playback finished.
  assert.equal((await r.say('yes')).reason, 'early_answer');
  r.tick(1200); r.engine.armPrompt(q.promptId);
  r.tick(400);
  const y = await r.say('yes');
  assert.equal(y.kind, 'commit'); assert.equal((await r.card()).holeData[5].score, 4);
});

test('H003-21/22: session change while Undo waits for storage preserves the card', async () => {
  let active = true;
  const r = rig({ isCurrent: () => active });
  await r.say('I made a bogey');
  const before = await r.card();
  const transact = r.store.transact.bind(r.store);
  r.store.transact = (...args) => { active = false; return transact(...args); };
  const result = await r.say('', { channel: 'undo' });
  assert.deepEqual(await r.card(), before);
  assert.equal(result.say, null);
});

test('QA-004 recheck: a qualifying remark is read back once; "no" cancels, "yes" saves', async () => {
  const r = rig();
  const q = await r.say('I made a bogey. That was his');
  assert.equal(q.kind, 'confirm'); assert.equal(q.say, 'Bogey, 5 on hole 5?');
  r.engine.armPrompt(q.promptId);
  r.tick(500); await r.say('no');
  assert.equal((await r.card()).holeData[5].score, undefined);
  r.tick(500); const q2 = await r.say('I made a bogey. That was tough');
  assert.equal(q2.kind, 'confirm');
  r.engine.armPrompt(q2.promptId);
  r.tick(500); const y = await r.say('yes');
  assert.equal(y.kind, 'commit'); assert.equal((await r.card()).holeData[5].score, 5);
});

test('QA-005: only explicit yes after a completed qualifying read-back can save', async () => {
  const rows = require('./phrases-extra.json').filter(row => row.review === '004');
  assert.equal(rows.length, 17);
  const replies = ['no', 'no bogey', 'bogey', 'right', 'correct', 'sure', 'yeah', 'yes?',
    'yes but stop', 'yes, no', 'yes yes', 'yes hole five', 'yes six', 'yes'];
  for (const row of rows) {
    for (const reply of replies) {
      const r = rig();
      const before = await r.card();
      const q = await r.say(row.say);
      assert.equal(q.say, 'Bogey, 5 on hole 5?', row.say);
      r.tick(50);
      await r.say('yes'); // playback incomplete
      r.tick(50);
      r.engine.armPrompt(q.promptId);
      r.tick(50);
      await r.say('yes', { startedAt: T0 + 75 });
      await r.say('yes', { promptId: 'stale' });
      assert.deepEqual(await r.card(), before);
      const result = await r.say(reply);
      if (reply === 'yes') {
        assert.equal(result.kind, 'commit');
        assert.equal((await r.card()).holeData[5].score, 5);
        assert.equal((await r.card()).cursor, 6);
      } else {
        if (result.promptId) {
          assert.notEqual(result.promptId, q.promptId);
          r.tick(10);
          await r.say('yes'); // replay is still speaking
        }
        assert.deepEqual(await r.card(), before, row.say + ' / ' + reply);
      }
    }
  }
});
