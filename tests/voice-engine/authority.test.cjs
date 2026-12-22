// Layer 3 (QA-007, QA-008): every event needs authority for its hole. Table-driven: each event kind against each
// kind of authority, on the open hole, a closed hole, a later open hole and after the round is complete.
const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../../web/engine/reducer.js'), H = require('../../web/engine/history.js');
const owner = 'o', roundId = 'R', PARS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(h => [h, 4]));

function card({ complete = false } = {}) {
  const c = R.newCard({ owner, roundId, holes: 9, cursor: 2, pars: PARS });
  c.start = 1; c.holeData[1].score = 4; c.holeData[1].shots = [{ club: 'Driver' }];
  if (complete) { for (let h = 2; h <= 9; h++) c.holeData[h].score = 4; c.cursor = 9; c.complete = true; }
  return c;
}
// A WriteActs event carries the hole's whole next list: what is there now plus the new actions.
let made = 0;
const write = (c, e) => { if (!e.add) return e; const { add, ...x } = e; return { ...x, acts: [...H.actsOf(c.holeData[e.hole]), ...add.map(a => ({ id: `n${++made}`, status: 'counted', at: 1, src: { c: 't', q: '' }, ...a }))] }; };
const EVENTS = {
  RecordResult: h => ({ type: 'RecordResult', hole: h, strokes: 5 }),
  putts: h => ({ type: 'WriteActs', hole: h, add: [{ type: 'putt' }, { type: 'putt' }] }),
  chip: h => ({ type: 'WriteActs', hole: h, add: [{ type: 'chip' }] }),
  shot: h => ({ type: 'WriteActs', hole: h, add: [{ type: 'swing', club: '7 Iron' }] }),
  AddNote: h => ({ type: 'AddNote', hole: h, text: 'in the bunker' })
};
const bare = e => { const { auth, ...r } = e; return r; };
// grant(h, ev): what the engine issues with a question about hole h (and, for a read-back, exactly ev).
const AUTH = {
  none: () => [null],
  open_hole: () => [{ kind: 'open_hole' }],
  spoken_right: h => [{ kind: 'spoken_hole', quote: `hole ${h}` }],
  spoken_numeral_only: h => [{ kind: 'spoken_hole', quote: `${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][h]} putt` }],
  answer_granted: h => [{ kind: 'answer', promptId: 'p1' }, { p1: { type: 'answer', holes: [h], version: 0, closed: [1, 9], expiresAt: 10 } }],
  answer_never_issued: () => [{ kind: 'answer', promptId: 'never' }, {}],
  answer_expired: h => [{ kind: 'answer', promptId: 'p1' }, { p1: { type: 'answer', holes: [h], version: 0, closed: [1, 9], expiresAt: 0 } }],
  answer_other_hole: h => [{ kind: 'answer', promptId: 'p1' }, { p1: { type: 'answer', holes: [h === 3 ? 4 : 3], version: 0, closed: [1, 9], expiresAt: 10 } }],
  confirmed_yes: (h, ev) => [{ kind: 'confirmed', promptId: 'p1', yes: 'yes' }, { p1: { holes: [h], type: 'readback', version: 0, expiresAt: 10, batch: [R.digest(bare(ev))] } }],
  confirmed_other_events: h => [{ kind: 'confirmed', promptId: 'p1', yes: 'yes' }, { p1: { holes: [h], type: 'readback', version: 0, expiresAt: 10, batch: ['00000000'] } }],
  confirmed_right: (h, ev) => [{ kind: 'confirmed', promptId: 'p1', yes: 'right' }, { p1: { holes: [h], type: 'readback', version: 0, expiresAt: 10, batch: [R.digest(bare(ev))] } }],
  manual_form: () => [{ kind: 'manual' }],
  manual_speech: () => [{ kind: 'manual' }]
};
function attempt(c, ev, authKey, h) {
  ev = write(c, ev);
  if (ev.type === 'RecordResult' && c.holeData[h].score != null) ev = { ...ev, type: 'CorrectResult' };
  const [a, grants] = AUTH[authKey](h, ev);
  const e = { ...ev, ...(a ? { auth: a } : {}) };
  const source = { channel: authKey === 'manual_form' ? 'manual' : 'speech' };
  return R.apply(c, { batchId: `b-${authKey}-${ev.type}-${h}`, owner, roundId, events: [e], before: R.beforeImage(c, [e]), cursorBefore: c.cursor, source }, { now: 1, grants });
}

test('authority table: open hole, closed hole, later open hole, completed round', () => {
  for (const [where, mk, h] of [['open', card, 2], ['closed', card, 1], ['later', card, 5], ['complete', () => card({ complete: true }), 9]]) {
    for (const [name, ev] of Object.entries(EVENTS)) for (const authKey of Object.keys(AUTH)) {
      const res = attempt(mk(), ev(h), authKey, h);
      const resultLike = ['RecordResult', 'putts', 'chip'].includes(name);
      let allowed;
      switch (authKey) {
        case 'open_hole': allowed = where === 'open'; break;
        case 'spoken_right': case 'confirmed_yes': case 'manual_form': allowed = true; break;
        case 'answer_granted': allowed = resultLike; break;
        default: allowed = false;
      }
      assert.equal(res.status === 'applied', allowed, `${where} ${name} ${authKey}: ${res.status}${res.reason ? '/' + res.reason : ''}`);
    }
  }
});

