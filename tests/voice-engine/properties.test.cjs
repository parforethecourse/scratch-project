// Generated tests. Instead of listing phrases, these build thousands of sentences from parts
// (speaker, verb, result, hole phrase, extra detail) and check the rules that must hold for all of them.
// Seeds are fixed so failures reproduce; set FC_SEED to explore.
const test = require('node:test'), assert = require('node:assert/strict');
const fc = require('fast-check');
const A = require('../../web/engine/analyze.js'), P = require('../../web/engine/decide.js'), R = require('../../web/engine/reducer.js');
const { goAhead } = require('./spoken.cjs');
const { T0 } = require('./fixtures.cjs');

const SEED = Number(process.env.FC_SEED || 20261220);
const RUNS = Number(process.env.FC_RUNS || 3000);
const opts = { seed: SEED, numRuns: RUNS };

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen'];
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth'];
const ORD_DIGIT = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const RESULTS = [['eagle', -2], ['birdie', -1], ['par', 0], ['bogey', 1], ['double bogey', 2], ['triple bogey', 3]];
const VERB_RESULTS = [['eagled', -2], ['birdied', -1], ['parred', 0], ['bogeyed', 1], ['doubled', 2], ['tripled', 3]];

/** A card with random pars and a random current hole; nothing scored at or after the cursor. */
const cardArb = fc.record({ holes: fc.constantFrom(9, 18), cursorFrac: fc.double({ min: 0, max: 0.999, noNaN: true }), pars: fc.array(fc.integer({ min: 3, max: 5 }), { minLength: 18, maxLength: 18 }) })
  .map(({ holes, cursorFrac, pars }) => {
    const card = R.newCard({ owner: 'gen', roundId: 'R', holes, pars: Object.fromEntries(pars.slice(0, holes).map((p, i) => [i + 1, p])) });
    card.cursor = 1 + Math.floor(cursorFrac * holes);
    for (let h = 1; h < card.cursor; h++) card.holeData[h].score = card.holeData[h].par;
    return card;
  });

/** A positive report: [text, {hole: 'cursor'|number, strokes(par)->number, putts}] */
const reportArb = (holes) => fc.record({
  subject: fc.constantFrom('I ', 'I just ', '', 'Okay, I '),
  form: fc.integer({ min: 0, max: 6 }),
  result: fc.constantFrom(...RESULTS), verbResult: fc.constantFrom(...VERB_RESULTS),
  total: fc.integer({ min: 2, max: 9 }),
  holeForm: fc.integer({ min: 0, max: 5 }), hole: fc.integer({ min: 1, max: holes }),
  putts: fc.option(fc.integer({ min: 1, max: 3 }), { nil: undefined }), puttForm: fc.integer({ min: 0, max: 2 }),
  extra: fc.constantFrom('', ', what a hole', ', finally', '. Slow group ahead', ' for the third time today', ', my first of the day', ' with my 7 iron off the tee', ', hit the 3 wood 220 off the tee', ' after a long wait')
}).map(g => {
  let text, strokes;
  const art = g.result[0] === 'eagle' ? 'an ' : 'a ';
  switch (g.form) {
    case 0: text = `${g.subject}made ${art}${g.result[0]}`; strokes = p => p + g.result[1]; break;
    case 1: text = `${g.subject || 'I '}${g.verbResult[0]}`; strokes = p => p + g.verbResult[1]; break;
    case 2: text = `${g.subject}got ${art}${g.result[0]}`; strokes = p => p + g.result[1]; break;
    case 3: text = `${g.subject || 'I '}finished with ${art}${g.result[0]}`; strokes = p => p + g.result[1]; break;
    case 4: text = `${g.subject || 'I '}made ${g.total}`; strokes = () => g.total; break;
    case 5: text = `${g.subject || 'I '}scored ${WORDS[g.total]}`; strokes = () => g.total; break;
    default: text = `${g.result[0][0].toUpperCase()}${g.result[0].slice(1)}`; strokes = p => p + g.result[1];
  }
  let hole = 'cursor';
  const h = g.hole;
  switch (g.holeForm) {
    case 1: text += ` on hole ${h}`; hole = h; break;
    case 2: text += ` on ${h}`; hole = h; break;
    case 3: text += ` on the ${ORD[h]}`; hole = h; break;
    case 4: text += ` on number ${WORDS[h]}`; hole = h; break;
    case 5: text += ` on the ${ORD_DIGIT(h)} hole`; hole = h; break;
  }
  let putts;
  if (g.putts != null) { putts = g.putts; text += [`, ${WORDS[g.putts]} putts`, ` with ${g.putts} putts`, ` and ${WORDS[g.putts]} putted`][g.puttForm]; }
  return { text: text + g.extra, hole, strokes, putts };
});

