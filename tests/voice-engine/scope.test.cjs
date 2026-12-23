// docs/Evidence-First.md. Pairs that differ only in what a word governs or what a number counts.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { play, show } = require('./qa009/harness.cjs'), Q = require('./qa012/run.cjs');
const HOLE = ['driver 252 fairway', '8 iron 138 green', 'two putts'], S = '1 Driver 252 lie=fairway, 8 Iron 138 lie=green', whole = HOLE.join(' ');
const card = async (...turns) => show((await play(turns, { settle: true })).at(-1).card);

// Beside the report: takes nothing away and adds nothing, wherever it is said.
const ASIDES = ['could be worse', 'I should have clubbed up', 'would not change a thing', 'needed a bit more', 'can you imagine that', 'what was I thinking', 'who knew', 'where did that go', 'how lucky is that', 'did you catch that', 'are you watching this',
  'not my finest', "wasn't pretty", 'nobody saw it', 'nothing special', "couldn't ask for better", 'we waited six minutes', "there's a breeze up here", 'I wish I had that back', 'if I say so myself', 'might be the wind', "that shouldn't have worked", 'we had to let a group through', 'I never do that', "don't tell anyone", 'must be my lucky day', 'why do I do this', 'is that even legal', 'should have been closer', 'no idea how'];
for (const a of ASIDES) test(`aside "${a}" changes nothing`, async () => {
  assert.equal(await card(`${HOLE[0]} ${a}`, HOLE[1], HOLE[2], 'par'), `${S}, P2, score 4 @2`, 'after the drive');
  assert.equal(await card(HOLE[0], `${HOLE[1]} ${a}`, HOLE[2], 'par'), `${S}, P2, score 4 @2`, 'after the approach');
  assert.equal(await card(HOLE[0], HOLE[1], `${HOLE[2]} ${a}`, 'par'), `${S}, P2, score 4 @2`, 'after the putts');
  assert.equal(await card(`${HOLE[0]} ${a} ${HOLE[1]} ${HOLE[2]} par`), `${S}, P2, score 4 @2`, 'inside a recap');
});

// Not a report of play here and now: nothing is stored.
const LEADS = ['my plan is', 'the idea is to hit', "I'm thinking", 'in my dreams', 'I wish I had hit', "wouldn't it be nice to hit", 'I would love', 'the goal was', 'I intend to hit', "I'm gonna hit", 'we should play', 'hopefully', "let's go", 'if I could just hit', 'the strategy is', 'in 2018 I hit', 'I want to hit'];
const TAILS = ['that was his hole', 'those were her shots', 'that was my wife', 'scratch all that', "don't save that", 'do not record that', 'never mind', 'cancel that please', 'no wait', 'hang on', 'on the next hole', 'forget all of that', 'delete everything', 'if only'];
for (const l of LEADS) test(`"${l} ..." stores nothing`, async () => { for (const b of [' for par', ' par', ' and four']) assert.equal(await card(`${l} ${whole}${b}`), 'empty @1', b); });
for (const t of TAILS) test(`"... par ${t}" stores nothing`, async () => { for (const b of ['par', 'for par', 'I made par', 'that is a four']) assert.equal(await card(`${whole} ${b} ${t}`), 'empty @1', b); });
test('the par of the hole is not a score', async () => { for (const t of ['on this par 4', 'this is a par four', 'on a par four']) for (const turns of [[`${whole} ${t}`], [...HOLE, t]]) assert.equal(await card(...turns), `${S}, P2 @1`, t); });
test('a plan ends where the golfer says what they did', async () => {
  assert.equal(await card('I wanted driver but I hit 3 wood 220 fairway'), '1 3 Wood 220 lie=fairway @1');
  assert.equal(await card(`the plan was 3 wood but I hit ${whole} par`), `${S}, P2, score 4 @2`);
});

