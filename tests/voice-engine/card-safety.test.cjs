// QA-010: the card may only change in the way the golfer heard, was allowed to, and can take back.
// Every case is checked on the stored card. The words are ones the engine already understood; none of this is wording.
const test = require('node:test'), assert = require('node:assert/strict');
const fc = require('fast-check');
const R = require('../../web/engine/reducer.js'), H = require('../../web/engine/history.js'), S = require('../../web/engine/store.js'), DL = require('../../web/engine/delta.js');
const { createEngine } = require('../../web/engine/engine.js');
const { play, show } = require('./qa009/harness.cjs');
const PARS = Object.fromEntries([4, 4, 3, 5, 4, 4, 3, 4, 5].map((p, i) => [i + 1, p]));
const run = async (line, o) => play(line.split(' -> '), { settle: true, ...o });

// ------------------------------------------------------------------ QA-010's probes
const PROBES = [
  // the read-back names what changes
  ['a retold drive is one drive', 'driver 247 yards -> I think I made par with driver 247 yards two putts -> yes', '1 Driver 247, P2, score 4 @2'],
  ['same, with nothing in doubt (M13, M17)', 'driver 257 yards in the fairway -> driver 257 yards in the fairway two putts made par', '1 Driver 257 lie=fairway, P2, score 4 @2'],
  ['without a distance a repeat is asked about', 'driver -> I hit driver, two putts and made par -> yes', '1 Driver, Driver, P2, score 4 @2', 'a second Driver'],
  ['and "no" keeps the rest', 'driver -> I hit driver, two putts and made par -> no', '1 Driver, P2, score 4 @2'],
  // an early mulligan call is on the card
  ['"no" takes an early mulligan back', 'driver -> taking a mulligan -> no -> I hit my 7 iron -> par', '1 Driver, 7 Iron, score 4 @2'],
  ['so does changing your mind', 'driver 224 -> taking a mulligan -> I changed my mind -> I hit my 8 iron -> par', '1 Driver 224, 8 Iron, score 4 @2'],
  ['undo takes back the call, not the shot before it', 'I hit driver -> I hit a 7 iron -> taking a mulligan -> undo -> I hit a wedge -> par', '1 Driver, 7 Iron, Wedge, score 4 @2'],
  ['a call that is not taken back still works', 'driver -> taking a mulligan -> I hit my 7 iron -> par', '1 Driver, 7 Iron *, score 4 @2'],
  ['a call nobody used ends with the hole', 'driver -> taking a mulligan -> par -> driver', '1 Driver, score 4 + 2 Driver @2'],
  // a second capture of the same words is a second swing until the golfer says otherwise
  ['"again" is another swing', 'I hit my 7 iron 142 yards -> I hit my 7 iron 142 yards again -> no -> par', '1 7 Iron 142, 7 Iron 142, score 4 @2', 'mulligan'],
  ['so is the same drive twice', 'driver 225 -> driver 225 -> yes', '1 Driver 225, Driver 225 * @1', 'mulligan'],
  // strokes that disagree with their score
  ['"no" drops the score, not the strokes', 'driver 244 yards 9 iron 120 yards two putts birdie -> no -> I made par', '1 Driver 244, 9 Iron 120, P2, score 4 @2'],
  ['undo drops the strokes', 'driver 244 yards 9 iron 120 yards two putts birdie -> undo -> I made par', '1 score 4 @2'],
  ['telling the hole again replaces them', 'driver 244 yards 9 iron 120 yards two putts birdie -> driver 244 yards 9 iron 120 yards one putt birdie', '1 Driver 244, 9 Iron 120, P1, score 3 @2'],
  ['playing on keeps them', 'driver 244 yards 9 iron 120 yards two putts birdie -> I chipped', '1 Driver 244, 9 Iron 120, C1, P2 @1'],
  // a hole never closes over strokes that are waiting
  ['the score places them here (T42)', 'driver 247 into trees -> six iron 91 back onto the fairway -> five wood 203 into rough -> sand wedge 68 up on the green -> two putts -> bogey on the first', '1 Driver 247 lie=trees, 6 Iron 91 lie=fairway, 5 Wood 203 lie=rough, Sand Wedge 68 lie=green, P2 [made=false madeGuess / made=true], score 6 @2', null, { pars: { 1: 5 } }],
  ['or on the next hole', 'driver -> I hit my 7 iron -> two putts -> I hit driver -> par on the first', '1 Driver, 7 Iron, P2, score 4 + 2 Driver @2'],
  ['otherwise it asks: here', 'driver -> I hit my 7 iron -> I hit a 5 wood -> I hit a wedge -> five on the first -> hole one', '1 Driver, 7 Iron, 5 Wood, Wedge, score 5 @2', 'Was 5 Wood and Wedge on hole 1 or hole 2?'],
  ['or there', 'driver -> I hit my 7 iron -> I hit a 5 wood -> I hit a wedge -> five on the first -> hole two', '1 Driver, 7 Iron, score 5 + 2 5 Wood, Wedge @2', 'Was 5 Wood and Wedge on hole 1 or hole 2?'],
  ['a summary of putts that wait is not more putts', 'driver -> I hit my 7 iron -> I hit a 5 wood -> I hit a wedge -> two putts -> two putts -> six on the first -> two putts', '1 Driver, 7 Iron, 5 Wood, Wedge, P2, score 6 @2'],
  ['skipping the hole takes them along', 'driver -> I hit my 7 iron -> I hit a 5 wood -> skip this one', '1 Driver, 7 Iron + 2 5 Wood @2'],
  // Undo opens the question again
  ['undo of a mulligan answer asks again', 'I hit driver -> I hit driver -> yes -> undo -> yes -> par', '1 Driver, Driver *, score 4 @2'],
  // which hole
  ['"that hole" with a new shot just after a score (A19)', 'I made par -> I hit a driver on that hole -> hole one', '1 Driver, score 4 @2', 'Hole 1 or hole 2?'],
  ['a denial does not throw away a score on a named hole', 'Par, thank god -> no hole seven was par', '7 score 3 @1', undefined, { settle: false }]
];
for (const [name, line, want, heard, o] of PROBES) test(`QA-010: ${name}`, async () => {
  const out = await run(line, o), said = out.map(x => x.result.say || '').join(' | ');
  assert.equal(show(out.at(-1).card).replace(/ madeGuess/g, ''), want.replace(/ madeGuess/g, '').replace(' [made=false / made=true]', ''), said);
  if (heard) assert.ok(said.includes(heard), said);
});

