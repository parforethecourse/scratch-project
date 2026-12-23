// docs/Whole-Hole.md: a hole is read as a whole. The strokes and the score settle what single words leave open.
const test = require('node:test'), assert = require('node:assert/strict');
const F = require('./frozen/run.cjs'), { play, show } = require('./qa009/harness.cjs');
const last = async (...turns) => { const out = await play(turns); return show(out.at(-1).card); };
const saved = async (text) => Object.values((await play([text]))[0].card.holeData).some(h => h.score != null || (h.acts || []).length);

// Floors: what the build reached. Raise them when the engine improves, never lower them to get green.
for (const [name, right, strokes] of [['a', 112, 119], ['b', 105, 111], ['qa', 122, 126], ['model', 110, 119]]) test(`frozen set ${name}: no wrong save, and no fewer holes right than before`, async () => {
  const s = await F.sum(name);
  assert.equal(s.wrong, 0, 'wrong saves');
  assert.ok(s.right >= right, `fully right ${s.right}, was ${right}`); assert.ok(s.strokes >= strokes, `strokes and score ${s.strokes}, was ${strokes}`);
});
test('frozen safety set: nothing that did not happen is saved', async () => assert.deepEqual(await F.safety(), []));

test('an unknown word does not stop a hole that adds up, and does stop nothing else from being checked', async () => {
  const card = '1 Driver 250 lie=fairway, 7 Iron 150 lie=green, P2, score 4 @2';
  for (const w of ['zorbled', 'lovely stuff', 'thank you very much', 'back there']) assert.equal(await last(`driver 250 fairway seven iron 150 on the green two putts four ${w}`), card, w);
  const off = await play(['driver 250 fairway seven iron 150 on the green two putts three zorbled']);
  assert.ok(!Object.values(off[0].card.holeData).some(h => h.score != null), 'a sum that is off is never saved');
});
test('a count golf has no word for is putts only when the sum says so', async () => {
  assert.equal(await last('driver 250 fairway seven iron 150 on the green two jabs made a four'), '1 Driver 250 lie=fairway, 7 Iron 150 lie=green, P2, score 4 @2');
  assert.ok(!/P2/.test(await last('driver 250 fairway seven iron 150 on the green two beers made a five')));
});
test('a wish covers everything that hangs off it, until something that was done', async () => {
  for (const t of ["let's hit driver 250 then seven iron 150 then two putts for a par", 'if I hit driver 250 and seven iron 150 and two putt that is par']) assert.equal(await saved(t), false, t);
  assert.equal(await last('wanted a birdie but I hit driver 250 fairway'), '1 Driver 250 lie=fairway @1');
});
test('an aim is not where the ball finished', async () => {
  assert.ok(!/lie=green/.test(await last('tried to hit seven iron 160 onto the green')));
  assert.equal(await last('tried to be cute with a seven iron 160 and it found the bunker'), '1 7 Iron 160 lie=bunker @1');
});
test('people are still people', async () => { for (const t of ['kelly made bogey', 'Emily settled for par', 'fred made a five', 'Mohamed escaped with a par', 'Dave drained two putts for a four']) assert.equal(await saved(t), false, t); });
test('after a holed putt told alone the count is said, and a different number is asked about', async () => {
  const out = await play(['8 iron 143 on the green', 'missed from 24 feet', 'missed from 4 feet', 'tapped in', '3', '4']);
  assert.match(out[3].result.say, /That's 4\.$/); assert.equal(out[3].asked, false);
  assert.match(out[4].result.say, /I count 4/); assert.match(show(out[5].card), /score 4 @2$/);
});
