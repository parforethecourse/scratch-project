'use strict';
// Round day, 2026-12-29 (Ben plays Lake Junaluska). Each item of Ben's list, with the whole saved card checked. "Start" is driver 240,
// then gap wedge 60, on hole 1 (300-yard par 4, White).
const test = require('node:test'), assert = require('node:assert/strict');
const { go } = require('./round-day/go.cjs'), { show } = require('./qa009/harness.cjs');
const S = 'driver 240 > gap wedge 60 > ', CLUBS = '1 Driver 240, Gap Wedge 60';
const run = (cases) => { for (const [said, want, asks] of cases) test(said, async () => { const x = (await go(said.split(' > '))).at(-1); assert.equal(show(x.card), want, x.say); assert.equal(x.asks, !!asks, x.say); }); };

// 1. The middle putt was lost: the logged yards reach the hole, so the putt talk is about putts, not where the wedge stopped.
run([
  [S + '20 footer then 6 feet then tapped in from 2 feet', CLUBS + ', P3 [from=20 made=false / from=6 made=false / from=2 made=true], score 5 @2'],
  [S + '20 feet then made it from 3', CLUBS + ', P2 [from=20 made=false / from=3 made=true], score 4 @2'],
  [S + 'from 20 feet then made it from 3', CLUBS + ', P2 [from=20 made=false / from=3 made=true], score 4 @2'],
  [S + '22 feet then 5 feet then made it from 1', CLUBS + ', P3 [from=22 made=false / from=5 made=false / from=1 made=true], score 5 @2'],
  // a real approach still stops where it was said to
  ['driver 240 > gap wedge 60 to 20 feet > two putts', '1 Driver 240, Gap Wedge 60 pinFt=20, P2 [from=20 made=false inferred=true / made=true], score 4 @2'],
  [S + '20 feet', CLUBS + ' pinFt=20 @1'],
  // distances that cannot both be right: nothing is saved
  [S + 'first putt from 20 feet left it 6 feet then tapped in from 2', CLUBS + ' @1'],
  ['driver 240 > gap wedge 60 to 20 feet > made it from 3', CLUBS + ' pinFt=20 @1'],
  ['driver 240 > 7 iron > 20 feet then made it from 3', '1 Driver 240, 7 Iron @1'],
  ['driver 240 > gap wedge 60 to 20 feet > two putts from 22 and 3', '1 Driver 240, Gap Wedge 60 pinFt=20, P2 [from=22 made=false / from=3 made=true], score 4 @2'],
]);

// These must save exactly as they did before tonight.
run([
  [S + "2 putts, first from 20 feet then made a 3' to end the hole", CLUBS + ', P2 [from=20 made=false / from=3 made=true], score 4 @2'],
  [S + 'first putt from 20 feet made the next one from 3', CLUBS + ', P2 [from=20 made=false / from=3 made=true], score 4 @2'],
  [S + 'two putts > RELOAD > bogey', CLUBS + ', P2, score 4 @2', true],
]);

// 2. Putt distances given as bare numbers, with no commas, were dropped and nobody was told.
run([
  [S + 'three putts from 30 6 and 2 for bogey', CLUBS + ', P3 [from=30 made=false / from=6 made=false / from=2 made=true], score 5 @2'],
  [S + 'three putts from 30 6 and 2', CLUBS + ', P3 [from=30 made=false / from=6 made=false / from=2 made=true], score 5 @2'],
  [S + 'three putts from 30, 6 and 2', CLUBS + ', P3 [from=30 made=false / from=6 made=false / from=2 made=true], score 5 @2'],
  [S + 'two putts from 50 4', CLUBS + ', P2 [from=50 made=false / from=4 made=true], score 4 @2'],
  [S + 'three putts 18 3 1', CLUBS + ', P3 [from=18 made=false / from=3 made=false / from=1 made=true], score 5 @2'],
  ['driver 240 > 7 iron 165 two putts from 20 and 3', '1 Driver 240, 7 Iron 165, P2 [from=20 made=false / from=3 made=true], score 4 @2'],
]);

// Wrong saves the 50 recaps found: a tap-in told after a longer putt is another putt.
run([
  [S + 'putted from 12 feet, tapped in', CLUBS + ', P2 [from=12 made=false / made=true], score 4 @2'],
  [S + 'two putts, first from 16, then a tap in', CLUBS + ', P2 [from=16 made=false / made=true], score 4 @2'],
  [S + '40 footer then 8 feet then tapped in', CLUBS + ', P3 [from=40 made=false / from=8 made=false / made=true], score 5 @2'],
  [S + '8 foot putt missed, tapped in', CLUBS + ', P2 [from=8 made=false / made=true], score 4 @2'],
  [S + 'two putts, made the tap in', CLUBS + ', P2 [made=false / made=true], score 4 @2'],
]);

