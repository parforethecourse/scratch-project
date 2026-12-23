#!/usr/bin/env node
// Question-rate and wrong-write report for every labelled corpus. Run: node tests/voice-engine/report.cjs
// phrases-blind.json was written after the engine. Its first run (before any fix) is recorded in
// docs/Voice-Engine.md. General fixes followed, so it is now a regression set, not a blind one.
// Putts are checked on the card the words would leave, not on the change: "missed the putt" adds one to what is there.
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/decide.js');
const R = require('../../web/engine/reducer.js');
const { contextCard, extraCard, T0 } = require('./fixtures.cjs');
const sets = {
  'parent (golf-phrases.json)': require('../golf-phrases.json').map(r => ({ ...r, card: contextCard(r.context), positive: ['record', 'shot'].includes(r.expect), negative: ['ask', 'answer'].includes(r.expect) })),
  'QA-002 probes (phrases-extra.json)': require('./phrases-extra.json').map(r => ({ ...r, card: extraCard(r.context), positive: r.expect === 'commit', negative: r.expect === 'no_write' })),
  'second pass (phrases-blind.json)': require('./phrases-blind.json').map(r => ({ ...r, card: extraCard(r.context), positive: r.expect === 'commit', negative: r.expect === 'no_write' }))
};
function after(d, card) {
  const events = R.toEvents(d.changes), r = R.apply(card, { batchId: 'r', owner: card.owner, roundId: card.roundId, events, before: R.beforeImage(card, events), cursorBefore: card.cursor, source: { captureId: 'r', channel: 'speech' } }, { now: T0, grants: {} });
  return r.status === 'applied' ? r.card : null;
}
let exit = 0;
for (const [name, rows] of Object.entries(sets)) {
  const pos = rows.filter(r => r.positive), neg = rows.filter(r => r.negative);
  const t = { saved: 0, wrongSave: 0, confirm: 0, asked: 0, silent: 0, wrongWrite: 0 };
  const notes = [];
  for (const r of pos) {
    const d = P.decide(A.analyze(r.say), r.card, { now: T0, id: 'r' });
    if (r.holes) {
      const got = Object.fromEntries(d.changes.map(x => [String(x.hole), x.strokes]));
      if (P.writesScore(d) && JSON.stringify(got) === JSON.stringify(r.holes)) t.saved++; else if (P.writesScore(d)) { t.wrongSave++; notes.push(`WRONG SAVE  ${r.say}`); } else t.asked++;
      continue;
    }
    // Putts, chips and penalties said right after a score belong to the hole just finished (Ben, 2026-12-22).
    const late = r.expect !== 'shot' && (r.hole == null || r.hole === r.card.cursor) && r.score == null && r.strokes == null && r.relativeScore == null && r.card.lastAdvance;
    const hole = late ? r.card.lastAdvance.from : r.hole ?? r.card.cursor, c = d.changes.find(x => x.hole === hole);
    const strokes = r.strokes ?? r.score ?? (r.relativeScore != null ? r.card.holeData[hole].par + r.relativeScore : undefined);
    const stored = P.writesScore(d) ? after(d, r.card) : null;
    const right = c && stored && c.strokes === strokes && (r.putts === undefined || (stored && stored.holeData[hole].putts === r.putts)) && d.changes.every(x => x.hole === hole);
    if (P.writesScore(d)) { if (right) t.saved++; else { t.wrongSave++; notes.push(`WRONG SAVE  ${r.say} -> ${JSON.stringify(d.changes.map(x => [x.hole, x.strokes, x.putts]))}`); } }
    else if (d.kind === 'confirm') { t.confirm++; notes.push(`read back   ${r.say} -> ${d.say}`); }
    else if (d.kind === 'read') { t.silent++; notes.push(`no action   ${r.say} (${d.reason})`); }
    else { t.asked++; notes.push(`asked       ${r.say} -> ${d.say}`); }
  }
  for (const r of neg) {
    const d = P.decide(A.analyze(r.say), r.card, { now: T0, id: 'r' });
    if (P.writesScore(d)) { t.wrongWrite++; notes.push(`WRONG WRITE ${r.say} -> ${JSON.stringify(d.changes.map(x => [x.hole, x.strokes]))}`); }
  }
  const pct = n => pos.length ? `${(100 * n / pos.length).toFixed(1)}%` : '-';
  console.log(`\n${name}: ${pos.length} reports that should save, ${neg.length} that must not`);
  console.log(`  saved with no question  ${t.saved} (${pct(t.saved)})`);
  console.log(`  one spoken read-back    ${t.confirm} (${pct(t.confirm)})`);
  console.log(`  asked a question        ${t.asked} (${pct(t.asked)})`);
  console.log(`  no action               ${t.silent} (${pct(t.silent)})`);
  console.log(`  saved WRONG value/hole  ${t.wrongSave}`);
  console.log(`  wrote when it must not  ${t.wrongWrite} of ${neg.length}`);
  if (process.argv.includes('-v')) for (const n of notes) console.log('    ' + n);
  if (t.wrongSave || t.wrongWrite) exit = 1;
}
process.exitCode = exit;
