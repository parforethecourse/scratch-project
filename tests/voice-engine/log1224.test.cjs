'use strict';
// Ben's phone log of 2026-12-24 and what he said about it: replayed as heard, and the same causes in other words.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { play, show } = require('./qa009/harness.cjs');
const { heard } = require('./log1224/ben.json');
const tapped = (turns, o) => play(turns, { tapped: true, ...o });
const end = async (...t) => { const out = await tapped(t); return [show(out.at(-1).card), out.at(-1).result.say]; };

const CARD = '1 3 Wood 195, 7 Iron 157 lie=green miss=right, P1 [made=true], score 3 + 2 Driver 254, 6 Iron 165 miss=long, C1 [pinFt=5], P2 [from=5 made=false inferred=true / made=true], score 5 + ' +
  '3 8 Iron 149, P3 [made=false / made=false / made=true], score 4 + 4 Driver 270, 7 Iron 155, Sand Wedge 86 lie=green, P2 [made=false / made=true], score 5 + 5 3 Wood 225, 7 Iron 165 miss=right, P1 [made=true], score 3 @6';
for (const [remarks, asks] of [[undefined, 2], ['wait', 5], ['save', 2]]) test(`Ben's log, remarks ${remarks || 'by default'}: the right card, no silence, at most ${asks} questions`, async () => {
  const out = await tapped(heard, { remarks });
  assert.equal(show(out.at(-1).card), CARD);
  assert.deepEqual(out.filter(o => !o.result.say).map(o => o.text), []);
  assert.ok(out.filter(o => o.asked).length <= asks);
});

/** The frozen lines: `card | memos`. A question is right only where the card has a stroke waiting or the memo answers one. */
for (const [file, questions] of [['fresh', 0], ['later', 2], ['spots', 0]]) test(`log1224/${file}.txt: every card as labelled, nothing silent`, async () => {
  const wrong = []; let asked = 0;
  for (const l of fs.readFileSync(path.join(__dirname, 'log1224', file + '.txt'), 'utf8').split('\n').slice(1).filter(Boolean)) {
    const [want, memos] = l.split('|'), out = await tapped(memos.split(' > ')), got = show(out.at(-1).card); asked += out.filter(o => o.asked).length;
    if (![got, got.replace(/ \[made=true\]/g, '')].includes(want) || out.some(o => !o.result.say)) wrong.push(`${memos} => ${got}`);
  }
  assert.deepEqual(wrong, []); assert.equal(asked, questions);
});

test('a yardage told later is said back, and "that was a second shot" makes it one', async () => {
  assert.equal((await end('I hit my 7 iron', 'I hit my 7 iron 150'))[1], 'Added 150 to your 7 Iron on hole 1. Saved.');
  assert.equal((await end('hitting 7 iron', 'hit it 150 on the green'))[0], '1 7 Iron 150 lie=green @1');
  assert.equal((await end('driver out of bounds', 'driver 230'))[0], '1 Driver lie=ob, waiting Driver @1'); // that ball is gone: another stroke
  assert.equal((await end('driver 240', '7 iron', '7 iron again 150'))[0], '1 Driver 240, 7 Iron, waiting 7 Iron @1');
});
test('a club said while hitting counts once play goes on, and a missing number is never made up', async () => {
  assert.equal((await end("I'm hitting my 7 iron"))[0], '1 waiting 7 Iron @1');
  assert.equal((await end('hitting driver', 'par'))[0], '1 Driver, score 4 @2');
  assert.equal((await end('hitting driver', 'no'))[0], 'empty @1');
  assert.match((await end('hit my 7 iron', "now I'm at 50"))[1], /Where did you hit the 7 Iron from\?/);
  assert.match((await end('hit my 7 iron', "I was at 50 and now I'm at 200"))[1], /can't work out a yardage/);
});
test('sound repairs need the place in the sentence', async () => {
  for (const t of ['made a part of it', 'I made my point', 'the whole nine yards', 'I had a sandwich', 'went off T2 today', "I'm hitting it great today", 'I had 45 minutes to eat'])
    assert.equal((await end('driver 240', t))[0], '1 Driver 240 @1', t);
});
test('the previous hole is the one play came from, and only a stroke that is there changes', async () => {
  const hole = ['driver 240', '9 iron 130 green', 'two putts', 'par'];
  assert.equal((await end(...hole, 'driver 230', 'on the previous hole I hit driver 255'))[0], '1 Driver 255, 9 Iron 130 lie=green, P2, score 4 + 2 Driver 230 @2');
  assert.match((await end(...hole, 'on hole one I hit my 5 wood 220'))[1], /Nothing changed/);
  assert.equal((await end(...hole, 'on the previous hole I made a bogey'))[0], '1 Driver 240, 9 Iron 130 lie=green, P2, score 4 @2');
});
test("the default setting: a remark holds nothing, a word in the middle of a shot or the golfer's own doubt does", async () => {
  assert.equal((await end('driver 240 what a morning'))[0], '1 Driver 240 @1');
  for (const t of ['two putts I might be wrong', "driver off the zorp 225"]) assert.match((await end(t))[0], /waiting/, t);
});
test('a tapped memo is always answered, hands-free chatter is not', async () => {
  for (const t of ['nice weather', 'what', 'yes', 'save it']) { assert.ok((await play([t], { tapped: true }))[0].result.say, t); assert.equal((await play([t]))[0].result.say, null, t); }
});
