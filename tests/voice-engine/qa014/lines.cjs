// The three line sets frozen with fresh3.txt. node lines.cjs [wait|save]
const fs = require('node:fs'), path = require('node:path'), { play, show } = require('../qa009/harness.cjs');
const lines = (f) => fs.readFileSync(path.join(__dirname, '../qa013', f + '.txt'), 'utf8').trim().split('\n').slice(1);
const AT = 'driver 247 fairway eight iron 141 green two putts';
(async () => {
  const remarks = process.argv[2] || 'wait';
  for (const f of ['fresh3-orders', 'fresh3-owner', 'fresh3-play']) {
    const bad = [], all = lines(f);
    for (const l of all) {
      const [k, t] = [l.slice(0, l.indexOf('|')), l.slice(l.indexOf('|') + 1)], out = await play(t.replace('@', AT).split(' > '), { remarks }), end = out.at(-1).card;
      const n = (c) => Object.values(c.holeData).reduce((s, h) => s + (h.acts || []).filter(a => a.status === 'counted').length, 0), scored = out.some(o => Object.values(o.card.holeData).some(h => h.score != null));
      const ok = f === 'fresh3-play' ? show(end).replace(/ \[made=true\]/, '') === k.replace(/ \[made=true\]/, '') : k === 'Y' ? end.holeData[1].score === 4 && n(end) === 4 : k === 'H' ? !scored : !scored && out.every(o => !n(o.card));
      if (!ok) bad.push(`  ${k}| ${t}\n     ${show(end)}  ${out.at(-1).result.say}`);
    }
    console.log(`${f} (${remarks}): ${all.length - bad.length} of ${all.length} as labelled`); bad.forEach(b => console.log(b));
  }
})();
