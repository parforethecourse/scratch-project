/* Voice engine, step 2: the policy. The only place that turns facts into a scorecard change.
 *
 * Inputs: a Frame from analyze.js and the committed card. Output: a Decision.
 *   read        nothing changes (question, another golfer, intent, chatter)
 *   commit      save now: every fact was recognised and paired, and the hole is certain
 *   pending_par save a relative result as pending because par is unknown
 *   confirm     read back the exact change ("Bogey, 5 on hole 5?") and wait for a spoken yes
 *   ask_target  ask which hole; never guess one
 *   ask_result  ask what the golfer made on a known hole
 *
 * Rules that make this general rather than phrase-by-phrase:
 *   1. A hole is only ever: a number/ordinal the analyser tagged as a hole, the current hole when
 *      nothing points elsewhere, or a hole the golfer named in answer to a question. Never the model.
 *   2. Anything that points elsewhere without a number (history words, places, "that one" right after
 *      an advance, a correction with no hole) blocks the current hole.
 *   3. A number the analyser could not explain blocks automatic saving.
 *   4. Another person's facts are never saved. Unclear people ("we", a name) need a confirmation.
 *   5. Hedges, leading "yeah" with no question pending, explicit hole plus extra place words, inferred
 *      totals and occupied holes without a replacement verb become a spoken confirmation, not a save.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const sp = node ? require('./speech.js') : root.ScratchVoice.speech;
  const v = node ? require('./validate.js') : root.ScratchVoice.validate;
  const api = factory(sp, v);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.policy = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SP, V) {
  'use strict';
  const RECENT_MS = 120000;
  const NAMES = { '-3': 'albatross', '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey', 3: 'triple bogey', 4: 'quadruple bogey' };

  const read = (reason, extra) => ({ kind: 'read', reason, changes: [], ...(extra || {}) });

  /**
   * @param {any} frame from analyze()
   * @param {{holes:number, cursor:number, holeData:Object<string,any>, lastAdvance?:{from:number,to:number,at:number}|null}} card
   * @param {{now?:number, forcedHole?:number, answering?:string, recentMs?:number}} [opts]
   */
  function decideCore(frame, card, opts = {}) {
    const now = opts.now ?? Date.now();
    const forced = opts.forcedHole;
    const recent = !forced && card.lastAdvance && now - card.lastAdvance.at <= (opts.recentMs ?? RECENT_MS) && card.lastAdvance.to === card.cursor ? card.lastAdvance : null;

    // A question with nothing about the round in it ("can you hear me", "grab me a water would you") is
    // table talk: stay quiet rather than recite the card.
    const ROUND_WORDS = ['score', 'scores', 'total', 'card', 'scorecard', 'par', 'hole', 'holes', 'doing', 'standing', 'strokes', 'putts', 'over', 'under', 'shoot', 'shooting', 'record', 'recorded', 'saved', 'make', 'made', 'get', 'got', 'do', 'did', 'round', 'front', 'back', 'nine'];
    if (frame.question && !frame.readCommand && !frame.holes.length && !frame.results.length && !frame.tokens.some(t => ROUND_WORDS.includes(t.t)))
      return read('chatter', { say: null });
    if (frame.question || frame.readCommand) {
      const asked = frame.holes.length === 1 ? frame.holes[0].hole : (recent ? recent.from : card.cursor);
      return read('question', { readHole: asked, say: SP.answer(card, asked) });
    }

    if (frame.invalidNumber) return ask('ask_result','invalid_number','Please repeat the hole and result in whole numbers.',{});
    const subj = (seg) => frame.subjects[seg] || 'implicit';
    const mine = (f) => ['self', 'implicit'].includes(subj(f.seg));
    const unsure = (f) => ['group', 'unknown'].includes(subj(f.seg));
    const all = [...frame.results, ...frame.putts, ...frame.chips, ...frame.penalties, ...frame.shots, ...frame.chipMentions, ...(frame.putterSwings || [])];
    const others = all.filter(f => subj(f.seg) === 'other');
    const facts = {
      results: frame.results.filter(r => !r.negated && !others.includes(r)),
      negated: frame.results.filter(r => r.negated),
      putts: frame.putts.filter(f => !others.includes(f)),
      chips: frame.chips.filter(f => !others.includes(f)),
      chipMentions: frame.chipMentions.filter(f => !others.includes(f)),
      putterSwings: (frame.putterSwings || []).filter(f => !others.includes(f)),
      penalties: frame.penalties.filter(f => !others.includes(f)),
      shots: frame.shots.filter(s => !s.retracted && !others.includes(s))
    };
    const anyFact = facts.results.length || facts.putts.length || facts.chips.length || facts.chipMentions.length || facts.penalties.length || facts.shots.length || facts.putterSwings.length;
    const subjectUnsure = all.some(f => !others.includes(f) && unsure(f));

    if (!anyFact) {
      if (others.length) return read('other_golfer', { say: null });
      if (frame.futures.some(f => !f.notDone)) return read('intent', { say: null });
      const named = forced ?? (frame.holes.length === 1 ? frame.holes[0].hole : null);
      if (named != null) {
        if (named < 1 || named > card.holes) return ask('ask_target', 'out_of_range', SP.say.outOfRange(named, card.holes), {});
        return ask('ask_result', 'no_result', SP.say.askResult(named), { hole: named });
      }
      if (frame.holes.length > 1) return ask('ask_target', 'several_holes', SP.say.askTarget(), {});
      if (recent || frame.requiresTarget)
        return ask('ask_target', 'unresolved_reference', SP.say.askTarget(), {});
      const hole = card.cursor;
      return ask('ask_result', facts.negated.length ? 'negated' : 'unrecognised', hole ? SP.say.askResult(hole) : SP.say.askTarget(), { hole, aiEligible: !facts.negated.length && !!hole });
    }

    // "I almost made par, two putts": the result was denied, so nothing about this hole is certain yet.
    if (facts.negated.length && !facts.results.length) return ask('ask_result', 'negated', recent ? SP.say.askTarget() : SP.say.askResult(card.cursor), { hole: recent ? null : card.cursor, facts: keep(facts) });

    // Intent, hopes and hypotheticals are not reports. They cancel results in their own sentence only:
    // "Bogey. Should have had par." still reports the bogey.
    const intents = frame.futures.filter(f => !f.notDone);
    if (intents.length) {
      const clauseOf = (at) => frame.tokens[at] ? frame.tokens[at].clause : -1;
      const blocked = new Set(intents.map(f => clauseOf(f.at)));
      const kept = facts.results.filter(r => !blocked.has(clauseOf(r.at)));
      if (!kept.length) return read('intent', { say: null });
      facts.results = kept;
      for (const k of ['putts', 'chips', 'penalties', 'shots', 'chipMentions', 'putterSwings']) facts[k] = facts[k].filter(f => !blocked.has(f.seg != null ? (frame.tokens.find(t => t.seg === f.seg) || {}).clause : -1));
    }

    // ---------------------------------------------------------- target
    const whatWord = describeWhat(facts);
    let targets; // [{hole, facts}]
    const named = [...new Set(frame.holes.map(h => h.hole))];
    const blockers = [];
    if (frame.aggregate.length) blockers.push('several_holes');
    if (forced != null) {
      targets = [{ hole: forced, facts }];
    } else {
      const bad = named.find(h => h < 1 || h > card.holes);
      if (bad != null) return ask('ask_target', 'out_of_range', SP.say.outOfRange(bad, card.holes), { facts: keep(facts) });
      if (frame.aggregate.length) return ask('ask_target', 'several_holes', SP.say.askTarget(whatWord), { facts: keep(facts) });
      if (named.length > 1) {
        const paired = pair(frame, facts, named);
        if (!paired) return ask('ask_target', 'unpaired_holes', SP.say.askTarget(whatWord), { facts: keep(facts) });
        targets = paired;
      } else if (named.length === 1) {
        targets = [{ hole: named[0], facts }];
        if (frame.history.length || frame.locations.length || frame.times.length) blockers.push('extra_reference');
      } else {
        if (frame.history.length || frame.locations.length || frame.times.length)
          return ask('ask_target', 'history', SP.say.askTarget(whatWord), { facts: keep(facts) });
        if (frame.unexplained.length)
          return ask('ask_target', 'unexplained_number', SP.say.askTarget(whatWord), { facts: keep(facts) });
        if (recent && (frame.deictic === 'ambiguous' || frame.correction.length))
          return ask('ask_target', 'after_advance', SP.say.askTarget(whatWord, [recent.from, recent.to]), { facts: keep(facts), candidates: [recent.from, recent.to] });
        // A reload or elapsed time cannot resolve an ambiguous reference.
        if ((frame.deictic === 'ambiguous' || frame.correction.length) &&
            (card.cursor > 1 || Object.values(card.holeData).some(h => h.score != null)))
          return ask('ask_target', 'unspecified_hole', SP.say.askTarget(whatWord), { facts: keep(facts) });
        if (!card.cursor) return ask('ask_target', 'no_cursor', SP.say.askTarget(whatWord), { facts: keep(facts) });
        targets = [{ hole: card.cursor, facts, current: true }];
      }
      if (frame.unexplained.length) blockers.push('unexplained_number');
    }
    if (subjectUnsure) blockers.push('unclear_speaker');
    if (frame.hedges.length) blockers.push('hedged');
    // A later remark that could retract, reassign or requalify the result ("Wrong hole", "That was his",
    // "That was tough") costs one spoken read-back of the exact change: "no" cancels, "yes" saves.
    // Restarting the report would cost more and tells the golfer nothing about what was heard.
    if (frame.ambiguousRemark) blockers.push('qualifying_remark');
    if (frame.leadingAffirm && !frame.leadingAffirm.exclaim && !opts.answering) blockers.push('unprompted_yes');

    // Layer 3: each change says why it may touch its hole. A named hole carries the words that named it; a
    // forced hole carries the engine's answer authority (the golfer answered the app's question). A forced
    // hole that is the open cursor hole is simply the open hole. Nothing else gets authority.
    const isClosedHole = (h) => !!h && (h.score != null || h.pending != null || h.closed === true);
    const openCursor = (hole) => forced != null && hole === card.cursor && !card.complete && !isClosedHole(card.holeData[hole]);
    const authorityFor = (t) => {
      if (t.current || openCursor(t.hole)) return {};
      if (forced != null) return opts.authority ? { auth: opts.authority } : {};
      const spoken = frame.holes.filter(h => h.hole === t.hole).map(h => h.quote && h.quote.text).filter(Boolean).join(' ');
      return spoken ? { auth: { kind: 'spoken_hole', quote: spoken } } : {};
    };

    // ---------------------------------------------------------- results per target
    const authority = forced != null || frame.replaceTarget || frame.correction.length > 0;
    const changes = [];
    for (const t of targets) {
      const r = resolve(t.hole, t.facts, frame, card, authority);
      if (r.ask) return ask(r.ask, r.reason, r.say, { hole: t.hole, facts: keep(t.facts) });
      if (r.blocker) blockers.push(r.blocker);
      if (r.change) changes.push({ ...r.change, current: !!t.current || openCursor(t.hole), ...authorityFor(t) });
    }
    if (!changes.length) return read('nothing_new', { say: null });
    if (changes.every(c => c.noop)) return read('already_recorded', { say: SP.say.already(changes[0]) });
    const live = changes.filter(c => !c.noop);

    // Advance at most once, only from the current hole to an unsaved next hole, never on a correction.
    let advance = null;
    const cur = live.find(c => c.hole === card.cursor && c.strokes != null && !c.replace);
    if (cur && forced == null && !frame.correction.length && card.cursor < card.holes) {
      const next = card.holeData[card.cursor + 1];
      if (!next || next.score == null) advance = { from: card.cursor, to: card.cursor + 1 };
    }
    // An answer that names the current hole is a current-hole report, so the same single advance applies.
    if (cur && forced != null && ['confirm', 'target', 'result'].includes(opts.answering) && !frame.correction.length && card.cursor === cur.hole && card.cursor < card.holes) {
      const next = card.holeData[card.cursor + 1];
      if (!next || next.score == null) advance = { from: card.cursor, to: card.cursor + 1 };
    }

    if (blockers.length) {
      const requireNumber = blockers.includes('inferred_total');
      return { kind: 'confirm', reason: blockers.join(','), changes: live, advance, requireNumber, say: live.length === 1 ? SP.say.confirm(live[0], requireNumber) : SP.say.confirmMany(live) };
    }
    if (live.every(c => c.strokes == null && c.relative != null && c.pendingPar))
      return { kind: 'pending_par', reason: 'par_unknown', changes: live, advance: null, say: SP.say.pendingPar(live[0]) };
    return { kind: 'commit', reason: 'recognised', changes: live, advance, say: SP.say.saved(live, advance && advance.to) };
  }


  /**
   * Quiet by default (Ben's phone test, 2026-12-20). A caddy does not question every remark, so outside an
   * answer to the app's own question:
   *  - talk with no score fact (narration, plans, chatter, noise) is never asked about: it is ignored silently;
   *  - shot detail with no score result (clubs, distances, putts) is saved quietly when clean, saved when the
   *    only doubt is a trailing remark, and skipped silently otherwise: a missing club never costs a question;
   *  - only a reported score may ask, and the engine asks at most once.
   * A skipped utterance never writes, so data safety is unchanged: silence replaces questions, not saves.
   */
  function decide(rawFrame, card, opts = {}) {
    // Layer 2 first: facts that are not reports of the golfer's shot in this round never reach a decision, and a
    // capture left with nothing is silent (never a question), answering or not.
    const frame = V.validate(rawFrame);
    if (frame.dropped.length && !V.hasFacts(frame) && !frame.question && !frame.readCommand)
      return { kind: 'read', reason: 'ignored', ignored: 'not_reported', dropped: frame.dropped, changes: [], say: null, hole: card.cursor, aiEligible: false, targetHint: null };
    const d = decideQuiet(frame, card, opts);
    // Shot detail said with golf talk ("driver into the trees on the right"): keep the words as a note on the same
    // change, so one save holds the club and the remark. Only for an unnamed detail save on the open hole.
    const ch = d.changes && d.changes[0];
    if (d.kind === 'commit' && d.reason !== 'remark' && d.changes.length === 1 && ch.current && ch.strokes == null && ch.relative == null &&
        (frame.remarkWords || []).some(w => !['drive', 'putt', 'chip', 'yards', 'carry', 'carried'].includes(w)))
      return { ...d, changes: [{ ...ch, note: frame.text.trim() }] };
    return d;
  }

  function decideQuiet(frame, card, opts = {}) {
    const d = decideCore(frame, card, opts);
    if (opts.forcedHole != null || opts.answering) return d;
    const subj = (seg) => frame.subjects[seg] || 'implicit';
    // Another round or a habit ("yesterday I birdied it", "I always bogey this hole") is not a report: silent.
    if ((frame.offRound || []).length && !frame.holes.length) return quietIgnore(d, card);
    // A result owned only by a named person ("Dave got a birdie") is another golfer: never saved, never asked.
    const named = frame.results.filter(r => !r.negated && subj(r.seg) === 'unknown' && frame.unknownPeople.some(p => p.seg === r.seg));
    if (named.length && frame.results.every(r => r.negated || named.includes(r) || subj(r.seg) === 'other')) return quietIgnore(d, card);
    const ownResult = frame.results.some(r => !r.negated && subj(r.seg) !== 'other');
    if (ownResult) return d;
    if (d.kind === 'commit' || d.kind === 'pending_par' || d.kind === 'read') return d;
    // Shots that add up to a total ("driver, six iron, chipped, three putts") are a score: keep the read-back.
    if (d.changes.some(c => c.strokes != null)) return d;
    if (d.kind === 'confirm' && d.reason === 'qualifying_remark' && d.changes.every(c => c.strokes == null))
      return { ...d, kind: 'commit', reason: 'detail_with_remark', say: SP.say.saved(d.changes, d.advance && d.advance.to) };
    // Silent: nothing is saved and nothing is asked. aiEligible lets an opted-in AI still propose a score.
    // Shot narration with something unclear around it ("driver about 260 down the middle"): the clubs are
    // still clear, so log just the clubs on the current hole, quietly. Not when a real hedge, another golfer,
    // another hole or an earlier time is involved, and never any number: distances and counts need a clean parse.
    const shots = frame.shots.filter(sh => !sh.retracted && ['self', 'implicit'].includes(subj(sh.seg)));
    const realHedge = frame.hedges.some(h => !h.unfamiliar);
    // "again" on a shot is another swing on this hole, not an earlier hole.
    const history = frame.history.filter(h => !/^again$/i.test(String(h.quote && h.quote.text || '').trim()));
    const clean = !realHedge && !frame.results.length && !frame.holes.length && !history.length && !frame.locations.length &&
      !frame.times.length && !frame.futures.length && !frame.correction.length && !frame.aggregate.length && !frame.question &&
      Object.values(frame.subjects).every(v => v === 'self' || v === 'implicit');
    if (shots.length && clean && card.cursor && card.holeData[card.cursor]) {
      const change = { hole: card.cursor, par: card.holeData[card.cursor].par ?? null, shots: shots.map(sh => ({ club: sh.club, ...(sh.mulligan ? { mulligan: true } : {}) })), current: true };
      return { kind: 'commit', reason: 'clubs_only', changes: [change], advance: null, say: SP.say.saved([change], null) };
    }
    // Design brief: an unnamed remark goes to the open hole silently. Golf talk with no score fact ("into the
    // bunker on the left", "pured it, bit short") is kept as a note: no question, no receipt, never strokes.
    // Talk without golf words is chatter and is dropped. The same clean-context test as clubs applies, so a
    // remark about another golfer, another hole or an earlier time is never filed on the open hole.
    // A near miss ("lipped out", "just missed") is a remark here, not a plan: only a real future blocks it.
    const cleanRemark = (!realHedge && !frame.results.length && !frame.holes.length && !history.length && !frame.locations.length &&
      !frame.times.length && frame.futures.every(f => f.notDone) && !frame.correction.length && !frame.aggregate.length && !frame.question &&
      Object.values(frame.subjects).every(v => v !== 'other'));
    if (frame.remarkWords && frame.remarkWords.length && cleanRemark && !frame.putts.length && !frame.chips.length &&
        !frame.penalties.length && card.cursor && card.holeData[card.cursor] && !card.complete) {
      const change = { hole: card.cursor, par: card.holeData[card.cursor].par ?? null, note: frame.text.trim(), current: true };
      return { kind: 'commit', reason: 'remark', changes: [change], advance: null, say: null };
    }
    // A hole reference with no result ("Hole seven", "the par 4 we just played") is remembered quietly, so a
    // bare result that follows goes to that hole, or asks which hole, instead of landing on the current one.
    const hint = !frame.results.length && (frame.holes.length || frame.history.length || frame.requiresTarget)
      ? { hole: frame.holes.length === 1 && !frame.history.length && !frame.requiresTarget ? frame.holes[0].hole : null } : null;
    return { kind: 'read', reason: 'ignored', ignored: d.reason, changes: [], say: null, hole: d.hole ?? card.cursor,
      aiEligible: d.kind === 'ask_result' && !!d.aiEligible, targetHint: hint };
  }

  function quietIgnore(d, card) {
    return { kind: 'read', reason: 'ignored', ignored: d.reason, changes: [], say: null, hole: d.hole ?? card.cursor, aiEligible: false, targetHint: null };
  }

  function ask(kind, reason, say, extra) { return { kind, reason, changes: [], say, ...extra }; }
  function keep(f) { return JSON.parse(JSON.stringify({ results: f.results, putts: f.putts, chips: f.chips, chipMentions: f.chipMentions, putterSwings: f.putterSwings || [], penalties: f.penalties, shots: f.shots })); }
  function describeWhat(f) {
    const r = f.results[0];
    if (!r) return f.putts.length ? `${f.putts[0].value} putts` : null;
    if (r.ace) return 'hole in one';
    if (r.kind === 'relative') return NAMES[r.value] || null;
    return `${r.value}`;
  }

  /** Pair facts to several named holes by segment. Each hole needs its own facts; nothing may be left over. */
  function pair(frame, facts, named) {
    const bySeg = new Map();
    for (const h of frame.holes) { if (!bySeg.has(h.seg)) bySeg.set(h.seg, new Set()); bySeg.get(h.seg).add(h.hole); }
    for (const s of bySeg.values()) if (s.size > 1) return null;
    const out = new Map(named.map(h => [h, { hole: h, facts: { results: [], negated: [], putts: [], chips: [], chipMentions: [], putterSwings: [], penalties: [], shots: [] } }]));
    for (const key of ['results', 'putts', 'chips', 'chipMentions', 'putterSwings', 'penalties', 'shots']) {
      for (const f of facts[key]) {
        const hs = bySeg.get(f.seg);
        if (!hs) return null;
        out.get([...hs][0]).facts[key].push(f);
      }
    }
    for (const t of out.values()) if (!Object.values(t.facts).some(a => a.length)) return null;
    return [...out.values()];
  }

  /** Arithmetic and consistency for one hole. */
  function resolve(hole, f, frame, card, authority) {
    const h = card.holeData[hole] || {};
    const par = h.par ?? null;
    const say = SP.say;
    const totals = new Set();
    let relative = null, ace = false;
    for (const r of f.results) {
      if (r.kind === 'strokes') { totals.add(r.value); if (r.ace) ace = true; }
      else if (par != null) totals.add(par + r.value);
      else { if (relative != null && relative !== r.value) return { ask: 'ask_result', reason: 'conflicting_results', say: say.askResult(hole) }; relative = r.value; }
    }
    if (relative != null && totals.size) return { ask: 'ask_result', reason: 'conflicting_results', say: say.askResult(hole) };
    if (totals.size > 1) return { ask: 'ask_result', reason: 'conflicting_results', say: say.askResult(hole) };
    let strokes = totals.size ? [...totals][0] : null;
    const one = (arr, label) => {
      const vals = new Set(arr.map(x => x.value));
      if (vals.size > 1) return { bad: label };
      return { v: vals.size ? [...vals][0] : null };
    };
    const P = one(f.putts, 'putts'), C = one(f.chips, 'chips'), N = one(f.penalties, 'penalties');
    if (P.bad || C.bad || N.bad) return { ask: 'ask_result', reason: 'conflicting_' + (P.bad || C.bad || N.bad), say: say.askResult(hole) };
    // Layer 4: a single stroke said on its own ("I chipped", "hit my putter") adds to the hole's count; a count
    // said as a number, or strokes said with the score, describe the hole and set it.
    const swings = (f.putterSwings || []).length;
    const single = !f.results.length && C.v == null && !f.shots.length && !f.penalties.length && (f.chipMentions.length || (swings && P.v == null));
    const add = single ? { ...(f.chipMentions.length ? { chips: f.chipMentions.length } : {}), ...(swings && P.v == null ? { putts: swings } : {}) } : null;
    let putts = P.v ?? (!single && swings ? swings : null), chips = C.v ?? (!single && f.chipMentions.length ? f.chipMentions.length : null), penalties = N.v;
    if (ace) { if (putts) return { ask: 'ask_result', reason: 'ace_with_putts', say: say.askResult(hole) }; putts = 0; }
    if (strokes != null && (strokes < 1 || strokes > 30)) return { ask: 'ask_result', reason: 'strokes_range', say: say.askResult(hole) };
    if (putts != null && putts > 10) return { ask: 'ask_result', reason: 'putts_range', say: say.askResult(hole) };
    const knownStrokes = strokes ?? h.score ?? null;
    if (knownStrokes != null && (putts ?? 0) + (chips ?? 0) + (penalties ?? 0) > knownStrokes)
      return { ask: 'ask_result', reason: 'stats_exceed_total', say: say.askResult(hole) };
    // A par descriptor must agree with the card, or it may be naming a different hole.
    for (const d of frame.parDescriptors) if (par != null && d.value !== par) return { ask: 'ask_target', reason: 'par_mismatch', say: say.askTarget() };

    const shots = f.shots.map(s => ({ club: s.club, ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...(s.mulligan ? { mulligan: true } : {}) }));
    // A completed score cannot contain fewer strokes than the distinct
    // non-putter shots and reported counts. Never double count a putter.
    const minimum = shots.filter(s=>s.club!=='Putter').length + (putts??0) + (chips??0) + (penalties??0);
    if (strokes != null && minimum > strokes)
      return { ask:'ask_result', reason:'shots_exceed_total', say:say.askResult(hole) };
    let blocker = null;
    // Narrated hole with no stated total: count it, then confirm with the number.
    if (strokes == null && relative == null && putts != null && shots.length && f.results.length === 0) {
      const count = shots.filter(s => s.club !== 'Putter').length + (chips ?? 0) + putts + (penalties ?? 0);
      if (count >= 1 && count <= 30) { strokes = count; blocker = 'inferred_total'; }
    }
    if (ace && !['self'].includes(frame.subjects[f.results.find(r => r.ace).seg])) blocker = blocker || 'ace_needs_subject';

    const change = { hole, par };
    if (strokes != null) change.strokes = strokes;
    else if (relative != null) { change.relative = relative; change.pendingPar = true; }
    if (putts != null) change.putts = putts;
    if (chips != null) change.chips = chips;
    if (penalties != null) change.penalties = penalties;
    if (shots.length) change.shots = shots;
    if (add && Object.keys(add).length) {
      const after = { putts: (h.putts ?? 0) + (add.putts ?? 0), chips: (h.chips ?? 0) + (add.chips ?? 0) };
      if (h.score != null && after.putts + after.chips + (h.penalties ?? 0) > h.score) return { ask: 'ask_result', reason: 'stats_exceed_total', say: say.askResult(hole) };
      change.add = add;
    }

    if (h.score != null && strokes != null) {
      if (h.score === strokes && putts == null && chips == null && penalties == null && !shots.length) return { change: { ...change, noop: true } };
      if (h.score !== strokes) {
        change.replace = true; change.before = h.score;
        if (!authority) blocker = blocker || 'occupied';
      }
    }
    return { change, blocker };
  }

  /**
   * True when a decision would change scoring data (strokes, stats, shots). A note-only commit (a remark kept on the
   * open hole) is not a scoring write: the "never write" safety rules are about the card, and a note changes no total.
   */
  const NOTE_ONLY_KEYS = new Set(['hole', 'par', 'note', 'current', 'auth']);
  function writesScore(d) {
    return !!d && ['commit', 'pending_par'].includes(d.kind) && (d.changes || []).some(c => Object.keys(c).some(k => !NOTE_ONLY_KEYS.has(k)));
  }

  return Object.freeze({ decide, writesScore, RECENT_MS });
});