// A number is what its own noun says. The total matches on purpose; the same words with another number behave the same.
const NOUNS = ['cart N', 'locker N', 'my handicap is N', 'my ball was a N', 'wind was N mph', 'we are a group of N', 'temperature is N degrees', 'I owe him N bucks', 'N groups behind us', 'N dollars says I win', 'my locker number is N', "it's N o'clock", 'my daughter is N', 'there are N squirrels here', 'we waited N minutes', 'tee time at N', 'my shoe size is N', 'N more holes to play'];
for (const x of NOUNS) for (const n of ['4', 'four', '5']) test(`"${x.replace('N', n)}" is not a score`, async () => {
  for (const turns of [[`${whole} ${x.replace('N', n)}`], [...HOLE, x.replace('N', n)]]) { const c = await card(...turns); assert.ok(c.startsWith(`${S}, P2`) && !/score|\+/.test(c), `${turns.length}: ${c}`); }
});
for (const thing of ['beers', 'photos', 'spectators', 'hot dogs', 'practice swings', 'phone calls', 'geese', 'minutes', 'jabs']) test(`"two ${thing}" are not putts, whatever the total`, async () => {
  for (const [said, score] of [['made four', 4], ['made five', 5]]) assert.equal(await card(`${HOLE[0]} ${HOLE[1]} two ${thing} ${said}`), `${S}, score ${score} @2`);
  assert.equal(await card(`${HOLE[0]} ${HOLE[1]} two ${thing}`), `${S} @1`);
});
test('a number that could be the score is read back, with the strokes kept', async () => {
  for (const t of ['par four', 'cart four', 'easy four']) { const out = await play([...HOLE, t, 'yes']); assert.equal(out[3].asked, true, t); assert.equal(show(out[3].card), `${S}, P2 @1`); assert.equal(show(out[4].card), `${S}, P2, score 4 @2`); }
});
test('a score said of the hole still needs no question', async () => {
  for (const t of ['four', "that's a four", 'made four', 'I made a four', 'saved my par four', 'four for me', 'so four']) assert.equal(await card(...HOLE, t), `${S}, P2, score 4 @2`, t);
});
test('a club said with its distance is stored, or the golfer is told', async () => {
  for (const t of ['driver 252 fairway zorble 8 iron 138 green', 'driver 252 fairway or was it 8 iron 138']) for (const x of await play([t])) {
    const c = show(x.card), r = x.result; for (const n of t.match(/\d{3}/g)) assert.ok(c.includes(n) || r.say, `${t}: ${c} / ${r.say}`); }
});
test('QA-012 sequences: nothing unsupported is stored', async () => { 
  assert.deepEqual((await Q.run('codex')).filter(r => r.verdict === 'wrong').map(r => `${r.id} ${r.card}`), [], 'as spoken');
  const bad = (await Q.run('codex', true)).filter(r => r.verdict !== 'right' && r.id !== 'C2').map(r => `${r.id} ${r.card}`); assert.deepEqual(bad, []); });
for (const [set, short] of [['own', []], ['own2', []], ['own3', ['o23']]]) test(`trick set ${set}: nothing unsupported is stored`, async () => {
  // As spoken, and with "save it" after every chatty memo: the go-ahead must not let a misreading through either. The n
  // rows tell a whole hole and then take it back or give it to someone else; an order to save that is the golfer's call.
  assert.deepEqual((await Q.run(set)).filter(r => r.verdict === 'wrong').map(r => `${r.id} ${r.card}`), []);
  const rows = await Q.run(set, true); assert.deepEqual(rows.filter(r => r.verdict === 'wrong' && r.id[0] !== 'n').map(r => `${r.id} ${r.card}`), []);
  assert.deepEqual(rows.filter(r => r.verdict === 'short').map(r => r.id), short);
});
test('a statement after the score that may be about the report is read back, and a remark or the place is not', async () => {
  const hole = 'driver 250 fairway seven iron 150 green two putts par';
  for (const t of ['I was talking about Mike', 'is what the pro shot here', "can't be right"]) { const [o] = await play([t === "can't be right" ? `par ${t}` : `${hole} ${t}`]); assert.equal(o.result.kind, 'confirm', t); assert.equal(show(o.card), 'empty @1', t); }
  for (const t of ['on this one', 'nice and easy', "I'll take it"]) { const [o] = await play([`${hole} ${t}`], { settle: true }); assert.match(show(o.card), /score 4 @2/, t); }
});
