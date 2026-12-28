/* Voice engine: the after-round report (Ben, 2026-12-28: "accurate data matters more than new features").
 *
 *   round(card)   score against par, front and back nine, fairways, greens in regulation, putts, three-putts,
 *                 average distance for each club, and a list of what is missing so it can be filled in
 *
 * Every number is counted from the strokes as they were told, and every rate comes with its count ("2 of 5"). Nothing is
 * guessed: a hole whose putts are not known counts in no putt number and is listed under missing, and so on.
 *
 * Putts are known for a hole when it ends with a putt that went in (said, or from a count like "two putts"), when the
 * strokes logged add up to its score and end with a putt, or when it was holed from off the green (no putts). Greens in regulation are then score minus putts against par minus two, the
 * usual rule, so a hole told as "par, two putts" counts without its shots. A fairway is the tee shot on a par 4 or 5,
 * when where it finished was said.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./history.js') : root.ScratchVoice.history);
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.report = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H) {
  'use strict';
  const MISSED_FAIRWAY = new Set(['rough', 'bunker', 'trees', 'water', 'hazard', 'penalty', 'ob', 'out of bounds', 'woods', 'sand', 'fescue', 'native', 'cart path', 'deep rough', 'first cut']);
  const yards = (a) => a.unit === 'm' ? Math.round(a.total * 1.0936) : a.total;

  /** One hole, as far as the strokes told it. */
  function hole(n, h) {
    const acts = H.actsOf(h), hit = H.counted(acts), held = acts.filter(a => a.status === 'unresolved' || a.status === 'announced' && a.type !== 'mulligan');
    const putts = hit.filter(a => a.type === 'putt'), swings = hit.filter(a => a.type === 'swing'), last = hit[hit.length - 1];
    const score = h.score ?? null, par = h.par ?? null;
    // Holed: the last putt went in, or the strokes logged are the whole score and the last of them is a putt not missed.
    const holed = !!last && (last.type === 'putt' && last.made === true || !!last.holed || score != null && hit.length === score && last.type === 'putt' && last.made !== false);
    // Strokes missing from the hole, and no count of putts said: one of the missing may be a putt, so neither putts nor the green is counted.
    const complete = score != null && hit.length === score;
    const puttsKnown = holed && (score == null || complete || last.holed || putts.some(p => p.stated) || putts.length >= 3) ? putts.length : null;
    // A tally that disagrees with the score is shown, not settled: one of them is wrong and only the golfer knows which.
    const mismatch = score != null && hit.length > score ? hit.length : null;
    // The first stroke logged is the tee shot only when none are missing, or when it says so.
    const first = swings[0] && hit[0] === swings[0] ? swings[0] : null;
    const tee = first && (score == null || complete || /driver/i.test(first.club || '') || /\btee|\bdrive/i.test(first.src && first.src.q || '')) ? first : null;
    let fairway = null;
    if (par != null && par >= 4 && tee) {
      const lie = String(tee.lie || '').toLowerCase();
      if (lie === 'fairway') fairway = true;
      else if (MISSED_FAIRWAY.has(lie) || /^(left|right)$/i.test(tee.miss || '') || /^(left|right)$/i.test(tee.side || '') && !lie || tee.missed === 'fairway') fairway = false;
    }
    const gir = score != null && par != null && puttsKnown != null && mismatch == null ? score - puttsKnown <= par - 2 : null;
    return { n, par, score, putts: puttsKnown, puttActs: putts, swings, strokes: hit.length, holed, mismatch, fairway, tee, gir, held: held.length, penalties: hit.filter(a => a.type === 'penalty').length, mulligans: acts.filter(a => a.status === 'replay').length };
  }

  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const rel = (d) => d === 0 ? 'E' : d > 0 ? `+${d}` : String(d);
  /** A part of the round: what was scored, against the par of those holes. */
  function part(hs, label) {
    const scored = hs.filter(h => h.score != null && h.par != null);
    return { label, holes: hs.length, scored: scored.length, score: scored.length ? sum(scored.map(h => h.score)) : null, par: scored.length ? sum(scored.map(h => h.par)) : null, parAll: sum(hs.map(h => h.par || 0)),
      toPar: scored.length ? sum(scored.map(h => h.score - h.par)) : null, get toParText() { return this.toPar == null ? '' : rel(this.toPar); } };
  }

  function round(card) {
    const all = Object.keys(card.holeData).map(Number).sort((a, b) => a - b).map(n => hole(n, card.holeData[n]));
    const front = all.filter(h => h.n <= 9), back = all.filter(h => h.n >= 10);
    const total = part(all, 'Total'), nines = back.length ? [part(front, 'Front nine'), part(back, 'Back nine')] : [];
    const fwHoles = all.filter(h => h.par != null && h.par >= 4 && (h.score != null || h.strokes));
    const fairways = { hit: fwHoles.filter(h => h.fairway === true).length, of: fwHoles.filter(h => h.fairway != null).length, holes: fwHoles.length };
    const girHoles = all.filter(h => h.score != null);
    const gir = { hit: girHoles.filter(h => h.gir === true).length, of: girHoles.filter(h => h.gir != null).length, holes: girHoles.length };
    const pk = all.filter(h => h.putts != null);
    const putts = { total: pk.length ? sum(pk.map(h => h.putts)) : null, holes: pk.length, of: all.filter(h => h.score != null || h.strokes).length, threePutts: pk.filter(h => h.putts >= 3).map(h => h.n), perHole: pk.length ? Math.round(10 * sum(pk.map(h => h.putts)) / pk.length) / 10 : null };
    // Average distance for each club: only strokes that counted and have a distance; mulligans are not strokes.
    const by = new Map();
    for (const h of all) for (const s of h.swings) {
      const k = s.club || 'No club named'; if (!by.has(k)) by.set(k, { club: k, n: 0, noDistance: 0, sum: 0, min: null, max: null });
      const c = by.get(k); if (s.total == null) { c.noDistance++; continue; }
      const y = yards(s); c.n++; c.sum += y; c.min = c.min == null ? y : Math.min(c.min, y); c.max = c.max == null ? y : Math.max(c.max, y);
    }
    const clubs = [...by.values()].map(c => ({ club: c.club, shots: c.n, avg: c.n ? Math.round(c.sum / c.n) : null, min: c.min, max: c.max, noDistance: c.noDistance })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
    // What is missing, hole by hole, in the order it would be filled in.
    const last = Math.max(0, ...all.filter(h => h.score != null || h.strokes).map(h => h.n)), upTo = card.complete ? all.length : last, missing = [];
    for (const h of all) {
      if (h.n > upTo) break;
      const at = `Hole ${h.n}`;
      if (h.score == null) missing.push({ hole: h.n, what: 'score', say: `${at}: no score yet` });
      if (h.mismatch != null) missing.push({ hole: h.n, what: 'tally', say: `${at}: the score is ${h.score} but ${h.mismatch} stroke${h.mismatch === 1 ? ' is' : 's are'} logged` });
      else if (h.score != null && h.strokes && h.strokes < h.score) missing.push({ hole: h.n, what: 'strokes', say: `${at}: ${h.score - h.strokes} of ${h.score} strokes not logged` });
      if (h.score != null && h.putts == null) missing.push({ hole: h.n, what: 'putts', say: `${at}: number of putts not known, so putts and green in regulation leave it out` });
      h.puttActs.forEach((p, k) => { if (p.from == null) missing.push({ hole: h.n, what: 'putt distance', say: `${at}: putt ${k + 1} of ${h.puttActs.length} has no distance` }); });
      if (h.par != null && h.par >= 4 && (h.score != null || h.strokes) && h.fairway == null) missing.push({ hole: h.n, what: 'fairway', say: h.tee ? `${at}: where the ${h.tee.club || 'tee shot'} finished was not said, so the fairway is not counted` : `${at}: no tee shot logged, so the fairway is not counted` });
      h.swings.forEach((s) => { if (s.total == null) missing.push({ hole: h.n, what: 'distance', say: `${at}: ${s.club || 'a shot'} has no distance` }); else if (!s.club) missing.push({ hole: h.n, what: 'club', say: `${at}: a ${yards(s)}-yard shot has no club` }); });
      if (h.held) missing.push({ hole: h.n, what: 'held', say: `${at}: ${h.held} stroke${h.held === 1 ? ' is' : 's are'} held and not counted yet` });
    }
    return { holes: all, total, nines, fairways, gir, putts, clubs, missing, through: all.filter(h => h.score != null).length, mulligans: sum(all.map(h => h.mulligans)), penalties: sum(all.map(h => h.penalties)) };
  }

  /** "2 of 5 (40%)", or "none yet". */
  const of = (k, n) => n ? `${k} of ${n} (${Math.round(100 * k / n)}%)` : 'none yet';
  return Object.freeze({ round, of, rel });
});
