'use strict';
// Clubs and yardages as phones write them down. A miss may cost a repeat; it may never save another number.
const test = require('node:test'), assert = require('node:assert/strict');
const { play, show } = require('./qa009/harness.cjs'), S = require('./hearing/clubs.json');
const strokes = (c) => show(c).replace(/^1 | @\d$/g, '').replace(/ (lie|miss|strike|missed|side|pin\w+|fromYd)=\S+/g, '');
for (const [k, least] of [['tuned', 63], ['second', 31], ['third', 28]]) test(`${k}: at least ${least} of ${S[k].length} right or asked, and no wrong yardage`, async () => {
  let good = 0; const wrong = [];
  for (const [t, want] of S[k]) {
    const o = (await play([t], { tapped: true }))[0], got = strokes(o.card), n = /(\d+)$/;
    if (got === want || got === 'empty' && (o.result.say || '').startsWith(want + ' ')) good++;
    else if (n.test(got) && n.exec(got)[1] !== n.exec(want)[1]) wrong.push(`${t} => ${got}`);
  }
  assert.deepEqual(wrong, []); assert.ok(good >= least, `${good}`);
});
test('talk with numbers in it logs nothing', async () => { for (const t of S.none) assert.equal(show((await play([t], { tapped: true }))[0].card), 'empty @1', t); });