const scenario = cardArb.chain(card => fc.tuple(fc.constant(card), reportArb(card.holes)));

const REMARK_EXTRAS = [', what a hole', ', finally', '. Slow group ahead', ', my first of the day', ' for the third time today', ' after a long wait'];
function target(card, r) { return r.hole === 'cursor' ? card.cursor : r.hole; }
function valid(card, r) {
  const t = target(card, r), s = r.strokes(card.holeData[t].par);
  return s >= 1 && (r.putts == null || r.putts <= s - 1);
}

const H = require('../../web/engine/history.js');
test('generated reports save the right total on the right hole (or read back an occupied hole)', () => {
  fc.assert(fc.property(scenario, ([card, r]) => {
    fc.pre(valid(card, r));
    const t = target(card, r), d = P.decide(A.analyze(goAhead(r.text)), card, { now: T0 });
    const occupied = card.holeData[t].score != null;
    const s = r.strokes(card.holeData[t].par);
    if (occupied && card.holeData[t].score === s) {
      // Same total again: nothing to change, or only new details (putts, shots) to add.
      const remarkSame = d.kind === 'confirm' && d.reason.split(',').includes('qualifying_remark') && REMARK_EXTRAS.some(x => r.text.endsWith(x));
      assert.ok(d.kind === 'read' || d.kind === 'commit' || remarkSame, `${r.text} -> ${d.kind}/${d.reason}`);
      assert.ok(d.changes.every(c => c.hole === t && (c.strokes == null || c.strokes === s)), r.text);
      return;
    }
    const same = occupied && card.holeData[t].score === s; // same total plus new stats: adds the stats
    // QA-005 recheck: a remark after the result (", what a hole") is read back once, never saved silently.
    const remark = d.kind === 'confirm' && d.reason.split(',').includes('qualifying_remark');
    assert.equal(d.kind, (occupied && !same) || remark ? 'confirm' : 'commit', `${r.text} -> ${d.kind}/${d.reason}`);
    if (remark) assert.ok(REMARK_EXTRAS.some(x => r.text.endsWith(x)), `read back without a remark: ${r.text}`);
    assert.equal(d.changes.length, 1, r.text);
    assert.equal(d.changes[0].hole, t, r.text);
    assert.equal(d.changes[0].strokes, s, r.text);
    assert.equal(d.changes[0].putts, r.putts, r.text);
  }), opts);
});

