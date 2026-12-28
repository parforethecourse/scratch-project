'use strict';
// Overnight 2026-12-28: 200 phrases with the same kinds of mistakes Ben's iPhone made in log1227 and log1228 (words heard
// as other words, numbers split or written as times, corrections in the middle), across clubs with yardages, putts with
// distances, scores, finishing a hole and "clear my strokes". Each must end with exactly the card it names, or with the
// card untouched when that is allowed: a question is fine, a wrong number saved never is. The phrases are in
// overnight/misheard.txt, one a line.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { play, show } = require('./qa009/harness.cjs');
const RD = require('../../web/engine/rounds.js'), R = require('../../web/engine/reducer.js');

const CASES = fs.readFileSync(path.join(__dirname, 'overnight', 'misheard.txt'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map((l, i) => {
  const [cat, rest] = l.split(' | '), [setup, tail] = rest.split(/\s*;;\s*/), [said, want] = tail.split(' => ');
  return { n: i + 1, cat: cat.trim(), setup: setup.trim() ? setup.trim().split(' > ') : [], said: said.trim().split(' >> '), want: want.split(' || ').map(s => s.trim()) };
});
const junaluska = () => RD.card(R, 'tester', 'R', 'junaluska', 'White');

test('the corpus has at least 200 phrases in all five kinds', () => {
  assert.ok(CASES.length >= 200, `${CASES.length}`);
  for (const c of ['club', 'putt', 'score', 'finish', 'clear']) assert.ok(CASES.filter(x => x.cat === c).length >= 20, c);
});
for (const c of CASES) test(`${c.cat} ${c.n}: ${c.setup.length ? c.setup.join(' > ') + ' ;; ' : ''}${c.said.join(' >> ')}`, async () => {
  const out = await play([...c.setup, ...c.said], { tapped: true, start: junaluska });
  const before = c.setup.length ? show(out[c.setup.length - 1].card) : show(junaluska()), got = show(out.at(-1).card);
  const allowed = c.want.map(w => w === 'nothing' ? before : w);
  assert.ok(allowed.includes(got), `got ${got}\n  wanted ${allowed.join('  or  ')}\n  said back: ${out.slice(c.setup.length).map(o => o.result.say).join(' / ')}`);
});
