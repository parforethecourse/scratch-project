// Rules alone, model alone, and rules checked by the model. Offline: nothing here is used by the app.
//   node score.cjs texts <holes.txt> [talk.txt] > texts.json      the memos to run through ev.mjs
//   node score.cjs score <holes.txt> <model-output.json> [talk.txt] [-v]
const fs = require('node:fs'), path = require('node:path');
const Q = require('../qa010/run.cjs'), { play } = require('../qa009/harness.cjs');
const A = require('../../../web/engine/analyze.js'), D = require('../../../web/engine/decide.js');
const REL = { ace: 1, eagle: -2, birdie: -1, par: 0, bogey: 1, 'double bogey': 2, 'triple bogey': 3 };
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const title = (c) => !c || c === 'none' ? null : c.replace(/\b[a-z]/g, x => x.toUpperCase());
const talk = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').slice(1);

const truth = (h) => ({ swings: h.want.map(s => [s.club, s.total]), putt: h.putts, chip: h.chips, penalty: h.penalties, score: h.score });
const empty = () => ({ swings: [], putt: 0, chip: 0, penalty: 0, score: null });
const add = (a, b) => ({ swings: [...a.swings, ...b.swings], putt: a.putt + b.putt, chip: a.chip + b.chip, penalty: a.penalty + b.penalty, score: b.score ?? a.score });
const core = (x) => JSON.stringify({ ...x, swings: x.swings.map(s => s[0]) });
const full = (x) => JSON.stringify(x);

/** Everything said on the hole, in the order it was said. The model reads a hole once, at its end. */
const whole = (turns) => turns.length === 1 ? turns[0] : turns.map(t => t[0].toUpperCase() + t.slice(1)).join('. ') + '.';
function rules(text, par) {
  const h = D.heard(A.analyze(text)); if (!h.strokes) return null;
  const o = empty();
  for (const a of h.strokes) a.type === 'swing' ? o.swings.push([a.club ?? null, a.total ?? null]) : o[a.type]++;
  if (h.result) o.score = h.result.kind === 'relative' ? par + h.result.value : h.result.value;
  return o;
}
/** The model's answer after checks a program can make: its quotes are in the words, so are its clubs and numbers, and it adds up. */
function model(text, out, par) {
  if (!out) return { bad: 'no answer' };
  const low = text.toLowerCase(), o = empty();
  for (const s of out.strokes) {
    const q = s.words.toLowerCase(); if (!q || !low.includes(q)) return { bad: 'quote' };
    const f = D.heard(A.analyze(s.words)); if (s.kind === 'other' || f.result && !(f.strokes || []).length) continue; // "I got a four" is the score
    if (s.kind === 'penalty' && !/penalt|drop|stroke|bounds/.test(q)) continue;
    if (s.kind === 'putt' || s.club === 'putter') { o.putt += s.count; continue; }
    if (s.kind !== 'swing') { o[s.kind] += s.count; continue; }
    if (s.club !== 'none') { const m = s.club.match(/^(\d) (\w+)$/); if (!(m ? (q.includes(m[1]) || q.includes(NUM[m[1]])) && q.includes(m[2]) : s.club.split(' ').every(w => q.includes(w)))) return { bad: 'club' }; }
    if (s.yards && !q.includes(String(s.yards))) return { bad: 'yards' };
    for (let k = 0; k < s.count; k++) o.swings.push([title(s.club), s.yards || null]);
  }
  if (out.score !== 'none') o.score = out.score === 'ace' ? 1 : out.score in REL ? par + REL[out.score] : Number(out.score);
  if (o.score != null && o.swings.length + o.putt + o.chip + o.penalty > o.score) return { bad: 'too many strokes' };
  return { ok: o };
}

