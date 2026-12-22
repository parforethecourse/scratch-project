// node docs/qa-008-four-layer/run.cjs [-v]   prints every turn whose stored card or question differs from the expectation.
// First difference in a sequence decides its class; later rows are usually consequences.
//   wrong     the card gained something the golfer did not report, or on the wrong hole
//   lost      a real report was dropped with no question
//   askedInstead  a real report was not saved, but the app asked
//   extraQ    card right, question not warranted
const facts = s => s.split('; ').filter(Boolean).flatMap(h => { const [n, ...r] = h.split(':'); return r.join(':').split(/[ ,]/).map(x => n + ':' + x); });
function classify(r) {
  if (r.ok) return 'extraQ';
  if (r.got === r.before) return r.ask ? 'askedInstead' : 'lost';
  const want = facts(r.expect); for (const f of facts(r.got)) { const i = want.indexOf(f); if (i < 0) return 'wrong'; want.splice(i, 1); }
  return 'lost';
}
const { run } = require('./second-harness.cjs'); const S = require('./second-sequences.cjs');
(async () => {
  const tally = {}; let turns = 0, unusual = 0;
  for (const s of S) {
    const rows = await run(s); const g = tally[s.group] ||= { sequences: 0, turns: 0, failedSequences: 0, questions: 0, extraQuestions: 0, wrong: 0, lost: 0, askedInstead: 0, extraQ: 0, totalsBroken: 0 };
    g.sequences++; g.turns += rows.length; turns += rows.length;
    g.questions += rows.filter(r => r.ask).length; g.extraQuestions += rows.filter(r => r.extraAsk).length; g.totalsBroken += rows.filter(r => !r.totalsOk).length;
    const failed = rows.some(r => !r.ok || r.extraAsk); const first = rows.find(r => !r.ok || r.extraAsk);
    if (failed) { g.failedSequences++; g[classify(first)]++; if (!s.normal) unusual++; }
    if (failed || process.argv.includes('-v')) {
      console.log(`\n[${s.group}] ${failed ? classify(first).toUpperCase() + ': ' : ''}${s.id}${s.normal ? '' : '  (unusual)'}`);
      for (const r of rows) console.log(`  ${r.ok ? (r.extraAsk ? 'Q ' : 'ok') : '**'} "${r.turn}" -> [${r.got}]${r.ok ? '' : ` expected [${r.expect}]`}  ${r.reason}${r.noteAdded ? ' +note' : ''}${r.ask ? ` "${r.say}"` : ''}`);
    }
  }
  console.log(''); console.table(tally); console.log('sequences', S.length, 'turns', turns, 'failed sequences needing unusual wording or timing', unusual);
})();
