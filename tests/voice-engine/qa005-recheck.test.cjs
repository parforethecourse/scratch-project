// QA-005 recheck: the remark defect class survived QA-004 and QA-005, so the word-list guard
// (COMMENT_TOPIC + IDIOMS as "harmless" words) was replaced by a structural rule in analyze.js:
// anything after the first fact that is not pure shot detail is a remark, and a remark is read
// back once and saved only on an explicit yes. These tests guard the rule, not single sentences.
const test = require('node:test'), assert = require('node:assert/strict');
const fc = require('fast-check');
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/policy.js');
const { createEngine } = require('../../web/engine/engine.js');
const S = require('../../web/engine/store.js');
const { qa003Card, T0 } = require('./fixtures.cjs');

const decide = (s) => P.decide(A.analyze(s), qa003Card(), { now: T0 });
const WRITE = new Set(['commit', 'pending_par']);

// Built only from words that QA-005's allow-list treated as harmless. Each one changes the score.
const LIST_BYPASSES = ['Take back the putt', 'Take one back', 'Take a putt back', 'What a drive, take the drive back',
  'Putt back', 'Back on the green', 'Water, take a drop', 'Take the water', 'Take that putt', 'Drained the putt, take that back'];
// Revisions fused into a detail segment, so the segment holds a fact.
const FUSED = ['take back the putt with my 7 iron', 'take one back with 2 putts', 'never mind, two putts', 'for Sarah with two putts',
  'just kidding with my 7 iron', 'that was Sarahs, 2 putts', 'not mine, 2 putts'];

test('remarks built from "harmless" words never save silently (QA-005 allow-list bypasses)', () => {
  for (const r of LIST_BYPASSES) {
    const d = decide(`I made a bogey. ${r}`);
    assert.ok(!WRITE.has(d.kind), `I made a bogey. ${r} -> ${d.kind}/${d.reason}`);
  }
});

test('a revision fused beside a detail (putts, club) never saves silently', () => {
  for (const r of FUSED) {
    const d = decide(`I made a bogey, ${r}`);
    assert.ok(!WRITE.has(d.kind), `I made a bogey, ${r} -> ${d.kind}/${d.reason}`);
  }
});

test('pure shot detail after the result still saves directly', () => {
  for (const s of ['I made a bogey, two putts', 'I made a bogey, hit my 7 iron 150', 'I made par with 2 putts and a penalty',
    'I made a bogey, chipped from 20 yards', 'I made a bogey, 9 iron to 6 feet', 'I made a bogey and two putts']) {
    const d = decide(s);
    assert.equal(d.kind, 'commit', `${s} -> ${d.kind}/${d.reason}`);
  }
});

test('property: any non-detail words after the result are read back with the same change, never saved silently', () => {
  // Wide vocabulary on purpose: commentary, revision, beneficiary, idiom and filler words, mixed freely.
  // (Other golfers' results, e.g. "his got one", are covered by the subject tests and may save the golfer's own result.)
  const vocab = ['take', 'back', 'one', 'that', 'it', 'what', 'a', 'drive', 'putt', 'water', 'green', 'great', 'finally', 'day',
    'for', 'sarah', 'never', 'mind', 'kidding', 'just', 'scratch', 'mine', 'not', 'drop', 'count', 'twice', 'wind',
    'nice', 'ugh', 'row', 'ahead', 'slow', 'bounce', 'lie', 'the', 'my', 'beautiful', 'fun', 'feeling', 'off', 'got', 'shot'];
  const remark = fc.array(fc.constantFrom(...vocab), { minLength: 1, maxLength: 5 }).map(w => w.join(' '));
  fc.assert(fc.property(fc.constantFrom('I made a bogey', 'Par', 'I made 5', 'Birdie on 5'), fc.constantFrom('. ', ', '), remark,
    (report, sep, words) => {
      const base = decide(report), text = `${report}${sep}${words}`, d = decide(text);
      // Pure detail grammar ("one putt water", "off the green") may save; everything else must not.
      if (words.split(' ').every(w => ['the', 'my', 'a', 'off', 'green', 'putt', 'drive', 'water', 'shot', 'one'].includes(w))) return;
      assert.ok(!WRITE.has(d.kind), `${text} -> ${d.kind}/${d.reason}`);
      if (d.kind === 'confirm') assert.deepEqual(d.changes.map(c => [c.hole, c.strokes]), base.changes.map(c => [c.hole, c.strokes]), text);
    }), { seed: Number(process.env.FC_SEED || 20261220), numRuns: Number(process.env.FC_RUNS || 3000) });
});

function rig() {
  const card = qa003Card(), store = S.memoryStore(); store.put(card);
  let t = T0, n = 0, seq = 0;
  const engine = createEngine({ store, owner: card.owner, roundId: card.roundId, now: () => t, newId: () => `p${++n}` });
  const say = (text) => engine.handle({ id: `c${++seq}`, owner: card.owner, roundId: card.roundId, channel: 'speech', text, startedAt: t, promptId: engine.pending?.id ?? null });
  return { engine, say, tick: ms => { t += ms; }, card: () => store.load(card.owner, card.roundId) };
}

test('remark read-back end to end: only an explicit yes after playback saves; no cancels; casual words re-ask', async () => {
  for (const [reply, saved] of [['Yes', true], ['yes.', true], ['No', false], ['Yeah', false], ['Right', false], ['Sure', false], ['no bogey', false]]) {
    const r = rig();
    const q = await r.say('I made a bogey. Take one back');
    assert.equal(q.kind, 'confirm', reply);
    r.tick(1500); r.engine.armPrompt(q.promptId);
    r.tick(300);
    await r.say(reply);
    assert.equal((await r.card()).holeData[5].score ?? null, saved ? 5 : null, `${reply}`);
  }
});
