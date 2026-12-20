// Whole conversations replayed through the engine, the way the sandbox runs them on a phone: every spoken
// reply is "played" (armPrompt) before the next turn. Acceptance (Ben's phone test, 2026-12-20): the question
// rate on turns that were not answers stays under 10%, scores and clubs land on the right holes, and nothing
// else is written. Add each tester log here as a new file in conversations/.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { createEngine } = require('../../web/engine/engine.js');
const S = require('../../web/engine/store.js'), R = require('../../web/engine/reducer.js');
const { T0 } = require('./fixtures.cjs');

async function replay(conv) {
  const store = S.memoryStore();
  store.put(R.newCard({ owner: 'tester', roundId: 'R', holes: 9, pars: conv.pars }));
  let t = T0, n = 0, k = 0;
  const engine = createEngine({ store, owner: 'tester', roundId: 'R', now: () => t, newId: () => `p${++n}`, requireArmedPrompt: true });
  const turns = [];
  for (const text of conv.turns) {
    t += 4000;
    const answering = !!engine.pending;
    const o = await engine.handle({ id: `c${++k}`, owner: 'tester', roundId: 'R', channel: 'speech', text, startedAt: t, promptId: engine.pending?.id ?? null });
    turns.push({ text, answering, kind: o.kind, reason: o.reason, say: o.say });
    t += 1500;
    if (o.promptId) engine.armPrompt(o.promptId, t);
  }
  const fresh = turns.filter(x => !x.answering);
  const questions = fresh.filter(x => x.kind === 'confirm' || /^ask/.test(x.kind));
  return { card: await store.load('tester', 'R'), turns, rate: questions.length / fresh.length, questions };
}

const dir = path.join(__dirname, 'conversations');
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  test(`conversation ${file}: question rate under 10%, right holes, nothing else written`, async () => {
    const conv = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const { card, rate, questions, turns } = await replay(conv);
    const trace = turns.map(x => `${x.answering ? '  > ' : '    '}${x.text} => ${x.kind}/${x.reason} ${x.say ? JSON.stringify(x.say) : ''}`).join('\n');
    test.diagnostic?.(`${file}: question rate ${(100 * rate).toFixed(0)}% (${questions.length} of ${turns.filter(x => !x.answering).length})`);
    assert.ok(rate < 0.10, `question rate ${(100 * rate).toFixed(0)}%\n${trace}`);
    const scores = Object.fromEntries(Object.entries(card.holeData).filter(([, h]) => h.score != null).map(([h, d]) => [h, d.score]));
    assert.deepEqual(scores, conv.expect.scores, trace);
    assert.equal(card.cursor, conv.expect.cursor, trace);
    for (const [h, clubs] of Object.entries(conv.expect.clubs || {})) assert.deepEqual(card.holeData[h].shots.map(s => s.club), clubs, `hole ${h}\n${trace}`);
  });
}
module.exports = { replay };