test('uncertainty never saves: hedges, questions, other golfers, history words, stray numbers', () => {
  const wrap = fc.constantFrom(
    t => `I think ${t}`, t => `Maybe ${t}`, t => `${t}?`, t => `Did I say ${t}?`,
    t => /^(Okay, )?I /.test(t) ? t.replace(/^(Okay, )?I (just )?/, 'My partner ') : `My partner: ${t}`,
    t => `Earlier ${t}`, t => `${t} back there`, t => `${t} by the lake`, t => `${t} on the hole before`,
    t => `${t}, 3`, t => `${t} at 4 pm`, t => `I almost ${t.replace(/^(Okay, )?I (just )?/, '')}`, t => `If ${t}`, t => `I hope ${t}`
  );
  fc.assert(fc.property(scenario, wrap, ([card, r], w) => {
    const text = w(r.text);
    const d = P.decide(A.analyze(goAhead(text)), card, { now: T0 });
    // docs/Whole-Hole.md: a place ("by the lake", "back there") does not stop a finished hole on the open hole whose
    // strokes are exactly its score. Every other uncertainty still stops everything.
    if (d.kind === 'commit' && / (by the lake|back there)$/.test(text)) {
      const c = d.changes[0];
      assert.ok(d.changes.length === 1 && c.hole === card.cursor && c.strokes === r.strokes(card.holeData[c.hole].par), text);
      assert.equal(H.count(c.acts), c.strokes, text);
      return;
    }
    assert.ok(!['commit', 'pending_par'].includes(d.kind), `${text} -> ${d.kind}/${d.reason}`);
  }), opts);
});

test('club and distance details never change the hole or the total', () => {
  const detail = fc.constantFrom(', hit my 7 iron 150', ' with my number 3 wood', ', driver 250 off the tee', ', chipped from 20 yards', ', 9 iron to 6 feet');
  fc.assert(fc.property(scenario, detail, ([card, r], extra) => {
    fc.pre(valid(card, r));
    const a = P.decide(A.analyze(goAhead(r.text)), card, { now: T0 }), b = P.decide(A.analyze(goAhead(r.text + extra)), card, { now: T0 });
    // Count fixture components independently. The generator can append a
    // second shot to a result with only one non-putting stroke available.
    const clubs = (r.text.match(/(?:7 iron|3 wood)/g) || []).length + 1;
    if (clubs + (r.putts ?? 0) > r.strokes(card.holeData[target(card,r)].par)) {
      assert.equal(b.kind, 'ask_result', r.text + extra);
      assert.deepEqual(b.changes, []);
      return;
    }
    if (a.reason === 'already_recorded') { assert.ok(b.changes.every(c => c.strokes === card.holeData[c.hole].score), r.text + extra); return; }
    // Strokes that add up to the score confirm it, so a remark next to them needs no read-back.
    const stands = a.kind === 'confirm' && a.reason === 'qualifying_remark' && b.kind === 'commit';
    if (!stands) assert.equal(b.kind, a.kind, `${r.text + extra}: ${b.kind}/${b.reason} vs ${a.kind}`);
    assert.deepEqual(b.changes.map(c => [c.hole, c.strokes]), a.changes.map(c => [c.hole, c.strokes]), r.text + extra);
  }), opts);
});

test('an out-of-range hole always asks which hole', () => {
  fc.assert(fc.property(cardArb, fc.integer({ min: 0, max: 40 }), fc.constantFrom(...RESULTS), (card, h, res) => {
    fc.pre(h < 1 || h > card.holes);
    const d = P.decide(A.analyze(goAhead(`I made ${res[0]} on hole ${h}`)), card, { now: T0 });
    assert.equal(d.kind, 'ask_target', `hole ${h} of ${card.holes}`);
  }), opts);
});

test('any input: never throws, and any save is on the current hole or a hole number actually said', () => {
  const vocab = ['I', 'made', 'a', 'bogey', 'par', 'birdie', 'on', 'hole', 'the', 'third', '3', 'three', 'putts', 'two', 'my', 'partner', 'earlier', 'there', 'was',
    'change', 'to', 'iron', '7', '150', 'yards', 'and', ',', '.', '?', 'no', 'yes', 'think', 'number', 'in', 'a', 'row', 'second', 'ace', 'hole in one', 'not', 'that', 'one', 'got', 'five', 'on', '12', 'chip'];
  const soup = fc.array(fc.constantFrom(...vocab), { minLength: 1, maxLength: 12 }).map(a => a.join(' '));
  fc.assert(fc.property(cardArb, fc.oneof(soup, fc.string({ maxLength: 60 })), (card, text) => {
    const d = P.decide(A.analyze(goAhead(text)), card, { now: T0 });
    assert.ok(['read', 'commit', 'pending_par', 'confirm', 'ask_target', 'ask_result'].includes(d.kind));
    if (d.kind !== 'commit') return;
    const said = new Set(A.analyze(goAhead(text)).tokens.filter(t => t.num != null || t.ord != null).map(t => t.num ?? t.ord));
    for (const c of d.changes) {
      assert.ok(c.hole === card.cursor || said.has(c.hole), `${text}: hole ${c.hole}`);
      if (c.strokes != null) assert.ok(c.strokes >= 1 && c.strokes <= 30);
    }
  }), opts);
});

