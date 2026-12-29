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
  // distances that cannot both be right: the putts are kept without either distance, and the hole waits for its score
  [S + 'first putt from 20 feet left it 6 feet then tapped in from 2', CLUBS + ', P2 [from=20 made=false / made=true] @1'],
  [S + 'first putt from 20 feet left it 6 feet then tapped in from 2 > yes', CLUBS + ', P2 [from=20 made=false / made=true] @1'],
  [S + 'first putt from 20 feet left it 6 feet then tapped in from 2 > 7 iron 165', CLUBS + ', P2 [from=20 made=false / made=true] + 2 7 Iron 165 @2'],
  ['driver 240 > gap wedge 60 to 20 feet > made it from 3', CLUBS + ' pinFt=20, P1 [made=true] @1'],
  // with a shot left out the yards fall short, and it is still two putts: the count is asked about
  ['driver 240 > 7 iron > 20 feet then made it from 3', '1 Driver 240, 7 Iron, P2 [from=20 made=false / from=3 made=true], score 4 @2'],
  ['driver 240 > 15 feet then made it from 3 > 7 iron 170', '1 Driver 240, P2 [from=15 made=false / from=3 made=true] + 2 7 Iron 170 @2'],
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
test('38 more recaps written after the fixes: no wrong number saved', async () => {
  const { grade } = require('./round-day/grade.cjs'), J = require('./round-day/recaps-more.json'), now = {}, wrong = [];
  for (const [said, want] of J.recaps) {
    const x = await go(['driver 240', 'gap wedge 60', said, '7 iron 165']), a = grade(x[2].card.holeData[1], x[2].asks, want), b = grade(x[3].card.holeData[1], false, want);
    now[a.grade] = (now[a.grade] || 0) + 1; if (a.grade === 'wrong' || b.grade === 'wrong') wrong.push(`${said}: ${a.why || b.why}`);
  }
  console.log('# 38 more recaps', JSON.stringify(now));
  assert.deepEqual(wrong, []);
});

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

