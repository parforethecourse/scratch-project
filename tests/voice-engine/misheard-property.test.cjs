'use strict';
// Overnight 2026-12-28: clubs and yardages the way Ben's iPhone writes them, combined at random. Whatever the phone wrote,
// the card ends with exactly the club and yardage meant, or with nothing saved (a question). Never another number.
const test = require('node:test'), assert = require('node:assert/strict'), fc = require('fast-check');
const { play, show } = require('./qa009/harness.cjs');
const RD = require('../../web/engine/rounds.js'), R = require('../../web/engine/reducer.js');

const CLUBS = [['driver', 'Driver', 180, 299], ['drive her', 'Driver', 200, 299], ['three wood', '3 Wood', 150, 259], ['three would', '3 Wood', 150, 259], ['3 blood', '3 Wood', 150, 259],
  ['five iron', '5 Iron', 140, 219], ['5 iron', '5 Iron', 140, 219], ['seven iron', '7 Iron', 110, 189], ['eight iron', '8 Iron', 100, 179], ['nine iron', '9 Iron', 100, 159],
  ['pitching wedge', 'Pitching Wedge', 100, 149], ['sandwich', 'Sand Wedge', 100, 129], ['gap which', 'Gap Wedge', 100, 139], ['4 hybrid', '4 Hybrid', 150, 229], ['for hybrid', '4 Hybrid', 150, 229]];
const TENS = ['', 'ten', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const words = (n) => { const h = Math.floor(n / 100), r = n % 100; return `${['', 'one', 'two'][h]} ${r < 10 ? 'oh ' + ONES[r] : r < 20 ? ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'][r - 10] : TENS[Math.floor(r / 10)] + (r % 10 ? ' ' + ONES[r % 10] : '')}`.trim(); };
const FORMS = [(n) => `${n}`, (n) => `${n} yards`, (n) => `${Math.floor(n / 100)} ${String(n % 100).padStart(2, '0')}`, (n) => words(n), (n) => `${Math.floor(n / 100)}:${String(n % 100).padStart(2, '0')}`, (n) => `${n} yard yards`];
const LEADS = ['', 'I hit my ', 'hit my ', 'Yep I hit my ', 'Hit a '];

test('a club and yardage in any of the phone\'s spellings saves that club and yardage, or nothing (held or asked)', async () => {
  await fc.assert(fc.asyncProperty(fc.integer({ min: 0, max: CLUBS.length - 1 }), fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: FORMS.length - 1 }), fc.integer({ min: 0, max: LEADS.length - 1 }), async (ci, k, fi, li) => {
    const [heard, club, lo, hi] = CLUBS[ci], n = lo + k % (hi - lo + 1);
    if (FORMS[fi] === FORMS[2] && n % 100 < 10) return; // "1 05" is not how anyone says 105
    if (FORMS[fi] === FORMS[4] && n % 100 >= 60) return; // a phone writes a time, and no time reads 1:60
    const said = `${LEADS[li]}${heard} ${FORMS[fi](n)}`, out = await play([said], { tapped: true, start: () => RD.card(R, 'tester', 'R', 'junaluska', 'White') }), got = show(out.at(-1).card);
    assert.ok(got === `1 ${club} ${n} @1` || got === 'empty @1' || got === `1 waiting ${club} @1`, `${said} -> ${got}`); // held, not counted, is a question
  }), { numRuns: 400, seed: 1228 });
});
