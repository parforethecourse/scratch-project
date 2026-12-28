// Plays turns the way QA-009 did: a fresh nine-hole card, 4 s between captures, prompts armed 0.8 s after they are spoken,
// and the card read back from the store after every turn. show() is the report's notation, with every stored field.
const E = require('../../../web/engine/engine.js'), R = require('../../../web/engine/reducer.js'), S = require('../../../web/engine/store.js');
const { goAhead } = require('../spoken.cjs');
const PARS = [4, 4, 3, 5, 4, 4, 3, 4, 5];

/** settle: say "save it" after a chatty memo (spoken.cjs). */
async function play(turns, { pars = {}, start, settle = false, remarks, tapped = false, autoScore } = {}) {
  if (settle) turns = turns.map(goAhead);
  let t = 1e6, n = 0; const store = S.memoryStore(), all = { ...Object.fromEntries(PARS.map((p, i) => [i + 1, p])), ...pars };
  await store.transact('tester', 'R', () => ({ card: start ? start(R) : R.newCard({ owner: 'tester', roundId: 'R', holes: 9, pars: all }) }));
  const e = E.createEngine({ store, owner: 'tester', roundId: 'R', now: () => t, requireArmedPrompt: true, remarks, autoScore }), out = [];
  for (const text of turns) {
    t += 4000;
    const r = await e.handle({ id: 'c' + (++n), owner: 'tester', roundId: 'R', channel: 'speech', tapped, text, startedAt: t - 1, promptId: e.pending ? e.pending.id : null });
    if (r.promptId) { t += 800; e.armPrompt(r.promptId); }
    out.push({ text, result: r, asked: !!r.promptId, card: await store.load('tester', 'R') });
  }
  return out;
}

const fields = (o, skip = []) => Object.entries(o).filter(([k]) => !skip.includes(k)).map(([k, v]) => `${k}=${v}`);
const log = (l) => l ? ' [' + l.map(x => fields(x).join(' ') || '-').join(' / ') + ']' : '';
function show(card) {
  const holes = [];
  for (const [n, h] of Object.entries(card.holeData)) {
    const b = (h.shots || []).map(s => [(s.club || '–') + (s.total ? ' ' + s.total : '') + (s.mulligan ? ' *' : ''), ...fields(s, ['club', 'total', 'unit', 'mulligan'])].join(' '));
    if (h.chips != null) b.push('C' + h.chips + log(h.chipLog));
    if (h.putts != null) b.push('P' + h.putts + log(h.puttLog));
    if (h.penalties != null) b.push('X' + h.penalties);
    if (h.waiting) b.push('waiting ' + h.waiting.map(x => x.club || x.type).join('+'));
    if (h.score != null) b.push('score ' + h.score);
    if (b.length) holes.push(n + ' ' + b.join(', '));
  }
  return (holes.join(' + ') || 'empty') + ' @' + card.cursor;
}
const card = async (turns, o) => show((await play(turns, o)).at(-1).card);
module.exports = { play, show, card };
