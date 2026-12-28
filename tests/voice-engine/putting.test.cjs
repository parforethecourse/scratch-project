'use strict';
// Putt distances (Ben, 2026-12-27): what each putt was from, whether it went in, and what was left.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs');
const P = require('../../web/engine/putting.js'), RD = require('../../web/engine/rounds.js'), R = require('../../web/engine/reducer.js');
const ON = ['driver 240', '7 iron 150 on the green'];
const after = async (...t) => { const out = await play([...ON, ...t], { tapped: true }); return [show(out.at(-1).card).replace('1 Driver 240, 7 Iron 150 lie=green', '').replace(/^, /, ''), out.at(-1).result.say, out.at(-1).card]; };
const T = (want, ...t) => test(t.join(' > '), async () => assert.equal((await after(...t))[0], want));

const two = 'P2 [from=30 made=false / from=3 made=true] @1', left = 'P2 [from=30 made=false / from=3 made=true inferred=true] @1';
T('P1 [from=30] @1', 'first putt from 30 feet'); // never "made" unless it was said
T('P1 [from=30 made=true] @1', 'first putt from 30 feet', 'made it');
T(two, '30 foot putt missed', 'made the 3 footer');
T(left, 'I had a 30 footer and left it 3 feet short', 'made that');
T(left, 'putted from 30 feet to 3 feet', 'made it');
T(two, 'two putts, first one was 30 feet, second was 3 feet');
T(two, 'two putts from 30 and 3');
T(two, 'two putts', 'the first was from 30 feet and the second from 3 feet');
T('P2 [from=25 made=false / from=2 made=true] @1', 'putt from 25', 'made the next one from 2');
T('P1 [from=7 made=true] @1', 'one putt from 7 feet');
T('P1 [from=30 made=false] @1', 'put from 30 feet left it to feet');
T('P2 [from=25 made=false / made=true] @1', 'twenty five foot putt', 'missed it', 'tapped in');
T('P2 [from=25 made=false / from=1.5 made=true inferred=true] @1', '25 foot putt lipped out to a foot and a half', 'made it');
T('P3 [from=30 made=false / from=6 made=false inferred=true / from=2 made=true] @1', '30 foot putt up the hill, left it 6 feet short, missed that, made a 2 footer');
T('P3 [from=40 made=false / from=5 made=false / from=2 made=true], score 5 @2', 'three putts 40 feet 5 feet and 2 feet for bogey');
T('P2 [from=6 made=false / from=1 made=true], score 5 @2', 'missed my 6 footer for par, made a 1 footer for bogey');
T('P2 [from=30 made=false / from=3 made=true], score 4 @2', 'two putts for par', 'first putt was 30 feet, second was 3 feet', 'yes');
T('score 4 @2', 'par', 'two putts, 30 feet and 3 feet', 'no');
T('P2 [from=30 made=false / from=3 made=true], score 4 @2', 'par', 'two putts, 30 feet and 3 feet', 'yes');

test('talk that is not a putt writes none', async () => {
  for (const t of ['my partner made a 20 footer', 'I should have made that 5 footer', 'how long was my 30 foot putt', 'that was a long putt', 'three feet of rain'])
    assert.doesNotMatch((await after(t))[0], /P\d|waiting/, t);
});
test('what was left is said back, so a wrong number can be heard', async () => assert.match((await after('30 footer left it 4 feet short'))[1], /missed from 30, left 4/));
test('with the length of the hole on the card, "I\'m 85 yards out" gives the drive', async () => {
  const out = await play(['driver', "I'm 85 yards out"], { tapped: true, start: () => RD.card(R, 'tester', 'R', 'junaluska', 'White') });
  assert.match(show(out.at(-1).card), /^1 Driver 215/); assert.equal(out.at(-1).card.holes, 18);
});
test('the numbers count only putts with a distance and an outcome', async () => {
  const c1 = (await after('two putts, 30 feet and 3 feet'))[2], c2 = (await after('20 foot putt, left it 5 feet', 'missed it', 'tapped in'))[2], c3 = (await after('two putts'))[2], c4 = (await after('putt from 8 feet'))[2];
  const s = P.stats([c1, c2, c3, c4]), b = Object.fromEntries(s.bands.map(x => [x.label, [x.made, x.tries]]));
  assert.deepEqual(b, { '3 ft and in': [1, 1], '4-5 ft': [0, 1], '6-7 ft': [0, 0], '8-10 ft': [0, 0], '11-19 ft': [0, 0], '20+ ft': [0, 2] });
  assert.deepEqual([s.lag.tries, s.lag.close, s.lag.avgLeft, s.noDistance], [2, 1, 4, 3]);
});
test('the Lake Junaluska card adds up as printed', () => {
  const c = RD.COURSES.junaluska, sum = (l) => l.reduce((a, b) => a + b, 0);
  assert.equal(sum(c.pars), 68); assert.deepEqual(Object.values(c.tees).map(sum), [5108, 4888, 4153, 3858]);
  assert.ok(Object.values(c.tees).every(t => t.length === 18));
});
