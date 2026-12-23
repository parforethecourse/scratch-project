// Ben's rule, 2026-12-23: plain golf talk saves by itself; a memo with anything else in it waits for "save it" or a yes.
// docs/Save-It.md. Everything here is played exactly as spoken: no go-ahead is added (spoken.cjs).
const test = require('node:test'), assert = require('node:assert/strict');
const { play, card } = require('./qa009/harness.cjs'), Q13 = require('./qa013/run.cjs');
const AC = require('../../web/engine/account.js');
const D = '1 Driver 250 lie=fairway', CHAT = 'driver 250 fairway, what a day', REST = ['seven iron 150 green', 'two putts'];
const HELD = '1 waiting Driver @1', S7 = '7 Iron 150 lie=green, P2';

const CASES = [
  ['plain golf talk saves by itself', ['driver 250 fairway seven iron 150 green two putts par'], `${D}, ${S7}, score 4 @2`],
  ['a chatty shot is held', [CHAT], HELD],
  ['"save it" in the same memo saves it', [`${CHAT} save it`], `${D} @1`],
  ['"save it" on its own saves what was held', [CHAT, 'save it'], `${D} @1`],
  ['so does "save that"', [CHAT, 'save that'], `${D} @1`],
  ['a plain shot after it is not held up', [CHAT, REST[0]], '1 7 Iron 150 lie=green, waiting Driver @1'],
  ['held shots are named at the score and wait for the yes', [CHAT, ...REST, 'par'], '1 7 Iron 150 lie=green, P2, waiting Driver @1'],
  ['yes there saves them with it', [CHAT, ...REST, 'par', 'yes'], `${D}, ${S7}, score 4 @2`],
  ['a score that is right without them leaves them out', [CHAT, ...REST, 'three'], `1 ${S7}, score 3 @2`],
  ['a held shot can be undone', [CHAT, 'undo', 'save it'], 'empty @1'],
  ['a chatty score is read back', ['par, Mike is doing great'], 'empty @1'],
  ['yes saves it', ['par, Mike is doing great', 'yes'], '1 score 4 @2'],
  ['"save it" is a yes', ['par, Mike is doing great', 'save it'], '1 score 4 @2'],
  ['no drops it', ['par, Mike is doing great', 'no'], 'empty @1'],
  ['chatter alone has nothing to save', ['what a day', 'save it'], 'empty @1'],
  ['"save it" does not make a plan happen', ["I'm going to hit driver save it"], 'empty @1'],
  ['a place told in a chatty memo changes no shot', ['driver', 'Nice lie in the rough'], '1 Driver @1'],
  ['"to rescue it" is not a club', ['driver 250 fairway', 'one putt to rescue it save it'], `${D}, P1 @1`],
  ['a rescue is', ['rescue 190 fairway'], '1 Hybrid 190 lie=fairway @1'],
  ['"mark me down for" is how a score is handed over', ['mark me down for a five'], '1 score 5 @2']
];
for (const [name, turns, want] of CASES) test(`save it: ${name}`, async () => assert.equal(await card(turns), want));

test('the app says how to count what it holds, and names what it leaves out', async () => {
  assert.match((await play([CHAT]))[0].result.say, /^Holding Driver 250 fairway on hole 1\. Say "save it" to count it\.$/);
  assert.match((await play([CHAT, ...REST, 'par'])).at(-1).result.say, /Driver 250 fairway.*\?$/);
  assert.match((await play([CHAT, ...REST, 'three'])).at(-1).result.say, /left out Driver 250 fairway/);
  const later = (await play(['driver 250, what a day', "it's in the rough"])).at(-1).result.say; // nothing is called saved while it is held
  assert.ok(!/Saved/.test(later) && /Say "save it"/.test(later), later);
  assert.equal((await play(['driver', 'Nice lie in the rough'])).at(-1).result.say, 'Kept as a note.');
});

test('an order to save is an order: not a wish, a denial, a question or a story', () => {
  for (const t of ['par save it', 'par, save that', 'what a day log it', 'how about that save it', 'thank you save it', 'can you save it']) assert.ok(AC.command(t).save, t);
  for (const t of ["par don't save it", 'made par to save it', 'should I save it', 'par save it?', "I'll save it", 'nobody could save it', 'if you save it', 'what a save', 'save it for later']) assert.ok(!AC.command(t).save, t);
});

// Every trick line written so far, as spoken. QA-013: 11 of 48, 7 of 16 and 7 of 7 were saved wrong before this rule.
for (const set of ['tricks', 'unscored', 'inserts', 'fresh-tricks', 'fresh-unscored']) test(`${set}: nothing is counted without the go-ahead`, async () => {
  assert.deepEqual((await Q13.run(set)).filter(r => r.wrong).map(r => `${r.id} ${r.turns.join(' > ')} => ${r.card}`), []);
});
for (const set of ['holes', 'fresh']) test(`normal talk, ${set}: no wrong save as spoken`, async () => {
  assert.deepEqual((await Q13.run(set)).filter(r => r.flags.includes('W')).map(r => `${r.id} ${r.card}`), []);
});