// ------------------------------------------------------------------- reducer model

test('reducer: random edits, replays and undos keep invariants and undo restores exactly', () => {
  const action = fc.oneof(
    fc.record({ t: fc.constant('set'), hole: fc.integer({ min: 1, max: 9 }), strokes: fc.integer({ min: 1, max: 9 }), putts: fc.option(fc.integer({ min: 0, max: 3 }), { nil: undefined }) }),
    fc.record({ t: fc.constant('replay'), k: fc.nat() }),
    fc.record({ t: fc.constant('undo') }),
    fc.record({ t: fc.constant('stale'), hole: fc.integer({ min: 1, max: 9 }) })
  );
  fc.assert(fc.property(fc.array(action, { maxLength: 30 }), (acts) => {
    let card = R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4])) });
    const done = []; let i = 0;
    for (const a of acts) {
      i++;
      if (a.t === 'set') {
        const h = card.holeData[a.hole];
        // Named edits: the golfer chose the hole, so any hole may change (QA-006 guard).
        const ev = [{ type: h.score != null ? 'CorrectResult' : 'RecordResult', hole: a.hole, strokes: a.strokes, auth: { kind: 'spoken_hole', quote: `hole ${a.hole}` } }];
        if (a.putts != null) ev.unshift({ type: 'WriteActs', hole: a.hole, acts: Array.from({ length: a.putts }, (_, k) => ({ id: `p${i}.${k}`, type: 'putt', status: 'counted', at: 1, stated: true, src: { c: 't', q: '' } })), ...(a.putts ? {} : { none: ['putts'] }), auth: { kind: 'spoken_hole', quote: `hole ${a.hole}` } });
        const batch = { batchId: 'b' + i, owner: 'o', roundId: 'R', events: ev, before: R.beforeImage(card, ev) };
        const res = R.apply(card, batch, { now: T0 });
        if ((a.putts ?? h.putts ?? 0) > a.strokes) { assert.equal(res.status, 'rejected'); continue; }
        assert.equal(res.status, 'applied');
        done.push({ batch, before: card }); card = res.card;
      } else if (a.t === 'replay' && done.length) {
        const { batch } = done[a.k % done.length];
        const res = R.apply(card, batch, { now: T0 });
        assert.equal(res.status, 'replay'); assert.equal(res.card, card);
      } else if (a.t === 'undo' && done.length) {
        const last = done.pop();
        const res = R.undo(card, { batchId: last.batch.batchId, undoId: 'u' + i, owner: 'o', now: T0 });
        assert.equal(res.status, 'applied');
        assert.deepEqual(res.card.holeData, last.before.holeData); assert.equal(res.card.cursor, last.before.cursor);
        assert.equal(!!res.card.complete, !!last.before.complete);
        card = res.card;
      } else if (a.t === 'stale') {
        const ev = [{ type: 'CorrectResult', hole: a.hole, strokes: 7, auth: { kind: 'spoken_hole', quote: `hole ${a.hole}` } }];
        const wrong = { [a.hole]: { ...card.holeData[a.hole], score: 99 } };
        assert.equal(R.apply(card, { batchId: 's' + i, owner: 'o', roundId: 'R', events: ev, before: wrong }, { now: T0 }).status, 'conflict');
      }
      assert.equal(R.invariant(card), null);
    }
  }), { seed: SEED, numRuns: Math.max(200, RUNS / 5) });
});
