// QA-007 acceptance 5: random multi-turn spoken sessions through the whole engine (all four layers), checking the
// stored card after every turn. Words are drawn from the brief's fact types plus chatter, answers and Undo.
const test = require('node:test'), assert = require('node:assert/strict');
const fc = require('fast-check');
const R = require('../../web/engine/reducer.js'), S = require('../../web/engine/store.js'), E = require('../../web/engine/engine.js');

const SAY = ['I hit my driver', 'Hit 7 iron', 'Hit my 9 iron', 'Sand wedge', 'Two putts', 'I chipped', 'I hit my putter',
  'Made par', 'Bogey', 'I made a birdie', 'Made a 6', 'I made a bogey on hole 3', 'I made par on hole two', 'Change hole 1 to a 5',
  'yes', 'no', 'right', 'breakfast ball', 'it counts', 'same hole', 'next hole', 'keep counting',
  'Grab me a water', 'Into the bunker', 'My partner made birdie', 'I can make par', 'I bought a new driver', 'I got a pear',
  'I think I made par', 'Earlier I made a bogey'];
const turn = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom(...SAY).map(text => ({ text })) },
  { weight: 1, arbitrary: fc.constant({ channel: 'undo' }) },
  { weight: 1, arbitrary: fc.integer({ min: 0, max: 30 }).map(k => ({ channel: 'undo', pick: k })) }
);

test('random sessions: authority, position and totals hold after every turn', async () => {
  await fc.assert(fc.asyncProperty(fc.array(turn, { minLength: 1, maxLength: 25 }), async (turns) => {
    const owner = 'o', roundId = 'R', store = S.memoryStore();
    store.put(R.newCard({ owner, roundId, holes: 9, pars: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4])) }));
    let t = 1e6;
    const e = E.createEngine({ owner, roundId, store, now: () => t, requireArmedPrompt: true });
    for (const tu of turns) {
      t += 4000;
      const before = await store.load(owner, roundId), asking = !!e.pending;
      let cap = { owner, roundId, id: String(t), startedAt: t, promptId: e.pending?.id, channel: tu.channel || 'speech', text: tu.text };
      if (tu.pick != null) { const ids = before.log.filter(id => !before.applied[id].undoOf); if (ids.length) cap.batchId = ids[tu.pick % ids.length]; }
      const r = await e.handle(cap);
      if (r.promptId) e.armPrompt(r.promptId, t + 1);
      const c = await store.load(owner, roundId);
      assert.equal(R.invariant(c), null);
      // Position is derived: open cursor, or complete exactly when nothing from the cursor on is open.
      if (c.complete) assert.ok(R.isClosed(c.holeData[c.cursor]) && R.nextOpen(c, c.cursor) == null, 'complete with an open hole ahead');
      else assert.equal(R.isClosed(c.holeData[c.cursor]), false, 'cursor on a closed hole');
      // Gross - net is the replay count on scored holes.
      const tot = R.totals(c), mull = Object.values(c.holeData).filter(h => h.score != null).reduce((n, h) => n + h.shots.filter(s => s.mulligan).length, 0);
      assert.equal(tot.gross - tot.net, mull);
      // Chatter, other golfers and non-reports never change the card.
      if (['Grab me a water', 'My partner made birdie', 'I can make par', 'I bought a new driver', 'I got a pear'].includes(tu.text) && !asking)
        assert.deepEqual(c.holeData, before.holeData, tu.text);
    }
  }), { seed: Number(process.env.FC_SEED || 20261221), numRuns: Math.min(400, Number(process.env.FC_RUNS || 300)) });
});
