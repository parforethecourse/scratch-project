'use strict';
// The sandbox engine on Lake Junaluska, White tees, as the page runs it (autoScore). RELOAD: a new engine on the same saved card.
// UNDO: the button. Each turn returns the saved card, what was said back and whether a yes or no is open.
const E = require('../../../web/engine/engine.js'), R = require('../../../web/engine/reducer.js'), ST = require('../../../web/engine/store.js'), RD = require('../../../web/engine/rounds.js');
async function go(turns) {
  let t = 1e6, n = 0; const store = ST.memoryStore(), out = []; await store.transact('tester', 'R', () => ({ card: RD.card(R, 'tester', 'R', 'junaluska', 'White') }));
  const mk = () => E.createEngine({ store, owner: 'tester', roundId: 'R', now: () => t, requireArmedPrompt: true, autoScore: true }); let e = mk();
  for (const x of turns) {
    t += 4000; if (x === 'RELOAD') { e = mk(); out.push({ said: x, card: await store.load('tester', 'R'), say: null, asks: false }); continue; }
    const base = { id: `v${++n}-17`, owner: 'tester', roundId: 'R', startedAt: t - 1 };
    const r = await e.handle(x === 'UNDO' ? { ...base, channel: 'undo' } : { ...base, channel: 'speech', tapped: true, text: x, promptId: e.pending ? e.pending.id : null });
    if (r.promptId) { t += 800; e.armPrompt(r.promptId); }
    out.push({ said: x, card: await store.load('tester', 'R'), say: r.say, asks: !!r.promptId });
  }
  return out;
}
module.exports = { go };