async function score(file, outFile, talkFile, verbose) {
  const run = JSON.parse(fs.readFileSync(outFile)), by = new Map(run.rows.map(r => [r.text, r.out])), T = {};
  for (const h of Q.holes(file)) for (const mode of ['R', 'T']) {
    const turns = Q.tellings(h)[mode], want = truth(h), played = await play(turns, { pars: { 1: h.par } }), flags = Q.judge(h, played);
    const t = T[mode] = T[mode] || { n: 0, turns: 0, full: [], core: [], wrong: [], ask: 0, m: [], md: [], bad: 0, trust: 0, silent: [], quiet: 0, fixed: [], wrongRead: [], left: [], asked: 0 }, id = h.id;
    t.n++; t.turns += turns.length; t.ask += played.filter(p => p.asked).length;
    if (!flags.length) t.full.push(id); const ok = !flags.some(f => 'WLSH'.includes(f[0])); if (ok) t.core.push(id); if (flags.includes('W')) t.wrong.push(id);
    const text = whole(turns), r = model(text, by.get(text), h.par); if (r.bad) t.bad++;
    const right = r.ok && core(r.ok) === core(want); if (right) t.m.push(id); if (right && full(r.ok) === full(want)) t.md.push(id);
    // Rules checked at the end of the hole. The strokes on the card add up to the score and nothing waits: the rules stand.
    const x = played.at(-1).card.holeData[1], n = x.score == null || x.waiting ? -1 : (x.shots || []).filter(s => !s.mulligan).length + (x.putts || 0) + (x.chips || 0) + (x.penalties || 0);
    if (n === x.score) { t.trust++; if (!ok) t.silent.push(id); else if (!played.some(p => p.asked)) t.quiet++; }
    else { // otherwise the model's reading is read back once, if it adds up itself
      const m = r.ok, adds = m && m.score != null && m.swings.length + m.putt + m.chip + m.penalty === m.score;
      if (adds) { t.asked++; (right ? t.fixed : t.wrongRead).push(id); } else t.left.push(id);
    }
    if (verbose && !right) console.log(mode + h.id, 'model', r.ok ? full(r.ok) : r.bad, '\n     want', full(want), flags.join(' '));
  }
  console.log(`${path.basename(run.file)}: loads ${(run.load / 1000).toFixed(1)} s, first prompt ${(run.prime / 1000).toFixed(1)} s, then ${(run.medianMs / 1000).toFixed(1)} s (slowest tenth ${(run.p90 / 1000).toFixed(1)} s), memory ${Math.round(run.rss / 1e6)} MB`);
  for (const [m, t] of Object.entries(T)) console.log(`${m === 'R' ? 'ONE RECAP' : 'SHOT BY SHOT'}, ${t.n} holes
  rules alone    strokes and score right ${t.core.length}, fully right with no question ${t.full.length}, wrong strokes saved ${t.wrong.length} (${t.wrong}), questions ${t.ask} in ${t.turns} turns
  model alone    strokes and score right ${t.m.length}, distances too ${t.md.length}, thrown out by the checks ${t.bad}
  rules + model  rules add up on ${t.trust} (wrong anyway: ${t.silent.length} ${t.silent}); of the other ${t.n - t.trust}: model's reading right ${t.fixed.length} (${t.fixed}), wrong reading read back ${t.wrongRead.length} (${t.wrongRead}), no reading ${t.left.length} (${t.left})
                 right in the end ${t.trust - t.silent.length + t.fixed.length}`);
  if (talkFile) { const l = talk(talkFile), hit = l.filter(x => { const m = model(x, by.get(x), 4); return m.ok && core(m.ok) !== core(empty()); }), r = l.filter(x => { const o = rules(x, 4); return o && core(o) !== core(empty()); }); console.log(`TALK           rules hear a stroke or score in ${r.length} of ${l.length}, model in ${hit.length}${hit.length ? ': ' + hit.join(' | ') : ''}`); }
}
const [, , cmd, holesFile, a, b] = process.argv;
if (cmd === 'texts') { const t = new Set(Q.holes(holesFile).flatMap(h => { const x = Q.tellings(h); return [whole(x.R), whole(x.T)]; })); if (a) for (const l of talk(a)) t.add(l); console.log(JSON.stringify([...t])); }
if (cmd === 'score') score(holesFile, a, b && !b.startsWith('-') ? b : null, process.argv.includes('-v'));