test('reducer-only boundary checks from QA-008: invented prompts, "one putt" and navigation are refused', () => {
  const c = card();
  const go = (events, grants) => R.apply(c, { batchId: 'x' + Math.random(), owner, roundId, events, before: R.beforeImage(c, events), cursorBefore: 2, source: { channel: 'speech' } }, { now: 1, grants });
  assert.equal(go([{ type: 'CorrectResult', hole: 1, strokes: 6, auth: { kind: 'answer', promptId: 'never-issued' } }]).status, 'rejected');
  assert.equal(go([{ ...write(c, EVENTS.shot(1)), auth: { kind: 'confirmed', promptId: 'never-issued', yes: 'yes' } }]).status, 'rejected');
  assert.equal(go([{ type: 'CorrectResult', hole: 1, strokes: 6, auth: { kind: 'spoken_hole', quote: 'one putt' } }]).status, 'rejected');
  assert.equal(R.apply(c, { batchId: 'n', owner, roundId, events: [{ type: 'Navigate', from: 2, to: 3 }], before: {}, cursorBefore: 2 }, { now: 1 }).status, 'rejected');
});

test('just_finished: counts only, only for the hole just left, only before any stroke on the new hole', () => {
  const c = card(); c.lastAdvance = { from: 1, to: 2, at: 0 };
  const ev = (type, hole, extra) => ({ ...write(c, { type, hole, ...extra }), auth: { kind: 'just_finished' } });
  const putts = n => ({ add: Array.from({ length: n }, () => ({ type: 'putt' })) });
  const go = (cc, e) => R.apply(cc, { batchId: 'j' + Math.random(), owner, roundId, events: [e], before: R.beforeImage(cc, [e]), cursorBefore: cc.cursor }, { now: 1 });
  assert.equal(go(c, ev('WriteActs', 1, putts(2))).status, 'applied');
  assert.equal(go(c, ev('WriteActs', 1, { add: [{ type: 'swing', club: 'Driver' }] })).status, 'rejected');
  assert.equal(go(c, ev('CorrectResult', 1, { strokes: 6 })).status, 'rejected');
  const later = structuredClone(c); later.holeData[2].shots = [{ club: 'Driver' }];
  assert.equal(go(later, ev('WriteActs', 1, putts(2))).status, 'rejected');
  assert.equal(go(c, ev('WriteActs', 1, putts(5))).status, 'rejected', 'more putts than the score');
});

test('an event with no authority is refused, on any hole', () => {
  const c = card();
  for (const h of [1, 2, 5]) { const e = write(c, EVENTS.shot(h)); assert.equal(R.apply(c, { batchId: 'x', owner, roundId, events: [e], before: R.beforeImage(c, [e]), cursorBefore: 2 }).reason, 'no_authority'); }
});

test('QA-009 D1–D3: an ordinal is not a hole, an answer is not a read-back, and a read-back is spent once', () => {
  const { extraCard } = require('./fixtures.cjs'), run = (events, grants) => {
    const c = extraCard('qa003'), evs = events.map(e => e.type === 'WriteActs' ? { ...e, acts: e.acts } : e);
    const r = R.apply(c, { batchId: '1', owner: c.owner, roundId: c.roundId, events: evs, before: R.beforeImage(c, evs), cursorBefore: c.cursor, source: { channel: 'speech' } }, { now: 1, grants });
    assert.notEqual(r.status, 'applied', JSON.stringify(events)); assert.equal(c.holeData[2].score, 4); assert.equal(H.count(H.actsOf(c.holeData[2])), 0);
  };
  const version = extraCard('qa003').version, fix = (n) => ({ type: 'CorrectResult', hole: 2, strokes: n });
  run([{ ...fix(6), auth: { kind: 'spoken_hole', quote: 'the second from 3 feet' } }], {});
  const p = (batch) => ({ p: { type: 'readback', holes: [2], expiresAt: 10, version, batch: batch.map(e => R.digest(e)) } });
  run([{ ...fix(6), auth: { kind: 'answer', promptId: 'p' } }], p([fix(3)]));
  run([{ ...fix(6), auth: { kind: 'confirmed', promptId: 'p', yes: 'yes' } }], p([fix(3)]));
  const shot = { type: 'WriteActs', hole: 2, acts: [{ id: 'x.1', type: 'swing', status: 'counted', club: '9 Iron', at: 1, src: { c: 'x', q: '' } }] }, yes = { kind: 'confirmed', promptId: 'p', yes: 'yes' };
  run([{ ...shot, auth: yes }, { ...shot, auth: yes }], p([shot]));
});