// ------------------------------------------------------------------ direct probes
async function closed() { return (await run('driver -> par')).at(-1).card; }
function tryIt(card, events, grants = {}, before) {
  const was = JSON.stringify(card), r = R.apply(card, { batchId: 'x', owner: card.owner, roundId: card.roundId, events, before: before || R.beforeImage(card, events), cursorBefore: card.cursor, source: { channel: 'speech' } }, { now: 1, grants });
  assert.equal(JSON.stringify(card), was); return r;
}
test('QA-010: the five direct reducer probes are refused', async () => {
  const c = await closed(), [d] = H.actsOf(c.holeData[1]), g = (o) => ({ p: { type: 'answer', holes: [1], version: c.version, expiresAt: 100, strokes: [], closed: [], ...o } }), answer = { kind: 'answer', promptId: 'p' };
  assert.equal(tryIt(c, [{ type: 'WriteActs', hole: 1, acts: [], auth: answer }], g()).reason, 'removes_a_stroke');
  assert.equal(tryIt(c, [{ type: 'WriteActs', hole: 1, acts: [{ ...d, status: 'replay' }], auth: { kind: 'just_finished' } }]).reason, 'not_just_finished');
  assert.equal(tryIt(c, [{ type: 'CorrectResult', hole: 1, strokes: 6, auth: answer }], g({ version: c.version - 1, closed: [1] })).reason, 'card_changed');
  assert.equal(tryIt(c, [{ type: 'CorrectResult', hole: 1, strokes: 6, auth: { kind: 'spoken_hole', quote: 'hole 2 was 1' } }]).reason, 'unproven_hole');
  assert.equal(tryIt(c, [{ type: 'WriteActs', hole: 2, acts: [d], auth: { kind: 'open_hole' } }]).reason, 'stroke_in_two_places');
  // the same batch may not smuggle a changed stroke through a move, or drop it on the way
  assert.equal(tryIt(c, [{ type: 'WriteActs', hole: 2, acts: [{ ...d, club: 'Putter' }], auth: { kind: 'open_hole' } }]).reason, 'moved_stroke_changed');
});

