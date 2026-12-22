// Random sessions built from every wording in sequences.cjs. Checks authority only, not meaning:
//  a closed hole or a finished round never changes without a hole named in the turn or an open question; gross - net = mulligans;
//  position is an open hole or the round is complete; plain Undo restores the exact card before the undone save.
const path = require('node:path'), root = process.env.ENGINE || path.join(__dirname, '../../web/engine');
const R = require(root + '/reducer.js'), S = require(root + '/store.js'), E = require(root + '/engine.js');
const texts = [...new Set(require('./sequences.cjs').flatMap(s => s.turns.map(t => typeof t[0] === 'string' ? t[0] : t[0].text).filter(Boolean)))];
let x = Number(process.env.SEED || 8) >>> 0; const rnd = n => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return Math.floor(x / 4294967296 * n); };
const NAMED = /\b(hole|on|the|number|change|nine|one|two|three|four|five|six|seven|eight|first|twelve)\b/i;
const js = o => JSON.stringify(o); const seen = {}; const hit = (k, d) => { (seen[k] ||= []).push(d); };
(async () => {
  let turns = 0, saves = 0;
  for (let s = 0; s < Number(process.env.RUNS || 3000); s++) {
    const store = S.memoryStore(), who = { owner: 'q', roundId: 'R' }; let t = 1e6; const hist = [];
    store.put(R.newCard({ ...who, holes: 9, pars: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4])) }));
    const e = E.createEngine({ ...who, store, now: () => t, requireArmedPrompt: true });
    for (let k = 0; k < 30; k++) {
      t += 5000; turns++; const b = await store.load('q', 'R'), pend = e.pending, r0 = rnd(12), undo = r0 === 0;
      const text = r0 < 5 ? ['Hit my driver', 'Par', 'Bogey', 'I made a six', 'Seven iron', 'Two putts', 'yes', 'no', 'right'][rnd(9)] : texts[rnd(texts.length)];
      const late = r0 === 11 && b.cursor > 1 ? { cursorAtCapture: b.cursor - 1 } : {};
      const r = await e.handle({ ...who, id: String(t), startedAt: t, promptId: pend?.id, channel: undo ? 'undo' : 'speech', text, ...late });
      if (r.promptId) { t += 500; e.armPrompt(r.promptId, t); }
      const c = await store.load('q', 'R'), d = { text: undo ? 'UNDO' : text, pend: pend?.say, reason: r.reason };
      if (undo) { if (r.reason === 'undo') { const h = hist.pop(); if (js(h.holeData) !== js(c.holeData) || h.cursor !== c.cursor || !!h.complete !== !!c.complete) hit('undo not exact', d); } }
      else if (c.version !== b.version) {
        saves++; hist.push(b);
        for (const n in b.holeData) if (R.isClosed(b.holeData[n]) && js(b.holeData[n]) !== js(c.holeData[n]) && !pend && !NAMED.test(text)) hit('closed hole changed', { ...d, n });
        if (b.complete && !pend && !NAMED.test(text)) hit('write after round complete', d);
      }
      if (R.invariant(c)) hit('invariant', d);
      const T = R.totals(c), m = Object.values(c.holeData).filter(h => h.score != null).flatMap(h => h.shots || []).filter(q => q.mulligan).length;
      if (T.gross - T.net !== m) hit('totals', d);
      if (c.complete ? R.nextOpen(c, c.cursor) != null : R.isClosed(c.holeData[c.cursor])) hit('position', d);
    }
  }
  console.log({ turns, saves, violations: Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, v.length])) }); for (const [k, v] of Object.entries(seen)) console.log(k, v.slice(0, 4));
})();
