// Replays a whole conversation through the engine the way the sandbox runs it: each spoken reply is played
// (armPrompt) before the next turn. Used by conversation.test.cjs and sequence.test.cjs.
const { createEngine } = require('../../web/engine/engine.js');
const S = require('../../web/engine/store.js'), R = require('../../web/engine/reducer.js');
const { goAhead } = require('./spoken.cjs');
const { T0 } = require('./fixtures.cjs');

async function replay(conv) {
  const store = S.memoryStore();
  store.put(R.newCard({ owner: 'tester', roundId: 'R', holes: 9, pars: conv.pars }));
  let t = T0, n = 0, k = 0;
  const engine = createEngine({ store, owner: 'tester', roundId: 'R', now: () => t, newId: () => `p${++n}`, requireArmedPrompt: true });
  const turns = [];
  for (const said of conv.turns) {
    const text = conv.settle ? goAhead(said) : said;
    t += 4000;
    const answering = !!engine.pending;
    const o = await engine.handle({ id: `c${++k}`, owner: 'tester', roundId: 'R', channel: 'speech', text, startedAt: t, promptId: engine.pending?.id ?? null });
    turns.push({ text, answering, kind: o.kind, reason: o.reason, say: o.say });
    t += 1500;
    if (o.promptId) engine.armPrompt(o.promptId, t);
  }
  // Every spoken question counts, including a second one asked in reply to an answer (QA-009, measurement).
  const questions = turns.filter(x => x.kind === 'confirm' || /^ask/.test(x.kind) || /say it again\?$/i.test(x.say || ''));
  return { card: await store.load('tester', 'R'), turns, rate: questions.length / turns.length, questions };
}

module.exports = { replay };
