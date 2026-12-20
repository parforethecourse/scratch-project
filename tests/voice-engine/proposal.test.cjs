// The model may only propose, with verbatim quotes the app finds itself. Anything else is refused.
const test = require('node:test'), assert = require('node:assert/strict');
const { decodeProposal, buildPrompt } = require('../../web/engine/proposal.js');
const { locateQuote } = require('../../web/engine/analyze.js');

const T = 'A square on the card for this hole, two putts';
const ok = (extra = {}) => ({ kind: 'report', speaker: 'self', result: { relative: 1, quote: 'A square' }, ...extra });

test('valid proposal decodes to a change with located evidence', () => {
  const d = decodeProposal(ok({ putts: { value: 2, quote: 'two putts' } }), T, { par: 4 });
  assert.equal(d.ok, true);
  assert.deepEqual(d.change, { strokes: 5, putts: 2 });
  assert.deepEqual(d.evidence.map(e => T.slice(e.s, e.e)), ['A square', 'two putts']);
});

test('the model cannot name a hole, move the cursor, claim success or add any other field', () => {
  for (const k of ['hole', 'cursor', 'owner', 'success', 'message', 'confirmed', 'operations', 'say'])
    assert.equal(decodeProposal(ok({ [k]: 3 }), T).reason, 'extra_key:' + k);
  assert.equal(decodeProposal({ ...ok(), result: { relative: 1, quote: 'A square', hole: 3 } }, T).reason, 'extra_key:result.hole');
});

test('quotes must be verbatim and unique; numbers in the quote must match', () => {
  assert.equal(decodeProposal(ok({ result: { relative: 1, quote: 'Bogey' } }), T).reason, 'quote_not_found');
  assert.equal(decodeProposal(ok({ result: { strokes: 5, quote: 'two putts' } }), T).reason, 'quote_number_mismatch');
  assert.equal(decodeProposal(ok({ result: { relative: 1, quote: 'two putts' } }), T).reason, 'quote_has_number');
  assert.deepEqual(locateQuote('bogey and bogey', 'bogey'), { ambiguous: true });
});

test('only first-person reports become proposals', () => {
  assert.equal(decodeProposal(ok({ speaker: 'other' }), T).reason, 'speaker');
  assert.equal(decodeProposal(ok({ speaker: 'unclear' }), T).reason, 'speaker');
  assert.equal(decodeProposal(ok({ kind: 'question' }), T).reason, 'not_report');
});

test('ranges, shapes and arithmetic are checked', () => {
  assert.equal(decodeProposal(ok({ result: { strokes: 40, quote: 'A square' } }), T).reason, 'strokes_range');
  assert.equal(decodeProposal(ok({ result: { strokes: 2, relative: 1, quote: 'A square' } }), T).reason, 'result_one_of');
  assert.equal(decodeProposal(ok({ putts: { value: 11, quote: 'two putts' } }), T, { par: 4 }).reason, 'putts_range');
  assert.equal(decodeProposal(ok({ result: { strokes: 1, quote: 'A square' }, putts: { value: 2, quote: 'two putts' } }), T).reason, 'stats_exceed_total');
  assert.equal(decodeProposal('not json', T).reason, 'not_json');
  assert.equal(decodeProposal('```json\n' + JSON.stringify(ok()) + '\n```', T, { par: 4 }).ok, true);
});

test('unknown par keeps a relative proposal pending', () => {
  assert.deepEqual(decodeProposal(ok(), T, { par: null }).change, { relative: 1, pendingPar: true });
});

test('the prompt never asks the model for a hole', () => {
  const p = buildPrompt({ transcript: T, par: 4 });
  assert.match(p, /Never guess a hole/); assert.doesNotMatch(p, /"hole"/);
});
