// The classes of miss in Ben's phone log of 2026-12-23, each in wordings that are not from the log.
// Rule under test: what was said about a stroke is either on the card or named in the receipt as not caught.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs');
const CASES = {
  'an unknown word near a stroke does not cost its distance or the strokes after it': [
    ['hit my driver off the wibble 251', '1 Driver 251 @1'],
    ['smoked my 3 wood down the gully 228', '1 3 Wood 228 strike=pure @1'],
    ['hit my driver 250 past the zorp and chipped on', '1 Driver 250, C1 @1']],
  'a distance or club that was not caught is said, never guessed': [
    ['driver to 25', '1 Driver @1', /didn't catch the distance/], ['driver to 25 yards', '1 Driver @1', /didn't catch the distance/], ['lob wedge to 10 feet', '1 Lob Wedge pinFt=10 @1'], ['driver to 40', '1 Driver @1', /didn't catch the distance/],
    ['hit my 5 wood to 15', '1 5 Wood @1', /didn't catch the distance/],
    ['hit my five banana 188 yards', '1 – 188 @1', /didn't catch the club/],
    ['hit my gizmo 140', '1 – 140 @1', /didn't catch the club/]],
  'and can be told in the next breath, with no second stroke': [
    ['driver to 40 -> 240', '1 Driver 240 @1'], ['driver to 40 -> it was 240 yards', '1 Driver 240 @1'],
    ['hit my five banana 188 yards -> five wood', '1 5 Wood 188 @1'], ['hit my gizmo 140 -> that was my 9 iron', '1 9 Iron 140 @1'],
    ['7 iron 160 -> it was my 6 iron', '1 6 Iron 160 @1', /not 7 Iron/]],
  'but a new stroke stays a new stroke': [
    ['driver 240 -> that was a 7 iron', '1 Driver 240, 7 Iron @1'], ['driver 240 -> 7 iron', '1 Driver 240, 7 Iron @1'], ['driver -> 150 yards left', '1 Driver @1']],
  'doubt about where the ball went is not doubt about the stroke': [
    ['hit my 7 iron but I think it found the bunker', '1 7 Iron lie=bunker @1'], ['driver 230 but maybe it is in the trees', '1 Driver 230 lie=trees @1'],
    ['hit my 7 iron I think', 'empty @1', /Say it again/], ['I think I will hit my 7 iron', 'empty @1'], ['I think he hit his 7 iron', 'empty @1']],
  'a mulligan called in any plain wording lands on the last shot': [
    ['driver -> put me down for a mulligan there', '1 Driver * @1'], ['driver -> give me a mulligan on that one', '1 Driver * @1'], ['driver -> score that as a mulligan', '1 Driver * @1'],
    ['driver -> driver -> mark that one as a mulligan', '1 Driver, Driver * @1'], ['bogey -> mark me down for a mulligan', '1 score 5 @2', /No shot on hole 2/],
    ['driver -> he took a mulligan', '1 Driver @1'], ['driver -> I should have taken a mulligan', '1 Driver @1']],
  'putts in any order, with "putt" heard as "put" and "two" as "to" or "too"': [
    ['missed the first and made the next one', '1 P2 @1'], ['had 20 feet for par and missed then I made the next put', '1 P2 @1'],
    ['driver -> 7 iron -> then I to put it for par', '1 Driver, 7 Iron, P2, score 4 @2'], ['driver, 7 iron, hit too puts for par', '1 Driver, 7 Iron, P2, score 4 @2'],
    ['driver, 9 iron -> made my par put', '1 Driver, 9 Iron, score 4 @2'], ['driver, 9 iron -> drained the birdie putt', '1 Driver, 9 Iron, P1, score 3 @2'],
    ['driver -> missed my birdie putt', '1 Driver, P1 @1'], ['driver -> almost made my birdie putt', '1 Driver @1'], ['I had to putt', 'empty @1'], ['Dave made his birdie put', 'empty @1']],
  'clubs heard as other words, only where a club was swung': [
    ['hit my sandwich 80 yards', '1 Sand Wedge 80 @1'], ['pitched it with the sandwich', '1 C1 @1'], ['hit my tree wood 210', '1 3 Wood 210 @1'], ['hit my for iron 190', '1 4 Iron 190 @1'],
    ['I hit it good then had a sandwich', 'empty @1'], ['I grabbed my sandwich', 'empty @1']],
  'where the last shot finished, told with the next stroke': [
    ['driver -> 8 iron 150 -> I was just long of the green and then I chipped on', '1 Driver, 8 Iron 150 miss=long, C1 @1'], ['driver -> I was in the rough and hit my 7 iron 150', '1 Driver lie=rough, 7 Iron 150 @1']]
};
for (const [name, list] of Object.entries(CASES)) for (const [line, want, heard] of list) test(`${name}: ${line}`, async () => {
  const out = await play(line.split(' -> '), { settle: true }), last = out.at(-1);
  assert.equal(show(last.card).replace(/ \[[^\]]*\]/g, ''), want, last.result.say); if (heard) assert.match(last.result.say || '', heard);
});
