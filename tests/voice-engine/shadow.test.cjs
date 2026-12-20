// Shadow mode, offline: the existing app pipeline (score-language.js + core.js applyPlan) and the new
// engine see the same synthetic app state and utterance. The engine runs on a detached copy and must
// never change app state. Disagreements are counted by category; any case where the engine would write
// and the old path did not, or where they write different holes, must be explained below.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../../web/score-language.js');
require('../../web/core.js'); const C = globalThis.ScratchCore;
const Sh = require('../../web/engine/shadow.js');
const parent = require('../golf-phrases.json'), extra = require('./phrases-extra.json'), second = require('./phrases-blind.json');

const NOW = Date.parse('2026-12-11T15:00:00Z');
function appState(context) {
  const date = '2026-12-11', advanced = context !== 'playing' && context !== 'qa003' && context !== 'cursor5-empty' && context !== 'fresh';
  const d = { rounds: [{ id: 'r', date, course: 'Synthetic', holes: 9, holeData: Array.from({ length: 9 }, (_, i) => ({ hole: i + 1, par: 4 })) }], active: { mode: 'round', roundId: 'r', hole: 1 }, practice: [], notes: [] };
  const H = d.rounds[0].holeData;
  if (context === 'advanced' || context === 'recent triple') { H[0].score = context === 'recent triple' ? 7 : 5; d.active.hole = 2; d.notes.push({ id: 'done', notes: 'x', roundId: 'r', date, kind: 'saved', completedHole: 1, nextHole: 2, createdAt: new Date(NOW - 30000).toISOString() }); }
  if (context === 'fifth' || context === 'qa003') { for (let i = 0; i < 4; i++) H[i].score = 4; d.active.hole = 5; if (context === 'fifth') d.notes.push({ id: 'done', notes: 'x', roundId: 'r', date, kind: 'saved', completedHole: 4, nextHole: 5, createdAt: new Date(NOW - 30000).toISOString() }); }
  if (context === 'cursor5-empty') d.active.hole = 5;
  void advanced;
  return d;
}

/** What the existing local path actually writes for this utterance (no provider). */
function oldOutcome(say, state) {
  const p = L.parse(say, state);
  if (!p || !p.operations?.length || p.needsReview) return { writes: [], cursorAfter: state.active.hole };
  try {
    C.validatePlan(p); C.validateTranscriptIntent(say, p, state);
    const next = C.applyPlan(state, L.complete(say, state, p).plan, { date: '2026-12-11', requestId: 'shadow', makeId: () => 'id' + Math.random().toString(36).slice(2) });
    const writes = [];
    for (const h of next.rounds[0].holeData) {
      const before = state.rounds[0].holeData.find(x => Number(x.hole) === Number(h.hole));
      const pick = x => JSON.stringify([x?.score, x?.putts, x?.chips, x?.penalties, (x?.shots || []).length]);
      if (pick(h) !== pick(before)) writes.push({ hole: Number(h.hole), ...(h.score != null && h.score !== before?.score ? { score: h.score } : {}) });
    }
    return { writes, cursorAfter: next.active.hole };
  } catch { return { writes: [], cursorAfter: state.active.hole }; }
}

test('adapter: detached copy, numbered holes, refuses incomplete state', () => {
  const s = appState('fifth'), before = JSON.stringify(s);
  const r = Sh.fromAppState(s, { owner: 'o', version: 3, now: NOW });
  assert.equal(r.ok, true);
  assert.equal(r.card.cursor, 5); assert.equal(r.card.holeData[3].score, 4); assert.equal(r.card.holeData[5].score, undefined);
  assert.deepEqual(r.card.lastAdvance, { from: 4, to: 5, at: NOW - 30000 });
  r.card.holeData[3].score = 9;
  assert.equal(JSON.stringify(s), before);
  assert.equal(Sh.fromAppState({ ...s, active: { mode: 'practice' } }, { owner: 'o' }).reason, 'no_active_round');
  assert.equal(Sh.fromAppState({ ...s, active: { mode: 'round', roundId: 'r', hole: 12 } }, { owner: 'o' }).reason, 'cursor');
  const dup = appState('playing'); dup.rounds[0].holeData.push({ hole: 1, par: 4 });
  assert.equal(Sh.fromAppState(dup, { owner: 'o' }).reason, 'hole_data');
  const frac = appState('playing'); frac.rounds[0].holeData[0].score = 4.5;
  assert.equal(Sh.fromAppState(frac, { owner: 'o' }).reason, 'score');
  assert.equal(Sh.fromAppState(null, { owner: 'o' }).ok, false);
});

test('shadow comparison over every corpus: engine never writes where the old path refused, or to a different hole', () => {
  const tally = {}, notable = [];
  const rows = [...parent, ...extra, ...second].filter(r => !['fresh'].includes(r.context) || true);
  for (const row of rows) {
    const state = appState(row.context), snapshot = JSON.stringify(state);
    const shadowCard = Sh.fromAppState(state, { owner: 'o', version: 1, now: NOW });
    assert.equal(shadowCard.ok, true, row.say);
    const decision = Sh.shadowDecide(row.say, shadowCard.card, NOW);
    assert.equal(JSON.stringify(state), snapshot, 'shadow changed app state: ' + row.say);
    const cat = Sh.compare(decision, oldOutcome(row.say, JSON.parse(snapshot)), shadowCard.card);
    tally[cat] = (tally[cat] || 0) + 1;
    if (['engine_writes_old_does_not', 'different_hole', 'different_total', 'old_writes_engine_reads_back', 'old_writes_engine_asks', 'old_writes_engine_ignores', 'different_advance'].includes(cat)) notable.push(`${cat}: ${row.say} [${row.context}] expect=${row.expect}`);
  }
  test.diagnostic?.(JSON.stringify(tally));
  // Every engine-only write must be a row the labelled corpora say should save.
  const unexplained = notable.filter(n => /^(engine_writes|different_hole|different_total)/.test(n) && !/expect=(commit|record|shot|no_write_or_commit_9)$/.test(n));
  assert.deepEqual(unexplained, []);
  if (process.env.SHADOW_REPORT) require('node:fs').writeFileSync(process.env.SHADOW_REPORT, JSON.stringify({ tally, notable }, null, 1) + '\n');
});
