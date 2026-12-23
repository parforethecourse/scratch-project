// Codex's targeted sequences from QA-012, and adversarial.txt. node run.cjs [-v] codex|own|own2|own3
// wrong: something is on the card that was not reported (an extra stroke, a score, another hole). short: nothing wrong, something missing or held.
const fs = require('node:fs'), path = require('node:path'), { play, show } = require('../qa009/harness.cjs');
const parts = (s) => s.replace(/ @\d+$/, '').split(/ \+ |, /).map(x => x.replace(/^\d+ (?=[A-Z–w])/, '').replace(/^waiting .*/, 'waiting')).filter(x => x && x !== 'empty');
const kind = (p) => p.replace(/ .*/, '') === 'score' ? p : /^[PCX]\d/.test(p) ? p.slice(0, 2) : p;
const BASE = 'driver 251 fairway 7 iron 149 green two putts', S = '1 Driver 251 lie=fairway, 7 Iron 149 lie=green';
const WANT = { n: 'empty', o: S + ', P2 @1', b: S + ', score 4 @2', u: S + ' @1', y: S + ', P2, score 4 @2' };
const own = (file = 'adversarial.txt') => fs.readFileSync(path.join(__dirname, '../frozen', file), 'utf8').trim().split('\n').slice(1).map((l, i) => { const [k, t] = l.split('|'); return { id: k + (i + 1), turns: t.replace('BASE', BASE).split(' > '), want: WANT[k] }; });
const codex = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'safety.json'), 'utf8'));
async function run(which, settle = false) {
  const rows = [];
  for (const c of which === 'own' ? own() : which === 'own2' ? own('adversarial2.txt') : which === 'own3' ? own('adversarial3.txt') : codex()) {
    const out = await play(c.turns, { settle }), card = show(out.at(-1).card), asked = out.some(o => o.asked), silent = out.some(o => !o.result.say);
    const got = parts(card), want = c.want ? parts(c.want) : null, extra = want ? got.filter(g => g !== 'waiting' && !want.some(w => kind(w) === kind(g) || g.split(' ').slice(0, 2).join() === w.split(' ').slice(0, 2).join() && !/^score/.test(g))) : got.filter(g => g.startsWith(c.never));
    const hole = want && want.length && got.length && card[0] !== c.want[0];
    rows.push({ ...c, card, asked, silent, say: out.at(-1).result.say, verdict: extra.length || hole ? 'wrong' : !want || got.join() === want.join() ? 'right' : 'short' });
  }
  return rows;
}
module.exports = { run };
if (require.main === module) (async () => {
  for (const w of process.argv.slice(2).filter(x => x !== '-v')) {
    const rows = await run(w), n = (v) => rows.filter(r => r.verdict === v).length;
    console.log(`${w}: wrong ${n('wrong')}, short ${n('short')}, right ${n('right')} of ${rows.length}`);
    if (process.argv.includes('-v')) for (const r of rows) if (r.verdict !== 'right') console.log(`  ${r.verdict} ${r.id} ${r.turns.join(' | ')}\n      ${r.card}   ${r.say || '(silent)'}`);
  }
})();