// Every kind of change to a stroke against every kind of permission. y = allowed.
test('permission covers the kind of change, not just the hole', () => {
  const act = (id, type, o) => ({ id, type, status: 'counted', at: 1, src: { c: 'c', q: '' }, ...(type === 'swing' ? { club: '7 Iron' } : {}), ...o });
  const make = (isClosed) => {
    const c = R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars: PARS });
    if (!isClosed) c.holeData[1] = H.view(c.holeData[1], [act('s', 'swing'), act('p', 'putt'), act('w', 'swing', { club: '5 Wood', status: 'unresolved', why: 'hole' })]);
    else { c.holeData[1] = H.view({ ...c.holeData[1], score: 6 }, [act('s', 'swing'), act('p', 'putt')]); c.cursor = 2; c.lastAdvance = { from: 1, to: 2, at: 1 }; }
    return c;
  };
  const CHANGES = {
    'add a swing': l => [...l, act('n', 'swing')], 'add a putt': l => [...l, act('n', 'putt')],
    'remove a swing': l => l.filter(a => a.id !== 's'), 'remove a putt': l => l.filter(a => a.id !== 'p'),
    'change a club': l => l.map(a => a.id === 's' ? { ...a, club: '8 Iron' } : a), 'free a swing': l => l.map(a => a.id === 's' ? { ...a, status: 'replay' } : a),
    'settle a waiting swing': l => l.map(a => { if (a.id !== 'w') return a; const { why, ...x } = a; return { ...x, status: 'counted' }; })
  };
  const grant = (o) => ({ p: { type: 'answer', holes: [1], version: 0, expiresAt: 9, closed: [], strokes: [], ...o } }), answer = { kind: 'answer', promptId: 'p' };
  const HOW = { //                                    add swing, putt | remove swing, putt | club | free | settle
    'open hole, unnamed': [false, { kind: 'open_hole' }, {}, 'yy ny y y y'],
    'closed hole, unnamed': [true, { kind: 'open_hole' }, {}, 'nn nn n n -'],
    'closed hole, named': [true, { kind: 'spoken_hole', quote: 'hole 1' }, {}, 'yy ny y n -'],
    'answer about the waiting swing': [false, answer, grant({ strokes: ['w'] }), 'ny nn n n y'],
    'answer about nothing on the card': [false, answer, grant(), 'ny nn n n n'],
    'answer to "how many putts?"': [false, answer, grant({ recount: true }), 'ny ny n n n'],
    'just finished': [true, { kind: 'just_finished' }, {}, 'ny nn n n -'],
    'yes to something else': [false, { kind: 'confirmed', promptId: 'p', yes: 'yes' }, { p: { type: 'readback', holes: [1], version: 0, expiresAt: 9, batch: ['0'] } }, 'nn nn n n n'],
    'form, but spoken': [false, { kind: 'manual' }, {}, 'nn nn n n n']
  };
  for (const [how, [isClosed, auth, grants, row]] of Object.entries(HOW)) Object.entries(CHANGES).forEach(([what, change], k) => {
    const want = row.replace(/ /g, '')[k]; if (want === '-') return;
    const c = make(isClosed), r = tryIt(c, [{ type: 'WriteActs', hole: 1, acts: change(H.actsOf(c.holeData[1])), auth }], grants);
    assert.equal(r.status === 'applied', want === 'y', `${how}: ${what} → ${r.status} ${r.reason || ''}`);
  });
});

test('no route may close a hole over strokes that are waiting', async () => {
  const c = (await run('driver -> I hit my 7 iron -> I hit a 5 wood')).at(-1).card;
  for (const auth of [{ kind: 'open_hole' }, { kind: 'spoken_hole', quote: 'hole 1' }]) for (const e of [{ type: 'RecordResult', strokes: 6 }, { type: 'SkipHole' }, { type: 'PendingResult', relative: 1 }])
    assert.equal(tryIt(c, [{ ...e, hole: 1, auth }]).reason, 'unplaced_strokes');
});

test('the form places waiting strokes too', async () => {
  for (const [score, want] of [[3, '1 Driver, 7 Iron, 5 Wood, score 3 @2'], [5, '1 Driver, 7 Iron, score 5 + 2 5 Wood @2']]) {
    const start = (await run('driver -> I hit my 7 iron -> I hit a 5 wood')).at(-1).card, store = S.memoryStore(); store.put(start);
    const e = createEngine({ store, owner: start.owner, roundId: start.roundId, now: () => 2e6 });
    await e.handle({ id: 'm', owner: start.owner, roundId: start.roundId, channel: 'manual', hole: 1, fields: { score }, startedAt: 1 });
    assert.equal(show(await store.load(start.owner, start.roundId)), want);
  }
});

