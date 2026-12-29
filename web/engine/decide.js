/* Voice engine: every decision, in one place. Facts and the card go in; the exact next card, or one question, comes out.
 *
 *   decide(frame, card, opts)            a fresh report
 *   answer(question, frame, card, opts)  words said while a question is open; null means "not an answer, hear it fresh"
 *
 * A decision is { kind, reason, changes, say }, plus:
 *   save      changes that are certain and are saved first, before the question in the same decision is asked
 *   question  what the engine keeps while it waits for the golfer (see ask())
 *   kinds     commit, pending_par | confirm, ask_target, ask_result, ask_sequence | read | undo
 * A change holds the hole's whole next list of actions (history.js). The count check, the words read back, the
 * permission and the save all come from that one list. Nothing here writes; the reducer does.
 *
 * Rules that hold for any wording:
 *   1. A hole is the open hole, a hole the golfer named, or a hole named in answer to a question. Never a guess.
 *   2. Words that point elsewhere ("back there", "that one" after moving on) stop the open hole from being used.
 *   3. A number nobody can explain stops a score from being saved on its own.
 *   4. Only a reported score may cost a question; talk is ignored and shots are logged quietly.
 *   5. A score below the strokes on its hole is never saved.
 *   6. A shot whose hole or status is open stays on the card as waiting until the golfer settles it.
 *   7. A hole never closes over waiting strokes: the score places them when one reading fits, otherwise one question does.
 *   8. A score never proves that a swing was hit twice. The golfer does.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const dep = (n, p) => node ? require(p) : root.ScratchVoice[n];
  const api = factory(dep('speech', './speech.js'), dep('evidence', './evidence.js'), dep('history', './history.js'), dep('reducer', './reducer.js'), dep('sequence', './sequence.js'), dep('delta', './delta.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.decide = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SP, EV, H, R, SEQ, D) {
  'use strict';
  const RECENT_MS = 120000;
  const NAMES = { '-3': 'albatross', '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey', 3: 'triple bogey', 4: 'quadruple bogey' };
  const FACTS = ['results', 'putts', 'chips', 'chipMentions', 'putterSwings', 'penalties', 'shots'];
  const STROKES = FACTS.filter(k => k !== 'results');
  const say = SP.say;

  const read = (reason, extra) => ({ kind: 'read', reason, changes: [], say: null, ...(extra || {}) });
  /** A question. `holes` are the only holes its answer may write; `memo` is what the golfer already told and must not lose. */
  const ask = (kind, reason, words, q = {}) => ({ kind, reason, changes: [], say: words, hole: q.hole ?? null, question: q });
  const closed = (card, n) => R.isClosed(card.holeData[n]);
  const lastSwing = (acts) => [...acts].reverse().find(a => a.type !== 'penalty' && a.type !== 'mulligan');
  const MARK_MS = 10 * 60000; // an early mulligan call nobody used lapses

  // ------------------------------------------------------------------ what was told
  function ownFacts(frame) {
    const mine = (f) => EV.who(frame, f) !== 'other', out = {};
    for (const k of FACTS) out[k] = (frame[k] || []).filter(mine);
    out.negated = out.results.filter(r => r.negated); out.results = out.results.filter(r => !r.negated);
    out.shots = out.shots.filter(s => !s.retracted && !s.notThis);
    out.indexedPutts = frame.indexedPutts || [];
    return out;
  }
  const any = (f) => ['results', 'putts', 'chips', 'chipMentions', 'putterSwings', 'penalties', 'shots', 'indexedPutts'].some(k => f[k].length);
  function what(f) {
    const r = f.results[0];
    if (!r) return f.putts.length ? `${f.putts[0].value} putts` : null;
    return r.ace ? 'hole in one' : r.kind === 'relative' ? NAMES[r.value] || null : `${r.value}`;
  }

  /** The told actions in the order they were said. A count ("two putts") and the strokes described with it are one set. */
  function memoOf(frame, f, opts) {
    const id = opts.id || 'said', now = opts.now, items = [], totals = {};
    let n = 0;
    const act = (type, x, at, o) => ({ id: `${id}.${++n}`, type, status: 'counted', at: now, src: { c: id, q: x && x.quote ? x.quote.text : '' }, ...o, pos: at });
    const where = (x) => x.at ?? frame.tokens.findIndex(t => t.s >= x.quote.s);
    const starts = f.shots.map(s => where(s)).sort((a, b) => a - b);
    // "Another", "again", "one more" beside a swing: a new one, not the same one told twice.
    const again = (s) => { const i = where(s), end = starts.find(x => x > i) ?? frame.tokens.length; return frame.tokens.slice(Math.max(0, i - 3), end).some((t, k, l) => {
      const p = l[k - 1], q = l[k + 1], thing = (x) => !!x && (x.role === 'club' || x.num != null || ['yard', 'yards', 'it', 'one', 'shot', 'swing', 'hit', 'swung', 'club'].includes(x.t));
      return t.t === 'again' ? thing(p) : t.t === 'another' && thing(q) && !l.slice(k + 1, i - Math.max(0, i - 3)).some(x => x.p); }); };
    for (const s of f.shots) if (s.club !== 'Putter') items.push(act('swing', s, where(s), { ...(again(s) ? { again: true } : {}), club: s.club, ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...(s.mulligan ? { status: 'replay' } : {}), ...H.detail(s.detail || {}) }));
    for (const [type, key, events] of [['putt', 'putts', f.putterSwings], ['chip', 'chips', f.chipMentions], ['penalty', 'penalties', f.penalties.filter(p => p.event)]]) {
      const counts = f[key].filter(c => !c.event && !c.more), values = [...new Set(counts.map(c => c.value))];
      if (values.length > 1) return { conflict: 'conflicting_' + key };
      const told = events.map(e => act(type, e, where(e), { ...(e.detail || {}) }));
      for (const m of f[key].filter(c => c.more)) for (let k = 0; k < m.value; k++) told.push(act(type, m, where(m), {}));
      if (values.length) {
        const said = values[0]; totals[key] = said;
        if (said > 15) return { conflict: key + '_range' };
        if (told.length > said) return { conflict: key + '_disagree', said, told: told.length };
        const last = told[told.length - 1], gap = Array.from({ length: said - told.length }, () => act(type, counts[0], last ? last.pos : where(counts[0]), {}));
        if (last && last.made === true) told.splice(told.length - 1, 0, ...gap); else told.push(...gap);
        for (const t of told) { t.stated = true; if (counts.length && where(counts[0]) > t.pos && type === 'putt') t.pos = Math.max(t.pos, 0); }
      }
      items.push(...told);
    }
    items.sort((a, b) => a.pos - b.pos);
    const indexed = [];
    for (const x of f.indexedPutts) {
      const own = items.filter(a => a.type === 'putt')[x.index - 1], d = { ...(x.from != null ? { from: x.from } : {}), ...(x.made != null ? { made: x.made } : {}) };
      if (own && f.putts.length + f.putterSwings.length) Object.assign(own, d); else indexed.push({ ...act('putt', x, 0, d), index: x.index });
    }
    for (const a of [...items, ...indexed]) delete a.pos;
    return { items, totals, indexed, fix: frame.correction.length > 0 || frame.replaceTarget };
  }

  // ------------------------------------------------------------------ one hole: from what was told to its next list
  /**
   * @returns {{ask:any} | {change:any, blocker?:string, tallies?:boolean, order?:any}}
   */
  const LAST_PUTT = (frame) => frame.tokens.some((t, i, T) => ['last', 'final'].includes(t.t) && T[i + 1] && T[i + 1].t === 'putt');
  function plan(hole, f, frame, card, o) {
    const h = card.holeData[hole] || {}, par = h.par ?? null, open = !closed(card, hole), said = f.results;
    const conflict = (reason, words, more) => ({ ask: ask('ask_result', reason, words || say.askResult(hole), { hole, holes: [hole], why: reason, ...(more || {}) }) });
    const totals = new Set(); let relative = null, ace = false;
    for (const r of said) {
      if (r.kind === 'strokes') { totals.add(r.value); if (r.ace) ace = true; }
      else if (par != null) totals.add(par + r.value);
      else { if (relative != null && relative !== r.value) return conflict('conflicting_results'); relative = r.value; }
    }
    if (totals.size > 1 || (relative != null && totals.size)) return conflict('conflicting_results');
    const strokes = totals.size ? [...totals][0] : null, hasResult = strokes != null || relative != null;
    for (const d of frame.parDescriptors) if (par != null && d.value !== par) return { ask: ask('ask_target', 'par_mismatch', say.askTarget(), { facts: f }) };

    const memo = o.memo || memoOf(frame, f, o);
    if (memo.conflict) return conflict(memo.conflict, memo.told ? say.askPutts(memo.said, memo.told, hole) : null);
    memo.closes = hasResult;
    // "Hole one was a par with two putts": another score and fewer putts together are a correction, and it is read back.
    if (h.score != null && strokes != null && strokes < h.score && ['putts', 'chips', 'penalties'].some(k => memo.totals[k] != null)) memo.fix = true;
    // The ball is in the hole already: a made putt told now is that same putt.
    const inHole = lastSwing(H.counted(H.actsOf(h))), one = memo.items.length === 1 ? memo.items[0] : memo.indexed.length === 1 && !memo.items.length ? memo.indexed[0] : null;
    if (inHole && inHole.type === 'putt' && (inHole.made === true && (!inHole.madeGuess || LAST_PUTT(frame)) || inHole.made == null && LAST_PUTT(frame)) && one && one.type === 'putt' && one.made === true && !memo.totals.putts && (one.from == null || inHole.from == null || one.from === inHole.from)) {
      memo.inHole = true; if (one.from != null) memo.holedFrom = one.from; memo.items = []; memo.indexed = [];
    }
    if (o.correction != null) memo.fix = o.correction;
    let acts = H.actsOf(h); const before = JSON.stringify(acts), own = memo.items.length > 0;
    if (memo.inHole) { const p = lastSwing(H.counted(acts)); p.made = true; delete p.madeGuess; }
    if (memo.holedFrom != null) lastSwing(H.counted(acts)).from = memo.holedFrom;
    // Playing on, or giving the score, without calling the last shot a mulligan: it was a stroke.
    if (own || hasResult) for (const a of H.unresolved(acts, 'replay')) { a.status = 'counted'; delete a.why; }
    // Strokes held because they disagreed with the score: a new telling of them takes their place, anything else keeps them.
    const tally = H.unresolved(acts, 'tally');
    if (tally.length && (own || hasResult)) {
      if (H.retell(tally.map(settled), memo.items, true)) acts = acts.filter(a => !tally.includes(a));
      else for (const a of tally) { a.status = 'counted'; delete a.why; }
    }
    // "Taking a mulligan", said before it was hit: the next swing is the free one. "No, I hit 7 iron" takes the call back.
    const mark = H.announced(acts); let free = null;
    if (mark && (own || hasResult)) {
      const swing = memo.items.find(a => a.type === 'swing');
      if (swing || hasResult || frame.leadingDeny) acts = acts.filter(a => a !== mark);
      if (swing && !frame.leadingDeny && !frame.mulligans.length && o.now - mark.at <= MARK_MS && !memo.items.some(a => a.status === 'replay')) free = swing.id;
    }
    // "I was just short of the green, then I chipped": the first half is how the shot already on the card finished.
    const prior = frame.leadEnd && open && o.forced == null && !memo.fix ? lastSwing(H.counted(acts)) : null;
    if (prior && prior.type === 'swing' && !['lie', 'miss', 'missed', 'pinFt'].some(k => prior[k] != null)) for (const [k, v] of Object.entries(frame.leadEnd)) if (prior[k] == null) prior[k] = v;
    // A club said as it was hit, and then the next stroke: it was played. A club about as long or longer means it was that one instead.
    for (const a of acts.filter(x => x.ahead && x.why === 'words')) {
      const next = memo.items.find(x => x.status === 'counted'); if (!next || next.type === 'swing' && (!next.club || next.club === a.club)) continue;
      const p = SEQ.carry(a.club), q = next.type === 'swing' ? SEQ.carry(next.club) : 0;
      if (p != null && q != null && q >= p - 20) acts = acts.filter(x => x !== a); else { a.status = 'counted'; delete a.why; delete a.ahead; }
    }
    if (o.settle) acts = o.settle(acts);
    // Strokes held for the words they were told with. The score can only show that they do not belong. When it needs them,
    // the golfer hears them in the read-back, unless this memo ends with "save it".
    const unsure = H.unresolved(acts, 'words'); let asked = false;
    if (unsure.length && (hasResult || o.closing)) {
      const rest = acts.filter(a => !unsure.includes(a)), full = acts.map(a => unsure.includes(a) ? settled(a) : a);
      const sum = (l) => { const m = H.merge(H.view(h, l), { ...memo }, strokes); return m.conflict ? null : H.count(m.acts); }, out = sum(rest), all = sum(full);
      if (strokes != null && out === strokes) acts = rest;
      else { acts = strokes == null || all != null && all <= strokes ? full : rest; asked = !frame.saveIt && !unsure.every(a => a.ahead); }
    }
    // Which hole were the last strokes on? Until that is known, what follows waits with them, in order.
    let carry = null;
    const wait = H.unresolved(acts);
    if (wait.length && own && !hasResult) {
      const m = H.merge({ acts: wait.map(settled) }, memo, null);
      if (m.conflict) return conflict('fewer_than_logged', say.askCount(m, hole));
      const held = m.acts.map(a => { const w = wait.find(x => x.id === a.id); return { ...a, status: 'unresolved', why: w ? w.why : 'hole' }; });
      const all = [...acts.filter(a => !wait.includes(a)), ...held];
      return { change: { hole, par, ...told(memo, f, false), ...(JSON.stringify(all) === before ? { noop: true } : { acts: all }) }, waiting: true };
    }
    if (wait.length && (hasResult || o.closing)) {
      const next = R.nextOpen(card, hole), rest = acts.filter(a => !wait.includes(a)), all = acts.map(a => wait.includes(a) ? settled(a) : a);
      const n = (l) => { const m = H.merge(H.view(h, l), { ...memo }, strokes); return m.conflict ? null : H.count(m.acts); };
      const place = o.place || (next == null ? 'here' : strokes != null && n(all) === strokes ? 'here' : strokes != null && n(rest) === strokes ? 'next' : null);
      if (!place) return { ask: ask('ask_target', 'place_waiting', say.askPlace(D.name(wait), hole, next), { hole, next, candidates: [hole, next], holes: [hole, next], frame, forced: o.forced ?? null, auth: o.auth || null }) };
      acts = place === 'here' ? all : rest;
      if (place === 'next') carry = { hole: next, par: (card.holeData[next] || {}).par ?? null, current: true, acts: H.derive([...H.actsOf(card.holeData[next]), ...wait.map(settled)]) };
    }
    const storedPutts = H.counted(acts).some(a => a.type === 'putt');
    const joined = H.merge(H.view(h, acts), memo, strokes, { noRepeat: o.noRepeat });
    if (joined.conflict) return conflict('fewer_than_logged', say.askCount(joined, hole));
    acts = joined.acts; for (const a of acts) if (memo.items.some(x => x.id === a.id)) workOut(h, acts, a);
    let order = null;
    if (free && acts.some(a => a.id === free)) { acts.find(a => a.id === free).status = 'replay'; memo.items.find(a => a.id === free).status = 'replay'; H.derive(acts); }
    if (!o.loose && !hasResult && !joined.retold && open && o.forced == null && !memo.items.some(a => a.status === 'replay')) order = shotOrder(card, hole, acts, memo.items, frame.nextHole && H.count(H.actsOf(h)) > 0);

    const putts = H.counted(acts).filter(a => a.type === 'putt').length;
    if (ace && putts) return conflict('ace_with_putts');
    if (strokes != null && (strokes < 1 || strokes > 30)) return conflict('strokes_range');
    if (putts > 10) return conflict('putts_range');
    let n = H.count(acts);
    // "In the water, took a drop ... for a seven": when the strokes come to one less than the score, the drop was the penalty.
    if ((frame.drops || []).length === 1 && strokes === n + 1 && !acts.some(a => a.type === 'penalty') && memo.items.length) {
      const at = Math.max(0, ...acts.map((a, i) => ['water', 'ob', 'trees'].includes(a.lie) ? i + 1 : 0));
      const x = { id: `${o.id || 'c' + o.now}.drop`, type: 'penalty', status: 'counted', at: o.now, src: { c: String(o.id || 'c'), q: 'drop' } };
      acts = H.derive([...acts.slice(0, at), x, ...acts.slice(at)]); memo.items.push(x); n++;
    }
    const final = strokes ?? h.score ?? null, holedNth = memo.indexed.some(x => x.made === true), loose = !holedNth && memo.totals.putts == null && !storedPutts && strokes != null && n < strokes;
    // "Tapped in for bogey" describes a putt, not how many there were, unless the strokes add up.
    if (loose) for (const a of acts) if (a.type === 'putt') a.loose = true;
    const change = { hole, par, ...(strokes != null ? { strokes } : relative != null ? { relative, pendingPar: true } : {}), ...told(memo, f, loose), acts };
    if (holedNth && hasResult && change.add) { change.putts = putts; delete change.add; } // "second putt went in": two putts, said with the score
    if (ace) { change.none = ['putts']; change.putts = 0; }
    else if (memo.totals) for (const k of Object.keys(memo.totals)) if (memo.totals[k] === 0) (change.none = change.none || []).push(k);
    if (final != null && n > final) {
      const swings = memo.items.some(a => a.type === 'swing');
      const more = { memo, facts: f, strokes: n };
      if (strokes != null) {
        const q = conflict('shots_exceed_total', say.askTally(n, strokes, hole), more);
        // The strokes wait on the card for the answer, where Undo, "no" and playing on all find them. They are not counted yet.
        if (open && swings && !o.unsaved) {
          const fresh = new Set(memo.items.map(a => a.id)), was = new Set(tally.map(a => a.id));
          q.ask.save = [{ hole, par, acts: acts.map(a => (fresh.has(a.id) || was.has(a.id)) && a.status === 'counted' ? { ...a, status: 'unresolved', why: 'tally' } : a) }]; 
          delete q.ask.question.memo; q.ask.question.held = true;
          if (JSON.stringify(q.ask.save[0].acts) === before) delete q.ask.save;
        }
        return q;
      }
      return conflict(o.late ? 'late_detail_exceeds_score' : 'stats_exceed_total', `That doesn't fit ${final} on hole ${hole}. What did you make there?`, more);
    }
    const tallies = strokes != null && n === strokes && memo.items.length >= 2;
    if (JSON.stringify(acts) === before && !change.none) delete change.acts;
    let tally_ = null, blocker = joined.repeats && H.count(acts) === strokes ? 'repeat_shot' : asked ? 'held_strokes' : null;
    // The hole was told to the end with no score: the count on this same list is read back.
    const last = lastSwing(H.counted(acts)), holed = !!last && (last.holed === true || (last.made === true && !last.madeGuess) || last.type === 'putt' && last.made !== false && memo.totals.putts > 0);
    const missed = !!last && last.type === 'putt' && last.made === false;
    if (open && !hasResult && !order && (own || memo.inHole) && !memo.fix && !missed && n >= 1 && ((putts && memo.items.some(a => a.type === 'swing')) || (holed && n >= (par ?? 4) - 1))) { if (memo.items.some(a => a.type === 'swing')) { change.strokes = n; blocker = 'inferred_total'; } else tally_ = n; }
    if (ace && EV.who(frame, said.find(r => r.ace)) !== 'self') blocker = blocker || 'ace_needs_subject';
    if (h.score != null && strokes != null) {
      if (h.score === strokes) { delete change.strokes; if (!change.acts) return { change: { ...change, strokes, noop: true } }; change.strokes = strokes; change.replace = true; }
      else { change.replace = true; change.before = h.score; if (o.forced == null && !frame.replaceTarget && !frame.correction.length) blocker = blocker || 'occupied'; }
    }
    if (!change.acts && change.strokes == null && change.relative == null && !change.none) return { change: { ...change, noop: true } };
    return { change, blocker, tallies, order, carry, ...(tally_ ? { soFar: tally_ } : {}) };
  }

  /** The told part of a change, for the words spoken back. */
  function told(memo, f, loose) {
    const o = {}, of = (t) => memo.items.filter(a => a.type === t && a.status !== 'unresolved'), swings = memo.items.filter(a => a.type === 'swing' && a.status !== 'unresolved');
    if (swings.length) o.shots = swings.map(a => ({ club: a.club ?? null, ...(a.total != null ? { total: a.total, unit: a.unit } : {}), ...(a.status === 'replay' ? { mulligan: true } : {}), ...H.detail(a) }));
    const single = !f.results.length && !swings.length;
    for (const [type, key, log] of [['putt', 'putts', 'puttLog'], ['chip', 'chips', 'chipLog'], ['penalty', 'penalties']]) {
      const list = of(type), stated = memo.totals[key]; if (!list.length && stated == null) continue;
      const details = type === 'putt' ? list.map(a => ({ ...(a.from != null ? { from: a.from } : {}), ...(a.made != null ? { made: a.made } : {}) })) : list.map(a => ({ ...(a.club ? { club: a.club } : {}), ...H.detail(a) }));
      if (type === 'putt' && loose) continue;
      if (stated == null && single) { o.add = o.add || {}; o.add[key] = list.length; if (log && details.some(d => Object.keys(d).length)) o.add[log] = details; }
      else { o[key] = stated ?? list.length; if (log && details.some(d => Object.keys(d).length)) o[log] = details; }
    }
    if (memo.indexed.length) { o.add = o.add || {}; o.add.putts = memo.indexed.length; o.add.puttLog = memo.indexed.map(x => ({ from: x.from, made: x.made })); }
    return o;
  }

  /**
   * Ben's shot order, checked stroke by stroke on the joined list. The first stroke that breaks it waits on the card:
   * the same club again may be a mulligan; a much longer club, or a tee club after putts, may be the next hole.
   */
  function shotOrder(card, hole, acts, items, saidNext) {
    const sim = { shots: [], putts: 0 }, fresh = new Set(items.map(a => a.id));
    let found = null;
    if (saidNext && items.length && R.nextOpen(card, hole) != null) found = { reason: 'next_hole', id: items[0].id, club: items[0].club };
    for (const a of acts) {
      if (a.status !== 'counted') { if (a.status === 'replay') sim.shots.push({ club: a.club, mulligan: true }); continue; }
      if (a.type === 'putt') { sim.putts++; if (a.made === true && !a.madeGuess && !a.inferred) sim.holed = true; continue; }
      if (a.type === 'penalty') sim.again = true;
      if (a.type === 'penalty' || !a.club) { if (a.type !== 'penalty') sim.shots.push({ club: null }); continue; }
      const brk = !found && fresh.has(a.id) && (a.type === 'swing' || (sim.shots.length && sim.shots[sim.shots.length - 1].club === a.club)) ? SEQ.breaks(sim, a.club) : null;
      const retee = brk && brk.reason === 'same_club' && sim.again; // a penalty already says why the club was hit again
      sim.again = false;
      // Out of the trees with a short punch, then a long club: that is how the hole goes on, not a new hole.
      const last = sim.last, usual = last ? SEQ.carry(last.club) : null, recovery = !!last && brk && brk.reason === 'longer_club' && last.total != null && last.lie !== 'green' && (last.total <= usual * 0.6 || sim.trouble && last.total <= usual * 0.8);
      sim.trouble = !!last && ['trees', 'bunker', 'water'].includes(last.lie); sim.last = a;
      if (brk && !retee && !recovery) { found = { ...brk, club: a.club, id: a.id }; }
      sim.shots.push({ club: a.club });
    }
    if (!found) return null;
    const from = acts.findIndex(a => a.id === found.id);
    if (found.reason === 'same_club') { acts[from].status = 'unresolved'; acts[from].why = 'replay'; }
    else for (const a of acts.slice(from)) { a.status = 'unresolved'; a.why = 'hole'; }
    H.derive(acts);
    return found;
  }

  // ------------------------------------------------------------------ a fresh report
  const REMARK = new Set(['qualifying_remark', 'unfamiliar', 'unclear_lead']);
  /**
   * The last word on what may be written. Plain golf talk is saved as judged. When the memo has words that nothing
   * accounts for (frame.open, account.js), nothing it says is counted until the golfer says "save it" or yes: a score is
   * read back, strokes without one are held on the card. No reading of the words, and no sum, changes that.
   */
  function decide(raw, card, opts = {}) {
    const d = gate(raw, card, opts);
    if (!raw.saveIt || !['commit', 'confirm'].includes(d.kind)) return d;
    // "254 yards, save it", about a held stroke: the order is for that stroke too.
    return { ...d, changes: d.changes.map(c => {
      if (!c.acts || c.strokes != null || c.relative != null || !card.holeData[c.hole]) return c;
      const told = new Set(H.diff(H.actsOf(card.holeData[c.hole]), c.acts).altered.map(a => a.id));
      return told.size ? { ...c, acts: H.derive(c.acts.map(a => a.why === 'words' && told.has(a.id) ? settled(a) : a)) } : c;
    }) };
  }
  /**
   * A word nothing accounts for, in the middle of what was reported ("off the zorp 225"): part of the report was not
   * understood. So is the golfer's own doubt about it. The same word before or after it is a remark beside a clear report.
   */
  function unclear(frame) {
    if (frame.ownDoubt) return true;
    const T = frame.tokens, open = new Set(frame.open), told = new Set([...FACTS.flatMap(k => frame[k] || []), ...(frame.putterSwings || [])].map(x => T[x.at])), hard = (t) => !t.p && (t.role || t.used || t.num != null || told.has(t) || L_NAMED(t)), spans = new Map();
    T.forEach((t, i) => { if (hard(t)) { const s = spans.get(t.stmt); if (s) s[1] = i; else spans.set(t.stmt, [i, i]); } });
    return T.some((t, i) => { const s = spans.get(t.stmt); return !t.p && !hard(t) && s && i > s[0] && i < s[1] && t.t.split(' ').some(w => open.has(w)); });
  }
  function gate(raw, card, opts) {
    const here = card.cursor && !card.complete && opts.forced == null, now = { now: Date.now(), ...opts };
    if (raw.toApp) return appTalk(raw, card, now);
    if (here && raw.finished && !EV.hasFacts(raw)) return finishedHole(card);
    // "It's 165 yards", before anything was hit: the hole. After a stroke it is how far that went.
    if (here && raw.maybeLength && !H.strokes(H.actsOf(card.holeData[card.cursor])).length) return spotted({ ...raw, shots: [], announced: null, spots: { length: raw.maybeLength, hole: null, before: null, now: null } }, card, now);
    if (here && raw.spots && !raw.question) return spotted(raw, card, now);
    if (raw.refused) return read('cancel', { say: NOT_A_REPORT.cancel });
    const frame = EV.check(raw), open = (frame.open || []).length > 0, d = judge(frame, card, open && !frame.saveIt ? { ...opts, saveFirst: false, loose: true } : opts);
    if (!open) return d;
    if ((opts.remarks === 'save' || opts.remarks === 'unclear' && !unclear(frame)) && !frame.saveIt) return judge(frame, card, opts); // remarks beside a clear report do not hold it
    if (frame.saveIt) return d.kind === 'confirm' && !d.save && d.reason.split(',').every(r => REMARK.has(r)) ? { kind: 'commit', reason: 'save_it', changes: d.changes, say: null } : d;
    const known = new Set(Object.values(card.holeData).flatMap(h => H.actsOf(h)).map(a => a.id)), all = [...(d.save || []), ...d.changes];
    if (!all.some(c => c.acts || c.strokes != null || c.relative != null)) return d; // a note, a move, a question
    const why = ['open_words', ...(d.kind === 'confirm' ? d.reason.split(',').filter(r => r === 'qualifying_remark' || !REMARK.has(r)) : [])];
    const left = d.changes.find(c => c.skip), gone = left ? H.unresolved(H.actsOf(card.holeData[left.hole]), 'words') : [];
    if (gone.length) return { ...readBack(d.changes, why, { saveFirst: false }), ask: `Skip hole ${left.hole} and leave out ${D.name(gone)}?` };
    if (d.kind === 'confirm') return readBack(d.changes, why, { saveFirst: false });
    const holds = (c) => {
      const before = H.diff(H.actsOf(card.holeData[c.hole]), c.acts || []);
      return c.strokes == null && c.relative == null && !closed(card, c.hole) && !before.removed.length && !before.altered.length && !before.settled.length;
    };
    // Where a stroke already on the card finished, told in a chatty memo: kept as the golfer's words, and said so.
    const detail = (c) => {
      const x = H.diff(H.actsOf(card.holeData[c.hole]), c.acts || []);
      return c.strokes == null && c.relative == null && c.note && x.altered.length && !x.added.length && !x.removed.length && !x.settled.length;
    };
    if (!d.save && all.every(detail)) return { ...d, reason: 'kept_note', changes: d.changes.map(({ hole, par, current, note }) => ({ hole, par, current, note })), say: 'Kept as a note.' };
    if (!all.every(holds)) return d.save || !d.changes.length ? { ...d, save: undefined } : readBack(d.changes, why, { saveFirst: false });
    const hold = (c) => ({ hole: c.hole, par: c.par, current: c.current, ...(c.auth ? { auth: c.auth } : {}), ...(c.note ? { note: c.note } : {}),
      ...(c.acts ? { acts: H.derive(c.acts.map(a => !known.has(a.id) && (a.status === 'counted' || a.why === 'tally') ? { ...a, status: 'unresolved', why: 'words' } : a)) } : {}) });
    return { ...d, changes: d.changes.map(hold), ...(d.save ? { save: d.save.map(hold) } : {}), soFar: undefined };
  }
  /** "Save it", said on its own: the strokes held on the open hole count. Null when there are none. */
  function saveHeld(card) {
    const hole = card.cursor, acts = hole && !card.complete ? H.actsOf(card.holeData[hole]) : [];
    if (!H.unresolved(acts, 'words').length) return null;
    return { kind: 'commit', reason: 'save_it', changes: [{ hole, par: card.holeData[hole].par ?? null, current: true, acts: H.derive(acts.map(a => a.why === 'words' ? settled(a) : a)) }], say: null };
  }
  /** "No" to what is held: it is left out. Null when nothing is held. */
  function dropHeld(card) {
    const hole = card.cursor, acts = hole && !card.complete ? H.actsOf(card.holeData[hole]) : [];
    if (!H.unresolved(acts, 'words').length) return null;
    return { kind: 'commit', reason: 'held_dropped', changes: [{ hole, par: card.holeData[hole].par ?? null, current: true, acts: H.derive(acts.filter(a => a.why !== 'words')) }], say: null };
  }
  function judge(raw, card, opts = {}) {
    const frame = EV.check(raw), o = { now: Date.now(), saveFirst: true, ...opts };
    if (frame.undo && o.forced == null) return { kind: 'undo', reason: 'spoken_undo', changes: [], say: null };
    if (frame.dropped.length && !EV.hasFacts(frame) && !frame.question && !frame.readCommand && !frame.moves.length && !frame.mulligans.length)
      return read('ignored', { ignored: 'not_reported', dropped: frame.dropped, hole: card.cursor });
    const call = o.forced == null ? mulliganCall(frame, card, o) : null; if (call) return call;
    const d = quiet(frame, card, core(frame, card, o), o), miss = ['commit', 'ask_sequence'].includes(d.kind) ? unheard(frame, d) : null;
    if (miss) d.unheard = miss;
    // Golf talk said with a shot ("driver into the trees on the right") is kept as a note in the same save.
    const ch = d.changes[0];
    if (d.kind === 'commit' && d.reason !== 'remark' && d.changes.length === 1 && ch.current && ch.strokes == null && ch.relative == null && !ch.playFrom && !ch.skip &&
        (frame.remarkWords || []).some(w => !['drive', 'putt', 'chip', 'yards', 'carry', 'carried'].includes(w))) ch.note = frame.text.trim();
    return d;
  }

  /** The one number nothing else explains is the last thing said, and not "one" ("thinned one"). */
  const endsWithScore = (frame) => frame.unexplained.length === 1 && frame.unexplained[0].value > 1 && frame.unexplained[0].quote.e === Math.max(...frame.tokens.filter(t => !t.p).map(t => t.e));
  /** Is the score exactly the strokes told and stored? */
  const addsUp = (d, card) => d.changes.every(c => c.strokes != null && c.strokes === H.count(c.acts || H.actsOf(card.holeData[c.hole])));

  /** What scope.js found the whole report to be: not a report of play here and now. */
  const NOT_A_REPORT = { plan: null, past: null, other: null, cancel: 'Okay, not saved.', hold: 'Okay, take your time. Nothing saved yet.' };
  function core(frame, card, o) {
    if (frame.scope in NOT_A_REPORT) return read(frame.scope === 'plan' ? 'intent' : frame.scope === 'other' ? 'other_golfer' : frame.scope, { say: NOT_A_REPORT[frame.scope] });
    if (frame.scope === 'elsewhere' && o.forced == null) {
      const a = card.lastAdvance, fresh = a && a.to === card.cursor && !H.strokes(H.actsOf(card.holeData[card.cursor])).length;
      if (!(fresh && !frame.results.length)) return ask('ask_target', 'relative_hole', say.askTarget(what(ownFacts(frame))), { frame: { ...frame, scope: null } });
    }
    const forced = o.forced ?? null, now = o.now, cur = card.cursor;
    const recent = forced == null && card.lastAdvance && now - card.lastAdvance.at <= RECENT_MS && card.lastAdvance.to === cur ? card.lastAdvance : null;
    if (frame.question && !frame.readCommand && !frame.holes.length && !frame.results.length && !frame.aboutRound) return read('chatter');
    if (frame.question || frame.readCommand) {
      const hole = frame.holes.length === 1 ? frame.holes[0].hole : (recent ? recent.from : cur);
      return read('question', { readHole: hole, say: SP.answer(card, hole) });
    }
    if (frame.invalidNumber) return ask('ask_result', 'invalid_number', 'Please repeat the hole and result in whole numbers.', {});
    // "The way to play it is driver, 7 iron, two putts for par": nothing says it was done.
    if (forced == null && frame.doubt && !frame.holes.length && !frame.correction.length && frame.results.length) {
      const d = core({ ...frame, doubt: false }, card, { ...o, saveFirst: false });
      return d.kind === 'commit' && d.changes.length === 1 ? readBack(d.changes, ['unclear_lead'], { saveFirst: false }) : d;
    }
    if (forced == null && !o.whole) { const w = wholeHole(frame, card, o) || perhaps(frame, card, o); if (w) return w; }
    const adv = card.lastAdvance, justLeft = adv && adv.to === cur && !H.strokes(H.actsOf(card.holeData[cur])).length && closed(card, adv.from);
    if (forced == null && ['ambiguous', 'there'].includes(frame.deictic) && !frame.holes.length) {
      // "That hole", "there": with a stroke on the open hole, or a whole hole told, it is the open one. Right after a score
      // it is the one just finished: counts go there (afterScore), a second score is asked about.
      const result = frame.results.length > 0, strokes = frame.shots.length > 0 || cur && H.count(H.actsOf(card.holeData[cur])) > 0, first = !Object.values(card.holeData).some(h => h.score != null);
      const here = !frame.correction.length && !(justLeft && !result) && (strokes || first || !result);
      const back = justLeft && !result && !frame.shots.length;
      if (here || back) frame = { ...frame, deictic: null, requiresTarget: !!(frame.history.length || frame.locations.length || frame.times.length || frame.correction.length || frame.unexplained.length), lateFix: back && frame.correction.length > 0 };
    }
    // "I hit driver on that hole" just after a score: the finished hole or the new one, and nothing on the card says which.
    if (forced == null && justLeft && frame.deictic && !frame.results.length && frame.shots.length && !frame.holes.length && !frame.correction.length)
      return ask('ask_target', 'after_advance', say.askTarget(null, [adv.from, cur]), { frame, candidates: [adv.from, cur] });
    // While a hole is being played, "from way back there" or "by the trees" says where the ball was, not which hole.
    if (forced == null && cur && !frame.results.length && !frame.correction.length && H.count(H.actsOf(card.holeData[cur]))) {
      const real = (x) => POINTER.test(x.quote.text), history = frame.history.filter(real), locations = frame.locations.filter(real);
      if (history.length < frame.history.length || locations.length < frame.locations.length) frame = { ...frame, history, locations, requiresTarget: !!(history.length || locations.length || frame.times.length || frame.deictic === 'ambiguous' || frame.unexplained.length) };
    }
    frame = previousHole(frame, card);
    const f = ownFacts(frame), others = FACTS.some(k => (frame[k] || []).some(x => EV.who(frame, x) === 'other'));
    const bare = forced == null && cur && !card.complete && !frame.holes.length;

    if (forced == null) { const fixed = finishedStroke(frame, f, card, o); if (fixed) return fixed; }
    if (forced == null && frame.moves.length) { const m = move(frame, f, card, o); if (m) return m; }
    if (bare && frame.announced) return announcedShot(frame, card, o);
    if (bare) { const last = aboutLast(frame, f, card, o); if (last) return last; }

    // "Five", alone, on a hole with strokes: most likely the score, so it is read back.
    const alone = bare && !any(f) && frame.unexplained.length === 1 && frame.tokens.every(t => t.p || t.role === 'unexplained' || ['a', 'an', 'just', 'only', 'so', 'ok', 'okay', 'well'].includes(t.t));
    // On an untouched hole it is only taken for one when it is an ordinary score there ("6"), not any stray number ("02").
    const lone = alone ? frame.unexplained[0].value : 0, parHere = cur && card.holeData[cur].par || 4;
    if (lone > 1 && lone <= 15 && (H.count(H.actsOf(card.holeData[cur])) || lone >= parHere - 1 && lone <= parHere + 5)) {
      const u = frame.unexplained[0], r = core({ ...frame, unexplained: [], requiresTarget: false, results: [{ ...u, kind: 'strokes', via: 'bare', at: u.at ?? 0 }] }, card, o);
      const holedOut = H.counted(H.actsOf(card.holeData[cur])).some(a => a.type === 'putt'); // after the putts, a number is the score
      return r.kind === 'commit' && !holedOut && !addsUp(r, card) ? readBack(r.changes, ['bare_number'], { saveFirst: false }) : r;
    }
    // "Two putts, five": the number is the score when the strokes on the hole, with these, come to exactly that.
    if (bare && any(f) && !f.results.length && endsWithScore(frame) && !frame.history.length && !frame.locations.length && !frame.hedges.length && !frame.correction.length) {
      const u = frame.unexplained[0], r = core({ ...frame, unexplained: [], requiresTarget: false, results: [{ ...u, kind: 'strokes', via: 'bare', at: u.at ?? 0 }] }, card, { ...o, saveFirst: false });
      if (r.kind === 'commit' && r.changes.length === 1 && r.changes[0].acts && addsUp(r, card)) return r;
    }
    if (!any(f)) {
      if (others || (frame.strokesSeen && !frame.endOnly)) return read('other_golfer');
      if (frame.futures.some(x => !x.notDone)) return read('intent');
      const named = forced ?? (frame.holes.length === 1 ? frame.holes[0].hole : null);
      if (named != null) {
        if (named < 1 || named > card.holes) return ask('ask_target', 'out_of_range', say.outOfRange(named, card.holes), {});
        return ask('ask_result', 'no_result', say.askResult(named), { hole: named, holes: [named] });
      }
      if (frame.holes.length > 1) return ask('ask_target', 'several_holes', say.askTarget(), {});
      if (recent || frame.requiresTarget) return ask('ask_target', 'unresolved_reference', say.askTarget(), {});
      return { ...ask('ask_result', f.negated.length ? 'negated' : 'unrecognised', cur ? say.askResult(cur) : say.askTarget(), { hole: cur, holes: [cur] }), aiEligible: !f.negated.length && !!cur };
    }
    if (f.negated.length && !f.results.length) return ask('ask_result', 'negated', recent ? say.askTarget() : say.askResult(cur), recent ? {} : { hole: cur, holes: [cur] });

    // Hopes and plans cancel the facts in their own statement only.
    const plans = frame.futures.filter(x => !x.notDone);
    if (plans.length || frame.wish) {
      const planned = (x) => frame.wish && x.at > frame.wish.from && x.at < frame.wish.to || plans.some(p => EV.statementOf(frame, p) === EV.statementOf(frame, x) && !(p.at > x.at && p.seg !== x.seg)); // "hit 7 iron, want a beer"
      for (const k of [...FACTS, 'indexedPutts']) f[k] = f[k].filter(x => !planned(x));
      if (!any(f)) return read('intent');
    }

    // ---- which hole
    const named = [...new Set(frame.holes.map(h => h.hole))], blockers = [], elsewhere = frame.history.length || frame.locations.length || frame.times.length;
    const which = (reason, c) => ask('ask_target', reason, say.askTarget(what(f), c), { frame, candidates: c });
    let targets;
    if (forced != null) targets = [{ hole: forced, f }];
    else {
      const bad = named.find(n => n < 1 || n > card.holes);
      if (bad != null) return ask('ask_target', 'out_of_range', say.outOfRange(bad, card.holes), { frame });
      if (frame.aggregate.length) return which('several_holes');
      if (named.length > 1) { targets = pair(frame, f, named); if (!targets) return which('unpaired_holes'); }
      else if (named.length) { targets = [{ hole: named[0], f }]; if (elsewhere) blockers.push('extra_reference'); }
      else {
        if (elsewhere) return which('history');
        if (frame.unexplained.length) return which('unexplained_number');
        if (frame.lateFix) { const late = afterScore(f, frame, card, o); if (late) return late; }
        if (recent && (['ambiguous', 'there'].includes(frame.deictic) || frame.correction.length)) return which('after_advance', [recent.from, recent.to]);
        if ((['ambiguous', 'there'].includes(frame.deictic) || frame.correction.length) && (cur > 1 || Object.values(card.holeData).some(h => h.score != null))) return which('unspecified_hole');
        if (!cur) return which('no_cursor');
        const late = afterScore(f, frame, card, o); if (late) return late;
        if (recent && saidTwice(f, frame, card, recent, o)) return which('repeated_score', [recent.from, recent.to]);
        const two = o.whole ? null : openElsewhere(f, card); if (two) return which(two.reason, two.holes);
        targets = [{ hole: cur, f, current: true }];
      }
      if (frame.unexplained.length) blockers.push('unexplained_number');
    }
    if (FACTS.some(k => f[k].some(x => ['group', 'unknown'].includes(EV.who(frame, x))))) blockers.push('unclear_speaker');
    if (frame.hedges.length) blockers.push(frame.hedges.every(h => h.unfamiliar) ? 'unfamiliar' : 'hedged');
    if (frame.ambiguousRemark) blockers.push('qualifying_remark');
    if (frame.leadingAffirm && !frame.leadingAffirm.exclaim && !o.answering) blockers.push('unprompted_yes');

    // ---- the next card
    const changes = []; let tallies = true, order = null, waiting = false, soFar = null;
    for (const t of targets) {
      const onOpen = !!t.current || (t.hole === cur && !card.complete && !closed(card, cur) && forced != null);
      const r = plan(t.hole, t.f, frame, card, { ...o, forced });
      if (r.ask) { for (const c of r.ask.save || []) Object.assign(c, authority(t.hole, onOpen, frame, o)); return r.ask; }
      if (r.blocker) blockers.push(r.blocker); if (r.soFar) soFar = r.soFar;
      tallies = tallies && !!r.tallies; order = order || r.order; waiting = waiting || !!r.waiting;
      const brought = changes.findIndex(c => c.brought === t.hole); // strokes carried here by the hole before it
      changes.push({ ...r.change, ...(brought >= 0 && !r.change.acts ? { acts: changes[brought].acts } : {}), ...authority(t.hole, onOpen, frame, o) });
      if (brought >= 0) changes.splice(brought, 1);
      if (r.carry) { changes.push({ ...r.carry, brought: r.carry.hole }); card = { ...card, holeData: { ...card.holeData, [r.carry.hole]: H.view(card.holeData[r.carry.hole], r.carry.acts) } }; }
    }
    if (changes.every(c => c.noop)) return read(changes[0].strokes != null ? 'already_recorded' : 'nothing_new', { say: changes[0].strokes != null ? say.already(changes[0]) : 'Already have that.' });
    const live = changes.filter(c => !c.noop);
    if (order) return askOrder(order, live, card, frame);
    // Strokes that add up to the score confirm it by themselves; talk around them needs no read-back.
    if (tallies && live.length === 1 && !frame.correction.length) for (const b of blockers.includes('repeat_shot') ? [] : ['unfamiliar', 'qualifying_remark']) { const k = blockers.indexOf(b); if (k >= 0) blockers.splice(k, 1); }
    if (blockers.length) { const q = readBack(live, blockers, o); if (blockers.join() === 'repeat_shot') q.question.same = { frame, forced, auth: o.auth || null }; return q; }
    if (live.every(c => c.pendingPar)) return { kind: 'pending_par', reason: 'par_unknown', changes: live, say: say.pendingPar(live[0]) };
    const d = { kind: 'commit', reason: waiting ? 'waiting' : 'recognised', changes: live, say: say.saved(live, null), ...(soFar ? { soFar } : {}) };
    return tooMany(d, card, o) || d;
  }

  /** Words that send a report to another hole or time. Other places and asides do not. */
  const POINTER = /\b(hole|one|previous|previously|last|prior|earlier|turn|nine|before|ago|were|already|forgot|just finished)\b/i;
  /**
   * The strokes and the score check each other. When what was told, with what is on the card, puts the ball in the hole in
   * exactly the score told, that is the hole, and no odd word beside it makes it less so. A number nothing else explains
   * ("four thank you", "par five" on a par five) is the score when it is exactly that count.
   * Only words that change who, when, whether or which hole stand in the way.
   */
  /** "Par four", "easy four", "cart four", with the strokes at exactly four: perhaps the score, and only the golfer knows. Read back, never saved. */
  function perhaps(frame, card, o) {
    const cur = card.cursor, par = cur && card.holeData[cur] ? card.holeData[cur].par : null, d = frame.parDescriptors.find(x => x.value === par);
    if (!cur || frame.results.length || !d && !frame.maybe) return null;
    const at = d ? frame.tokens.findIndex(t => t.s >= d.quote.s) : 0, before = d && at > 0 && !frame.tokens[at - 1].p ? frame.tokens[at - 1].t : '';
    if (d && ['this', 'a', 'the', 'that', 'on', 'is', "it's", 'was', 'another'].includes(before)) return null; // said of the hole
    const claimed = d && (['saved', 'made', 'got', 'for', 'with'].includes(before) || before === 'my' && ['saved', 'made', 'got'].includes((frame.tokens[at - 2] || {}).t));
    const x = d ? { seg: d.seg, value: d.value, quote: d.quote } : { seg: 0, value: frame.maybe.value, quote: { s: frame.maybe.s, e: frame.maybe.e, text: frame.maybe.text } };
    const r = believed({ ...frame, parDescriptors: [], maybe: null, unexplained: [x] }, card, o); if (!r) return null;
    if (claimed) return r; // "saved my par three": said of the golfer
    const { strokes, ...first } = r.changes[0];
    return { ...readBack([{ hole: first.hole, par: first.par, strokes, current: true }], ['bare_number'], { saveFirst: false }), ...(first.acts && ownFacts(frame).shots.length + frame.putts.length + frame.chipMentions.length ? { save: [first] } : {}) };
  }
  function wholeHole(frame, card, o) {
    const d = believed(frame, card, o); if (d) return d;
    // "Two putts for a seven, driver in the water, ...": the end of the hole was told first. Putts still come last.
    const p = frame.putts, first = Math.min(...frame.shots.map(x => x.at));
    if (p.length === 1 && p[0].at != null && p[0].at < first && first < Infinity) return believed({ ...frame, putts: [{ ...p[0], at: frame.tokens.length }] }, card, o);
    return null;
  }
  function believed(frame, card, o) {
    const cur = card.cursor, f = ownFacts(frame);
    if (!cur || card.complete || closed(card, cur) || frame.question || frame.readCommand || frame.moods.length || frame.othersNamed || frame.wish || frame.leadingDeny || frame.moves.length) return null;
    if (f.negated.length || frame.aggregate.length || frame.mulligans.length || frame.holes.some(h => h.hole !== cur) || frame.futures.some(x => !x.notDone && !['tried', 'trying', 'try'].includes(frame.tokens[x.at].t)) || frame.hedges.some(h => !h.unfamiliar)) return null;
    if ([...frame.history, ...frame.locations].some(x => POINTER.test(x.quote.text)) || frame.times.length) return null;
    const par = card.holeData[cur].par ?? null, spare = frame.unexplained; // scope.js has taken out every number that counts something else
    const told = [...new Set(f.results.map(r => r.kind === 'strokes' ? r.value : par != null ? par + r.value : null))];
    if (told.length > 1 || told[0] === null || !told.length && spare.length !== 1) return null;
    if (!told.length && !STROKES.some(k => f[k].length) && frame.tokens.filter(t => !t.p).length > 8) return null; // a number in a longer remark
    const x = spare[0], results = told.length ? f.results : [{ seg: x.seg, kind: 'strokes', value: x.value, quote: x.quote, via: 'whole', at: x.at ?? frame.tokens.findIndex(t => t.s >= x.quote.s) }];
    const value = told.length ? told[0] : x.value;
    const clean = { ...frame, results, unexplained: [], parDescriptors: [], history: [], locations: [], hedges: [], correction: [], holes: [], ambiguousRemark: false, deictic: null, requiresTarget: false, leadingAffirm: null, replaceTarget: false, futures: [] };
    const r = plan(cur, { ...f, results }, clean, card, o); if (!r.change || r.blocker || r.carry) return null;
    const acts = r.change.acts || H.actsOf(card.holeData[cur]), last = lastSwing(H.counted(acts));
    if (H.count(acts) !== value || !last || !H.counted(acts).some(a => a.type === 'swing' || a.type === 'chip') || !(last.type === 'putt' ? last.made !== false : last.holed)) return null;
    return core(clean, card, { ...o, whole: true });
  }

  function authority(hole, onOpen, frame, o) {
    if (onOpen) return { current: true };
    if (o.forced != null) return o.auth ? { auth: o.auth } : {};
    const quote = frame.holes.filter(h => h.hole === hole).map(h => h.quote.text).join(' ');
    return quote ? { auth: { kind: 'spoken_hole', quote } } : {};
  }

  /** The exact change, read back. When only the count is in doubt, the strokes are saved first. */
  function readBack(live, blockers, o) {
    const needNumber = blockers.includes('inferred_total'), one = live.length === 1 ? live[0] : null;
    const d = { kind: 'confirm', reason: blockers.join(','), changes: live, requireNumber: needNumber, question: { holes: live.map(c => c.hole), requireNumber: needNumber } };
    if (needNumber && blockers.length === 1 && one && one.current && o.saveFirst) {
      const { strokes, ...first } = one, score = { hole: one.hole, par: one.par, strokes, current: true };
      if (first.acts) d.save = [first];
      return { ...d, changes: [score], say: say.confirm(score, true) };
    }
    return { ...d, say: one ? say.confirm(one, needNumber) : say.confirmMany(live) };
  }

  /** Several named holes: each needs its own facts, and nothing may be left over. */
  function pair(frame, f, named) {
    const by = new Map();
    for (const h of frame.holes) { if (!by.has(h.seg)) by.set(h.seg, new Set()); by.get(h.seg).add(h.hole); }
    const empty = () => Object.fromEntries([...FACTS, 'negated', 'indexedPutts'].map(k => [k, []]));
    const out = new Map(named.map(h => [h, { hole: h, f: empty() }]));
    // "Hole one par hole two bogey": a hole owns what follows it until the next hole. "Par on one, bogey on two": what led up to it.
    const order = [...frame.holes].sort((a, b) => a.at - b.at), all = FACTS.flatMap(k => f[k]), placed = all.every(x => x.at != null);
    const leads = placed && all.every(x => x.at > order[0].at), trails = placed && !leads && all.every(x => x.at < order[order.length - 1].at);
    if (!leads && !trails && [...by.values()].some(s => s.size > 1)) return null;
    for (const k of FACTS) for (const x of f[k]) {
      const h = leads ? [...order].reverse().find(h => h.at < x.at) : trails ? order.find(h => h.at > x.at) : null;
      const hole = h ? h.hole : by.has(x.seg) ? [...by.get(x.seg)][0] : null;
      if (hole == null) return null;
      out.get(hole).f[k].push(x);
    }
    return [...out.values()].every(t => any(t.f)) ? [...out.values()] : null;
  }

  /** Putts, chips or a penalty said right after a score, before any stroke on the new hole: the finished hole (Ben). */
  function afterScore(f, frame, card, o) {
    const adv = card.lastAdvance;
    if (f.results.length || f.shots.length || f.indexedPutts.length && !adv || !adv || adv.to !== card.cursor) return null;
    const done = card.holeData[adv.from];
    if (!done || done.score == null || H.strokes(H.actsOf(card.holeData[card.cursor])).length) return null;
    const r = plan(adv.from, f, frame, card, { ...o, late: true });
    // It does not fit on the finished hole, so it was played on this one.
    if (r.ask && r.ask.reason === 'late_detail_exceeds_score' && (f.chips.length || f.chipMentions.length)) return null;
    if (r.ask) return r.ask;
    if (r.change.noop) return read('nothing_new', { say: 'Already have that.' });
    const { note, ...change } = r.change;
    const ch = { ...change, auth: { kind: 'just_finished' } };
    if (frame.hedges.some(h => !h.unfamiliar)) return null;
    return { kind: 'commit', reason: 'just_finished', changes: [ch], say: say.saved([ch], null) };
  }

  /**
   * "Two putts for the bogey." "Five for me." The hole just finished has that very score, nothing has been hit on the new
   * one, and there was no time to play it. Told again, or a second hole with the same score? Only the golfer knows, unless
   * the words say it is another one, or the strokes told now cannot be the finished hole's.
   */
  function saidTwice(f, frame, card, adv, o) {
    const done = card.holeData[adv.from], r = f.results[0];
    if (!r || !done || done.score == null || H.strokes(H.actsOf(card.holeData[adv.to])).length || frame.nextHole) return false;
    if ((r.kind === 'strokes' ? r.value : done.par != null ? done.par + r.value : null) !== done.score) return false;
    if (frame.tokens.some(t => ['again', 'another', 'also', 'too', 'next'].includes(t.t))) return false;
    const fits = plan(adv.from, f, frame, card, { ...o, forced: adv.from });
    return !!fits.change && fits.blocker !== 'occupied';
  }

  /** Shots waiting on "this hole or the next", or a stroke just told on another open hole: an unnamed score has two homes. */
  function openElsewhere(f, card) {
    const acts = H.actsOf(card.holeData[card.cursor]), next = R.nextOpen(card, card.cursor);
    if (f.results.length && next != null && H.unresolved(acts, 'hole').length) return { reason: 'waiting_shots', holes: [card.cursor, next] };
    let last = null;
    for (const [n, h] of Object.entries(card.holeData)) for (const a of h.acts || []) if (!last || a.at > last.at) last = { hole: Number(n), at: a.at };
    if (last && last.hole !== card.cursor && last.at > 0 && !closed(card, last.hole) && !(card.lastAdvance && card.lastAdvance.at >= last.at)) return { reason: 'two_open_holes', holes: [card.cursor, last.hole].sort((a, b) => a - b) };
    return null;
  }

  /** An early mulligan call is an entry on the hole, so "no", Undo and the score all find it there. */
  function mulliganCall(frame, card, o) {
    const hole = card.cursor; if (!hole || card.complete || closed(card, hole)) return null;
    const acts = H.actsOf(card.holeData[hole]), mark = H.announced(acts), par = card.holeData[hole].par ?? null;
    const done = (reason, list) => { const c = { hole, par, acts: list, current: true }; return { kind: 'commit', reason, changes: [c], say: null }; };
    if (mark && !EV.hasFacts(frame) && !frame.question && !frame.holes.length && (frame.leadingDeny || frame.correction.length || frame.mulligans.some(m => m.negated))) return done('mulligan_off', acts.filter(a => a !== mark));
    if (!announcesMulligan(frame, card)) return null;
    if (mark && o.now - mark.at <= MARK_MS) return read('nothing_new', { say: 'Okay, next swing is a mulligan.' });
    return done('mulligan_next', [...acts.filter(a => a !== mark), { id: `${o.id || 'c' + o.now}.call`, type: 'mulligan', status: 'announced', at: o.now, src: { c: String(o.id || 'c'), q: frame.text.trim().slice(0, 80) } }]);
  }

  /** "Taking a mulligan": the next swing is free. After a second shot, "took a mulligan" is about that one instead. */
  function announcesMulligan(frame, card) {
    if (!frame.announces || !card.cursor || frame.question || Object.values(frame.subjects).some(s => !['self', 'implicit'].includes(s)) || frame.moods.length) return false;
    const swings = H.actsOf(card.holeData[card.cursor]).filter(a => a.type === 'swing');
    return swings.length > 0 && !H.unresolved(swings).length && (frame.announces === 'next' || swings.length === 1);
  }

  function askOrder(order, live, card, frame) {
    const cur = live[0].hole, next = R.nextOpen(card, cur);
    const words = order.reason === 'same_club' ? SEQ.mulliganLine(order.club, cur, card.version)
      : next != null ? `Are you on hole ${next}? What did you finish with on hole ${cur}?` : `${order.club} on hole ${cur} still?`;
    // What is spoken as saved leaves out the shot being asked about.
    const waiting = live[0].acts.filter(a => a.status === 'unresolved').length, shots = (live[0].shots || []).slice(0, Math.max(0, (live[0].shots || []).length - (order.reason === 'same_club' ? 1 : waiting)));
    const first = { ...live[0], shots }; if (order.reason !== 'same_club') for (const k of ['putts', 'chips', 'penalties', 'add', 'puttLog', 'chipLog']) if (shots.length === 0) delete first[k];
    return { ...ask('ask_sequence', order.reason, words, { hole: cur, next, holes: [cur, next].filter(n => n != null), why: order.reason }), save: [first] };
  }

  function tooMany(d, card, o) {
    const ch = d.changes[0];
    if (d.changes.length !== 1 || !ch.current || ch.strokes != null || ch.relative != null || !ch.acts || (o.keep && o.keep.has(ch.hole))) return null;
    const had = H.count(H.actsOf(card.holeData[ch.hole])), n = H.count(ch.acts);
    if (n <= had || ch.par == null || n < ch.par + SEQ.PICK_UP) return null;
    return { ...ask('ask_sequence', 'too_many', SEQ.pickUpLine(n, ch.hole, card.version), { hole: ch.hole, next: R.nextOpen(card, ch.hole), holes: [ch.hole], why: 'too_many' }), save: d.changes };
  }

  /** The club said as it is hit: held, and out of the count, until its yardage, the next word about it, or the score. */
  function announcedShot(frame, card, o) {
    const hole = card.cursor, h = card.holeData[hole], acts = H.actsOf(h).filter(a => !a.ahead || a.club === frame.announced), last = lastSwing(acts);
    const changes = [{ hole, par: h.par ?? null, current: true, acts }];
    if (!(last && last.ahead)) acts.push({ id: `${o.id || 'c' + o.now}.1`, type: 'swing', status: 'unresolved', why: 'words', ahead: true, at: o.now, src: { c: String(o.id || 'c'), q: frame.text.slice(0, 80) }, club: frame.announced });
    changes[0].acts = H.derive(acts);
    const mine = acts[acts.length - 1], hit = H.counted(acts), sim = { shots: hit.filter(a => a.type === 'swing' && a.club).map(a => ({ club: a.club })), putts: hit.filter(a => a.type === 'putt').length, holed: hit.some(a => a.type === 'putt' && a.made === true) };
    const brk = SEQ.breaks(sim, frame.announced), next = R.nextOpen(card, hole);
    if (brk && brk.reason !== 'same_club' && next != null && mine.ahead) {
      mine.why = 'hole'; return { ...ask('ask_sequence', brk.reason, `Are you on hole ${next}? What did you finish with on hole ${hole}?`, { hole, next, holes: [hole, next], why: brk.reason }), save: changes };
    }
    const line = `${frame.announced}. Tell me how far it went when you get to your ball.`;
    return last && last.ahead ? read('already_announced', { say: line }) : { kind: 'commit', reason: 'announced', changes, say: line };
  }
  const lying = (a) => a && (a.type === 'swing' || a.type === 'chip') && a.status !== 'replay';
  /** Where a stroke was hit from, in yards to the hole: said with it, where the one before stopped, or the length of the hole. */
  const hitFrom = (h, acts, a) => { const list = H.strokes(acts), k = list.indexOf(a); return a.fromYd ?? (k === 0 ? h.yards ?? null : lying(list[k - 1]) ? list[k - 1].pinYd ?? null : null); };
  /** Gives a stroke with no yardage the difference between where it started and where it stopped, when both were said. */
  function workOut(h, acts, a) {
    const from = a && a.type === 'swing' && a.total == null && a.pinYd != null ? hitFrom(h, acts, a) : null;
    if (from == null || from <= a.pinYd) return false;
    a.total = from - a.pinYd; a.unit = 'yd'; return true;
  }
  /**
   * Distances to the hole, as the golfer said them. They live on the card: the length on the hole, each spot on the stroke
   * that ended there. A stroke with no yardage gets the difference between where it started and where it stopped, never a guess.
   */
  function spotted(frame, card, o) {
    const S = frame.spots, hole = card.cursor, h = card.holeData[hole], before = JSON.stringify([H.actsOf(h), h.yards]);
    if (S.length != null && S.hole != null && S.hole !== hole) return read('other_hole', { say: `You're on hole ${hole}. Say "go to hole ${S.hole}" to move.` });
    const acts = H.actsOf(h), hv = { ...h, ...(S.length != null ? { yards: S.length } : {}) }, list = H.strokes(acts), last = list[list.length - 1] || null, shot = !frame.announced && frame.shots[0] || null;
    let words = null, filled = null, worked = false;
    const settleOne = (a) => { if (a.why === 'words') { a.status = 'counted'; delete a.why; delete a.ahead; } };
    const work = (a) => workOut(hv, acts, a);
    const rest = (at) => { // the ball lies `at` now, before anything else is hit
      if (!last) { if (hv.yards == null) { hv.yards = at; words = `Okay, ${at} yards out.`; } else if (at < hv.yards) words = `That's ${hv.yards - at} from the tee, but I have no shot for it. Say the club, like "driver ${hv.yards - at}".`; return; }
      if (!lying(last)) return;
      const from = hitFrom(hv, acts, last), was = { ...last };
      if (from != null && at >= from) { words = `You said ${from} and then ${at}, so I can't work out a yardage. Nothing changed.`; return; }
      last.pinYd = at; settleOne(last); for (const [k, v] of Object.entries(frame.endOnly || {})) if (['lie', 'miss', 'side'].includes(k) && last[k] == null) last[k] = v;
      if (work(last)) { worked = true; if (!was.ahead) filled = was; } else if (last.total == null && last.club) words = `Okay, ${at} out now. Where did you hit the ${last.club} from?`; else words = `Okay, ${at} yards out.`;
    };
    if (shot) {
      if (S.before != null) shot.detail = { ...shot.detail, fromYd: S.before };
      if (S.now != null) shot.detail = { ...shot.detail, pinYd: S.now };
      const from = S.before ?? (lying(last) ? last.pinYd : !last ? hv.yards : null);
      if (shot.total == null && from != null && S.now != null && from > S.now) { shot.total = from - S.now; shot.unit = 'yd'; }
    } else if (S.before != null && S.now != null) {
      if (!last) words = `That's ${S.before - S.now} yards, but I have no shot to put it on. Say the club too.`;
      else if (lying(last)) { if (last.total == null) last.fromYd = S.before; if (S.before > S.now) rest(S.now); else words = `You said ${S.before} and then ${S.now}, so I can't work out a yardage. Nothing changed.`; }
    } else if (S.before != null) {
      if (lying(last) && last.total == null) { last.fromYd = S.before; settleOne(last); words = work(last) ? null : `Okay, ${last.club || 'that one'} from ${S.before}. How far out are you now?`; } else rest(S.before);
    } else if (S.now != null) rest(S.now);
    const same = JSON.stringify([acts, hv.yards]) === before, change = { hole, par: h.par ?? null, current: true, ...(hv.yards !== h.yards ? { yards: hv.yards } : {}), ...(JSON.stringify(acts) !== JSON.stringify(H.actsOf(h)) ? { acts: H.derive(acts) } : {}) };
    if (!shot && !frame.announced) return same ? read('spot', { say: words || 'Already have that.' }) : { kind: 'commit', reason: words || !change.acts ? 'spot' : 'measured', changes: [change], say: words || `Okay, hole ${hole} is ${hv.yards} yards.`, ...(filled ? { filled } : {}) };
    // A stroke told with it, or announced from there: both go on the card in one save.
    const there = { ...card, holeData: { ...card.holeData, [hole]: { ...H.view(h, H.derive(acts)), ...(hv.yards != null ? { yards: hv.yards } : {}) } } }, d = decide({ ...frame, spots: null }, there, { ...o, saveFirst: false });
    const mine = [...(d.save || []), ...(d.changes || [])].find(c => c.hole === hole);
    if (mine) { if (change.yards != null) mine.yards = change.yards; if (!mine.acts && change.acts) mine.acts = change.acts; return { ...d, ...(d.reason === 'announced' && worked ? { say: `That's ${last.total} with the ${last.club || 'last one'}. ${d.say}` } : {}), ...(filled ? { filled } : {}) }; }
    return same ? d : { kind: 'commit', reason: 'measured', changes: [change], say: null };
  }

  /** What the app has for the hole being talked about, said back, so the golfer can say what is wrong with it. */
  function recite(card) {
    const has = (n) => n && card.holeData[n] && H.strokes(H.actsOf(card.holeData[n])).length, hole = has(card.cursor) ? card.cursor : card.lastAdvance && has(card.lastAdvance.from) ? card.lastAdvance.from : null;
    if (!hole) return "I don't have any shots yet. Tell me what to add.";
    const h = card.holeData[hole], acts = H.strokes(H.actsOf(h)).filter(a => a.status !== 'replay');
    return `On hole ${hole} I have ${D.name(acts)}. That's ${h.score ?? acts.length}. ${h.score != null ? `If that's wrong, say it like "hole ${hole} was a par with two putts".` : 'Tell me what to add or change.'}`;
  }
  /** "You missed my 3 wood off the tee": that stroke goes in where it was hit. Everything else said to the app writes nothing. */
  function appTalk(frame, card, o) {
    const m = frame.toApp.missing, hole = card.cursor, h = hole && card.holeData[hole], acts = h ? H.actsOf(h) : [];
    if (!m || card.complete || !H.strokes(acts).length || H.unresolved(acts).length) return read('app_talk', { say: recite(card) });
    const short = acts.findIndex(a => a.type === 'putt' || a.type === 'chip' && !m.type), at = m.tee ? 0 : short < 0 ? acts.length : short, next = acts[at];
    if (!m.type && acts.some(a => a.club === m.club && a.status === 'counted' && (m.tee ? acts.indexOf(a) === 0 : true))) return read('app_talk', { say: recite(card) });
    const a = { id: `${o.id || 'c' + o.now}.1`, type: m.type || 'swing', status: 'counted', at: o.now, src: { c: String(o.id || 'c'), q: frame.text.slice(0, 80) }, ...(m.type ? {} : { club: m.club }), ...(m.total != null ? { total: m.total, unit: m.unit } : {}), ...H.detail(m.detail || {}) };
    if (a.total == null && at === 0 && h.yards != null && next && next.fromYd != null && h.yards > next.fromYd) { a.total = h.yards - next.fromYd; a.unit = 'yd'; }
    acts.splice(at, 0, a);
    return { kind: 'commit', reason: 'left_out', changes: [{ hole, par: h.par ?? null, current: true, acts: H.derive(acts) }], say: null };
  }
  /** "I finished that hole": its strokes, all of them on this hole, are the score. Read back, because a count is not a score. */
  function finishedHole(card) {
    const hole = card.cursor, h = card.holeData[hole], acts = H.derive(H.actsOf(h).filter(a => a.type !== 'mulligan').map(settled)), n = H.count(acts);
    // Overnight 2026-12-28: "I'm done with this hole" after two swings and no putt offered an eagle 2. A count is the score
    // only once the ball is in: the last stroke a putt that went in (or one holed from off the green).
    const last = H.counted(acts).slice(-1)[0], holed = !!last && (last.type === 'putt' && last.made === true || last.holed);
    if (!n || !holed) return ask('ask_result', 'no_result', say.askResult(hole), { hole, holes: [hole] });
    const c = { hole, par: h.par ?? null, current: true, strokes: n, acts };
    return { ...readBack([c], ['finished_count'], { saveFirst: false }), ask: `${SP.result(n, h.par ?? null, hole)}: ${D.name(H.strokes(acts).filter(a => a.status === 'counted'))}. Is that right?` };
  }
  /** "No, that was a second shot", right after a yardage was put on the stroke before: two strokes after all. */
  function twoAfterAll(card, filled, o) {
    const hole = card.cursor, acts = H.actsOf(card.holeData[hole]), i = acts.findIndex(a => a.id === filled.was.id); if (i < 0) return null;
    acts.splice(i, 1, filled.was, { ...acts[i], id: `${o.id}.1`, at: o.now, src: { c: String(o.id), q: 'a second shot' } });
    return { kind: 'commit', reason: 'second_shot', changes: [{ hole, par: card.holeData[hole].par ?? null, current: true, acts: H.derive(acts) }], say: null };
  }

  /** "On the previous hole": the hole play came from. Said beside its number it adds nothing; beside another number it stays a doubt. */
  function previousHole(frame, card) {
    const T = frame.tokens, at = T.findIndex((t, i) => ['previous', 'last', 'prior'].includes(t.t) && T[i + 1] && T[i + 1].t === 'hole');
    const hole = at < 0 || !card.cursor ? null : R.previousHole(card); if (hole == null || !closed(card, hole)) return frame;
    const names = frame.holes.map(h => h.hole), rest = frame.history.filter(h => h.quote.s !== T[at].s); if (rest.length || names.some(n => n !== hole)) return frame;
    const only = !frame.results.length && !frame.locations.length && !frame.times.length;
    return names.length ? { ...frame, history: [] } : only ? { ...frame, previous: { hole, quote: `${T[at].t} hole` } } : frame;
  }
  /** One stroke told about a finished hole: the distance or finish of the stroke that is there, when it can be no other. */
  function finishedStroke(frame, f, card, o) {
    const named = [...new Set(frame.holes.map(h => h.hole))], hole = frame.previous ? frame.previous.hole : named.length === 1 ? named[0] : null;
    if (hole == null || !card.holeData[hole] || !closed(card, hole) || f.shots.length !== 1 || !f.shots[0].club || FACTS.some(k => k !== 'shots' && f[k].length) || frame.futures.some(x => !x.notDone) || frame.hedges.some(h => !h.unfamiliar)) return null;
    const s = f.shots[0], h = card.holeData[hole], acts = H.actsOf(h), same = H.counted(acts).filter(a => a.type === 'swing' && a.club === s.club), full = h.score != null && H.count(acts) >= h.score;
    const auth = frame.previous ? { kind: 'previous_hole', quote: frame.previous.quote } : authority(hole, false, frame, o).auth;
    if (!same.length) return full ? read('no_such_stroke', { say: `Hole ${hole} has no ${s.club}, and all ${h.score} strokes are there. Nothing changed.` }) : null;
    if (same.length > 1) return full || frame.previous ? read('several_strokes', { say: `Hole ${hole} has more than one ${s.club}. Nothing changed.` }) : null;
    const a = same[0], had = a.total, d = H.detail(s.detail || {});
    if (s.total != null) { a.total = s.total; a.unit = s.unit || 'yd'; } Object.assign(a, d);
    const changes = [{ hole, par: h.par ?? null, acts: H.derive(acts), auth }];
    if (!H.diff(H.actsOf(h), changes[0].acts).altered.length) return read('nothing_new', { say: 'Already have that.' });
    // With strokes of the hole untold, a second one with this club is possible too.
    const sure = full || had == null || frame.correction.length || frame.tokens.some(t => ['was', 'went'].includes(t.t));
    return sure ? { kind: 'commit', reason: 'finished_stroke', changes, say: null } : readBack(changes, ['finished_stroke'], { saveFirst: false });
  }

  const NAMING = ['it', "it's", 'its', 'that', "that's", 'was', 'is', 'my', 'the', 'a', 'with', 'yeah', 'actually', 'all right', 'alright', 'ok', 'okay', 'so', 'well', 'i', 'mean', 'i mean'];
  const MEASURING = [...NAMING, 'went', 'about', 'around', 'like', 'yards', 'yard', 'carried', 'flew', 'one', 'that one', 'driver'];
  const L_NAMED = (t) => /wedge$|^(driver|mini driver|hybrid|rescue|utility|pw|sw|lw|gw)$/.test(t.t);
  /** Words about the last stroke on the open hole: where it finished, which club it really was, that it was a mulligan. */
  function aboutLast(frame, f, card, o) {
    const hole = card.cursor, h = card.holeData[hole], acts = H.actsOf(h), last = lastSwing(acts), par = h.par ?? null;
    if (!last || frame.futures.some(x => !x.notDone)) return null;
    const only = (k) => FACTS.every(x => x === k ? f[x].length === 1 : !f[x].length) && !f.indexedPutts.length, none = !any(f);
    const told0 = JSON.stringify(last);
    const done = (reason, extra) => { if (last.ahead && JSON.stringify(last) !== told0) { last.status = 'counted'; delete last.why; delete last.ahead; } workOut(h, acts, last); const c = { hole, par, ...extra, acts: H.derive(acts), current: true }; return { kind: 'commit', reason, changes: [c], say: say.saved([c], null) }; };
    const ended = ['lie', 'miss', 'missed', 'pinFt'].some(k => last[k] != null), put = (d) => { for (const [k, v] of Object.entries(d)) if (last[k] == null || (k === 'fromLie' && last.fromGuess)) last[k] = v; };
    const s = only('shots') ? f.shots[0] : null;
    if (none && !frame.mulligans.length || s) {
      // "It landed in the rough", "sliced it into the trees" after "driver": the same shot told in two breaths.
      const more = s ? (s.pronoun && Object.keys(s.detail).length ? s.detail : null) : frame.endOnly && !frame.history.length ? frame.endOnly : null;
      const teeShot = acts.length === 1 && (par ?? 4) >= 4 && /driver|wood/i.test(last.club || '');
      if (more && last.type === 'swing' && !(s && (ended || last.strike || (s.near && teeShot))) && !(s == null && (last.lie != null || last.pinFt != null || (ended && !more.lie)))) {
        put(more); return done('shot_result', { lastShot: more, lastClub: last.club });
      }
    }
    const anew = frame.tokens.some(t => ['again', 'another', 'second', 'next', 'more', 'also'].includes(t.t));
    // "I hit my 7 iron", and at the ball "I hit my 7 iron 150": the yardage of that stroke, however much later it is told.
    if (s && (last.club === s.club && s.club || !s.club && last.club && s.total != null && frame.tokens.some(t => t.t === 'it' || t.t === 'that')) && last.type === 'swing' && last.total == null && last.status !== 'replay' && !['water', 'ob'].includes(last.lie) && !H.announced(acts) && !s.mulligan && !frame.mulligans.length && !(last.ahead ? frame.tokens.some(t => ['again', 'another'].includes(t.t)) : anew) && (s.total != null || last.ahead)) {
      const now2 = { ...Object.fromEntries(Object.entries(frame.leadEnd || {}).filter(([k]) => ['lie', 'miss', 'side'].includes(k))), ...H.detail(s.detail || {}) };
      const other = ['lie', 'miss'].some(k => now2[k] != null && last[k] != null && now2[k] !== last[k]);
      if (!other) {
        const was = { ...last }; if (s.total != null) { last.total = s.total; last.unit = s.unit || 'yd'; } put(now2);
        if (last.ahead && s.total == null) { last.status = 'counted'; delete last.why; delete last.ahead; }
        return { ...done('shot_result', { shots: [{ club: last.club, total: last.total, unit: last.unit, ...H.detail(last) }] }), ...(was.ahead ? {} : { filled: was }) };
      }
    }
    // "Sand wedge 86", then "I hit my sand wedge 86 yards on the green": the same stroke to the yard, now told to its end.
    if (s && s.club && s.total != null && last.type === 'swing' && last.status === 'counted' && last.club === s.club && last.total === s.total && !ended && Object.keys(H.detail(s.detail || {})).length && !s.mulligan && !frame.mulligans.length
      && o.now - last.at <= RECENT_MS && !anew) {
      put(H.detail(s.detail)); return done('shot_result', { shots: [{ club: last.club, total: last.total, unit: last.unit, ...H.detail(last) }] });
    }
    if (s && s.club && last.type === 'swing' && (frame.correction.length || frame.leadingDeny || frame.deniedClub) && !frame.history.length && !frame.locations.length) {
      const otherBreath = frame.shots.some(x => x.retracted && x.club !== last.club) || (frame.deniedClub && frame.deniedClub !== last.club);
      if (!otherBreath) {
        last.club = s.club; if (s.total != null) { last.total = s.total; last.unit = s.unit || 'yd'; } Object.assign(last, H.detail(s.detail || {}));
        return done('shot_corrected', { shots: [{ club: last.club, ...(last.total != null ? { total: last.total, unit: last.unit } : {}), ...H.detail(last) }] });
      }
    }
    // "It was my 3 wood", or just "3 wood" when the receipt said the club was not caught: which club the last stroke was.
    const only1 = (ws) => frame.tokens.every(t => t.p || t.role === 'club' || t.used || L_NAMED(t) || t.role === 'distance' || t.role === 'unexplained' && ws === MEASURING || ws.includes(t.t));
    if (s && s.club && last.type === 'swing' && last.status !== 'replay' && !s.mulligan && only1(NAMING)) {
      const it = frame.tokens.some(t => ['it', "it's", 'its'].includes(t.t)), copula = it || frame.tokens.some(t => ['that', "that's", 'was'].includes(t.t));
      const missed = o.missed && o.missed.id === last.id && o.missed.what === 'club';
      if (last.club == null && last.kind !== 'sand' ? copula || missed : it && o.now - last.at <= RECENT_MS && (last.club !== s.club || s.total != null)) {
        last.club = s.club; if (s.total != null) { last.total = s.total; last.unit = s.unit || 'yd'; }
        return done('shot_corrected', { shots: [{ club: last.club, ...(last.total != null ? { total: last.total, unit: last.unit } : {}), ...H.detail(last) }] });
      }
    }
    // "225", "it was 225 yards" after a stroke with no distance: how far it went.
    const far = none && last.type === 'swing' && last.club && last.total == null && only1(MEASURING) ? [...frame.distances.filter(x => x.unit !== 'ft' && x.unit !== 'in'), ...frame.unexplained] : f.results.length === 1 && f.results[0].via === 'verb' && FACTS.every(k => k === 'results' || !f[k].length) && last.type === 'swing' && last.club && last.total == null && only1(MEASURING.concat(String(f.results[0].value))) ? f.results : [];
    if (far.length === 1 && far[0].value > 30 && far[0].value < 450 && !frame.holes.length) {
      last.total = far[0].value; last.unit = far[0].unit === 'm' ? 'm' : 'yd';
      return done('shot_result', { shots: [{ club: last.club, total: last.total, unit: last.unit, ...H.detail(last) }] });
    }
    // "4 iron went 190" after "4 iron": how that shot went, not another one.
    if (s && s.club && s.club === last.club && last.type === 'swing' && last.total == null && s.total != null && !ended && !s.mulligan && frame.tokens.some(t => ['went', 'carried', 'flew', 'was', 'rolled', 'traveled', 'travelled'].includes(t.t)) && !frame.tokens.some(t => ['again', 'another', 'hit', 'second'].includes(t.t))) {
      last.total = s.total; last.unit = s.unit || 'yd'; put(H.detail(s.detail || {})); return done('shot_result', { shots: [{ club: last.club, total: last.total, unit: last.unit, ...H.detail(last) }] });
    }
    // "Make it 250": the last distance was wrong.
    if (none && frame.correction.length && frame.unexplained.length === 1 && frame.unexplained[0].value > 30 && last.type === 'swing' && last.total != null && !frame.history.length) {
      last.total = frame.unexplained[0].value; return done('shot_corrected', { shots: [{ club: last.club, total: last.total, unit: last.unit, ...H.detail(last) }] });
    }
    if (none && frame.bareHoled) { // "made it" with a putt to make
      if (last.type === 'putt' ? last.made === false && !last.madeGuess : last.lie === 'green' || last.pinFt != null)
        return core({ ...frame, bareHoled: false, putterSwings: [{ seg: 0, stmt: 0, quote: { s: 0, e: 0, text: 'made it' }, at: 0, detail: { made: frame.bareMade !== false } }], history: [], unexplained: [], deictic: null, requiresTarget: false, ambiguousRemark: false }, card, o);
    }
    if (none && frame.mulligans.some(m => m.said && !m.negated) && last.type === 'swing' && last.status !== 'replay') {
      last.status = 'replay'; delete last.why;
      return done('replay', { shots: [{ club: last.club, mulligan: true }] });
    }
    return null;
  }

  /** "Starting on hole five", "we're skipping two", "on hole four now": where play is, said out loud. */
  function move(frame, f, card, o) {
    const m = frame.moves[0], n = m.hole, auth = { kind: 'spoken_hole', quote: m.quote.text };
    if (m.kind === 'skip' && n == null) { // "skip this one", maybe "and go to hole three"
      const here = card.cursor, then = frame.moves[1];
      if (!here || closed(card, here) || any(f)) return null;
      if (then && !(then.hole >= 1 && then.hole <= card.holes)) return ask('ask_target', 'out_of_range', say.outOfRange(then.hole, card.holes), {});
      const changes = [{ hole: here, skip: true, current: true, ...leave(card, here) }], to = then && !closed(card, then.hole) ? then.hole : R.nextOpen(card, here), left = H.unresolved(H.actsOf(card.holeData[here])).filter(a => ['hole', 'next'].includes(a.why));
      if (left.length && to === R.nextOpen(card, here) && to != null) changes.push({ hole: to, current: true, acts: H.derive([...H.actsOf(card.holeData[to]), ...left.map(settled)]) });
      if (then && then.hole !== R.nextOpen(card, here) && !closed(card, then.hole)) changes.push({ hole: then.hole, playFrom: true, auth: { kind: 'spoken_hole', quote: then.quote.text }, ...(left.length ? { acts: H.derive([...H.actsOf(card.holeData[to]), ...left.map(settled)]) } : {}) });
      return { kind: 'commit', reason: 'skip', changes, say: `Okay, skipping hole ${here}.` };
    }
    if (n < 1 || n > card.holes) return ask('ask_target', 'out_of_range', say.outOfRange(n, card.holes), {});
    if (m.kind === 'skip') {
      if (closed(card, n)) return read('already_recorded', { say: `Hole ${n} already has a score.` });
      return { kind: 'commit', reason: 'skip', changes: [{ hole: n, skip: true, auth, ...leave(card, n) }, ...carried(card, n)], say: `Okay, skipping hole ${n}.` };
    }
    if (f.results.length || closed(card, n)) return null; // a score for a named hole is an ordinary report
    const changes = [], cur = card.cursor, acts = H.actsOf(card.holeData[cur]), wait = H.unresolved(acts).filter(a => ['hole', 'next'].includes(a.why));
    if (n === cur && !any(f)) return read('already_there', { say: `Okay, hole ${n}.` });
    if (n !== cur) {
      if (wait.length && n > cur) { // the waiting shots were on the hole just named
        changes.push({ hole: cur, acts: acts.filter(a => !wait.includes(a)), current: true });
        changes.push({ hole: n, playFrom: true, acts: H.derive([...H.actsOf(card.holeData[n]), ...wait.map(settled)]), auth });
      } else changes.push({ hole: n, playFrom: true, auth });
    }
    if (any(f)) {
      const there = { ...card, cursor: n, lastAdvance: null };
      const rest = core({ ...frame, moves: [], holes: [], history: [], locations: [], times: [], requiresTarget: false }, there, o);
      if (rest.kind !== 'commit') return rest.kind === 'read' ? { kind: 'commit', reason: 'play_from', changes, say: `Okay, hole ${n}.` } : { ...rest, save: [...changes, ...(rest.save || []).map(c => ({ ...c, current: false, auth }))] };
      return { ...rest, changes: [...changes, ...rest.changes.map(c => ({ ...c, current: false, auth }))] };
    }
    return { kind: 'commit', reason: 'play_from', changes, say: `Okay, hole ${n}.` };
  }
  const settled = (a) => { const { why, ...x } = a; return { ...x, status: 'counted' }; };
  const settle = (a) => a.status === 'unresolved' && a.why !== 'words' ? settled(a) : a;
  /** Leaving a hole without a score: strokes that may be on the next hole go on, the rest were strokes here. */
  function leave(card, hole) {
    const acts = H.actsOf(card.holeData[hole]); if (!H.waiting(acts)) return {};
    const last = R.nextOpen(card, hole) == null;
    return { acts: H.derive(acts.filter(a => a.type !== 'mulligan' && a.why !== 'words' && (last || !(a.status === 'unresolved' && ['hole', 'next'].includes(a.why)))).map(a => a.status === 'unresolved' && a.why !== 'which' ? settled(a) : a)) }; // a shot kept aside stays aside
  }
  function carried(card, hole) {
    const to = R.nextOpen(card, hole), wait = H.unresolved(H.actsOf(card.holeData[hole])).filter(a => ['hole', 'next'].includes(a.why));
    return to == null || !wait.length ? [] : [{ hole: to, par: card.holeData[to].par ?? null, current: true, acts: H.derive([...H.actsOf(card.holeData[to]), ...wait.map(settled)]) }];
  }

  // ------------------------------------------------------------------ quiet by default
  /**
   * A caddy does not question every remark (Ben's phone test, 2026-12-20). Only a reported score may cost a question.
   * Talk is ignored, clear shots are logged, golf talk becomes a note, and nothing else is written.
   */
  function quiet(frame, card, d, o) {
    if (o.forced != null || o.answering || ['commit', 'pending_par', 'read', 'ask_sequence', 'undo'].includes(d.kind)) return d;
    const ownScore = frame.results.some(r => !r.negated && EV.who(frame, r) !== 'other');
    if (ownScore || d.save || (d.reason === 'late_detail_exceeds_score') || d.reason === 'fewer_than_logged' || d.reason === 'putts_disagree') return d;
    if (['two_open_holes'].includes(d.reason)) return d;
    if (d.reason === 'after_advance' && frame.deictic && ownFacts(frame).shots.length) return d;
    if (d.changes.some(c => c.strokes != null)) return d; // strokes that add up to a total are a score
    // An unfamiliar word that says how the stroke went ("chipped it close") does not make it less of one.
    const beside = frame.hedges.every(h => h.unfamiliar && /^(it|them|that|.+ed)$/.test((frame.tokens[h.at - 1] || {}).t || ''));
    if (d.kind === 'confirm' && d.reason.split(',').every(r => r === 'qualifying_remark' || r === 'unfamiliar' && beside)) return { kind: 'commit', reason: 'detail_with_remark', changes: d.changes, say: say.saved(d.changes, null) };
    const again = (h) => /^again$/i.test(h.quote.text.trim());
    const here = !frame.hedges.some(h => !h.unfamiliar && doubts(frame, h)) && !frame.results.length && !frame.holes.length && frame.history.every(again) && !frame.locations.length && !frame.times.length &&
      frame.futures.every(x => x.notDone) && !frame.correction.length && !frame.aggregate.length && !frame.question && card.cursor && !card.complete;
    const people = Object.values(frame.subjects);
    if (here && people.every(p => p === 'self' || p === 'implicit')) {
      // A number or word nobody can explain does not spoil the strokes around it: they are logged with everything that was
      // clear about them, and unheard() has the receipt say what was not.
      const f = ownFacts(frame); if (f.shots.length || !frame.unexplained.length && STROKES.some(k => f[k].length)) {
        const r = core({ ...frame, history: [], unexplained: [], hedges: [], ambiguousRemark: false, requiresTarget: false, deictic: null }, card, o);
        if (['commit', 'ask_sequence', 'confirm'].includes(r.kind)) return r.kind === 'commit' ? { ...r, reason: 'strokes_only' } : r;
      }
    }
    if (here && people.every(p => p !== 'other') && frame.remarkWords.length && !frame.putts.length && !frame.chips.length && !frame.penalties.length)
      return { kind: 'commit', reason: 'remark', changes: [{ hole: card.cursor, par: card.holeData[card.cursor].par ?? null, note: (frame.heard || frame.text).trim(), current: true }], say: null };
    // The same for a mulligan call with no stroke to put it on.
    const call = frame.mulligans.some(m => m.said && !m.negated && !m.elsewhere) && !frame.futures.length && people.every(p => p !== 'other');
    const points = !frame.results.length && (frame.holes.length || frame.history.length || frame.requiresTarget);
    // Strokes of this golfer that were heard and cannot be placed are never dropped in silence.
    const own = ownFacts(frame), lost = ['putts', 'chips', 'putterSwings', 'chipMentions', 'penalties', 'shots', 'indexedPutts'].some(k => own[k].length) &&
      (/^(history|unexplained_number|unspecified_hole|after_advance|unresolved_reference|conflicting_|two_open)/.test(d.reason) && !frame.hedges.length || d.reason === 'hedged' && own.shots.some(s => s.club && s.proven)) && !frame.futures.length && !frame.offRound.length && !frame.locations.length;
    return read('ignored', { ...(call ? { say: `No shot on hole ${card.cursor} to call a mulligan.` } : lost ? { say: "I didn't get that one. Say it again?" } : {}), ignored: d.reason, hole: d.hole ?? card.cursor, aiEligible: d.kind === 'ask_result' && !!d.aiEligible && !frame.offRound.length,
      targetHint: points && !frame.offRound.length ? { hole: frame.holes.length === 1 && !frame.history.length && !frame.requiresTarget ? frame.holes[0].hole : null } : null });
  }

  /**
   * Does a "think" or "maybe" doubt a stroke? "I think I hit 7 iron" and "hit driver, I think" do. "Hit my 5 iron but I think
   * it went in the woods" doubts where it went, in a statement of its own.
   */
  function doubts(frame, h) {
    const t = frame.tokens, stmt = EV.statementOf(frame, h), f = ownFacts(frame);
    if (STROKES.some(k => f[k].some(x => EV.statementOf(frame, x) === stmt))) return true;
    return !t.some((x, i) => i > h.at && !x.p && x.stmt === stmt && !['so', 'it', 'that', 'was', 'maybe'].includes(x.t));
  }

  /** What was said about a stroke and could not be understood: its club or its distance. The receipt says so. */
  function unheard(frame, d) {
    const f = ownFacts(frame), all = [...(d.save || []), ...d.changes]; if (!STROKES.some(k => f[k].length) || !all.some(c => c.acts)) return null;
    const T = frame.tokens, near = (i) => { const s = T[i] && T[i].stmt; return [...f.shots, ...f.chipMentions].filter(x => EV.statementOf(frame, x) === s); };
    for (const h of frame.hedges.filter(h => h.unfamiliar)) { // "hit my three velocity", "chipped with my zorp"
      const p = T[h.at - 1] || {}, q = T[h.at - 2] || {}, slot = p.t === 'my' || ['a', 'the'].includes(p.t) && q.t === 'with' || p.role === 'unexplained';
      if (slot && near(h.at).some(x => !x.club && !(x.detail && x.detail.club))) return 'club';
    }
    if (f.shots.some(x => x.unclear) || frame.lostDistance && f.shots.some(x => x.club && x.total == null)) return 'distance';
    const n = frame.unexplained.find(u => near(T.findIndex(t => t.s === u.quote.s)).length); if (!n) return null;
    const s = near(T.findIndex(t => t.s === n.quote.s));
    return s.some(x => x.club && x.total == null) ? 'distance' : s.some(x => x.club === null) ? 'club' : null;
  }

  /** A hole mentioned a breath earlier ("Hole seven." "Birdie.") is a hint: read back, never saved on its own. */
  function withHint(d, hint, frame, card, o) {
    if (!hint || !frame.results.length || !['commit', 'confirm', 'pending_par'].includes(d.kind) || !d.changes.length || !d.changes.every(c => c.current)) return d;
    if (hint.hole == null || hint.hole < 1 || hint.hole > card.holes) return ask('ask_target', 'earlier_reference', say.askTarget(null), { frame });
    const r = decide(frame, card, { ...o, forced: hint.hole, answering: 'result' });
    return r.kind === 'commit' && hint.hole !== card.cursor ? readBack(r.changes, ['hinted_hole'], { saveFirst: false }) : r;
  }

  // ------------------------------------------------------------------ answers
  const again = (q, reason, words) => ({ kind: q.kind, reason, say: words, reask: true, changes: [] });
  const PLEASE = 'Please say yes or no. ';
  function drop(words) { return read('not_saved', { say: words || 'Not saved.' }); }

  /** Answer to an open question. Null: these words are not an answer. `{fresh}`: hear this frame as a new report. */
  function answer(q, raw, card, opts) {
    const frame = EV.check(raw), o = { now: Date.now(), saveFirst: true, ...opts };
    if (q.kind === 'confirm') return confirmAnswer(q, frame, card, o);
    if (q.kind === 'ask_target') return targetAnswer(q, frame, card, o);
    if (q.kind === 'ask_result') return resultAnswer(q, frame, card, o);
    return q.why === 'same_club' ? replayAnswer(q, frame, card, o) : orderAnswer(q, frame, card, o);
  }

  function confirmAnswer(q, frame, card, o) {
    const change = q.changes[0], numbers = frame.tokens.filter(t => t.num != null).map(t => t.num), strict = q.reason.split(',').includes('qualifying_remark');
    const lead = frame.leadingAffirm && !frame.leadingAffirm.exclaim ? String(frame.leadingAffirm.quote.text).toLowerCase() : null;
    if (frame.leadingDeny) {
      // "No" ends the read-back. A new value for the same hole gets its own read-back; anything else is heard fresh.
      const rest = EV.withoutLead(frame);
      if (strict && !(EV.hasFacts(rest) && rest.holes.length)) return read('cancelled', { say: 'Okay, not saved.' });
      // "A second Driver?" "No": then it was the same one, and the rest of what was said still stands.
      if (!EV.hasFacts(rest) && q.same) return decide(q.same.frame, card, { ...o, forced: q.same.forced, ...(q.same.auth ? { auth: q.same.auth } : {}), noRepeat: true });
      if (!EV.hasFacts(rest)) return read('cancelled', { say: 'Okay, not saved.' });
      const value = !rest.holes.length && !rest.shots.length && rest.results.length > 0;
      if (!value) return { fresh: rest };
      const d = decide(rest, card, { ...o, forced: change.hole, answering: 'confirm', saveFirst: false });
      if (!['commit', 'confirm', 'pending_par'].includes(d.kind) || !d.changes.length) return d;
      return readBack(d.changes.map(({ auth, ...c }) => ({ ...c, current: false })), ['denied_new_value'], { saveFirst: false });
    }
    if (lead) {
      const yes = R.EXPLICIT_YES.has(lead) && (!strict || lead === 'yes' || lead === 'save it'), plain = strict ? frame.tokens.every(t => t.p || (t.t === 'yes' || t.t === 'save it') && t === frame.tokens.find(x => !x.p) || t.num === change.strokes) && !frame.question : EV.plainYes(frame, change);
      if (yes && plain && change.strokes != null && numbers.length && !numbers.includes(change.strokes)) return { kind: 'reject', reason: 'number_mismatch', changes: [], say: say.cancelled(change.hole) };
      if (yes && plain) {
        if (q.requireNumber && !numbers.includes(change.strokes)) return { ...again(q, 'number_required', `Say yes ${change.strokes} to save ${change.strokes} on hole ${change.hole}.`), reask: false };
        return { kind: 'commit', reason: 'confirmed', confirmed: lead, changes: q.changes, say: null };
      }
      if (!q.reasked) return again(q, yes ? 'ambiguous_answer' : 'explicit_yes_needed', PLEASE + q.say);
      return drop();
    }
    // A bare result echoes the question.
    if (strict && frame.results.length && !frame.holes.length) return q.reasked ? drop() : again(q, 'explicit_yes_needed', PLEASE + q.say);
    return null;
  }

  function targetAnswer(q, frame, card, o) {
    const facts = EV.hasFacts(frame), c = q.candidates || (card.lastAdvance ? [card.lastAdvance.from, card.cursor] : null);
    let hole = null, quote = null;
    if (!facts && !frame.question) {
      if (frame.holes.length === 1) { hole = frame.holes[0].hole; quote = frame.holes[0].quote.text; }
      else if (!frame.holes.length && frame.unexplained.length === 1) { hole = frame.unexplained[0].value; quote = String(hole); }
      else if (c && frame.pointer) { hole = frame.pointer === 'last' ? c[0] : card.cursor; quote = `hole ${hole}`; } // "the last one", "this one"
    }
    if (hole == null) {
      if (frame.leadingDeny && !facts) return read('cancelled', { say: 'Okay, not saved.' });
      // The result again, still with no hole.
      if (frame.results.length && !frame.holes.length && !frame.question) return q.reasked ? drop() : again(q, 'missing_target', q.say);
      return null;
    }
    if (hole < 1 || hole > card.holes) return { ...again(q, 'out_of_range', say.outOfRange(hole, card.holes)), reask: false };
    if (!q.frame) return { fresh: { ...frame, tokens: frame.tokens } };
    if (q.reason === 'place_waiting') { // where the held strokes were; the score keeps the hole it was given
      if (hole !== q.hole && hole !== q.next) return { ...again(q, 'out_of_range', q.say), reask: false };
      return decide(q.frame, card, { ...o, forced: q.forced, ...(q.auth ? { auth: q.auth } : {}), ...(q.forced != null ? { answering: 'target' } : {}), place: hole === q.hole ? 'here' : 'next' });
    }
    const opt = { ...o, forced: hole, answering: 'target', auth: { kind: 'spoken_hole', quote } };
    if (q.reason === 'waiting_shots') return placeWaiting(q, hole, q.frame, card, opt);
    const d = decide(q.frame, card, opt);
    if (q.reason === 'two_open_holes' && hole !== card.cursor && d.changes.length) for (const x of d.save || d.changes) if (x.hole === hole) x.playFrom = !closed(card, hole);
    return d;
  }

  /** The golfer said which hole a score is for while shots were waiting: the shots go where that puts them. */
  function placeWaiting(q, hole, frame, card, o) {
    const [cur, next] = q.candidates;
    if (hole === cur) { // the score itself may show that the waiting strokes were on this hole
      const r = plan(cur, ownFacts(frame), { ...frame, holes: [] }, card, { ...o, forced: cur });
      if (r.change && !r.carry && r.change.strokes != null && H.count(r.change.acts || []) === r.change.strokes) return decide({ ...frame, holes: [] }, card, { ...o, forced: cur });
      return closeAndCarry(cur, frame, card, { ...o, auth: o.auth });
    }
    const acts = H.actsOf(card.holeData[cur]), wait = H.unresolved(acts).filter(a => ['hole', 'next'].includes(a.why));
    if (hole !== next) return decide(frame, card, o);
    const there = JSON.parse(JSON.stringify(card)); there.holeData[next] = H.view(there.holeData[next], H.derive([...H.actsOf(there.holeData[next]), ...wait.map(settled)]));
    const d = decide(frame, there, { ...o, saveFirst: false });
    if (d.kind !== 'commit') return d;
    d.changes = [{ hole: cur, par: card.holeData[cur].par ?? null, acts: acts.filter(a => !wait.includes(a)), current: true, silent: true },
      ...d.changes.map(c => ({ ...c, playFrom: true, acts: c.acts || H.actsOf(there.holeData[next]) }))];
    return { ...d, say: say.saved(d.changes, null) };
  }

  /** A score for `cur` closes it; shots that were waiting (or the last `moved` ones) go on to the next hole in the same save. */
  function closeAndCarry(cur, frame, card, o, moved = 0) {
    const next = R.nextOpen(card, cur); let carry = [];
    const settle = (acts) => {
      const wait = H.unresolved(acts), stay = acts.filter(a => !wait.includes(a));
      const extra = moved ? H.counted(stay).slice(-moved) : [];
      carry = [...extra, ...wait];
      return stay.filter(a => !extra.includes(a));
    };
    const d = decide({ ...frame, holes: [], correction: [], requiresTarget: false }, card, { ...o, forced: cur, answering: 'result', settle, saveFirst: false });
    if (d.kind !== 'commit') return d;
    const ch = d.changes.find(c => c.hole === cur);
    if (!ch.acts && carry.length) ch.acts = settle(H.actsOf(card.holeData[cur]));
    if (carry.length && next != null) d.changes.push({ hole: next, par: card.holeData[next].par ?? null, current: true, shots: carry.filter(a => a.type === 'swing').map(a => ({ club: a.club, ...(a.total != null ? { total: a.total, unit: a.unit } : {}), ...H.detail(a) })), acts: H.derive([...H.actsOf(card.holeData[next]), ...carry.map(settled)]) });
    return { ...d, say: say.saved(d.changes, null) };
  }

  /** A bare number or a result, for the hole that was asked about. */
  function resultOnly(frame) {
    if (EV.hasFacts(frame) || frame.unexplained.length !== 1 || frame.holes.length) return frame;
    const u = frame.unexplained[0];
    return { ...frame, unexplained: [], hedges: [], results: [{ seg: u.seg, stmt: u.stmt, kind: 'strokes', value: u.value, quote: u.quote, via: 'answer', at: u.at ?? 0 }] };
  }

  function resultAnswer(q, raw, card, o) {
    if (raw.leadingDeny && !EV.hasFacts(raw) && raw.unexplained.length !== 1) {
      const held = q.held && q.hole != null ? H.unresolved(H.actsOf(card.holeData[q.hole]), 'tally') : [];
      return read('cancelled', { say: held.length ? `Okay, no score yet. I still have ${D.name(held)} on hole ${q.hole}. Say undo to drop that.` : 'Okay.' });
    }
    if (q.hole == null) return null;
    // "Yes" does not answer "what did you make?": ask once more rather than fall silent.
    if (raw.leadingAffirm && R.EXPLICIT_YES.has(String(raw.leadingAffirm.quote.text).toLowerCase()) && !EV.hasFacts(raw) && !raw.remarkWords.length && !raw.unexplained.length && !q.reasked) return again(q, 'missing_result', q.say);
    const frame = EV.withoutLead(resultOnly(raw));
    if (!EV.hasFacts(frame) || frame.question) return null;
    const own = ownFacts(frame); if (!any(own)) return null;
    // They said they are on the next hole, then gave its score: the shot that was waiting belongs there.
    const next = R.nextOpen(card, q.hole), named = frame.holes.map(h => h.hole);
    if (q.why === 'close_previous' && named.length && next != null && named.every(h => h === next) && H.unresolved(H.actsOf(card.holeData[q.hole])).some(a => a.why === 'next'))
      return placeWaiting({ candidates: [q.hole, next] }, next, { ...frame, holes: [] }, card, { ...o, forced: next, answering: 'target', auth: { kind: 'spoken_hole', quote: frame.holes.map(h => h.quote.text).join(' ') } });
    if (frame.holes.some(h => h.hole !== q.hole)) return null;
    if (!own.results.length && own.shots.length) return null; // playing on
    const opt = { ...o, forced: q.hole, answering: 'result', auth: { kind: 'answer' }, unsaved: false };
    if (q.why === 'close_previous' && own.results.length && !q.moved && !own.shots.length && !H.counted(H.actsOf(card.holeData[q.hole])).some(a => a.type === 'putt')) return placeWaiting({ candidates: [q.hole, next] }, q.hole, frame, card, opt);
    if (q.why === 'close_previous' && own.results.length) return closeAndCarry(q.hole, frame, card, opt, q.moved);
    // The strokes told with the question still count: put them with the answer.
    if (q.memo && own.results.length && !own.shots.length && !own.putts.length) {
      const memo = JSON.parse(JSON.stringify(q.memo)), d = decide(frame, card, { ...opt, memo });
      return d.question && d.reason === 'shots_exceed_total' && q.reasked ? drop(say.stillCount(q.strokes, q.hole)) : mark(d, q);
    }
    const d = decide(frame, card, opt);
    if (d.question && d.reason === 'shots_exceed_total' && (q.why === 'shots_exceed_total')) return own.shots.length && d.save ? d : drop(say.stillCount(d.question.strokes, q.hole));
    return d;
  }
  const mark = (d, q) => { if (d.question && q.why === d.question.why) d.question.reasked = true; return d; };

  /** "Was that a mulligan?" */
  function replayAnswer(q, frame, card, o) {
    const hole = q.hole, h = card.holeData[hole], acts = H.actsOf(h), shot = acts.find(a => a.status === 'unresolved' && a.why === 'replay');
    if (!shot) return null;
    const v = EV.mulligan(frame, SEQ);
    // "No, I made a six", "yes, and I made par": the answer, and then what happened next.
    // "That first one was a mulligan": the earlier of the two is the free one.
    if (frame.mulligans.some(m => !m.negated) && !frame.moods.length && !frame.question && frame.tokens.some(t => t.t === 'first' || t.ord === 1) && Object.values(frame.subjects).every(s => ['self', 'implicit'].includes(s)) && !frame.othersNamed) {
      const k = acts.indexOf(shot), first = acts.slice(0, k).reverse().find(a => a.type === shot.type && a.club === shot.club && a.status === 'counted');
      if (first) { first.status = 'replay'; delete shot.why; shot.status = 'counted'; H.derive(acts); const ch = { hole, par: h.par ?? null, acts, current: true, shots: [{ club: shot.club, ...(shot.total != null ? { total: shot.total, unit: shot.unit } : {}), ...H.detail(shot) }] }; return { kind: 'commit', reason: 'replay', changes: [ch], say: say.saved([ch], null) }; }
    }
    const f = ownFacts(frame), more = f.results.length + f.putts.length + f.chips.length + f.chipMentions.length + f.putterSwings.length + f.penalties.length > 0 && !frame.question;
    const lead = more && !frame.mulligans.length && EV.mulligan(EV.leadOnly(frame), SEQ), yes = more && typeof lead === 'boolean' ? lead : v;
    if (v === 'unclear' || yes == null) return v === 'unclear' ? (q.reasked ? read('left_waiting', { say: null }) : again(q, 'explicit_yes_needed', PLEASE + q.say)) : null;
    delete shot.why; shot.status = yes ? 'replay' : 'counted'; H.derive(acts);
    const change = { hole, par: h.par ?? null, acts, current: true, shots: [{ club: shot.club, ...(shot.total != null ? { total: shot.total, unit: shot.unit } : {}), ...(yes ? { mulligan: true } : {}), ...H.detail(shot) }] };
    if (more && typeof lead === 'boolean') {
      const there = JSON.parse(JSON.stringify(card)); there.holeData[hole] = H.view(there.holeData[hole], acts);
      const d = decide(EV.withoutLead(frame), there, { ...o, saveFirst: true });
      if (d.kind === 'commit' || d.kind === 'pending_par') { const c = d.changes.find(x => x.hole === hole); if (c && !c.acts) c.acts = acts; return c ? d : { ...d, changes: [change, ...d.changes] }; }
      if (d.question) { const s = (d.save || []).find(x => x.hole === hole); return { ...d, save: s ? d.save : [change, ...(d.save || [])] }; }
    }
    return { kind: 'commit', reason: yes ? 'replay' : 'counted', changes: [change], say: say.saved([change], null) };
  }

  /** "Are you on hole 2? What did you finish with on hole 1?" and "time to pick up?" */
  function orderAnswer(q, frame, card, o) {
    // "What did you finish with on hole 1?" "Four.": a score, unless it is the number of one of the two holes.
    { const u = frame.unexplained.length === 1 ? frame.unexplained[0].value : 0; if (q.why !== 'too_many' && u > 1 && u <= 12 && u !== q.hole && u !== q.next) frame = resultOnly(frame); }
    const cur = q.hole, next = q.next, text = frame.text, many = q.why === 'too_many', f = ownFacts(frame), facts = any(f);
    const named = frame.holes.map(h => h.hole).concat(!facts && frame.unexplained.length === 1 && !many ? [frame.unexplained[0].value] : []);
    const result = f.results.length > 0, acts = H.actsOf(card.holeData[cur]), par = card.holeData[cur].par ?? null;
    if (frame.question || frame.moves.some(m => m.kind === 'skip')) return null; // "skip this hole" is followed as it is
    // "Save it", or the waiting club said again with a no: those strokes are on this hole.
    const wait = H.unresolved(acts), only = f.shots.length === 1 && FACTS.every(k => k === 'shots' || !f[k].length), again = only && wait.some(a => a.club && a.club === f.shots[0].club);
    if (!many && (frame.saveIt && !facts && !named.length && !(frame.open || []).some(w => w !== 'save') && !frame.remarkWords.length && frame.tokens.filter(t => !t.p).length <= 2 || again && (frame.leadingDeny || SEQ.staysOnHole(text) || named.includes(cur)) || !facts && /\bstill on\b/i.test(text) && (!named.length || named.includes(cur)))) {
      const change = { hole: cur, par, current: true, acts: H.derive(acts.map(settled)) };
      return { kind: 'commit', reason: 'same_hole', changes: [change], say: say.saved([change], null) };
    }
    if (frame.finished && !facts) return finishedHole(card);
    if (named.length && !named.includes(cur)) {
      // Naming the hole that was asked about says the golfer is there; any other hole is an ordinary report.
      if (named.length !== 1 || named[0] !== next || many) return null;
      if (result || facts) return placeWaiting({ candidates: [cur, next] }, next, { ...EV.withoutLead(frame), holes: [] }, card, { ...o, forced: next, answering: 'target', auth: { kind: 'spoken_hole', quote: frame.holes.map(h => h.quote.text).join(' ') } });
    }
    const gaveUp = many && SEQ.gaveUp(text), stays = SEQ.staysOnHole(text) || named.includes(cur);
    const yes = !!frame.leadingAffirm, no = !!frame.leadingDeny;
    const later = named.includes(next) || SEQ.laterHole(text) || gaveUp || (!many && yes && !stays);
    // "Those last couple were on the next hole": that many go on with the shot being asked about. "The last one" is that shot.
    const told = later ? SEQ.movedCount(text) : 0, moved = told === 1 && !many ? 0 : Math.min(told, H.count(acts));
    const opt = { ...o, auth: { kind: 'answer' } };
    if (result) {
      if (frame.leadingDeny && !later && !many) { // "no, I made a five": still on this hole, and that is its score
        return decide(EV.withoutLead({ ...frame, holes: [] }), card, { ...opt, forced: cur, answering: 'result', settle: (l) => l.map(settle) });
      }
      return closeAndCarry(cur, EV.withoutLead(frame), card, opt, moved);
    }
    if (facts) return null; // playing on
    if (later) {
      const question = ask('ask_result', 'close_previous', `What did you finish with on hole ${cur}?`, { hole: cur, next, holes: [cur, next].filter(n => n != null), why: 'close_previous', moved });
      const wait = H.unresolved(acts, 'hole'); wait.forEach(a => { a.why = 'next'; });
      return wait.length ? { ...question, save: [{ hole: cur, par, acts, current: true }] } : question;
    }
    if (many ? yes || stays : no || stays) {
      if (many) return { ...read('keep_counting', { say: 'Okay, still counting.' }), keep: cur };
      const change = { hole: cur, par, current: true, acts: H.derive(acts.map(settle)), shots: H.unresolved(acts).filter(a => a.type === 'swing').map(a => ({ club: a.club, ...(a.total != null ? { total: a.total, unit: a.unit } : {}), ...H.detail(a) })) };
      return { kind: 'commit', reason: 'same_hole', changes: [change], say: say.saved([change], null) };
    }
    if (many && no) return ask('ask_result', 'close_previous', `What did you finish with on hole ${cur}?`, { hole: cur, next, holes: [cur, next].filter(n => n != null), why: 'close_previous', moved: 0 });
    return null;
  }

  /** The question the card itself is waiting on, if any. Asked again after an Undo gives the waiting strokes back. */
  function standing(card) {
    const hole = card.cursor, h = hole && card.holeData[hole], acts = H.actsOf(h), wait = H.unresolved(acts).filter(a => a.why !== 'which'); if (!wait.length || card.complete) return null; // a shot kept aside is asked about by the engine
    const next = R.nextOpen(card, hole), a = wait[0], holes = [hole, next].filter(n => n != null);
    if (a.why === 'replay') return ask('ask_sequence', 'same_club', SEQ.mulliganLine(a.club, hole, card.version), { hole, next, holes, why: 'same_club' });
    if (a.why === 'hole') return ask('ask_sequence', 'longer_club', next != null ? `Are you on hole ${next}? What did you finish with on hole ${hole}?` : `${a.club} on hole ${hole} still?`, { hole, next, holes, why: 'longer_club' });
    if (a.why === 'next') return ask('ask_result', 'close_previous', `What did you finish with on hole ${hole}?`, { hole, next, holes, why: 'close_previous', moved: 0 });
    return ask('ask_result', 'shots_exceed_total', say.askResult(hole), { hole, holes: [hole], why: 'shots_exceed_total', held: true });
  }

  // ------------------------------------------------------------------ other ways in
  /** The form. Its counts are the whole number, and its score obeys the same rule as a spoken one. */
  function manual(card, hole, fields, o) {
    const h = card.holeData[hole], totals = {}, items = [];
    for (const [type, key] of Object.entries(H.COUNTER)) if (fields[key] != null) { totals[key] = fields[key]; for (let k = 0; k < fields[key]; k++) items.push({ id: `${o.id}.${key}${k}`, type, status: 'counted', at: o.now, stated: true, src: { c: o.id, q: 'form' } }); }
    const m = H.merge(h, { items, totals, indexed: [], fix: true }, null);
    let acts = m.acts, carry = [];
    if (fields.score != null && H.waiting(acts)) { // the form closes the hole: strokes still waiting go where the score puts them
      const all = H.derive(acts.filter(a => a.type !== 'mulligan').map(a => a.status === 'unresolved' ? settled(a) : a)), to = R.nextOpen(card, hole);
      if (to == null || H.count(all) === fields.score) acts = all; else { acts = leave({ ...card, holeData: { ...card.holeData, [hole]: H.view(h, acts) } }, hole).acts; carry = carried(card, hole).map(c => ({ ...c, auth: { kind: 'manual' } })); }
    }
    const change = { hole, par: h.par ?? null, auth: { kind: 'manual' }, ...totals, ...(items.length || Object.keys(totals).length || H.waiting(H.actsOf(h)) ? { acts, none: Object.keys(totals).filter(k => totals[k] === 0) } : {}) };
    if (fields.score != null) { change.strokes = fields.score; if (h.score != null) change.replace = true; }
    return { kind: 'commit', reason: 'manual', changes: [change, ...carry], say: null };
  }

  /** An AI proposal is only ever a read-back, built on the same list as everything else. */
  function proposed(card, hole, p, evidence, o) {
    const totals = {}, items = [];
    for (const [type, key] of Object.entries(H.COUNTER)) if (p[key] != null) { totals[key] = p[key]; for (let k = 0; k < p[key]; k++) items.push({ id: `${o.id}.${key}${k}`, type, status: 'counted', at: o.now, stated: true, src: { c: o.id, q: 'ai' } }); }
    const h = card.holeData[hole], m = H.merge(h, { items, totals, indexed: [] }, p.strokes);
    if (m.conflict || (p.strokes != null && H.count(m.acts) > p.strokes)) return null;
    const change = { hole, par: h.par ?? null, ...p, ...(items.length ? { acts: m.acts } : {}), current: hole === card.cursor, ...(h.score != null && p.strokes != null ? { replace: true } : {}) };
    return { ...readBack([change], ['ai_proposal'], { saveFirst: false }), evidence };
  }

  /** Would this decision change scoring data? A note, or where a shot finished, changes no total. */
  function writesScore(d) {
    const quietKeys = new Set(['hole', 'par', 'note', 'current', 'auth', 'lastShot', 'lastClub', 'acts']);
    return !!d && ['commit', 'pending_par'].includes(d.kind) && d.changes.some(c => Object.keys(c).some(k => !quietKeys.has(k)));
  }

  /** What the rules alone heard in one memo, before any card: strokes in order and the result. For offline comparison. */
  function heard(raw) {
    const frame = EV.check(raw), f = ownFacts(frame), m = memoOf(frame, f, { id: 'heard', now: 0 }), r = f.results[0] || null;
    return { strokes: m.conflict ? null : m.items, conflict: m.conflict || null, result: r ? { kind: r.kind, value: r.value } : null };
  }

  const writesResult = (d) => [...(d.save || []), ...d.changes].some(c => c.strokes != null || c.relative != null);
  /** The open hole changed while the golfer was speaking: ask which of the two was meant. */
  const whichOf = (frame, holes) => ask('ask_target', 'cursor_moved_during_capture', say.askTarget(null, holes), { frame, candidates: holes });

  return Object.freeze({ decide, saveHeld, dropHeld, recite, twoAfterAll, heard, standing, answer, withHint, manual, proposed, writesScore, writesResult, whichOf, RECENT_MS });
});
