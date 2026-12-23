// What the "save it" rule costs on normal talk: every hole told three ways, (1) as spoken, (2) as spoken and the last
// read-back answered with yes, (3) with "save it" at the end of every chatty memo about the golfer's own play ("~" lines are
// about someone else, and nobody orders those saved). node cost.cjs holes fresh ...
const path = require('node:path'), { play } = require('../qa009/harness.cjs'), Q = require('../qa010/run.cjs'), { goAhead } = require('../spoken.cjs');
const FILES = { holes: 'holes.txt', fresh: 'fresh.txt', fresh2: 'fresh2.txt', qa012: '../qa012/holes.txt' };
(async () => {
  for (const name of process.argv.slice(2)) {
    const n = { spoken: [0, 0, 0], yes: [0, 0, 0], 'save it': [0, 0, 0] }; let all = 0, turns = 0, chatty = 0;
    for (const h of Q.holes(path.join(__dirname, FILES[name]))) {
     const own = Q.tellings({ ...h, t: h.t.filter(x => x[0] !== '~') });
     for (const marked of [own.R, h.t, own.M]) {
      const t = marked.map(x => x.replace(/^~/, '')); all++; turns += t.length;
      const add = (k, out) => { const f = Q.judge({ ...h }, out).filter(x => x[0] !== 'Q'); n[k][0] += !f.length; n[k][1] += out.filter(o => o.asked).length; n[k][2] += f.includes('W'); };
      const o = { pars: { 1: h.par } }, raw = await play(t, o); add('spoken', raw);
      add('yes', raw.at(-1).asked ? await play([...t, 'yes'], o) : raw);
      const go = await play(marked.map(x => x[0] === '~' ? x.slice(1) : goAhead(x)), o); add('save it', go); chatty += go.filter((x, i) => x.text !== t[i]).length;
     }
    }
    console.log(`${name}: ${all} tellings, ${turns} memos, ${chatty} chatty`);
    for (const [k, [right, asked, wrong]] of Object.entries(n)) console.log(`   ${k.padEnd(8)} right ${right} (${Math.round(100 * right / all)}%), wrong ${wrong}, memos that got a question ${asked} (${(100 * asked / turns).toFixed(1)}%)`);
  }
})();
