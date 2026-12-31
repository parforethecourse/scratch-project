'use strict';
// Practice sets by voice (web/engine/practice.js), Ben's 2026-12-30 ask: bulk chips and putts in one memo.
// Each line: what was said, the sets that must come out (only the fields listed are checked), and the one question
// that must be asked, if any. "dev" lines were used while building; "unseen" lines were written before the parser
// was run on them (25 of 28 right on the first run; the 3 misses were fixed by kind, not by phrase).
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../../web/engine/practice.js');

const PUTT = 'Putting', CHIP = 'Chipping', SAND = 'Bunker';
const DEV = [
  // Ben's own two examples
  ["Chipped 10 20' with sandwedge my approach was higher and soft not a mump and run. 5/20 were within 5 ft",
    [{ kind: CHIP, attempts: 10, distance: 20, unit: 'ft', club: 'SW', flight: 'high', success: 5, radius: 5 }], 'count'],
  ["hit 20 putts from 5' made 18", [{ kind: PUTT, attempts: 20, distance: 5, success: 18, radius: null }]],
  ['20 putts from 40 feet, 15 inside 3 feet', [{ kind: PUTT, attempts: 20, distance: 40, success: 15, radius: 3 }]],
  ['made 18 of 20 from 5 feet', [{ kind: PUTT, attempts: 20, success: 18, distance: 5 }]],
  ['10 each from 3, 6 and 9 feet, made 10, 8 and 5', [{ attempts: 10, distance: 3, success: 10 }, { attempts: 10, distance: 6, success: 8 }, { attempts: 10, distance: 9, success: 5 }]],
  ['30 putts from 3 to 9 feet', [{ attempts: 30, distance: null, distances: [3, 9], success: null }]],
  ['20 putts from 5 and 10 feet', [{ attempts: 20, distances: [5, 10] }], 'each'],
  ['putted 30 from 10 feet and made 12, then 20 more from 15 feet, made 6', [{ kind: PUTT, attempts: 30, distance: 10, success: 12 }, { kind: PUTT, attempts: 20, distance: 15, success: 6 }]],
  ['I chipped about 25 balls with my 56 from 15 yards, got 12 within 6 feet and holed 2', [{ kind: CHIP, attempts: 25, approx: true, club: '56°', distance: 15, unit: 'yd', success: 12, radius: 6, holed: 2 }]],
  ['10 bunker shots, got 8 out, 3 inside 10 feet', [{ kind: SAND, attempts: 10, out: 8, success: 3, radius: 10 }]],
  ['hit 20 five footers, missed 3', [{ kind: PUTT, attempts: 20, distance: 5, success: 17 }]],
  ['twenty putts from three feet, made all of them', [{ attempts: 20, distance: 3, success: 20 }]],
  ['lag putting from 30 feet, 20 putts, 16 finished inside 3 feet, holed 1', [{ kind: PUTT, attempts: 20, distance: 30, success: 16, radius: 3, holed: 1 }]],
  ['20 bump and runs with my 8 iron from just off the green, 11 inside 4 feet', [{ kind: CHIP, attempts: 20, club: '8 Iron', flight: 'low', success: 11, radius: 4 }]],
  ['My buddy made 8 of 10 from 6 feet', []],
  ['I made 9 and my partner made 6, 10 putts each from 6 feet', [{ attempts: 10, success: 9, distance: 6 }]],
  ['going to hit 20 putts tomorrow', []],
  ['15 chips from 10 yards, 18 inside 3 feet', [{ attempts: 15, success: 18 }], 'over'],
  ['made 18 or 19 of 20 from 5 feet', [{ attempts: 20, success: null }], 'doubt'],
  ['20 putts from 6 feet, made 18, no, 17', [{ attempts: 20, success: 17 }]],
  ['practiced putting for 30 minutes, 40 putts from 4 feet, made 35', [{ attempts: 40, distance: 4, success: 35 }]],
  ['did 3 sets of 10 putts from 4 feet, made 9, 8 and 10', [{ attempts: 10, success: 9, distance: 4 }, { attempts: 10, success: 8 }, { attempts: 10, success: 10 }]],
  ['50 putts total, all from 3 feet, missed 2', [{ attempts: 50, success: 48, distance: 3 }]],
  ['hit 10 chips with a lob wedge, flop shots, 4 inside 6 feet', [{ kind: CHIP, club: 'LW', flight: 'high', style: 'flop', success: 4, radius: 6 }]],
  ['splashed 15 out of the bunker with my sand wedge, left 3 in the sand, 5 within 8 feet', [{ kind: SAND, attempts: 15, club: 'SW', out: 12, success: 5, radius: 8 }]],
  ['hit 12 pitches from 30 yards with my 52, 6 on the green, 3 within 10 feet', [{ kind: CHIP, attempts: 12, distance: 30, unit: 'yd', club: '52°', onGreen: 6, success: 3, radius: 10 }]],
  ['20 putts from 8 feet, 50 percent', [{ attempts: 20, success: 10 }]],
  ['ten 6 footers, made seven', [{ kind: PUTT, attempts: 10, distance: 6, success: 7 }]],
  ['putted 20 from 25 feet, got 14 to within 3 feet and made 2', [{ attempts: 20, distance: 25, success: 14, radius: 3, holed: 2 }]],
  ['chipping, 20 balls, 10 yards, landed 12 within 3 feet', [{ kind: CHIP, attempts: 20, distance: 10, unit: 'yd', success: 12, radius: 3 }]],
  ['20 chips from the fringe, holed 2, 9 inside 3 feet, 15 inside 6 feet', [{ kind: CHIP, attempts: 20, holed: 2, success: 9, radius: 3, close: [{ count: 9, radius: 3 }, { count: 15, radius: 6 }] }]],
  ['hit 30 chips', [{ kind: CHIP, attempts: 30, success: null, distance: null }]],
  ['20 from 5 feet made 18', [{ kind: PUTT, attempts: 20, success: 18 }]],
  ['I worked on bunker shots, 20 of them, got 18 out', [{ kind: SAND, attempts: 20, out: 18, success: null }]],
  ['10 putts from 20 feet, 2 made, 8 within 2 feet', [{ attempts: 10, success: 8, radius: 2, holed: 2 }]],
  ['hit 50 balls on the range then 20 putts from 5 feet, made 15', [{ kind: PUTT, attempts: 20, success: 15 }]],
  ['chipped 10 with my 60 degree from 15 feet, 3 inside 3 feet', [{ attempts: 10, club: '60°', distance: 15, success: 3 }]],
  ['1020 foot chips', [{ kind: CHIP, attempts: 10, distance: 20 }], 'split'],
  ['I had 20 putts from 12 feet, I made 5 of them', [{ attempts: 20, distance: 12, success: 5 }]],
  ['missed 2 out of 20 from 4 feet', [{ kind: PUTT, attempts: 20, success: 18 }]],
  ['how many putts should I hit?', []],
  ['my coach said to hit 50 putts from 3 feet', []],
  ['8 out of 10 from six feet', [{ attempts: 10, distance: 6 }], 'kind'],
  ['did a ladder, 5 putts each at 10, 20 and 30 feet, got 4, 3 and 1 inside 3 feet', [{ distance: 10, success: 4, radius: 3 }, { distance: 20, success: 3 }, { distance: 30, success: 1 }]],
  ['chipped 20 from 15', [{ kind: CHIP, distance: 15 }], 'unit']
];
const UNSEEN = [
  ['knocked in 22 out of 25 three footers', [{ kind: PUTT, attempts: 25, success: 22, distance: 3 }]],
  ['spent 20 minutes on the putting green, 30 putts from 8 feet and I made 14', [{ attempts: 30, distance: 8, success: 14 }]],
  ['chipped 15 balls from about 12 yards with my gap wedge, got 9 within 4 feet', [{ kind: CHIP, attempts: 15, distance: 12, unit: 'yd', club: 'GW', success: 9, radius: 4 }]],
  ['bunker practice, 12 shots with the 56, 10 got out, 4 were within 6 feet', [{ kind: SAND, attempts: 12, club: '56°', out: 10, success: 4, radius: 6 }]],
  ['20 lag putts from 35 feet, 17 stopped inside 3 feet, none went in', [{ kind: PUTT, attempts: 20, success: 17, radius: 3, holed: 0 }]],
  ['I putted twenty from four feet and missed only one', [{ attempts: 20, distance: 4, success: 19 }]],
  ['hit 10 flop shots over the bunker with my lob wedge, 3 inside 5 feet', [{ kind: CHIP, attempts: 10, club: 'LW', style: 'flop', success: 3 }]],
  ['10 pitches from 40 yards, landed 7 on the green', [{ kind: CHIP, attempts: 10, distance: 40, unit: 'yd', onGreen: 7 }]],
  ['just did 50 putts from 3 feet, made 47', [{ attempts: 50, success: 47 }]],
  ['25 bump and run chips with a 7 iron from 10 yards, 13 inside 3 feet, holed 1', [{ kind: CHIP, attempts: 25, club: '7 Iron', flight: 'low', success: 13, holed: 1 }]],
  ['did 10 from 6 feet and made 7, then 10 from 9 feet and made 4', [{ attempts: 10, distance: 6, success: 7 }, { attempts: 10, distance: 9, success: 4 }]],
  ['made 8 of 10 five footers and 5 of 10 ten footers', [{ attempts: 10, distance: 5, success: 8 }, { attempts: 10, distance: 10, success: 5 }]],
  ['putting drill, 20 putts at 15 feet, half of them inside 2 feet', [{ attempts: 20, distance: 15, success: 10, radius: 2 }]],
  ['hit 30 chips with my sand wedge from 20 feet, 15 inside 3 ft, 25 inside 6 ft', [{ attempts: 30, club: 'SW', success: 15, radius: 3, close: [{ count: 15, radius: 3 }, { count: 25, radius: 6 }] }]],
  ['15 bunker shots, all out, 6 within 10 feet', [{ kind: SAND, attempts: 15, out: 15, success: 6 }]],
  ['chipped 20 balls, got 11 close, within 5 feet', [{ attempts: 20, success: 11, radius: 5 }]],
  ['I hit 24 putts from 6 feet, made 75 percent', [{ attempts: 24, success: 18 }]],
  ['20 five foot putts, made 16, my wife made 12', [{ attempts: 20, distance: 5, success: 16 }]],
  ['10 putts from 30 feet, 4 within 3 feet, 1 made', [{ attempts: 10, success: 4, radius: 3, holed: 1 }]],
  ['chipped about 40 balls with my 54 degree', [{ kind: CHIP, attempts: 40, club: '54°', approx: true }]],
  ['twelve putts from 10 feet, made six', [{ attempts: 12, success: 6 }]],
  ['did 20 high soft pitches from 25 yards with my 60, 8 within 8 feet', [{ kind: CHIP, attempts: 20, distance: 25, unit: 'yd', club: '60°', flight: 'high', success: 8 }]],
  ['3 rounds of 10 putts from 5 feet, made 8, 9 and 9', [{ success: 8 }, { success: 9 }, { success: 9 }]],
  ['15 chips from 15 yards, 18 inside 6 feet', [{ attempts: 15 }], 'over'],
  ['I made 14 of 20 chips inside 5 feet with my 52', [{ kind: CHIP, attempts: 20, success: 14, radius: 5, club: '52°' }]],
  ['hit 10 putts from 12 feet and made 4, then 10 more and made 6', [{ attempts: 10, distance: 12, success: 4 }, { attempts: 10, distance: 12, success: 6 }]],
  ['hit 10 sand shots, got 8 out of the trap', [{ kind: SAND, attempts: 10, out: 8 }]],
  ['20 chips, 10 with sand wedge 10 with pitching wedge, 12 inside 5 feet total', [{ kind: CHIP, attempts: 20, club: null, success: 12, radius: 5 }]]
];

