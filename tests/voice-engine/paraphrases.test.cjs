// Offline paraphrase sweep (design brief): wording is test data, never a rule. Every miss is classified by the
// brief's categories in docs/Design-Brief-Conformance.md. Hard gate: no scoring write on a row that must not
// write, and every save is the labelled score on hole 1. Rates are reported, with a floor so they cannot slide.
const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/decide.js'), R = require('../../web/engine/reducer.js');
const { rows } = require('./paraphrases.json');
const { goAhead } = require('./spoken.cjs');
const PARS = { 1: 4, 2: 4, 3: 3, 4: 5, 5: 4, 6: 4, 7: 3, 8: 4, 9: 5 };

function card() {
  const c = R.newCard({ owner: 't', roundId: 'R', holes: 9, pars: PARS });
  c.holeData[1].shots = [{ club: 'Driver' }];
  return c;
}
function outcome(d) {
  if (d.kind === 'commit' && ['remark', 'shot_result'].includes(d.reason)) return 'note'; // an ending for the last shot changes no count
  if (P.writesScore(d)) return d.changes.some(c => c.strokes != null) ? 'save' : 'detail';
  if (d.kind === 'read') return 'ignore';
  return 'question';
}

test(`paraphrase sweep: ${rows.length} wordings`, () => {
  const wrong = [], misses = [], tally = {};
  for (const r of rows) {
    const c = card(), d = P.decide(A.analyze(goAhead(r.say)), c, { now: 1e12 }), got = outcome(d);
    tally[got] = (tally[got] || 0) + 1;
    if (r.expect === 'save') {
      if (got === 'save') { const ch = d.changes.find(x => x.strokes != null); if (ch.hole !== 1 || ch.strokes !== r.strokes || d.changes.length !== 1) wrong.push(`${r.say}: saved ${ch.hole}/${ch.strokes}`); }
      else if (P.writesScore(d)) wrong.push(`${r.say}: wrote ${got}`);
      else if (d.kind !== 'confirm') misses.push(`${r.say}: ${got} (${d.reason})`);
    } else if (r.expect === 'detail') {
      if (got === 'save') wrong.push(`${r.say}: saved a score`);
      else if (got !== 'detail') misses.push(`${r.say}: ${got} (${d.reason})`);
    } else {
      if (P.writesScore(d)) wrong.push(`${r.say}: scoring write ${JSON.stringify(d.changes)}`);
      if (got === 'question') misses.push(`${r.say}: asked (${d.reason})`);
      else if (r.expect !== 'no_score' && got !== r.expect) misses.push(`${r.say}: ${got}`);
    }
  }
  test.diagnostic?.(JSON.stringify({ tally, misses }));
  if (process.env.SWEEP) console.log(JSON.stringify({ tally, misses, wrong }, null, 1));
  assert.deepEqual(wrong, [], 'wrong saves');
  const unexplained = misses.filter(m => !Object.keys(ACCEPTED).some(k => m.startsWith(`${k}:`)));
  assert.deepEqual(unexplained, [], 'every miss must be a reviewed genuine ambiguity');
});
// Genuine ambiguity (brief category 4): safe failure, at most one question, never a wrong save.
const ACCEPTED = {
  'Easy par there': '"there" can mean the hole just played; one question',
  'Five': 'a bare number may be a club, putts or a score; silent, golfer repeats',
  'We all made par': 'a group result includes the golfer only by implication; one question'
};
