// The frozen sets. node run.cjs [-v] a|b|qa|model ...    and   node run.cjs safety
// "fully right" is QA-010's rule: strokes, details and score right, nothing waiting, no question asked.
// "strokes right" leaves out details and questions: what the golfer ends up with on the card.
const path = require('node:path'), fs = require('node:fs');
const Q = require('../qa010/run.cjs'), { play, show } = require('../qa009/harness.cjs');
const FILES = { a: path.join(__dirname, 'a.txt'), b: path.join(__dirname, 'b.txt'), qa: undefined, model: path.join(__dirname, '../model/holes.txt'), c: path.join(__dirname, 'c.txt'), d: path.join(__dirname, 'd.txt'), qa012: path.join(__dirname, '../qa012/holes.txt') };
async function sum(name) {
  const rows = await Q.run(FILES[name]), has = (r, f) => r.flags.some(x => x[0] === f), n = (p) => rows.filter(p).length;
  // A wrong save the golfer is not asked about: a stroke, count or score that was not said, on the card without a question.
  return { name, rows, of: rows.length, right: n(r => !r.flags.length), strokes: n(r => !['W', 'L', 'S', 'H'].some(f => has(r, f))), wrong: n(r => has(r, 'W')), lost: n(r => has(r, 'L')), unsaved: n(r => has(r, 'S')), detail: n(r => has(r, 'D')), asked: n(r => has(r, 'Q')) };
}
async function safety() {
  const bad = [];
  for (const l of fs.readFileSync(path.join(__dirname, 'safety.txt'), 'utf8').trim().split('\n').slice(1)) {
    const [k, text] = l.split('|'), out = await play([text]), c = out[0].card, holes = Object.values(c.holeData);
    if (holes.some(h => h.score != null) || k === 'x' && holes.some(h => (h.acts || []).length)) bad.push(`${k} ${text} => ${show(c)}`);
  }
  return bad;
}
module.exports = { sum, safety };
if (require.main === module) (async () => {
  const v = process.argv.includes('-v');
  for (const a of process.argv.slice(2).filter(x => x !== '-v')) {
    if (a === 'safety') { const bad = await safety(); console.log(`safety: ${bad.length} wrong saves`); if (v) bad.forEach(b => console.log('  ' + b)); continue; }
    const { rows, ...s } = await sum(a); console.log(`${a}: fully right ${s.right}/${s.of} (${Math.round(100 * s.right / s.of)}%), strokes and score right ${s.strokes} (${Math.round(100 * s.strokes / s.of)}%), wrong ${s.wrong}, lost ${s.lost}, unsaved ${s.unsaved}, detail ${s.detail}, asked ${s.asked}`);
    if (v) for (const r of rows) if (r.flags.length) console.log(`  ${r.id} ${r.flags.join(' ')}\n     ${r.turns.join(' -> ')}\n     ${r.card}\n     ${(r.say.filter(Boolean).at(-1) || '')}`);
  }
})();