// ------------------------------------------------------------------ cards from an older version
function oldCard(holes, cursor) {
  const c = R.newCard({ owner: 'tester', roundId: 'R', holes: 9, pars: PARS }); c.schema = 1; c.cursor = cursor;
  for (const [n, h] of Object.entries(holes)) c.holeData[n] = { ...c.holeData[n], ...h };
  return c;
}
const wedgeChip = { score: 4, shots: [{ club: 'Driver' }, { club: '9 Iron' }, { club: 'Sand Wedge' }], chips: 1, putts: 1 };
test('old card: a chip that was stored twice becomes one chip, and play goes on', async () => {
  const out = await play(['I made par'], { start: () => oldCard({ 1: wedgeChip }, 2) }), c = out.at(-1).card;
  assert.equal(show(c), '1 Driver, 9 Iron, C1 [club=Sand Wedge], P1, score 4 + 2 score 4 @3'); assert.equal(c.schema, H.SCHEMA);
});
test('old card: strokes that fit are kept as they are', async () => {
  const c = (await play(['I made par'], { start: () => oldCard({ 1: { ...wedgeChip, score: 5 } }, 2) })).at(-1).card;
  assert.equal(show(c), '1 Driver, 9 Iron, Sand Wedge, C1, P1, score 5 + 2 score 4 @3');
});
test('old card: a hole that contradicts itself is set apart and can be fixed', async () => {
  const bad = { score: 3, shots: [{ club: 'Driver' }, { club: '9 Iron' }], putts: 3 };
  const out = await play(['I made par', 'hole one was a five', 'yes'], { start: () => oldCard({ 1: bad }, 2) });
  assert.equal(out[0].card.holeData[2].score, 4); assert.equal(out[0].card.holeData[1].legacy, true); assert.equal(out[0].card.holeData[1].putts, 3);
  assert.equal(out.at(-1).card.holeData[1].score, 5, out.map(x => x.result.say).join(' | ')); assert.equal(out.at(-1).card.holeData[1].legacy, undefined);
});
test('old card: converting is done once, and an old save can still be undone', () => {
  const c = oldCard({ 1: { shots: [{ club: 'Driver' }] } }, 1);
  c.applied.b = { digest: 'x', version: 1, inverse: { holes: { 1: { par: 4, shots: [] } }, cursor: 1, start: 1, lastAdvance: null, complete: false }, after: { holes: { 1: JSON.parse(JSON.stringify(c.holeData[1])) }, cursor: 1, start: 1, complete: false } };
  c.log.push('b'); c.version = 1;
  const m = H.migrate(c); assert.equal(H.migrate(m), m); assert.equal(H.actsOf(m.holeData[1])[0].id, 'old-1-1');
  const u = R.undo(m, { batchId: 'b', undoId: 'u', owner: 'tester', now: 1 }); assert.equal(u.status, 'applied'); assert.deepEqual(u.card.holeData[1].shots, []);
});

// ------------------------------------------------------------------ random sessions
// [words, strokes they tell]. Only words the engine understands: this is about the card.
const SAY = [['driver 240', 1], ['driver', 1], ['I hit driver again', 1], ['I hit my 7 iron 142 yards', 1], ['7 iron', 1], ['I hit a 5 wood', 1], ['9 iron on the green', 1], ['sand wedge', 1], ['I chipped', 1], ['two putts', 2], ['one putt', 1],
  ['missed the putt', 1], ['penalty stroke', 1], ['driver 240 7 iron 142 yards two putts par', 4], ['driver 240 yards, two putts, bogey', 3], ['driver 7 iron two putts birdie', 4], ['I think I made par with driver two putts', 3],
  ['par', 0], ['bogey', 0], ['six', 0], ['par on hole one', 0], ['bogey on the second', 0], ['I made a four', 0], ['taking a mulligan', 0], ['that was a mulligan', 0], ['yes', 0], ['yes', 0], ['no', 0], ['no', 0], ['undo', 0],
  ['hole one', 0], ['hole two', 0], ['next hole', 0], ['skip this one', 0], ['actually that was an 8 iron', 1], ['I changed my mind', 0]];
const strokesOf = (c) => Object.entries(c.holeData).flatMap(([n, h]) => H.actsOf(h).map(a => ({ ...a, hole: n })));
const count = (text, re) => (text.match(re) || []).length;

