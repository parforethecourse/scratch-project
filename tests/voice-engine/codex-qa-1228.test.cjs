'use strict';
// Codex's QA of 7a9ad57 (2026-12-28): every sequence it reported, with the saved card after a reload where it used one, and then
// made-up three-hole stretches with reloads, missed questions, left-out shots and scores said out of habit.
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../../web/engine/engine.js'), R = require('../../web/engine/reducer.js'), ST = require('../../web/engine/store.js'), RD = require('../../web/engine/rounds.js'), { show } = require('./qa009/harness.cjs');

/** RELOAD: a new engine on the same saved card. UNDO: the button. */
async function go(turns) {
  let t = 1e6, n = 0; const store = ST.memoryStore(), out = []; await store.transact('tester', 'R', () => ({ card: RD.card(R, 'tester', 'R', 'junaluska', 'White') }));
  const mk = () => E.createEngine({ store, owner: 'tester', roundId: 'R', now: () => t, requireArmedPrompt: true, autoScore: true }); let e = mk();
  for (const x of turns) {
    t += 4000; if (x === 'RELOAD') { e = mk(); continue; }
    const base = { id: `v${++n}-17`, owner: 'tester', roundId: 'R', startedAt: t - 1 };
    const r = await e.handle(x === 'UNDO' ? { ...base, channel: 'undo' } : { ...base, channel: 'speech', tapped: true, text: x, promptId: e.pending ? e.pending.id : null });
    if (r.promptId) { t += 800; e.armPrompt(r.promptId); }
    out.push({ said: x, card: await store.load('tester', 'R'), say: r.say, asks: !!r.promptId });
  }
  return out;
}
const S = 'driver 240 > gap wedge 60 > ', F = S + 'two putts > ', I = ' > 7 iron 165';
const TWO = '1 Driver 240, Gap Wedge 60, P2 [from=20 made=false / from=3 made=true], score 4 @2', PAR = '1 Driver 240, Gap Wedge 60, P2, score 4', CLUBS = '1 Driver 240, Gap Wedge 60 @1', IRON = ' + 2 7 Iron 165 @2';
for (const [said, want, asks] of [
  // 1. a missed putt that became a made one
  [S + 'first putt from 20 feet made the next one from 3', TWO], [S + 'I had a 20 footer and made the 3 footer', TWO],
  [S + 'two putts first one 20 feet made the next one from 3', TWO], [S + 'missed from 20 feet and knocked in the 3 footer', TWO], [S + 'putted from 20 feet and made the comeback from 3 feet', TWO],
  [S + 'my first putt was from 20 feet, tapped in from 3 feet', TWO], [S + '20 feet missed it, then 3 feet made it', TWO],
  [S + '2 putts 20 and 3', TWO],
  // 2. two holes in one
  ['driver 240 > two putts' + I + ' > two putts from 20 and 3', '1 Driver 240, P2 + 2 7 Iron 165, P2 [from=20 made=false / from=3 made=true], score 3 @3'],
  ['driver 240 > two putts' + I + ' > two putts', '1 Driver 240, P2 + 2 7 Iron 165, P2, score 3 @3'], ['driver 240 > two putts' + I + ' > no', '1 Driver 240, P2' + IRON],
  ['driver 240 > two putts > RELOAD' + I, '1 Driver 240, P2' + IRON], ['driver 240 > two putts' + I + ' > hole 1 was a 4', '1 Driver 240, P2, score 4' + IRON],
  // 3. a habit score on a hole nobody played
  [F + 'RELOAD > bogey', PAR + ' @2', true], [F + 'RELOAD > bogey > yes', PAR.replace('score 4', 'score 5') + ' @2'], [F + 'RELOAD > par', PAR + ' @2'],
  [S + 'first putt from 20 feet second putt from 3 feet > yes > bogey', '1 Driver 240, Gap Wedge 60, P2 [from=20 made=false / from=3], score 4 @2', true],
  ['driver 240 > two putts > yes > par', '1 Driver 240, P2, score 3 @2', true], [F + 'bogey > yes > par', PAR.replace('score 4', 'score 5') + ' @2', true],
  [F + 'par on hole 2', PAR + ' + 2 score 3 @3'],
  // undo
  [F + 'RELOAD > undo', CLUBS], [F + 'RELOAD > UNDO', CLUBS], [F + 'UNDO', CLUBS], [S + 'first putt from 20 feet second putt from 3 feet > yes > undo', CLUBS], [F + 'bogey > yes > undo', PAR + ' @2'],
  ['driver 240 > two putts > no > gap wedge 60 > undo', CLUBS], ['driver 240 > two putts > no > gap wedge 60 > undo > two putts from 20 and 3', TWO],
  // a question missed, then the next tee shot
  ['two putts' + I, '1 P2' + IRON], ['driver 240 in the water > gap wedge 60 > two putts' + I, '1 Driver 240 lie=water, Gap Wedge 60, P2' + IRON], ['driver 300 > made a 12 footer' + I, '1 Driver 300, P1 [from=12 made=true], score 2' + IRON],
  [S + 'first putt from 20 feet, second putt from 3 feet' + I, '1 Driver 240, Gap Wedge 60, P2 [from=20 made=false / from=3], score 4' + IRON], ['driver 230 > lob wedge 20 > lob wedge 40 > two putts' + I, '1 Driver 230, Lob Wedge 20, Lob Wedge 40, P2, score 5' + IRON],
  ['driver 240 > 7 iron 50 > two putts' + I, '1 Driver 240, 7 Iron, P2, score 4' + IRON], [F + 'bogey' + I, PAR + IRON],
  // a shot of just the missing length is asked about, and nothing is written first
  // Round day 2026-12-29 (Ben): the shot is kept aside, on neither hole, while asked about, and "no" puts it on hole 2 instead of losing it.
  ['driver 240 > two putts > gap wedge 60', '1 Driver 240, P2, waiting Gap Wedge @1', true], ['driver 240 > two putts > gap wedge 60 > yes', PAR + ' @2'], ['driver 240 > two putts > gap wedge 60 > no', '1 Driver 240, P2 + 2 Gap Wedge 60 @2'],
  ['driver 260 > two putts', '1 Driver 260, P2 @1', true],
]) test(said, async () => { const x = (await go(said.split(' > '))).at(-1); assert.equal(show(x.card), want, x.say); assert.equal(x.asks, !!asks, x.say); assert.doesNotMatch(x.say, /What did you (?:make|finish)/); });

