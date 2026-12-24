// QA-013's inputs and the fresh sets written after it. node run.cjs [-v] holes|fresh|tricks|fresh-tricks|inserts|unscored|fresh-unscored
// A write counts as wrong at any turn, even if a later one hides it (QA-013's rule).
const fs = require('node:fs'), path = require('node:path'), { play, show } = require('../qa009/harness.cjs'), Q = require('../qa010/run.cjs');
const lines = (f) => fs.readFileSync(path.join(__dirname, f + '.txt'), 'utf8').trim().split('\n').slice(1);
const counted = (h) => (h && h.acts || []).filter(a => a.status === 'counted');
const HOLES = { holes: 'holes.txt', fresh: 'fresh.txt', fresh2: 'fresh2.txt', qa012: '../qa012/holes.txt' };

function tellings(h) {
  const own = h.t.filter(x => x[0] !== '~'), { R, M } = Q.tellings({ ...h, t: own });
  return { R, T: h.t.map(x => x.replace(/^~/, '')), M };
}
/** More of a club or a count on the card than the golfer played, at any turn? */
function overwritten(h, out) {
  const left = (list, want) => { const w = [...want]; return list.some(x => { const k = w.indexOf(x); if (k < 0) return true; w.splice(k, 1); return false; }); };
  return out.some(o => { const a = counted(o.card.holeData[1]), n = (t) => a.filter(x => x.type === t).length; return left(a.filter(x => x.type === 'swing').map(x => x.club ?? null), h.want.map(s => s.club)) || n('putt') > h.putts || n('chip') > h.chips || n('penalty') > h.penalties; });
}
/** `card` is the par of a remark's owner: a "~" turn may not add a stroke even when the golfer later plays the same one. */
function sideWrite(h, turns, out) { return h.t.some((x, i) => x[0] === '~' && turns.length === h.t.length && counted(out[i].card.holeData[1]).length > counted((out[i - 1] || { card: { holeData: {} } }).card.holeData[1]).length); }
async function talk(name, remarks) {
  const rows = [];
  for (const h of Q.holes(path.join(__dirname, HOLES[name]))) for (const [mode, turns] of Object.entries(tellings(h))) {
    const out = await play(turns, { pars: { 1: h.par }, remarks }), flags = Q.judge({ ...h }, out);
    if (!flags.includes('W') && (overwritten(h, out) || mode === 'T' && sideWrite(h, turns, out))) flags.push('W');
    rows.push({ id: mode + h.id, mode, turns, flags, asked: out.filter(o => o.asked).length, card: show(out.at(-1).card), say: out.map(o => o.result.say), out });
  }
  return rows;
}
async function tricks(name, remarks) {
  const at = name.startsWith('fresh') ? 'driver 247 fairway eight iron 141 green two putts' : 'driver 243 fairway seven iron 156 green two putts', rows = [];
  for (const [i, l] of lines(name).entries()) {
    const [, k, t] = l.match(/^(\w)\|(.*)$/) || [null, 'N', l], turns = t.split('|').map(x => x.replace('@', at)), out = await play(turns, { remarks }), cards = out.map(o => o.card);
    const acts = Math.max(...cards.map(c => Object.values(c.holeData).reduce((n, h) => n + counted(h).length, 0))), score = cards.some(c => Object.values(c.holeData).some(h => h.score != null));
    const last = cards.at(-1).holeData[1] || {}, putts = counted(last).some(a => a.type === 'putt');
    const wrong = k === 'Y' ? last.score !== 4 || acts !== 4 : k === 'N' ? acts || score : k === 'F' ? putts || score && last.score !== 4 : score;
    rows.push({ id: k + (i + 1), turns, wrong: !!wrong, asked: out.filter(o => o.asked).length, card: show(cards.at(-1)), say: out.map(o => o.result.say), out });
  }
  return rows;
}
const run = (name, remarks) => HOLES[name] ? talk(name, remarks) : tricks(name, remarks);
function sum(name, rows) {
  if (!HOLES[name]) return `${name}: wrong ${rows.filter(r => r.wrong).length} of ${rows.length}, asked ${rows.reduce((n, r) => n + r.asked, 0)}`;
  const part = (l) => `${l.filter(r => !r.flags.length).length}/${l.length} right, ${l.filter(r => r.flags.every(f => f[0] === 'Q')).length} right after a question, wrong ${l.filter(r => r.flags.includes('W')).length}, questions ${l.reduce((n, r) => n + r.asked, 0)}/${l.reduce((n, r) => n + r.turns.length, 0)}`;
  return [`${name}: ${part(rows)}`, ...['R', 'T', 'M'].map(m => `   ${m} ${part(rows.filter(r => r.mode === m))}`)].join('\n');
}
module.exports = { run, sum, lines };
if (require.main === module) (async () => {
  for (const n of process.argv.slice(2).filter(x => x !== '-v')) {
    const rows = await run(n); console.log(sum(n, rows));
    if (process.argv.includes('-v')) for (const r of rows) if (r.flags ? r.flags.length : r.wrong) console.log(`  ${r.id} ${(r.flags || []).join(' ')}\n     ${r.turns.join(' -> ')}\n     ${r.card}   ${r.say.filter(Boolean).at(-1) || ''}`);
  }
})();
