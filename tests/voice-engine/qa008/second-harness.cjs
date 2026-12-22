// QA-008 harness: runs spoken turns through the real engine and compares the stored card after EVERY turn.
// Sequence: { id, group, normal, init, turns: [[turn, expectedCard, askOk], ...] }
//   turn          text, or { undo:true, turn:N } / { text, cursorAtCapture } / { silent:true } (time passes)
//   expectedCard  '=' unchanged, or the whole card: "1:5 D,7I p2 c1 x1; 2:D*" (score clubs putts chips penalties, * mulligan)
//   askOk         true when one spoken question is legitimate on that turn
const path = require('node:path'), root = process.env.ENGINE || path.join(__dirname, '../../../web/engine');
const R = require(root + '/reducer.js'), S = require(root + '/store.js'), E = require(root + '/engine.js');
const abbr = c => !c ? '-' : ({ Driver: 'D', 'Pitching Wedge': 'PW', 'Sand Wedge': 'SW', 'Gap Wedge': 'GW', 'Lob Wedge': 'LW', Putter: 'PT', Wedge: 'W', Hybrid: 'H' }[c] || c.replace(/^(\d+) (\w)\w*$/, (_, n, k) => n + k));
function show(card) {
  return Object.entries(card.holeData).map(([n, h]) => {
    const p = [h.score ?? '', (h.shots || []).map(s => abbr(s.club) + (s.mulligan ? '*' : '')).join(','), h.putts ? 'p' + h.putts : '', h.chips ? 'c' + h.chips : '', h.penalties ? 'x' + h.penalties : ''].filter(x => x !== '');
    return p.length ? `${n}:${p.join(' ')}` : '';
  }).filter(Boolean).join('; ');
}
const notes = c => Object.values(c.holeData).reduce((n, h) => n + (h.notes || []).length, 0);
const seed = (n, from = 1) => c => { for (let h = from; h <= n; h++) c.holeData[h].score = 4; };
async function run(seq) {
  const owner = 'qa8', roundId = 'R', store = S.memoryStore();
  const card = R.newCard({ owner, roundId, holes: 9, cursor: seq.cursor || 1, pars: Object.fromEntries([4, 4, 3, 5, 4, 4, 3, 4, 5].map((p, i) => [i + 1, seq.par4 === false ? p : 4])) });
  if (seq.init) seq.init(card);
  store.put(card);
  let t = 1e6, prev = show(card), prevNotes = 0; const ids = [], rows = [];
  const e = E.createEngine({ owner, roundId, store, now: () => t, requireArmedPrompt: true });
  for (const [turn, want, askOk] of seq.turns) {
    t += 6000;
    if (turn.silent) { t += turn.silent; ids.push(null); continue; }
    const answering = !!e.pending, id = String(t); ids.push(id);
    const cap = { owner, roundId, id, channel: 'speech', startedAt: t, promptId: e.pending?.id };
    if (typeof turn === 'string') cap.text = turn;
    else if (turn.undo) { cap.channel = 'undo'; if (turn.turn != null) cap.batchId = 'b:' + ids[turn.turn]; }
    else Object.assign(cap, turn);
    const r = await e.handle(cap);
    if (r.promptId) { t += 1500; e.armPrompt(r.promptId, t); }
    const c = await store.load(owner, roundId), got = show(c), expect = want === '=' ? prev : want;
    const tot = R.totals(c), mull = Object.values(c.holeData).filter(h => h.score != null).flatMap(h => h.shots || []).filter(s => s.mulligan).length;
    const ask = r.kind === 'confirm' || /^ask/.test(r.kind);
    rows.push({ turn: cap.text || (turn.turn != null ? `UNDO turn ${turn.turn + 1}` : 'UNDO'), answering, got, expect, ok: got === expect, ask, extraAsk: ask && !askOk, reason: `${r.kind}/${r.reason}`, say: r.say, totalsOk: tot.gross - tot.net === mull, cursor: c.cursor, complete: !!c.complete, noteAdded: notes(c) > prevNotes, before: prev });
    prev = got; prevNotes = notes(c);
  }
  return rows;
}
module.exports = { run, seed, show };
