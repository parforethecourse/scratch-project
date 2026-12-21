// Layer 3 (QA-007): every event needs authority for its hole. Table-driven: each event kind against each kind of
// authority, on the open hole, a closed hole, a later open hole and after the round is complete.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../../web/engine/reducer.js');
const owner = 'o', roundId = 'R', PARS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4]));

function card({ complete = false } = {}) {
  const c = R.newCard({ owner, roundId, holes: 9, cursor: 2, pars: PARS });
  c.holeData[1].score = 4; c.holeData[1].shots = [{ club: 'Driver' }];
  if (complete) { for (let h = 2; h <= 9; h++) c.holeData[h].score = 4; c.cursor = 9; c.complete = true; }
  return c;
}
const EVENTS = {
  RecordResult: h => ({ type: 'RecordResult', hole: h, strokes: 5 }),
  CorrectResult: h => ({ type: 'CorrectResult', hole: h, strokes: 6 }),
  SetStats: h => ({ type: 'SetStats', hole: h, putts: 2 }),
  AddStrokes: h => ({ type: 'AddStrokes', hole: h, chips: 1 }),
  RecordShot: h => ({ type: 'RecordShot', hole: h, club: '7 Iron' }),
  AddNote: h => ({ type: 'AddNote', hole: h, text: 'in the bunker' })
};
const AUTH = {
  none: null,
  open_hole: { kind: 'open_hole' },
  spoken_right: h => ({ kind: 'spoken_hole', quote: `hole ${h}` }),
  spoken_wrong: () => ({ kind: 'spoken_hole', quote: 'hole seven' }),
  answer: { kind: 'answer', promptId: 'p1', quote: 'a bogey' },
  confirmed_yes: { kind: 'confirmed', promptId: 'p1', yes: 'yes' },
  confirmed_right: { kind: 'confirmed', promptId: 'p1', yes: 'right' },
  manual_form: { kind: 'manual' },
  manual_speech: { kind: 'manual' }
};
function attempt(c, ev, authKey, h) {
  const a = typeof AUTH[authKey] === 'function' ? AUTH[authKey](h) : AUTH[authKey];
  const e = { ...ev, target: 'named', ...(a ? { auth: a } : {}) };
  if (ev.type === 'CorrectResult' && c.holeData[h].score == null) e.type = 'RecordResult';
  if (ev.type === 'RecordResult' && c.holeData[h].score != null) e.type = 'CorrectResult';
  const source = { channel: authKey === 'manual_form' ? 'manual' : 'speech' };
  return R.apply(c, { batchId: `b-${authKey}-${ev.type}-${h}`, owner, roundId, events: [e], before: R.beforeImage(c, [e]), cursorBefore: c.cursor, source }, { now: 1 });
}

test('authority table: open hole, closed hole, later open hole, completed round', () => {
  const rows = [];
  for (const [where, mk, h] of [['open', card, 2], ['closed', card, 1], ['later', card, 5], ['complete', () => card({ complete: true }), 9]]) {
    for (const [name, ev] of Object.entries(EVENTS)) for (const authKey of Object.keys(AUTH)) {
      const res = attempt(mk(), ev(h), authKey, h);
      const stroke = ['RecordShot', 'AddStrokes', 'AddNote'].includes(name);
      const closedNow = where === 'closed' || where === 'complete';
      let allowed;
      switch (authKey) {
        case 'none': case 'spoken_wrong': case 'confirmed_right': case 'manual_speech': allowed = false; break;
        case 'open_hole': allowed = where === 'open'; break;
        case 'answer': allowed = !(stroke && closedNow); break;
        default: allowed = true;
      }
      rows.push(`${where} ${name} ${authKey}: ${res.status}${res.reason ? '/' + res.reason : ''}`);
      assert.equal(res.status === 'applied', allowed, rows[rows.length - 1]);
    }
  }
});

test('an event that names no target gets only the open hole', () => {
  const c = card();
  const e = { type: 'RecordShot', hole: 1, club: 'Driver' };
  assert.equal(R.apply(c, { batchId: 'x', owner, roundId, events: [e], before: R.beforeImage(c, [e]), cursorBefore: 2 }).reason, 'closed_hole');
  const named = { ...e, target: 'named' };
  assert.equal(R.apply(c, { batchId: 'y', owner, roundId, events: [named], before: R.beforeImage(c, [named]), cursorBefore: 2 }).reason, 'no_authority');
});