// 50 two- and three-putt recaps written before items 1 and 2 were fixed (round-day/recaps-50.json). Wrong must be 0, said right
// after the recap and again once the next tee shot is told with any question left unanswered.
test('50 recaps: no wrong number saved', async () => {
  const { grade } = require('./round-day/grade.cjs'), J = require('./round-day/recaps-50.json'), now = {}, then = {}, wrong = [], held = [];
  for (const [said, want] of J.recaps) {
    const x = await go(['driver 240', 'gap wedge 60', said, '7 iron 165']), a = grade(x[2].card.holeData[1], x[2].asks, want), b = grade(x[3].card.holeData[1], false, want);
    now[a.grade] = (now[a.grade] || 0) + 1; then[b.grade] = (then[b.grade] || 0) + 1;
    if (a.grade === 'wrong' || b.grade === 'wrong') wrong.push(`${said}: ${a.why || b.why}`);
    if (x[3].card.holeData[2].shots.length !== 1) held.push(said); // held for "save it" (Ben's rule for memos with other words), not saved anywhere
  }
  console.log('# 50 recaps', JSON.stringify(now), 'then next tee shot', JSON.stringify(then), 'tee shot held on hole 1:', JSON.stringify(held));
  assert.deepEqual(wrong, []);
});

// 3. A shot that could fill the gap on the hole just finished is asked about and kept aside, counted on neither hole, until the hole
// is said. An unanswered question or a reload does not lose it.
const PW = 'driver 180 > two putts > pitching wedge 120', SW = 'driver 240 > two putts > sand wedge 30';
run([
  [PW, '1 Driver 180, P2, waiting Pitching Wedge @1', true],
  [PW + ' > yes', '1 Driver 180, Pitching Wedge 120, P2, score 4 @2'],
  [PW + ' > no', '1 Driver 180, P2 + 2 Pitching Wedge 120 @2'],
  [PW + ' > hole 2', '1 Driver 180, P2 + 2 Pitching Wedge 120 @2'],
  [PW + ' > 7 iron 165', '1 Driver 180, P2, waiting Pitching Wedge + 2 7 Iron 165 @2'],
  [PW + ' > 7 iron 165 > two putts > hole 1', '1 Driver 180, Pitching Wedge 120, P2, score 4 + 2 7 Iron 165, P2, score 3 @3'],
  [PW + ' > RELOAD > yes', '1 Driver 180, Pitching Wedge 120, P2, score 4 @2'],
  [PW + ' > RELOAD > no', '1 Driver 180, P2 + 2 Pitching Wedge 120 @2'],
  [PW + ' > RELOAD > 7 iron 165', '1 Driver 180, P2, waiting Pitching Wedge + 2 7 Iron 165 @2'],
  [PW + ' > two putts > hole 2', '1 Driver 180, P2 + 2 Pitching Wedge 120, P2 @2', true],
  [SW, '1 Driver 240, P2, waiting Sand Wedge @1', true],
  [SW + ' > yes', '1 Driver 240, Sand Wedge 30, P2, score 4 @2'],
  [SW + ' > 7 iron 165 > RELOAD > hole 1', '1 Driver 240, Sand Wedge 30, P2, score 4 + 2 7 Iron 165 @2'],
  // a shot too long for the gap is the next tee shot, as before
  ['driver 240 > two putts > 7 iron 165', '1 Driver 240, P2 + 2 7 Iron 165 @2'],
  ['two putts > 7 iron 165', '1 P2 + 2 7 Iron 165 @2'],
]);

// 4. "No" and the left-out shot in one breath score the hole as "no" and then the shot do.
const NO = '1 Driver 240, Gap Wedge 60, P2, score 4 @2';
run([
  ['driver 240 > two putts > no gap wedge 60', NO],
  ['driver 240 > two putts > no, gap wedge 60', NO],
  ['driver 240 > two putts > no I hit gap wedge 60', NO],
  ['driver 240 > two putts > no > gap wedge 60', NO],
  ['driver 240 > two putts > no gap wedge 60 > 7 iron 165', '1 Driver 240, Gap Wedge 60, P2, score 4 + 2 7 Iron 165 @2'],
  ['driver 240 > two putts > no gap wedge 60 > undo', CLUBS + ' @1'],
]);

// 5. A reload before the yes or no is answered. The question is worked out again from the saved card.
const OPEN = S + 'first putt from 20 feet second putt from 3 feet', HOLE1 = CLUBS + ', P2 [from=20 made=false / from=3], score 4';
run([
  [OPEN + ' > RELOAD > 7 iron 165 > two putts from 30 and 2', HOLE1 + ' + 2 7 Iron 165, P2 [from=30 made=false / from=2 made=true], score 3 @3'],
  [OPEN + ' > 7 iron 165 > two putts from 30 and 2', HOLE1 + ' + 2 7 Iron 165, P2 [from=30 made=false / from=2 made=true], score 3 @3'],
  [OPEN + ' > RELOAD > yes', HOLE1 + ' @2'],
  [OPEN + ' > RELOAD > no', CLUBS + ', P2 [from=20 made=false / from=3] @1'],
  [OPEN + ' > RELOAD > bogey', CLUBS + ', P2 [from=20 made=false / from=3], score 5 @2'],
  ['driver 240 > two putts > RELOAD > yes', '1 Driver 240, P2, score 3 @2'],
  ['driver 240 > two putts > RELOAD > 7 iron 165', '1 Driver 240, P2 + 2 7 Iron 165 @2'],
  ['driver 240 > two putts > RELOAD > gap wedge 60', '1 Driver 240, P2, waiting Gap Wedge @1', true],
  ['driver 300 > made a 12 footer > RELOAD > 7 iron 165', '1 Driver 300, P1 [from=12 made=true], score 2 + 2 7 Iron 165 @2'],
]);