test('2,000 random sessions: what is said is what is saved, nothing waits on a closed hole, nothing is lost in silence, Undo is exact', async () => {
  await fc.assert(fc.asyncProperty(fc.array(fc.constantFrom(...SAY), { minLength: 3, maxLength: 12 }), async (session) => {
    const store = S.memoryStore(); store.put(R.newCard({ owner: 'o', roundId: 'R', holes: 9, pars: PARS }));
    let t = 1e6, n = 0; const e = createEngine({ store, owner: 'o', roundId: 'R', now: () => t }), load = () => store.load('o', 'R');
    const turn = async (text, channel = 'speech') => { t += 4000; const r = await e.handle({ id: 'c' + (++n), owner: 'o', roundId: 'R', channel, text, startedAt: t - 1, promptId: e.pending ? e.pending.id : null }); if (r.promptId) { t += 500; e.armPrompt(r.promptId); } return r; };
    let readBack = null; const trail = [];
    for (const [text, told] of session) {
      const before = await load(), r = await turn(text), after = await load(), said = r.say || ''; trail.push(`${text} => ${r.kind}/${r.reason} "${said}" ${show(after)}`);
      const why = '\n' + trail.join('\n');
      assert.equal(R.invariant(after), null, why); assert.notEqual(r.kind, 'reject:' + r.reason);
      for (const h of Object.values(after.holeData)) if (R.isClosed(h)) assert.ok(!H.waiting(H.actsOf(h)), 'waiting on a closed hole' + why);
      // Every stroke whose place or standing changed is in the words, the right number of times.
      const was = new Map(strokesOf(before).map(a => [a.id, a])), is = strokesOf(after), ids = new Set(is.map(a => a.id));
      const moved = is.filter(a => a.type !== 'mulligan' && (!was.has(a.id) || was.get(a.id).status !== a.status || was.get(a.id).hole !== a.hole)), gone = [...was.values()].filter(a => a.type !== 'mulligan' && !ids.has(a.id));
      const tally = moved.filter(a => a.why === 'tally'), changed = [...moved.filter(a => a.why !== 'tally' && a.why !== 'next'), ...gone.filter(a => a.why !== 'tally')];
      if (tally.length) assert.match(said, /I count \d+ strokes|What did you make/, why);
      for (const club of new Set(changed.map(a => a.club).filter(Boolean))) assert.ok(count(said, new RegExp(club, 'g')) >= changed.filter(a => a.club === club && a.type === 'swing').length, `${club} not spoken` + why);
      for (const type of ['putt', 'chip']) { const k = changed.filter(a => a.type === type).length; if (k) assert.ok(new RegExp(`\\b(?:${k === 1 ? '1 |another |last |holding |off |and |' : ''}${k} (?:more )?|)${type}`, 'i').test(said), `${k} ${type} not spoken` + why); }
      for (const a of changed.filter(a => a.type === 'swing' && a.status === 'counted' && a.club)) if (H.actsOf(after.holeData[a.hole]).filter(x => x.club === a.club && x.type === 'swing' && x.status !== 'unresolved').indexOf(H.actsOf(after.holeData[a.hole]).find(x => x.id === a.id)) > 0) assert.match(said, /second|third|fourth|fifth|sixth|\dth|nother|again|ack-to-back|holding|Holding/, 'repeat not called one' + why);
      // A yes saves exactly the words it was given.
      if (readBack && r.reason === 'confirmed') assert.ok(said.startsWith(readBack), `heard "${readBack}"` + why);
      readBack = r.kind === 'confirm' ? said.slice(0, said.indexOf('?')).replace(/^.*(?:Saved|hole \d)\. /, '') : null;
      // Strokes that were told are on the card, or the golfer hears about it.
      if (told && ids.size < was.size + told) assert.ok(said, 'strokes dropped in silence' + why);
    }
    // Take everything back, one step at a time.
    for (let k = 0; k < 60; k++) {
      const c = await load(), id = [...c.log].reverse().find(x => c.applied[x] && !c.applied[x].undone && !c.applied[x].undoOf); if (!id) break;
      const want = c.applied[id].inverse, r = await turn('', 'undo'), now = await load();
      assert.equal(r.reason, 'undo', trail.join('\n') + JSON.stringify(r)); for (const [h, img] of Object.entries(want.holes)) assert.deepEqual(now.holeData[h], img); assert.equal(now.cursor, want.cursor);
      const waits = H.unresolved(H.actsOf(now.holeData[now.cursor])).length > 0; assert.equal(!!r.promptId, waits && !now.complete, 'question not open again\n' + trail.join('\n'));
    }
    assert.equal(strokesOf(await load()).length, 0);
  }), { numRuns: 2000, includeErrorInReport: true });
});
