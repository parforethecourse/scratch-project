// Runs the QA-008 independent ledger (Codex, qa/008-four-layer @c2ee314) through the engine with the report's
// fixture rules, and renders each turn in the report's notation. Shared by qa008.test.cjs and the rerun script.
const { goAhead } = require('../spoken.cjs');
const R = require('../../../web/engine/reducer.js'), S = require('../../../web/engine/store.js'), E = require('../../../web/engine/engine.js');

function fixture(id) {
  const n = Number(id.slice(1)), set = id[0];
  if (set === 'A' && n >= 21 && n <= 23) return { cursor: 9, seed: 8 };
  if (set === 'A' && n === 24) return { cursor: 8, seed: 7 };
  if (set === 'A' && [10, 11, 16].includes(n)) return { cursor: 1, seed: 0, pre2: true };
  return { cursor: 1, seed: 0 };
}

function render(c, fx) {
  const parts = [];
  for (let n = 1; n <= c.holes; n++) {
    const h = c.holeData[n], p = [];
    if (h.score != null) p.push(String(h.score));
    for (const s of h.shots || []) p.push(s.club + (s.total != null ? String(s.total) : '') + (s.mulligan ? '*' : ''));
    if (h.chips) p.push('C' + h.chips);
    if (h.putts) p.push('P' + h.putts);
    if (h.penalties) p.push('X' + h.penalties);
    if (h.notes && h.notes.length) p.push('N' + h.notes.length);
    if (!p.length) continue;
    if (n <= fx.seed && p.length === 1 && h.score === 4) continue;
    parts.push(`${n}:${p.join(',')}`);
  }
  return `${parts.length ? parts.join(' ') : 'empty'} @${c.complete ? 'end' : c.cursor}`;
}

/** settle: a memo whose reviewed answer (want) is anything but a question gets the go-ahead, see spoken.cjs. */
async function runRow(row, want = null) {
  const fx = fixture(row.id), owner = 'tester', roundId = 'R', store = S.memoryStore();
  const card = R.newCard({ owner, roundId, holes: 9, cursor: fx.cursor, pars: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4])) });
  for (let h = 1; h <= fx.seed; h++) card.holeData[h].score = 4;
  if (fx.pre2) card.holeData[2].score = 5;
  store.put(card);
  let t = 1e6, k = 0, prev = render(card, fx);
  const e = E.createEngine({ owner, roundId, store, now: () => t, requireArmedPrompt: true });
  const out = [], kinds = [];
  for (const turn of row.turns) {
    t += 4000; k++;
    const cap = { owner, roundId, id: String(k), channel: 'speech', startedAt: t, promptId: e.pending?.id, ...(typeof turn === 'string' ? { text: turn } : turn) };
    if (want && !want[k - 1].startsWith('?') && cap.text) cap.text = goAhead(cap.text);
    const r = await e.handle(cap);
    if (r.promptId) e.armPrompt(r.promptId, t + 800);
    const c = await store.load(owner, roundId), now = render(c, fx);
    const asked = r.kind === 'confirm' || /^ask/.test(r.kind);
    out.push((asked ? '?' : '') + (now === prev && out.length ? '=' : now));
    kinds.push(`${r.kind}/${r.reason}`);
    prev = now;
  }
  const final = render(await store.load(owner, roundId), fx);
  return { states: out, kinds, final, asked: out.filter(s => s.startsWith('?')).length };
}

/** Final visible state from a ledger row (last non-"=" state, without "?"). */
function ledgerFinal(states, start) {
  let cur = start;
  for (const s of states) { const v = s.replace(/^\?/, ''); if (v !== '=') cur = v; }
  return cur;
}

module.exports = { runRow, render, fixture, ledgerFinal };
