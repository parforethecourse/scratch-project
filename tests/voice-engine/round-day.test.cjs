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
