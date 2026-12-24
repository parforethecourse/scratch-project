// Normal talk about the golfer's own play, nobody says "save it", under both settings of `remarks`. node own-play.cjs holes fresh ...
const path = require('node:path'), { play, show } = require('../qa009/harness.cjs'), Q = require('../qa010/run.cjs');
const FILES = { holes: '../qa013/holes.txt', fresh: '../qa013/fresh.txt', fresh2: '../qa013/fresh2.txt', fresh3: '../qa013/fresh3.txt', qa012: '../qa012/holes.txt' };
const forgot = (t) => t.replace(/[\s,.]*\b(save|log|record) (it|that)\.?$/, '');
async function run(name, remarks, drop = true) {
  const n = { of: 0, right: 0, wrong: 0, asked: 0, memos: 0, misses: [] };
  for (const h of Q.holes(path.join(__dirname, FILES[name]))) for (const [mode, told] of Object.entries(Q.tellings({ ...h, t: h.t.filter(x => x[0] !== '~') }))) {
    const turns = drop ? told.map(forgot) : told, out = await play(turns, { pars: { 1: h.par }, remarks }), flags = Q.judge({ ...h }, out);
    n.of++; n.memos += turns.length; n.asked += out.filter(o => o.asked).length; n.right += !flags.length; n.wrong += flags.includes('W');
    if (flags.length) n.misses.push(`${mode}${h.id} ${flags.join(' ')}: ${turns.join(' > ')}\n      ${show(out.at(-1).card)}  ${out.at(-1).result.say}`);
  }
  return n;
}
module.exports = { run };
if (require.main === module) (async () => {
  const v = process.argv.includes('-v'), pct = (a, b) => `${(100 * a / b).toFixed(1)}%`;
  for (const name of process.argv.slice(2).filter(x => x !== '-v')) for (const [label, remarks, drop] of [['wait, "save it" said', 'wait', false], ['wait, "save it" forgotten', 'wait', true], ['unclear, never said', 'unclear', true], ['save, never said', 'save', true]]) {
    const n = await run(name, remarks, drop);
    console.log(`${name.padEnd(7)} ${label.padEnd(26)} right with no question ${n.right}/${n.of} (${pct(n.right, n.of)}), wrong ${n.wrong}, questions ${n.asked}/${n.memos} (${pct(n.asked, n.memos)})`);
    if (v) for (const m of n.misses) console.log('   ' + m);
  }
})();