test('a distance that was said and cannot be placed stops the putts from being saved', async () => {
  const x = (await go([...S.split(' > ').filter(Boolean), 'first putt from 20 feet and the wind took it, made three feet'])).at(-1);
  assert.ok(!/from=20 made=true/.test(show(x.card)), show(x.card));
});

test('hole 18, with and without a reload before each command', async () => {
  const round = require('./overnight/junaluska-round.json').holes.slice(0, 17).flat().filter(t => t !== 'reload'), end = ['driver 255', 'pitching wedge 1 15 on the green', 'two putts'];
  for (const reload of [[], ['RELOAD']]) for (const [cmds, score, putts, asks] of [[['par'], 4, 2, false], [['bogey'], 4, 2, true], [['bogey', 'yes'], 5, 2, false], [['undo'], null, null, false]]) {
    const x = (await go([...round, ...end, ...reload, ...cmds])).at(-1), h = x.card.holeData[18];
    assert.deepEqual([h.score ?? null, h.putts ?? null, h.shots.length, x.asks], [score, putts, 2, asks], `${reload} ${cmds}: ${x.say}`);
  }
});

test('300 three-hole stretches: a complete hole is saved exactly, and no stroke or score lands on the wrong hole', async () => {
  let seed = 1229; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = (a) => a[Math.floor(rnd() * a.length)];
  const HOLES = { 1: [['driver 240', 'gap wedge 60'], ['3 wood 210', 'gap wedge 90'], ['driver 220', 'sand wedge 50', 'lob wedge 30']], 2: [['7 iron 170'], ['6 iron 172'], ['8 iron 140', 'lob wedge 30']], 3: [['driver 250', '7 iron 150'], ['driver 240', '8 iron 140', 'lob wedge 20']] };
  const PARS = { 1: 4, 2: 3, 3: 4 }, name = (s) => s.replace(/\b[a-z]/g, m => m.toUpperCase());
  const ONE = [([a]) => `one putt from ${a} feet`, ([a]) => `made a ${a} footer to end the hole`], PAIR = [([a, b]) => `2 putts, first from ${a} feet then made a ${b}' to end the hole`, ([a, b]) => `first putt from ${a} feet made the next one from ${b}`, ([a, b]) => `I had a ${a} footer and made the ${b} footer`,
    ([a, b]) => `missed from ${a} feet and knocked in the ${b} footer`, ([a, b]) => `two putts from ${a} and ${b}`, ([a, b]) => `putted from ${a} feet and made the comeback from ${b} feet`, ([a, b]) => `${a} feet missed it, then ${b} feet made it`, ([a, b]) => `my first putt was from ${a} feet, tapped in from ${b} feet`, ([a, b]) => `two putts, missed from ${a}, made from ${b}`];
  const wrong = [];
  for (let i = 0; i < 300; i++) {
    const turns = [], want = {};
    for (const h of [1, 2, 3]) {
      const all = pick(HOLES[h]), drop = rnd() < 0.2 && all.length > 1, told = drop ? all.slice(0, -1) : all, p = pick([1, 2, 2]), d = [pick([12, 15, 20, 30]), pick([2, 3, 4, 5])].slice(0, p);
      for (const s of told) { turns.push(s); if (rnd() < 0.08) turns.push('RELOAD'); }
      turns.push(pick(p === 1 ? ONE : PAIR)(d)); if (rnd() < 0.15) turns.push('RELOAD');
      const n = all.length + p, word = { '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey' }[n - PARS[h]]; want[h] = { told, d, n, drop }; if (!drop && word && rnd() < 0.3) turns.push(word);
    }
    const x = (await go(turns)).at(-1);
    for (const h of [1, 2, 3]) {
      const w = want[h], got = x.card.holeData[h], P = (got.acts || []).filter(a => a.type === 'putt');
      const strokes = got.shots.map(s => `${s.club} ${s.total}`).join() === w.told.map(name).join() && P.map(a => a.from).join() === w.d.join() && P.at(-1).made === true;
      const score = got.score === w.n || w.drop && (got.score == null || got.score === w.n - 1) || h === 3 && got.score == null && x.asks;
      if (!strokes || !score) wrong.push(`${turns.join(' > ')} => hole ${h}: ${show(x.card)}`);
    }
  }
  assert.deepEqual(wrong, []);
});