function check([said, want, ask]) {
  const r = P.parse(said), got = r.sets;
  assert.equal(got.length, want.length, `${said}\n  sets: ${JSON.stringify(got.map(P.describe))}`);
  want.forEach((w, i) => { for (const [k, v] of Object.entries(w)) assert.deepEqual(got[i][k] ?? null, v, `${said}\n  set ${i + 1} ${k}: ${JSON.stringify(got[i][k])} (${P.describe(got[i])})`); });
  const first = r.problems.find(p => P.ask(p, r.sets[p.set]));
  assert.equal(first ? first.type : null, ask || null, `${said}\n  question: ${first && P.ask(first, r.sets[first.set])}`);
}
test('practice memos that were used while building', () => { for (const c of DEV) check(c); });
test('practice memos written before the parser saw them', () => { for (const c of UNSEEN) check(c); });

// ---------- the log: questions, answers, follow-ups ----------
function makeLog() {
  const m = new Map(), storage = { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) };
  return { m, log: P.createLog({ storage, today: () => '2026-12-31', now: () => '2026-12-31T15:00:00Z' }) };
}
const talk = (log, lines) => lines.map(t => log.handle(t));

test("Ben's chip memo asks one question, and the answer saves it", () => {
  const { log } = makeLog();
  const [q, a] = talk(log, ["Chipped 10 20' with sandwedge my approach was higher and soft not a mump and run. 5/20 were within 5 ft", '10']);
  assert.equal(q.kind, 'question'); assert.equal(q.say, 'Was that 10 chips or 20?');
  assert.equal(a.kind, 'saved'); assert.equal(log.sets().length, 1);
  const s = log.sets()[0];
  assert.deepEqual([s.kind, s.attempts, s.success, s.radius, s.distance, s.club, s.flight], [CHIP, 10, 5, 5, 20, 'SW', 'high']);
});
test('a result said after the set fills it in, "actually" changes it, undo puts it back', () => {
  const { log } = makeLog();
  const r = talk(log, ['hit 20 putts from 5 feet', 'made 18', 'actually 17']);
  assert.deepEqual(r.map(x => x.kind), ['saved', 'edited', 'edited']);
  assert.equal(log.sets()[0].success, 17);
  log.handle('undo'); assert.equal(log.sets()[0].success, 18);
  log.handle('undo'); log.handle('undo'); assert.equal(log.sets().length, 0);
});
test('a result bigger than the count is refused after the fact', () => {
  const { log } = makeLog();
  talk(log, ['hit 10 putts from 5 feet', 'made 14']);
  assert.equal(log.sets()[0].success, null);
});
test('answers: kind, unit, each, doubt, split and a no', () => {
  const { log } = makeLog();
  talk(log, ['8 out of 10 from six feet', 'putts']);
  talk(log, ['chipped 20 from 15', 'yards']);
  talk(log, ['40 putts from 3 feet and 6 feet', 'each']);
  talk(log, ['made 18 or 19 of 20 from 5 feet', '19']);
  const split = talk(log, ['1020 foot chips', 'no', '12']);
  assert.deepEqual(split.map(x => x.kind), ['question', 'question', 'saved']);
  const s = log.sets().map(x => [x.kind, x.attempts, x.success, x.distance, x.unit]);
  assert.deepEqual(s, [[PUTT, 10, 8, 6, 'ft'], [CHIP, 20, null, 15, 'yd'], [PUTT, 40, null, 3, 'ft'], [PUTT, 40, null, 6, 'ft'], [PUTT, 20, 19, 5, 'ft'], [CHIP, 12, null, null, 'ft']]);
});
test('chips said as "8 out of 10" with no verb keep no result, and the 8 is read back', () => {
  const { log } = makeLog();
  const [, a] = talk(log, ['8 out of 10 from six feet', 'chips']);
  assert.equal(log.sets()[0].success, null); assert.match(a.say, /didn't use the 8/);
});
test("a skipped answer saves what is known, a cancel saves nothing, and a new set ends the question", () => {
  const { log } = makeLog();
  talk(log, ['made 18 or 19 of 20 from 5 feet', "I don't know"]);
  assert.deepEqual([log.sets()[0].attempts, log.sets()[0].success], [20, null]);
  talk(log, ['15 chips from 10 yards, 18 inside 3 feet', 'never mind']);
  assert.equal(log.sets().length, 1);
  const r = talk(log, ['chipped 20 from 15', '10 putts from 4 feet made 9']);
  assert.equal(r[1].kind, 'saved'); assert.equal(log.sets().length, 3);
  assert.deepEqual([log.sets()[1].distance, log.sets()[2].success], [null, 9]);
});
test("nothing is saved for someone else, a plan, a question or chatter", () => {
  const { log } = makeLog();
  for (const t of ['My buddy made 8 of 10 from 6 feet', 'going to hit 20 putts tomorrow', 'how many putts should I hit?', 'nice weather out here', 'my coach said to hit 50 putts from 3 feet', 'the green is running about 10 on the stimp'])
    assert.notEqual(log.handle(t).kind, 'saved', t);
  assert.equal(log.sets().length, 0);
});
test('every saved set fits the drill record the app already validates', () => {
  const { log, m } = makeLog();
  for (const [said] of [...DEV, ...UNSEEN]) { log.handle(said); if (log.pending) log.handle('skip'); }
  const stored = JSON.parse(m.get(P.KEY));
  assert.equal(stored.version, 1); assert.ok(stored.sets.length > 40);
  for (const d of stored.sets) {
    assert.ok(['Putting', 'Chipping', 'Bunker'].includes(d.kind), JSON.stringify(d));
    assert.ok(Number.isInteger(d.attempts) && d.attempts > 0, JSON.stringify(d));
    for (const k of ['success', 'holed', 'onGreen', 'upDown', 'out']) assert.ok(d[k] == null || Number.isInteger(d[k]) && d[k] >= 0 && d[k] <= d.attempts, k + ' ' + JSON.stringify(d));
    assert.ok(['ft', 'yd'].includes(d.unit), JSON.stringify(d));
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!Object.keys(d).some(k => k.startsWith('_') || k === 'unusedResult' || k === 'missedNote'), JSON.stringify(d));
  }
});
test('a summary request is recognised and saves nothing', () => {
  const { log } = makeLog();
  for (const t of ['summary', "that's it for today", 'how did I do']) assert.equal(log.handle(t).kind, 'summary', t);
});
