// A common word that merely sounds like a golf word never puts anything on the card by itself, in any everyday sentence.
const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../../web/engine/lexicon.js'), { card } = require('./qa009/harness.cjs');
const said = [w => `I made ${w}`, w => `I got a ${w}`, w => `I had two ${w}`, w => `I just ${w} it`, w => `I ${w} it`, w => `my ${w}`];
test('everyday words that sound like golf words are not evidence', async () => {
  const saved = [];
  // "boogie" is how phones write bogey, and "two iran" is a 2 iron: those two are read as golf on purpose.
  for (const w of L.EVERYDAY_SOUNDS) if (w !== 'boogie' && w !== 'iran') for (const f of said) {
    if (w === 'puts' && f(w).includes('two')) continue; // "two puts" is two putts
    const c = (await card([f(w)])).replace(/ @\d+$/, ''); if (c !== 'empty') saved.push(`${f(w)} => ${c}`);
  }
  assert.deepEqual(saved, []);
});
test('with golf around it, the same slip is understood', async () => {
  assert.equal(await card(['I crashed my driver 250']), '1 Driver 250 strike=pure @1');
  assert.equal(await card(['hit my wage 90 yards']), '1 Wedge 90 @1');
  assert.equal(await card(['driver, seven iron, two puts, par']), '1 Driver, 7 Iron, P2, score 4 @2');
  assert.equal(await card(['Boogie']), '1 score 5 @2');
});
test('a number of birdies is not a score', async () => {
  for (const w of ['I had two birdies', 'that makes three pars', 'I made 2 birdies already']) assert.equal(await card([w]), 'empty @1', w);
});
