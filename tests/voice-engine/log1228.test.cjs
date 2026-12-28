'use strict';
// Ben's second phone test, evening of 2026-12-27.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs');
const last = async (...t) => { const o = await play(t, { tapped: true }); return [show(o.at(-1).card), o.at(-1).result.say, o]; };
const T = (want, ...t) => test(t.join(' > '), async () => assert.equal((await last(...t))[0], want));
T('1 3 Wood @1', 'I hit a 3 foot off the tea');
T('1 Driver @1', 'Driver off the T this is a 400 yard par four');
T('1 7 Iron 160 lie=green @1', "I'm hit my seven iron 160 and landed on the green");
T('1 Driver, 5 Iron 195, C1 [lie=green], P2 [from=25 made=false / made=true], score 5 @2', 'driver', 'Hit a five iron 195', 'Chipped onto the green', 'Missed my first put from 25 feet out', 'Maid tap in for Boo');
T('1 Driver 255, 7 Iron 160, C1 [lie=green], P1 [from=17 made=true], score 4 @2', 'driver 255', 'Seven iron 160', 'Chipped onto the green', 'Made Birdie put from 17 feet', 'Car');
test('done with a hole that is holed out: its strokes are read back as the score', async () => {
  const hole = ['driver 240', '7 iron 150 on the green', 'missed from 20 feet', 'tapped in'];
  for (const t of ['All right that completes whole one', 'Nothing go to the next hole', "I'm done with this hole", 'go to the next hole']) {
    const [card, say] = await last(...hole, t); assert.match(say, /^Par, 4 on hole 1\b.*\?$/, t); assert.match(card, /@1$/);
    assert.match((await last(...hole, t, 'yes'))[0], /score 4 @2$/, t);
  }
  assert.match((await last('driver 240', 'go to the next hole'))[1], /Still on hole 1/); // not holed out: never scored
});
test('the length said with the hole helps with the drive', async () => assert.match((await last('Driver off the tee this is a 400 yard par four', "I'm 150 yards out"))[0], /^1 Driver 250/));
