// One stroke grammar for single shots and whole-hole recaps (Ben, 2026-12-22): how it was struck, the club, how far,
// and where it finished. Hard gates: no wrong score, hole, club, lie or putt distance is ever stored; Ben's own
// recap saves with no question; every hole here is read right in the phone's unpunctuated form.
const test = require('node:test'), assert = require('node:assert/strict');
const { replay } = require('./replay.cjs');
const { holes } = require('./recaps.json');
const PARS = { 1: 4, 2: 4, 3: 3, 4: 5, 5: 4, 6: 4, 7: 3, 8: 4, 9: 5 };
const key = (s) => [s.club ?? '', s.total ?? '', s.strike ?? '', s.lie ?? '', s.miss ?? '', s.pinFt ?? ''].join('|');

for (const h of holes) test(`strokes: ${h.id}`, async () => {
  const { card, turns, questions } = await replay({ settle: true, pars: { ...PARS, 1: h.par || 4 }, turns: h.turns });
  const n = h.hole || 1, got = card.holeData[n], trace = turns.map(t => `${t.text}\n   => ${t.kind}/${t.reason} ${t.say}`).join('\n') + `\n${JSON.stringify(got)}`;
  if (!h.allowQuestion) assert.equal(questions.length, 0, trace);
  for (const [k, o] of Object.entries(card.holeData)) if (Number(k) !== n) assert.ok(o.score == null && !(o.shots || []).length && !o.putts, `hole ${k} touched\n${trace}`);
  if (h.empty) { assert.ok(got.score == null && !got.shots.length && !got.putts && !got.chips, trace); return; }
  if (h.noScore) { assert.equal(got.score, undefined, trace); return; }
  if (h.allowQuestion && got.score == null) return;
  assert.equal(got.score, h.score, trace);
  if (h.shots) assert.deepEqual(got.shots.map(key), h.shots, trace);
  if ('putts' in h) assert.equal(got.putts ?? null, h.putts, trace);
  if ('chips' in h) assert.equal(got.chips, h.chips, trace);
  if (h.puttsFrom) assert.deepEqual(got.puttLog.map(p => p.from), h.puttsFrom, trace);
});

// Every word of a class must work in every slot: generated start x club x distance x end, no punctuation.
const L = require('../../web/engine/lexicon.js'), SH = require('../../web/engine/shots.js'), A = require('../../web/engine/analyze.js');
test('any strike word, club, distance and ending combine; two shots in one breath stay two shots', () => {
  const CLUBS = [['driver', 'Driver'], ['7 iron', '7 Iron'], ['three wood', '3 Wood'], ['sand wedge', 'Sand Wedge'], ['56 degree wedge', '56 Degree Wedge']];
  const ENDS = [['in the rough', { lie: 'rough' }], ['short of the green', { miss: 'short' }], ['on the green 15 feet from the pin', { lie: 'green', pinFt: 15 }],
    ['into the bunker over the green', { lie: 'bunker', miss: 'long' }], ['bunker over the green', { lie: 'bunker', miss: 'long' }], ['in the fairway', { lie: 'fairway' }], ['into the water', { lie: 'water' }]];
  const bad = []; let n = 0;
  for (const v of SH.STRIKE_WORDS.filter(v => !['cut', 'pulled', 'blasted', 'dug', 'chunk'].includes(v)).concat('hit')) for (const [c, club] of CLUBS) for (const d of ['', ' 150', ' about 150 yards']) for (const [e, end] of ENDS) for (const lead of ['I ', '']) {
    const say = `${lead}${v} my ${c}${d} ${e}`, two = `${say} then I hit my 9 iron on the green`; n += 2;
    const want = { club, total: d ? 150 : undefined, strike: SH.SWING.get(v) || undefined, ...end };
    for (const [text, count] of [[say, 1], [two, 2]]) {
      const s = A.analyze(text).shots, g = s[0] && { club: s[0].club, total: s[0].total, ...s[0].detail };
      if (s.length !== count || !g || ['club', 'total', 'strike', 'lie', 'miss', 'pinFt'].some(k => g[k] !== want[k]) || (count === 2 && (s[1].club !== '9 Iron' || s[1].detail.lie !== 'green'))) bad.push(text);
    }
  }
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length} of ${n}`);
});

test('plans, regrets, other players and questions never become shots', () => {
  for (const lead of ["I'm gonna", 'I should have', 'I wish I had', "I didn't", 'I want to', 'let me', 'he', 'my buddy', 'you', 'they', "I'm about to", 'I might', 'I could have'])
    for (const v of ['hit', 'crushed', 'chunked']) for (const e of ['in the rough', 'short of the green', '']) {
      const text = `${lead} ${v} my 7 iron ${e}`.trim(); const f = A.analyze(text);
      if (['he', 'my buddy', 'you', 'they'].includes(lead)) { const g = A.analyze(text.replace('my 7', 'a 7')); assert.equal(g.shots.length, 0, text); continue; }
      // The club said right before the shot is announced: held on the card, never counted by itself (Ben's log, 2026-12-24).
      if (!e && v === 'hit' && ["I'm gonna", "I'm about to", 'let me'].includes(lead)) { assert.equal(f.announced, '7 Iron', text); continue; }
      assert.equal(f.shots.length, 0, text);
    }
});

test('voice fixes: undo that, make that another club, putts after the score', async () => {
  const a = await replay({ settle: true, pars: PARS, turns: ['7 iron short of the green', 'make that a 6 iron', 'not the 6 iron the 8 iron'] });
  assert.deepEqual(a.card.holeData[1].shots.map(key), ['8 Iron||||short|']);
  const b = await replay({ settle: true, pars: PARS, turns: ['bogey', 'driver in the fairway', 'undo that', 'undo'] });
  assert.equal(b.card.holeData[1].score, undefined); assert.equal(b.card.cursor, 1); assert.equal(b.card.holeData[2].shots.length, 0);
  const c = await replay({ settle: true, pars: PARS, turns: ['driver 8 iron on the green par', 'four putts'] });
  assert.equal(c.card.holeData[1].putts, undefined); assert.equal(c.questions.length, 1);
});

test('fairway, green in regulation and sand come from what was said, and stay blank otherwise', async () => {
  const R = require('../../web/engine/reducer.js'), stats = async (...turns) => R.holeStats((await replay({ settle: true, pars: PARS, turns })).card.holeData[1]);
  const full = await stats(holes[0].turns[0]);
  assert.deepEqual([full.fairway, full.gir, full.sand, full.putts.map(p => p.from)], [true, false, 1, [25, 3]]);
  assert.deepEqual(await stats('driver', 'bogey').then(s => [s.fairway, s.gir]), [null, null]);
  assert.deepEqual(await stats('fatted my 7 iron short of the green').then(s => [s.fairway, s.gir]), [null, null]);
  assert.deepEqual(await stats('driver in the rough 8 iron on the green two putts par').then(s => [s.fairway, s.gir]), [false, true]);
});
