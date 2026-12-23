#!/usr/bin/env node
// Plays the unseen holes and compares the stored card with what a person wrote down beforehand.
//   wrong  = a score, hole, count, or free/counted status that is not what was said (a shot that was never hit included)
//   lost   = something said that never reached the card, with nothing asked about it
//   detail = the right strokes with a missing or wrong distance, strike, ending or putt length
//   asks   = more questions than a fair caddy would need
const path = require('node:path');
const { play } = require('../qa009/harness.cjs'), { holes } = require(path.resolve(__dirname, require.main === module && process.argv[2] || 'holes.json'));
const key = (s) => [s.club || '-', s.total ?? '', s.strike || '', s.lie || '', s.miss || s.side || '', s.pinFt ?? ''].join('|') + (s.mulligan ? '*' : '');
const club = (k) => k.split('|')[0] + (k.endsWith('*') ? '*' : '');

async function judge(h) {
  const out = await play(h.turns, { pars: h.pars, settle: true }), card = out.at(-1).card, asked = out.filter(x => x.asked || /say it again\?$/i.test(x.result.say || '')).length, bad = { wrong: [], lost: [], detail: [], asks: [] };
  for (let n = 1; n <= card.holes; n++) {
    const got = card.holeData[n], want = h.want[n] || {};
    const cmp = (name, g, w) => { if ((g ?? null) !== (w ?? null)) (g == null || g < w && name !== 'score' ? bad.lost : bad.wrong).push(`${n} ${name} ${g ?? 'none'}, said ${w ?? 'none'}`); };
    cmp('score', got.score, want.score);
    for (const k of ['putts', 'chips', 'penalties']) cmp(k, got[k] || null, want[k] || null);
    const gs = (got.shots || []).map(key), ws = want.shots || [];
    if (gs.map(club).join() !== ws.map(k => club(k.replace(/^(\||–\|)/, '-|'))).join()) (gs.length < ws.length ? bad.lost : bad.wrong).push(`${n} shots ${gs.join(', ') || 'none'}, said ${ws.join(', ') || 'none'}`);
    else gs.forEach((g, i) => { if (g !== ws[i].replace(/^(\||–\|)/, '-|')) bad.detail.push(`${n} ${g}, said ${ws[i]}`); });
    if (want.puttsFrom) { const g = (got.puttLog || []).map(p => p.from ?? null); if (JSON.stringify(g) !== JSON.stringify(want.puttsFrom)) bad.detail.push(`${n} putts from ${JSON.stringify(g)}, said ${JSON.stringify(want.puttsFrom)}`); }
    if (got.waiting) bad.detail.push(`${n} still waiting: ${got.waiting.map(a => a.club).join()}`);
  }
  if (asked > (h.asks || 0)) bad.asks.push(`${asked} asked, ${h.asks || 0} fair`);
  return { id: h.id, turns: h.turns, says: out.map(x => x.result.say), asked, bad, ok: !Object.values(bad).some(b => b.length) };
}
module.exports = { judge, holes };
if (require.main === module) (async () => {
  const all = []; for (const h of holes) all.push(await judge(h));
  for (const r of all.filter(r => !r.ok)) { console.log(`\n${r.id}`); r.turns.forEach((t, i) => console.log(`  > ${t}\n    ${r.says[i] ?? ''}`)); for (const [k, v] of Object.entries(r.bad)) for (const x of v) console.log(`  ${k.toUpperCase()}: ${x}`); }
  const n = (k) => all.filter(r => r.bad[k].length).length, turns = all.reduce((a, r) => a + r.turns.length, 0), asked = all.reduce((a, r) => a + r.asked, 0);
  console.log(`\n${all.filter(r => r.ok).length} of ${all.length} holes fully right. Holes with a wrong save ${n('wrong')}, something lost ${n('lost')}, a detail error ${n('detail')}, too many questions ${n('asks')}. ${asked} questions in ${turns} turns.`);
})();