// Four holes in a row, every question ignored, reloads at random: every saved hole checked against what was played, and against the
// same memos with no reload. No stroke on the wrong hole, and no score that is not the number of strokes played.
test('400 four-hole stretches with every question ignored and random reloads', async () => {
  let seed = 1229; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
  const PLAY = { 1: [['driver 240', 'gap wedge 60'], ['3 wood 210', 'gap wedge 90'], ['driver 220', 'sand wedge 50', 'lob wedge 30']], 2: [['7 iron 170'], ['6 iron 172'], ['8 iron 140', 'lob wedge 30']],
    3: [['driver 230', 'gap wedge 60'], ['3 wood 200', 'pitching wedge 90'], ['driver 250', 'lob wedge 40']], 4: [['driver 250', '5 wood 180', 'lob wedge 30'], ['driver 240', '3 wood 200', 'sand wedge 20'], ['driver 260', '4 iron 170', 'gap wedge 30']] };
  const name = (s) => s.replace(/\s\d+$/, '').replace(/\b[a-z]/g, m => m.toUpperCase()), yd = (s) => Number(/\d+$/.exec(s)[0]);
  const ONE = [([a]) => `one putt from ${a} feet`, ([a]) => `made a ${a} footer to end the hole`];
  const TWO = [([a, b]) => `2 putts, first from ${a} feet then made a ${b}' to end the hole`, ([a, b]) => `first putt from ${a} feet made the next one from ${b}`, ([a, b]) => `${a} feet then made it from ${b}`,
    ([a, b]) => `two putts from ${a} and ${b}`, ([a, b]) => `two putts from ${a} ${b}`, ([a, b]) => `missed from ${a} feet and knocked in the ${b} footer`, ([a, b]) => `two putts, missed from ${a}, made from ${b}`];
  const THREE = [([a, b, c]) => `${a} footer then ${b} feet then tapped in from ${c} feet`, ([a, b, c]) => `three putts from ${a} ${b} and ${c}`, ([a, b, c]) => `three putts from ${a}, ${b} and ${c}`, ([a, b, c]) => `missed from ${a} missed from ${b} made from ${c}`];
  const bad = [], differ = [], known = []; let scored = 0, holes = 0;
  for (let i = 0; i < 400; i++) {
    const turns = [], want = {};
    for (const h of [1, 2, 3, 4]) {
      const all = pick(PLAY[h]), k = all.length > 1 && rnd() < 0.2 ? 1 + Math.floor(rnd() * (all.length - 1)) : -1, told = all.filter((s, j) => j !== k || yd(s) < 40), gone = all.length - told.length ? yd(all[k]) : 0;
      const p = pick([1, 2, 2, 2, 3]), d = [pick([12, 15, 20, 30, 40]), pick([4, 5, 6, 8]), pick([1, 2, 3])].slice(0, p); if (p === 2) d[1] = pick([2, 3, 4]);
      for (const s of told) { turns.push(s); if (rnd() < 0.15) turns.push('RELOAD'); }
      turns.push(pick(p === 1 ? ONE : p === 2 ? TWO : THREE)(d)); if (rnd() < 0.25) turns.push('RELOAD');
      want[h] = { shots: all.map(s => `${name(s)} ${yd(s)}`), told: told.map(s => `${name(s)} ${yd(s)}`), strokes: all.length + p, d, gone };
    }
    const x = (await go(turns)).at(-1), y = (await go(turns.filter(t => t !== 'RELOAD'))).at(-1);
    for (const h of [1, 2, 3, 4]) {
      const w = want[h], got = x.card.holeData[h], acts = (got.acts || []).filter(a => a.status === 'counted'), sw = acts.filter(a => a.type === 'swing').map(a => `${a.club} ${a.total}`);
      holes++; if (got.score != null) scored++;
      const foreign = sw.filter(s => !w.shots.includes(s)), P = acts.filter(a => a.type === 'putt');
      if (foreign.length) bad.push(`${turns.join(' > ')}: hole ${h} has ${foreign}`);
      // Known limit (docs/Green-Recap.md): a left-out shot of 26 to 50 yards at par or worse is saved with "say undo if you left out a chip".
      if (got.score != null && got.score !== w.strokes) (w.gone && w.gone <= 50 && got.score === w.strokes - 1 ? known : bad).push(`${turns.join(' > ')}: hole ${h} saved ${got.score}, played ${w.strokes}`);
      if (P.some((a, j) => a.from != null && a.from !== w.d[j])) bad.push(`${turns.join(' > ')}: hole ${h} putts ${P.map(a => a.from)}`);
      if (show({ holeData: { [h]: got } }) !== show({ holeData: { [h]: y.card.holeData[h] } })) differ.push(`${turns.join(' > ')}: hole ${h}`);
    }
  }
  console.log(`# ${holes} holes, ${scored} scored, ${differ.length} differ from the same memos without a reload, ${known.length} saved one short after a left-out shot of 26 to 50 yards (known limit)`);
  assert.deepEqual(bad, []);
});

// Claude's check, 2026-12-29: a hole with nothing on it but a "28 footer then tapped in" recap lost its putts, and every tee shot after that went one hole too low.
test('a footer and a tap-in are putts even when the tee shot is kept aside, so the next tee shot goes on the next hole', async () => {
  const { show } = require('./qa009/harness.cjs'), { go } = require('./round-day/go.cjs');
  const out = await go(['driver 180', 'two putts', 'pitching wedge 120', '28 footer then tapped in from 4 feet', 'driver 250']), card = out.at(-1).card || out.card;
  assert.equal(show(card), '1 Driver 180, P2, waiting Pitching Wedge + 2 P2 [from=28 made=false / from=4 made=true] + 3 Driver 250 @3');
});
