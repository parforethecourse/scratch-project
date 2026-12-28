'use strict';
// Ben, 2026-12-28: "I finish the hole, then go back and say what happened, like 2 putts, first from 20 feet then made a 3' to
// end the hole. It should track how many strokes and auto give me a score, not ask me to enter one." See docs/Green-Recap.md.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { play, show } = require('./qa009/harness.cjs');
const RD = require('../../web/engine/rounds.js'), R = require('../../web/engine/reducer.js'), RP = require('../../web/engine/report.js'), PU = require('../../web/engine/putting.js');
const start = () => RD.card(R, 'tester', 'R', 'junaluska', 'White'), on = (turns, o = {}) => play(turns, { tapped: true, start, autoScore: true, ...o });

for (const l of fs.readFileSync(path.join(__dirname, 'green-recap.txt'), 'utf8').split('\n').filter(x => x.trim() && !x.startsWith('#'))) test(l, async () => {
  const [said, want] = l.split(' => '), out = await on(said.split(' > ')), x = out.at(-1), asks = / \?$/.test(want);
  assert.equal(show(x.card).replace(/ inferred=true/g, ''), want.replace(/ \?$/, ''), x.result.say); assert.equal(x.asked, asks, x.result.say);
  assert.ok(x.result.say, 'never silent'); assert.doesNotMatch(x.result.say, /What did you (?:make|finish)/, 'never asked to enter a score');
});

test('the score is said with every stroke in it, so a missing one can be heard', async () => {
  const out = await on(['driver 240', 'gap wedge 60', "2 putts, first from 20 feet then made a 3' to end the hole"]);
  assert.equal(out[2].result.say, 'Par, 4 on hole 1: Driver 240, Gap Wedge 60, 2 putts, missed from 20, made from 3. Saved. Now on hole 2.');
});
test('off by default: without autoScore the count is said and nothing is scored', async () => {
  const out = await on(['driver 240', 'gap wedge 60', 'two putts'], { autoScore: false });
  assert.match(out[2].result.say, /That's 4\.$/); assert.equal(out[2].card.holeData[1].score ?? null, null);
});
test('the full 18 scores itself exactly as it was scored by hand', async () => {
  const J = require('./overnight/junaluska-round.json').holes.map(h => h.filter(t => t !== 'reload' && !/^(?:par|bogey|birdie)$/.test(t))), c = (await on(J.flat())).at(-1).card;
  const got = Object.values(c.holeData).map(h => h.score);
  assert.deepEqual(got.slice(0, 17), [4, 3, 4, 6, 4, 3, 6, 4, 4, 4, 2, 6, 3, 4, 3, 3, 3]); assert.equal(got[17], 4); // four strokes told on 18
});
test('a stroke missing from the hole: no number of putts, green or fairway is made up', async () => {
  const of = async (...t) => { const c = (await on(t, { autoScore: false })).at(-1).card; return { ...RP.round(c).holes[0], three: PU.stats([c]).threePutts.holes }; };
  const a = await of('driver 240', '7 iron 60 on the green', 'made the 3 footer', 'par'); assert.deepEqual([a.putts, a.gir, a.three], [null, null, 0]);
  const b = await of('7 iron 150 in the fairway', 'wedge 40 on the green', 'two putts', 'bogey'); assert.deepEqual([b.fairway, b.putts], [null, 2]);
});

test('1,000 made-up holes told shot by shot and then one recap: the right score and putts; a yes or no only for an eagle or the same club twice', async () => {
  let seed = 1228; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
  const BAG = [['driver', 230], ['3 wood', 210], ['5 iron', 170], ['7 iron', 150], ['9 iron', 125], ['gap wedge', 95], ['sand wedge', 70], ['lob wedge', 40]], near = (y) => BAG.reduce((b, x) => Math.abs(x[1] - y) < Math.abs(b[1] - y) ? x : b);
  const WAYS = { 1: [([a]) => `one putt from ${a} feet`, ([a]) => `made a ${a} footer to end the hole`, ([a]) => `1 putt, made it from ${a} feet`],
    2: [([a, b]) => `2 putts, first from ${a} feet then made a ${b}' to end the hole`, ([a, b]) => `two putts first from ${a} feet then made a ${b} footer`, ([a, b]) => `two putts, ${a} feet and ${b} feet`, ([a, b]) => `missed from ${a} feet then made a ${b} footer to finish the hole`, ([a, b]) => `first putt was ${a} feet and then I made it from ${b} feet`, ([a, b]) => `2 putts from ${a} and ${b}`],
    3: [([a, b, c]) => `3 putts, first from ${a} feet, second from ${b} feet, then made a ${c} footer to end the hole`, ([a, b, c]) => `three putted, first from ${a} feet then ${b} feet then made a ${c} footer`, ([a, b, c]) => `three putts from ${a}, ${b} and ${c}`] };
  const wrong = []; let scored = 0;
  for (let i = 0; i < 1000; i++) {
    const shots = []; let left = 300; for (let k = 1 + Math.floor(rnd() * 4); k > 0 && left > 0; k--) { const y = k === 1 ? Math.max(10, left) : Math.min(near(left)[1], Math.max(20, left - 60)), r = Math.round(y / 5) * 5; shots.push(`${near(y)[0]} ${r}`); left -= y; }
    const n = pick([1, 2, 2, 2, 3]), d = [pick([12, 15, 20, 25, 30, 40]), n === 2 ? pick([1, 2, 3, 4, 5]) : pick([4, 5, 6]), pick([1, 2, 3])].slice(0, n), turns = [...shots, pick(WAYS[n])(d)];
    const x = (await on(turns)).at(-1), h = x.card.holeData[1], P = (h.acts || []).filter(a => a.type === 'putt'), putts = P.length === n && P.every((a, k) => a.from === d[k]) && P.at(-1).made === true;
    if (putts && h.score === shots.length + n && x.card.cursor === 2) scored++; else if (!(putts && h.score == null && x.asked && /Is that right\?$/.test(x.result.say) && (shots.length + n <= 2 || shots.some((t, k) => k && t.replace(/ \d+$/, '') === shots[k - 1].replace(/ \d+$/, ''))))) wrong.push(`${turns.join(' > ')} => ${show(x.card)} ${x.result.say}`);
  }
  assert.deepEqual(wrong, []); assert.ok(scored >= 400, `scored without a question: ${scored}`);
});
