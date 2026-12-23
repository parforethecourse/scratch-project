// Codex's 42 frozen holes from QA-010, told three ways (R one recap, T shot by shot, M opening shots then the recap).
// node run.cjs [-v]   Seen since 2026-12-22: a regression check, not a measure of new wording.
const fs = require('node:fs'), path = require('node:path');
const { play, show } = require('../qa009/harness.cjs');
const CLUB = { D: 'Driver', PW: 'Pitching Wedge', SW: 'Sand Wedge', GW: 'Gap Wedge', LW: 'Lob Wedge', A: null };
const club = (c) => c in CLUB ? CLUB[c] : c.replace(/^(\d)([HIW])$/, (_, n, k) => `${n} ${{ H: 'Hybrid', I: 'Iron', W: 'Wood' }[k]}`);

function holes(file = path.join(__dirname, 'holes.txt')) {
  return fs.readFileSync(file, 'utf8').trim().split('\n').slice(1).map((line, k) => {
    const [head, ...t] = line.split('|'), [nums, ...shots] = head.split(' '), [par, score, putts, chips, penalties] = [...nums].map(Number);
    const want = shots.filter(s => !/^[@%]/.test(s)).map(s => { const [a, ...d] = s.split(','), m = a.match(/^(\d[HIW]|D|PW|SW|GW|LW|A)(\d*)$/); return { club: club(m[1]), total: m[2] ? Number(m[2]) : null, d: d.filter(x => !x.startsWith('%') && !x.startsWith('@')) }; });
    return { id: k + 1, par, score, putts, chips, penalties, want, t };
  });
}
function tellings(h) {
  const order = h.id % 3 ? h.t : [h.t.at(-1), ...h.t.slice(0, -1)], r = h.id % 2 ? order.join(' ') : order.join('. ') + '.';
  return { R: [r], T: h.t, M: [...h.t.slice(0, h.id % 4 ? 1 : 2), r] };
}
const LIES = ['fairway', 'rough', 'bunker', 'green', 'water', 'trees'];
function judge(h, out) {
  const c = out.at(-1).card, x = c.holeData[1], got = (x.shots || []).map(s => s.club), names = h.want.map(s => s.club), flags = [];
  const other = Object.entries(c.holeData).some(([n, y]) => n !== '1' && (y.score != null || (y.acts || []).length));
  const extra = [...got]; for (const n of names) { const k = extra.indexOf(n); if (k >= 0) extra.splice(k, 1); }
  const counts = [[x.putts, h.putts], [x.chips, h.chips], [x.penalties, h.penalties]];
  if (extra.length || other || (x.shots || []).some(s => s.mulligan) || (x.score != null && x.score !== h.score) || counts.some(([a, b]) => (a || 0) > b)) flags.push('W');
  if (x.score == null) flags.push('S');
  if (x.waiting) flags.push('H');
  const lost = names.length - (got.length - extra.length) + counts.reduce((n, [a, b]) => n + Math.max(0, b - (a || 0)), 0);
  if (lost && x.score != null && !x.waiting) flags.push('L' + lost);
  if (!flags.length && got.join() !== names.join()) flags.push('W');
  if (!lost && !extra.length && h.want.some((s, k) => { const y = x.shots[k] || {}; return (s.total != null && y.total !== s.total) || s.d.some(d => LIES.includes(d) ? y.lie !== d : ['short', 'long'].includes(d) ? y.miss !== d : d[0] === '#' ? y.pinFt !== Number(d.slice(1)) : d === 'pure' ? y.strike !== 'pure' : false) || (y.strike === 'fat') || (y.miss === 'long' && !s.d.includes('long')); })) flags.push('D');
  const q = out.filter(o => o.asked).length; if (q) flags.push('Q' + q);
  return flags;
}
async function run(file, settle = true) {
  const rows = [];
  for (const h of holes(file)) for (const [mode, turns] of Object.entries(tellings(h))) { const out = await play(turns, { pars: { 1: h.par }, settle }); rows.push({ id: mode + h.id, h, turns, flags: judge(h, out), card: show(out.at(-1).card), say: out.map(o => o.result.say) }); }
  return rows;
}
module.exports = { run, holes, tellings, judge };
if (require.main === module) run().then(rows => {
  const has = (f) => rows.filter(r => r.flags.some(x => x.startsWith(f)));
  if (process.argv.includes('-v')) for (const r of rows) if (r.flags.length) console.log(r.id.padEnd(4), r.flags.join(' ').padEnd(10), r.card);
  console.log(`${rows.filter(r => !r.flags.length).length} of ${rows.length} fully right. Wrong strokes saved ${has('W').length} (${has('W').map(r => r.id).join(' ')}), strokes missing on a scored hole ${has('L').length}, score not saved ${has('S').length}, left waiting ${has('H').length}, asked ${rows.reduce((n, r) => n + r.flags.filter(x => x[0] === 'Q').reduce((a, x) => a + Number(x.slice(1)), 0), 0)} times in ${rows.reduce((n, r) => n + r.turns.length, 0)} turns.`);
});
