// The voice engine against every labelled phrase we have: the 240-phrase parent corpus
// (tests/golf-phrases.json, unchanged) and phrases-extra.json (QA-002 N1-N8 probes, aces, mixed speakers).
const test = require('node:test'), assert = require('node:assert/strict');
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/decide.js');
const { contextCard, extraCard, T0 } = require('./fixtures.cjs');
const { goAhead } = require('./spoken.cjs');
const parent = require('../golf-phrases.json'), extra = require('./phrases-extra.json'), second = require('./phrases-blind.json');

// Deliberate differences from the parent corpus, each backed by a reviewed Handoff 003 case.
const DIVERGENCES = {
  // H003-25: naming an already-scored hole without a replacement word reads the change back first.
  'I made bogey on hole 3': 'confirm', 'I made bogey on the 3rd hole': 'confirm', 'I made bogey on 3': 'confirm'
};

const WRITE = new Set(['commit', 'pending_par']);
// QA-005 recheck structural rule: a report with a remark after the result is read back once
// (confirm/qualifying_remark) instead of saved directly. The read-back must still carry the
// labelled change, so a yes saves exactly what the label says.
const remarkReadBack = (d) => d.kind === 'confirm' && d.reason === 'qualifying_remark';
const summary = (d) => `${d.kind}/${d.reason} ${JSON.stringify(d.changes.map(c => ({ h: c.hole, s: c.strokes, p: c.putts, c: c.chips, n: c.penalties })))}`;

function checkChange(d, card, f, say) {
  // Ben, 2026-12-22: putts, chips or a penalty said right after a score belong to the hole just finished.
  const hole = d.reason === 'just_finished' ? card.lastAdvance.from : f.hole ?? card.cursor;
  const c = d.changes.find(x => x.hole === hole);
  assert.ok(c, `${say}: no change for hole ${hole}: ${summary(d)}`);
  const strokes = f.strokes ?? f.score ?? (f.relativeScore != null ? 4 + f.relativeScore : undefined);
  assert.equal(c.strokes, strokes, `${say}: strokes ${summary(d)}`);
  for (const k of ['putts', 'chips', 'penalties']) if (f[k] !== undefined || c[k] !== undefined || (c.add && c.add[k])) {
    if (k === 'putts' && f.strokes === 1 && f[k] === undefined) continue; // an ace records 0 putts
    // A single stroke said on its own adds to the hole's count (QA-007 11).
    const got = c[k] ?? (c.add && c.add[k] ? (card.holeData[hole][k] ?? 0) + c.add[k] : undefined);
    assert.equal(got, f[k], `${say}: ${k} ${summary(d)}`);
  }
  if (f.shots) assert.deepEqual((c.shots || []).filter(s => s.total != null).map(s => [s.club, s.total]), f.shots, say);
  if (f.club) assert.deepEqual((c.shots || []).map(s => [s.club, s.total]), [[f.club, f.total]], say);
  for (const other of d.changes) if (other.hole !== hole) assert.fail(`${say}: unexpected change on hole ${other.hole}`);
}

// The same score as the hole finished 30 seconds ago, with nothing hit since, is asked about (a score told twice). The
// label then has to hold once the golfer names the new hole.
function heard(said, card, expect = 'commit') {
  const say = expect === 'commit' ? goAhead(said) : said; // only a memo that should be saved is given the go-ahead
  const d = P.decide(A.analyze(say), card, { now: T0 });
  if (d.reason !== 'repeated_score') return d;
  assert.deepEqual(d.question.candidates, [card.lastAdvance.from, card.cursor], say);
  const a = P.answer({ ...d.question, kind: d.kind, reason: d.reason, say: d.say }, A.analyze(`hole ${card.cursor}`), card, { now: T0 });
  assert.equal(a.changes[0].strokes, card.holeData[card.lastAdvance.from].score, `${say}: asked although the scores differ`);
  return a;
}

test(`parent corpus: ${parent.length} labelled utterances`, () => {
  const tally = { commit: 0, confirm: 0, ask: 0, read: 0 };
  for (const { say, context, expect, ...f } of parent) {
    const card = contextCard(context), d = heard(say, card);
    tally[d.kind === 'commit' ? 'commit' : d.kind === 'confirm' ? 'confirm' : d.kind === 'read' ? 'read' : 'ask']++;
    if (DIVERGENCES[say] && context === 'fifth') { assert.equal(d.kind, DIVERGENCES[say], say); continue; }
    if (expect === 'answer') { assert.equal(d.kind, 'read', say); assert.equal(d.reason, 'question', say); continue; }
    if (expect === 'ask') { assert.ok(!P.writesScore(P.decide(A.analyze(say), card, { now: T0 })), `${say} must not write: ${summary(d)}`); continue; }
    if (!remarkReadBack(d)) assert.equal(d.kind, 'commit', `${say}: ${summary(d)}`);
    checkChange(d, card, f, say);
  }
  test.diagnostic?.(JSON.stringify(tally));
});

test(`QA-002 probe corpus: ${extra.length} labelled utterances`, () => {
  const failures = [];
  for (const row of extra) try { checkExtra(row); } catch (e) { failures.push(e.message.split('\n')[0]); }
  assert.deepEqual(failures, []);
});

function checkExtra({ say, context, expect, holes, ...f }) {
  {
    const card = extraCard(context), d = heard(say, card, expect);
    if (expect === 'no_write') { assert.ok(!P.writesScore(d), `${say} must not write: ${summary(d)}`); return; }
    if (expect === 'read') { assert.equal(d.kind, 'read', say); return; }
    if (!(expect === 'commit' && remarkReadBack(d))) assert.equal(d.kind, expect, `${say}: ${summary(d)}`);
    if (holes) {
      assert.deepEqual(Object.fromEntries(d.changes.map(c => [String(c.hole), c.strokes])), holes, say);
      return;
    }
    checkChange(d, card, f, say);
  }
}

test(`second-pass corpus: ${second.length} utterances written after the engine (now a regression set)`, () => {
  const failures = [];
  for (const row of second) if (row.expect !== 'no_write_or_commit_9' && !row.note) try { checkExtra(row); } catch (e) { failures.push(e.message.split('\n')[0]); }
  assert.deepEqual(failures, []);
});
