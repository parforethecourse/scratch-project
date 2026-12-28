/* Voice engine: the single entry point. Every input (speech, typed, Live transcript, manual form, Undo, a spoken
 * yes or no) goes through handle(), one turn at a time per owner and round:
 *
 *   capture -> analyze -> decide (or answer) -> reducer -> store -> receipt -> speech
 *
 * This file does the plumbing: loading, duplicate captures, whether words may answer the open question, permissions
 * for that question, saving, and what is said back. It never looks inside golf facts; decide.js makes every decision.
 * What is said about a change always comes from comparing two cards (delta.js), never from the words that were heard.
 * The golfer only hears "Saved" after the store has written the new card. Not wired into the app yet.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const dep = (n, p) => node ? require(p) : root.ScratchVoice[n];
  const api = factory(dep('analyze', './analyze.js'), dep('evidence', './evidence.js'), dep('decide', './decide.js'), dep('reducer', './reducer.js'), dep('proposal', './proposal.js'), dep('speech', './speech.js'), dep('history', './history.js'), dep('delta', './delta.js'), dep('hearing', './hearing.js'), dep('putting', './putting.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.engine = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A, EV, D, R, PR, SP, H, DL, HE, PU) {
  'use strict';
  const PROMPT_MS = 90000;
  // These questions say which strokes they are about, so a receipt that they are being held would only repeat it.
  const NAMED_IN_QUESTION = ['same_club', 'shots_exceed_total', 'close_previous'];
  const QUESTIONS = ['confirm', 'ask_target', 'ask_result', 'ask_sequence'];

  /**
   * @typedef {{id:string, owner:string, roundId:string, channel:'speech'|'typed'|'live'|'manual'|'undo',
   *   text?:string, alternatives?:string[], promptId?:string|null, startedAt:number, cursorAtCapture?:number,
   *   hole?:number, fields?:{score?:number,putts?:number,chips?:number,penalties?:number}, before?:any, batchId?:string}} Capture
   * @typedef {{kind:string, reason?:string, say:string|null, receipt?:any, promptId?:string, decision?:any, card?:any}} Outcome
   */

  /**
   * @param {{store:any, owner:string, roundId:string, now?:()=>number, newId?:()=>string,
   *   proposer?:(input:{prompt:string, transcript:string, par:number|null})=>Promise<unknown>, aiEnabled?:boolean,
   *   remarks?:'wait'|'save'}} cfg   remarks: a memo with other words in it waits for "save it" (Ben's rule, the default), or is saved when the report itself is clear
   */
  function createEngine(cfg) {
    const now = cfg.now || (() => Date.now());
    let counter = 0;
    const newId = cfg.newId || (() => `v${now().toString(36)}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    /** The open question: { id, issuedAt, armedAt, version, cursor, question, grant, savedFirst }. */
    let pending = null, context = null;
    /** The last stroke whose club or distance was not understood: { id, what }. */
    let missed = null;
    /** The count was just said after the last putt: { version, strokes }. */
    let soFar = null;
    let lastSaid = null;
    /** A yardage was put on the stroke before: { version, was }. */
    let filled = null;
    const keepTracking = new Set(); // holes where the golfer said to keep counting past par + 4
    let queue = Promise.resolve();
    const seen = new Set();
    /** Optional app hook: false once the signed-in owner, active round or consent has changed. */
    const current = () => (cfg.isCurrent ? !!cfg.isCurrent() : true);

    // The session may change while waiting for a cross-tab lock, including on Undo.
    function transact(reduce) {
      return cfg.store.transact(cfg.owner, cfg.roundId, cur => {
        if (!current()) return { status: 'rejected', reason: 'session_changed' };
        if (!cur) return { status: 'rejected', reason: 'no_round' };
        return reduce(H.migrate(cur));
      });
    }

    /** Serialise turns. */
    function handle(capture) {
      const run = queue.then(() => turn(capture)).then(result =>
        current() ? standing(result, capture).then(r => answered(r, capture)) : out('reject', 'session_changed', null));
      queue = run.catch(() => {});
      return run;
    }

    async function turn(c) {
      if (!c || c.owner !== cfg.owner || c.roundId !== cfg.roundId) return out('reject', 'stale_owner_or_round', null);
      let card = await cfg.store.load(cfg.owner, cfg.roundId);
      if (!card) return out('reject', 'no_round', null);
      if (card !== (card = H.migrate(card))) { // saved by an older version: converted once, before anything reads it
        try { const m = await transact(cur => ({ status: 'migrated', card: cur })); if (!m.card) return out('reject', m.reason, null); card = m.card; }
        catch (e) { return out('local_failed', 'write_failed', SP.say.localFailed()); }
      }
      if (card.status !== 'active' || (card.expiresAt != null && now() > card.expiresAt)) { pending = null; return out('reject', 'round_closed', 'This round is closed. Nothing saved.'); }

      // The same capture delivered twice is answered once, before any parsing or provider call.
      if (seen.has(c.id) || card.applied['b:' + c.id] || card.applied['u:' + c.id]) return out('replay', 'duplicate_capture', null);
      seen.add(c.id); if (seen.size > 500) seen.delete(seen.values().next().value);
      if (!current()) return out('reject', 'session_changed', null);

      if (c.channel === 'manual') return manual(c, card);
      if (c.channel === 'undo') return undoTurn(c, card);
      let text = HE.repair(String(c.text || '').trim(), card);
      if (!text) return out('read', 'empty', null);
      const order = HE.clearing(text); if (order) { const r = await clearHole(order, card, c); if (r) return r; }
      // "I hit my 5 iron, never mind, I hit my 9 iron 140": only what follows was meant.
      const meant = /^.+?\bnever\s?mind\b[\s,.]*(.+)$/i.exec(text); if (meant && EV.hasFacts(EV.check(A.analyze(meant[1])))) text = meant[1];
      text = corrected(text);
      const hole = HE.holeLength(text);
      if (hole && card.cursor && !card.complete) {
        if (hole.text) text = hole.text;
        const h = card.holeData[card.cursor];
        if (hole.text && h.yards == null && !pending) { const s = await act({ kind: 'commit', reason: 'spot', changes: [{ hole: card.cursor, par: h.par ?? null, yards: hole.yards, current: true }] }, card, { ...c, id: c.id + '=' }, {}); if (s.kind === 'commit' && s.card) card = s.card; }
      }
      let frame = EV.check(A.analyze(text));

      const bareYes = answerShaped(frame) && frame.leadingAffirm && !EV.hasFacts(frame) && !(frame.remarkWords || []).length && !frame.unexplained.length;
      // With no question open, "save it" or yes counts the strokes held on this hole, and no or "don't save it" leaves them out.
      const plain = !EV.hasFacts(frame) && !frame.unexplained.length && !frame.holes.length, bareNo = frame.refused ? plain : answerShaped(frame) && frame.leadingDeny && plain && frame.tokens.filter(t => !t.p).length === 1;
      if (!pending && (bareYes && (frame.saveIt || R.EXPLICIT_YES.has(String(frame.leadingAffirm.quote.text).toLowerCase())) && frame.tokens.filter(t => !t.p).length === 1 || bareNo)) {
        const d = bareNo ? D.dropHeld(card) : D.saveHeld(card); if (d) return act(d, card, c, {});
        // Held on a hole play has left: said, not saved, because nobody named that hole.
        const there = Object.keys(card.holeData).map(Number).find(h => h !== card.cursor && H.unresolved(H.actsOf(card.holeData[h]), 'words').length);
        if (there) return out('read', 'held_elsewhere', `${DL.name(H.unresolved(H.actsOf(card.holeData[there]), 'words'))} is still held on hole ${there}. Say "go to hole ${there}" first.`);
      }
      if (!pending && filled && filled.version === card.version && !frame.shots.length && !frame.results.length && frame.tokens.length <= 10 && (frame.leadingDeny || frame.tokens.some(t => ['not', "wasn't", 'were'].includes(t.t))) && /\b(second|another|separate|different|new|two)\b/i.test(text)) {
        const d = D.twoAfterAll(card, filled, options(c)); if (d) return act(d, card, c, {});
      }
      if (pending) {
        const p = pending, late = now() - p.issuedAt > PROMPT_MS, r = late ? null : await toQuestion(p, frame, c, card);
        if (r && !r.fresh) return r;
        if (r) frame = r.fresh;
        pending = null;
        if (late && bareYes) return out('reject', 'nothing_to_confirm', null);
      } else if (bareYes) {
        if (!(soFar && soFar.version === card.version)) return out('reject', 'nothing_to_confirm', null);
        // Yes to "That's 5.": that is the score, for the open hole and for the strokes just counted out loud.
        frame = { ...frame, leadingAffirm: null, unexplained: [], results: [{ seg: 0, kind: 'strokes', value: soFar.strokes, quote: frame.leadingAffirm.quote, via: 'whole', at: 0 }] };
      }
      // Right after "That's 4.", a number on its own is the golfer's score, also when it differs.
      const n = frame.unexplained[0], alone = n && frame.unexplained.length === 1 && !EV.hasFacts(frame) && frame.tokens.every(t => t.p || t.num != null || t.used);
      if (soFar && soFar.version === card.version && alone && !frame.leadingDeny) frame = { ...frame, unexplained: [], results: [{ ...n, kind: 'strokes', via: 'whole', at: frame.tokens.findIndex(t => t.s >= n.quote.s) }] };
      { const p = await green(text, card, c, true); if (p) return p; }
      if (recap(frame, card)) return out('read', 'recap', `I already have that. ${D.recite(card)}`);
      let r = owned(moved(await fresh(frame, text, c, card), frame, card), frame, card);
      if (r.kind === 'read' && r.reason === 'ignored' && !pending) r = await green(text, card, c, false) || r; // "made it", where the ordinary rules hear nothing
      if (r.kind === 'read' && ['ignored', 'not_moved'].includes(r.reason) && !pending && HE.finished(text)) r = await holedOut(card, c) || r;
      if (!r.say) r = await otherwise(r, frame, text, c, card) || r;
      return r.say ? r : { ...r, heard: { question: frame.question, here: frame.holes.length > 0 && frame.holes.every(h => h.hole === card.cursor) ? D.recite(card) : null, golf: frame.strokesSeen || frame.shots.length > 0 || EV.hasFacts(frame) || (frame.remarkWords || []).length > 0 } };
    }

    /**
     * Overnight 2026-12-28: "9 iron 140, no wait, 8 iron 140" was saved as two strokes and "7 iron 150 actually 160" as 150.
     * One stroke said, a word that takes it back, and one stroke (or only a new yardage) after it: what follows was meant.
     */
    const TAKE_BACK = /(?<!\b(?:and|then))[\s,.]+(?:no[\s,.]+wait|wait[\s,.]+no|no[\s,.]+no|no|scratch that|strike that|i mean|no sorry|sorry|correction|actually|oops|or rather|make (?:that|it))[\s,.]+/i;
    const shotsIn = (t) => { const f = EV.check(A.analyze(t)); return f.shots.length && !f.results.length && !f.putts.length && !f.chips.length && !f.holes.length ? f.shots.length : 0; };
    function corrected(text) {
      const m = TAKE_BACK.exec(text); if (!m || m.index === 0) return text;
      const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length).replace(/^(?:it was|it's|that's|that was)\s+/i, '');
      if (shotsIn(before) !== 1) return text;
      if (shotsIn(after) === 1) return after;
      const n = /^(?:about\s+)?(\d{2,3})(\s*(?:yards?|yds))?[\s.!]*$/i.exec(after), last = /(\d{2,3})(\s*(?:yards?|yds))?[\s.!]*$/i.exec(before);
      return n && last ? before.slice(0, last.index) + n[1] + (last[2] || '') : text;
    }

    /** Putt talk and nothing else: distance, made or missed, and what was left. Null leaves the words to the ordinary rules. */
    async function green(text, card, c, measured) {
      if (card.complete || !card.cursor || c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return null;
      const h = card.holeData[card.cursor], acts = H.actsOf(h), hit = H.counted(acts), last = hit[hit.length - 1]; if (H.waiting(acts)) return null;
      const told = PU.read(text, { last: !last ? null : last.type === 'putt' ? 'putt' : last.lie === 'green' || last.pinFt != null ? 'green' : 'other' }); if (!told) return null;
      const same = last && last.type === 'putt' && last.made == null && /^(?:(?:and|then|so|i|just|but)\s+)*(?:made|missed|holed|drained|sank)\s+(?:it|that)\b/i.test(text.trim()); // the putt just told, not another
      if (measured && !same && told.ahead == null && !told.putts.some(p => p.from != null || p.leave != null)) return null; // no distance in it: the ordinary rules go first
      if (!measured && /\bputs?\b/i.test(text)) return null; // "I made puts" may be anything
      // "Two putts." "The first was from 30 feet, the second from 3": details of putts already counted.
      const on = hit.filter(a => a.type === 'putt');
      if (told.putts.length && told.putts.every(p => p.index && p.from != null && on[p.index - 1] && (on[p.index - 1].from == null || on[p.index - 1].fromGuess))) {
        const acts2 = JSON.parse(JSON.stringify(acts)), P = H.counted(acts2).filter(a => a.type === 'putt');
        for (const p of told.putts) { const a = P[p.index - 1]; a.from = p.from; delete a.fromGuess; if (p.leave != null) a.leave = p.leave; }
        return act({ kind: 'commit', reason: 'putts', changes: [{ hole: card.cursor, par: h.par ?? null, acts: H.derive(acts2), current: true }] }, card, c, {});
      }
      if (told.putts[0] && told.putts[0].index && told.putts[0].index <= hit.filter(a => a.type === 'putt').length) return null; // "the second from 3 feet", of putts already on the card
      let k = 0; const make = (p) => ({ id: `${c.id}.p${k++}`, type: 'putt', status: 'counted', at: now(), src: { c: c.id, q: text.slice(0, 80) }, ...p });
      // The hole is scored and nothing is hit on this one yet: "first putt was 30, second was 3" is about the hole just played.
      const was = R.previousHole(card), then = was && card.holeData[was];
      if (!hit.length && then && then.score != null && told.putts.length) {
        const old = H.actsOf(then), P = old.filter(a => a.type === 'putt' && a.status === 'counted');
        // "Par." "Two putts, 30 feet and 3 feet": holed out, with nothing hit here yet, so it is the hole just played.
        if (!P.length && told.putts[told.putts.length - 1].made === true && H.count(old) + told.putts.length <= then.score) {
          return act({ kind: 'confirm', reason: 'putts_on_last_hole', changes: [{ hole: was, par: then.par ?? null, acts: H.derive([...old, ...told.putts.map(({ from, made, leave }) => make({ ...(from != null ? { from } : {}), ...(made != null ? { made } : {}), ...(leave != null ? { leave } : {}) }))]) }], question: { holes: [was] } }, card, c, {});
        }
        if (P.length && P.every(a => a.from == null || a.fromGuess) && P.length === told.putts.length && told.putts.some(p => p.from != null)) {
          P.forEach((a, i) => { for (const f of ['from', 'made', 'leave']) if (told.putts[i][f] != null) { a[f] = told.putts[i][f]; delete a[f + 'Guess']; } });
          return act({ kind: 'confirm', reason: 'putts_on_last_hole', changes: [{ hole: was, par: then.par ?? null, acts: H.derive(old) }], question: { holes: [was] } }, card, c, {});
        }
      }
      const next = PU.apply(told, acts, make); if (!next) return null;
      if (R.stable(next) === R.stable(acts)) return out('read', 'already_have', 'Already have that.');
      const end = H.counted(next).slice(-1)[0], n = H.count(next), in_ = end.type === 'putt' && end.made === true && !end.madeGuess;
      if (told.ahead != null) { const r = await act({ kind: 'commit', reason: 'putt_ahead', changes: [{ hole: card.cursor, par: h.par ?? null, acts: next, current: true }], say: `${told.ahead} feet to the hole. Saved.` }, card, c, {}); return r; }
      const first = await act({ kind: 'commit', reason: 'putts', changes: [{ hole: card.cursor, par: h.par ?? null, acts: next, current: true }], ...(in_ && !told.result ? { soFar: n } : {}) }, card, c, {});
      if (!told.result || first.kind !== 'commit' || !first.card) return first;
      const { cursorAtCapture, ...rest } = c, score = await fresh(EV.check(A.analyze(told.result)), told.result, { ...rest, id: c.id + '+' }, first.card);
      return { ...score, say: [first.say, score.say].filter(Boolean).join(' '), card: score.card || first.card };
    }

    /** The open hole told over again, every stroke in order and nothing new: a recap, not the same strokes hit twice. */
    function recap(frame, card) {
      if (card.complete || !card.cursor || frame.results.length || frame.holes.some(h => h.hole !== card.cursor) || frame.moods.length || frame.question || frame.correction.length || frame.mulligans.length || frame.tokens.some(t => ['again', 'another'].includes(t.t))) return false;
      const told = D.heard(frame).strokes, on = H.actsOf(card.holeData[card.cursor]), key = (a) => `${a.type}:${a.club || ''}`;
      return !!told && told.length >= 3 && told.length === on.length && new Set(told.map(key)).size >= 2 && told.every((a, i) => a.total == null && on[i].status === 'counted' && key(a) === key(on[i]));
    }

    /** Done with a hole whose last putt went in: its strokes are its score, read back before it is saved. */
    async function holedOut(card, c) {
      const h = card.cursor && card.holeData[card.cursor], acts = h ? H.actsOf(h) : [], hit = H.counted(acts), last = hit[hit.length - 1];
      if (card.complete || !last || H.waiting(acts) || R.isClosed(h) || !(last.type === 'putt' && last.made === true && !last.madeGuess || last.holed)) return null;
      return act({ kind: 'confirm', reason: 'holed_out', changes: [{ hole: card.cursor, par: h.par ?? null, strokes: hit.length }], question: { holes: [card.cursor] } }, card, c, {});
    }

    /** "Clear my strokes", "clear that hole". The hole being played is emptied at once (Undo puts it back); a finished one after a yes. */
    async function clearHole(order, card, c) {
      const unnamed = order.hole == null && !order.previous, has = (n) => !!n && (H.actsOf(card.holeData[n]).length > 0 || R.isClosed(card.holeData[n]));
      const which = () => { pending = null; return out('read', 'clear_which', 'Which hole? Say "clear hole" and the number.'); };
      if (order.several || unnamed && c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return order.sure ? which() : null;
      let hole = order.hole ?? (order.previous ? R.previousHole(card) : card.cursor);
      if (hole == null || hole < 1 || hole > card.holes) return order.sure ? which() : null;
      if (unnamed && order.sure && !has(hole) && has(R.previousHole(card))) hole = R.previousHole(card); // nothing here yet: the one just played, and only after a yes
      const h = card.holeData[hole], acts = H.actsOf(h), done = R.isClosed(h), whole = order.whole;
      if (!order.sure && done) return null;
      if (order.sure || acts.length) pending = null; // "I haven't hit yet on hole 3" with nothing there is true, and answers no question
      if (!acts.length && !(whole && done)) return out('read', 'nothing_to_clear', `There are no strokes on hole ${hole}.`);
      const what = [acts.length ? DL.name(acts.filter(a => a.type !== 'mulligan')) : '', whole && h.score != null ? `the score of ${h.score}` : whole && done && !acts.length ? 'the hole' : ''].filter(Boolean).join(', and ') || 'the mulligan call';
      const change = { hole, par: h.par ?? null, clear: true, whole };
      if (done || !order.sure || order.hole == null && hole !== card.cursor) return act({ kind: 'confirm', reason: 'clear_hole', changes: [change], ask: `Clear ${what} from hole ${hole}?`, question: { holes: [hole] } }, card, c, {});
      return act({ kind: 'commit', reason: 'cleared', changes: [{ ...change, ...(hole === card.cursor ? { current: true } : { auth: { kind: 'spoken_hole', quote: `hole ${hole}` } }) }], say: `Cleared hole ${hole}: ${what}. Say undo to put ${acts.length > 1 ? 'them' : 'it'} back.` }, card, c, {});
    }

    /**
     * Nothing in a tapped memo made sense as written. The phone's own second choices, and readings that differ by a known
     * slip, are tried. What one of them says is asked about, never saved on its own.
     */
    async function otherwise(r, frame, text, c, card) {
      if (!c.tapped || pending || r.kind !== 'read' || !['ignored', 'intent'].includes(r.reason) || (frame.dropped || []).length || frame.question || !current()) return null;
      const known = r.reason === 'ignored' && !frame.othersNamed && !Object.values(frame.subjects).some(s => s === 'other' || s === 'group');
      for (const t of [...HE.guesses(text), ...(known ? c.alternatives || [] : [])].slice(0, 8)) {
        const alt = HE.repair(String(t), card), f = EV.check(A.analyze(alt)); if (!EV.hasFacts(f)) continue;
        const d = D.decide(f, card, { ...options(c), saveFirst: false });
        if (d.kind !== 'commit' || d.save || !d.changes.length || !d.changes.every(x => x.acts || x.strokes != null)) continue;
        const q = await act({ kind: 'confirm', reason: 'heard_another_way', changes: d.changes, question: { holes: d.changes.map(x => x.hole) } }, card, c, {});
        if (q.promptId) return q;
      }
      return null;
    }

    /** "Yes, two putts": the yes to what was read back, and then the rest of it. Null when it is anything less plain. */
    async function yesAnd(p, frame, c, card) {
      const lead = frame.leadingAffirm, counts = ['putts', 'chips', 'penalties'];
      if (p.question.kind !== 'confirm' || p.question.requireNumber || p.question.reason.split(',').includes('qualifying_remark') || !lead || lead.exclaim) return null;
      // "Yes, three wood", to "3 Wood 192 on hole 1?": the same stroke said again is part of the yes.
      const held = new Set(Object.values(card.holeData).flatMap(h => H.actsOf(h)).map(a => a.id)), asked = p.question.changes.flatMap(ch => ch.acts || []).filter(a => !held.has(a.id));
      const same = frame.shots.length === 1 && asked.length === 1 && frame.shots[0].club != null && frame.shots[0].club === asked[0].club && (frame.shots[0].total == null || frame.shots[0].total === asked[0].total) && !counts.some(k => frame[k].length) && !frame.chipMentions.length && !frame.putterSwings.length;
      if (!same && !counts.some(k => frame[k].some(x => !x.event))) return null;
      if (!same && frame.shots.length || frame.results.length || frame.holes.length || frame.unexplained.length || frame.moods.length || frame.hedges.length || frame.correction.length || frame.question || frame.scope || (frame.open || []).length) return null;
      const r = D.answer(p.question, EV.check(A.analyze(String(lead.quote.text))), card, options(c)); if (!r || !r.confirmed) return null;
      const first = await act({ ...r, changes: r.changes.map(ch => ({ ...ch, auth: { kind: 'confirmed', promptId: p.id, yes: r.confirmed } })) }, card, c, { [p.id]: p.grant });
      if (same || first.kind !== 'commit' || !first.card) return first;
      const { cursorAtCapture, ...rest } = c, then = await fresh(EV.withoutLead(frame), '', { ...rest, id: c.id + '+' }, first.card);
      const say = [first.say, then.say || (then.kind === 'commit' ? null : "I didn't get the rest.")].filter(Boolean).join(' ');
      return { ...first, say, card: then.card || first.card, ...(then.promptId ? { promptId: then.promptId } : {}) };
    }

    /** Strokes waiting on the card keep their question open: it stands until they are settled, whatever was said in between. */
    async function standing(r, c) {
      if (pending || !c || !c.tapped || !r || r.promptId || ['replay', 'reject', 'conflict', 'local_failed'].includes(r.kind) && r.reason !== 'nothing_to_confirm' || ['left_waiting', 'cancelled'].includes(r.reason)) return r;
      const card = r.card || await cfg.store.load(cfg.owner, cfg.roundId), q = card && card.status === 'active' ? D.standing(card) : null;
      if (!q || q.reason === 'same_club') return r;
      const asked = await act(q, card, c, {});
      return { ...r, say: `${r.say ? r.say + ' ' : ''}${asked.say}`, promptId: asked.promptId };
    }

    /**
     * A golfer who tapped and spoke is waiting for a reply, so a tapped memo never ends in silence. Speech the microphone
     * picked up by itself (hands-free) still does.
     */
    function answered(r, c) {
      if (r.say) lastSaid = r.say;
      if (r.say || !c || !c.tapped || r.kind === 'replay' || ['stale_owner_or_round', 'no_round', 'session_changed'].includes(r.reason)) return r;
      if (pending) { const again = repeat(pending, r.reason, `Nothing saved from that. ${pending.question.say}`); pending.question = { ...pending.question }; return again; }
      const f = r.heard || {};
      const say = r.reason === 'nothing_to_confirm' ? 'Nothing is waiting to be saved.'
        : r.reason === 'empty' ? "I didn't hear anything."
        : r.kind === 'commit' ? 'Noted.'
        : f.question && lastSaid ? `Nothing saved from that. Before that I said: ${lastSaid}`
        : f.here ? f.here
        : r.reason === 'intent' ? "Nothing saved. Tell me once you've hit it."
        : f.golf ? "I didn't get a shot or a score from that. Nothing saved, say it again."
        : 'No shot or score in that, so nothing saved.';
      return { ...r, say };
    }

    /** A call to move that was not followed is answered: play stays where it is, and the golfer has to know. */
    function moved(r, frame, card) {
      if (r.kind !== 'read' || r.say || !card.cursor || card.complete || frame.question || frame.moods.length || EV.hasFacts(frame) || Object.values(frame.subjects).some(s => s === 'other' || s === 'group')) return r;
      const said = frame.tokens.filter(t => !t.p).flatMap(t => t.t.split(' ')), to = frame.holes.length === 1 ? frame.holes[0].hole : null, next = said.includes('next') && said.some(x => ['hole', 'tee'].includes(x));
      if (said.length > 6 || !(next || to != null && to !== card.cursor && to >= 1 && to <= card.holes)) return r;
      const here = card.cursor, played = H.actsOf(card.holeData[here]).length > 0;
      if (next) return { ...r, reason: 'not_moved', say: played ? `Still on hole ${here}. Say your score to finish it, or "skip this hole".` : `You're on hole ${here}.` };
      return { ...r, reason: 'not_moved', say: `Still on hole ${here}. Say "go to hole ${to}" to move.` };
    }

    /** Nothing heard is dropped in silence: a club said with its distance is on the card, or the golfer is told it is not. */
    function owned(r, frame, card) {
      if (!(frame.told || []).length || frame.scope || frame.wish || frame.moods.length || frame.question || frame.othersNamed || Object.values(frame.subjects).some(s => s === 'other' || s === 'group')) return r;
      if (r.kind !== 'commit' && !(r.kind === 'read' && !r.say)) return r;
      const on = Object.values((r.card || card).holeData).flatMap(h => H.actsOf(h)).filter(a => a.type === 'swing' || a.type === 'chip');
      const lost = frame.told.filter(t => !on.some(a => [a.total, a.fromYd, a.pinYd, a.aboutYd].includes(t.total)));
      if (!lost.length) return r;
      const names = [...new Set(lost.map(t => `the ${frame.heard.slice(t.s, t.e)} ${t.total}`))].join(' and ');
      return { ...r, say: `${r.say ? r.say + ' ' : ''}I didn't get ${names}. Please say it again.`, dropped: lost };
    }

    // ---------------------------------------------------------------- words said while a question is open
    /** Null: not an answer, hear the words as a new report. `{fresh}`: hear these facts as a new report. */
    async function toQuestion(p, frame, c, card) {
      // Speech captured on another hole than the open one cannot answer the open question: dropped, question kept.
      if (c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return out('read', 'capture_mismatch', null);
      const early = c.promptId !== p.id || !Number.isFinite(c.startedAt) || c.startedAt > now() ||
        (p.armedAt != null ? c.startedAt < p.armedAt : c.startedAt <= p.issuedAt) || ((cfg.requireArmedPrompt || p.question.reason.split(',').includes('qualifying_remark')) && p.armedAt == null);
      // Words that began before the question had been asked cannot answer it.
      if (early) return answerShaped(frame) || frame.undo ? out('reject', 'early_answer', null) : null;
      if (card.version !== p.version || card.cursor !== p.cursor) { pending = null; return out('conflict', 'stale_prompt', 'The card changed. Please repeat the hole and result.'); }
      if (frame.undo) { // takes back what the question was about
        pending = null;
        return p.question.kind === 'confirm' && !p.savedFirst ? out('read', 'cancelled', 'Okay, not saved.') : undoTurn(c, card);
      }
      if (frame.invalidNumber) return repeat(p, 'ambiguous_answer', p.question.say);
      const both = await yesAnd(p, frame, c, card); if (both) return both;
      // "Par" heard as "car": the question leaves room for a score and nothing else, so what it sounds like is tried.
      if (p.question.kind === 'ask_result' && !EV.hasFacts(frame) && !frame.undo && !frame.question && frame.tokens.filter(t => !t.p).length <= 2) {
        const alt = HE.answers(c.text, c.alternatives).map(t => EV.check(A.analyze(String(t)))).find(f => f.results.length === 1 && !f.shots.length && !f.holes.length); if (alt) frame = alt;
      }
      const r = D.answer(p.question, frame, card, options(c));
      if (r && r.reason === 'cancelled' && p.question.reason === 'clear_hole') r.say = 'Okay, nothing cleared.';
      if (!r || r.fresh) return r;
      if ('reask' in r) { if (r.reask) p.question.reasked = true; return repeat(p, r.reason, r.say); }
      pending = null;
      // Permission lives with this one question and this one turn.
      const stamp = r.confirmed ? (ch) => ({ ...ch, auth: { kind: 'confirmed', promptId: p.id, yes: r.confirmed } })
        : (ch) => ch.auth && ch.auth.kind === 'answer' ? { ...ch, auth: { ...ch.auth, promptId: p.id } } : ch;
      const d = { ...r, changes: (r.changes || []).map(stamp), ...(r.save ? { save: r.save.map(stamp) } : {}) };
      return act(d, card, c, { [p.id]: p.grant });
    }
    /** Ask once more. It is a new prompt: only words that start after it has been spoken can answer it. */
    function repeat(p, reason, say) {
      pending = { ...p, id: newId(), issuedAt: now(), armedAt: null, grant: { ...p.grant, expiresAt: now() + PROMPT_MS } };
      return { kind: p.question.kind, reason, say, promptId: pending.id };
    }

    // ---------------------------------------------------------------- a new report
    async function fresh(frame, text, c, card) {
      const o = options(c);
      let d = D.decide(frame, card, o);
      const hint = context && now() - context.at <= PROMPT_MS && card.version === context.version ? context : null;
      context = null;
      d = D.withHint(d, hint, frame, card, o);
      const all = [...(d.save || []), ...d.changes], unnamed = all.some(ch => ch.current);
      if (card.complete && unnamed) return out('read', 'round_complete', 'That was the last hole. Name a hole to change a score.');
      // "This hole" means the hole that was open when the golfer started speaking.
      if (c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor && (unnamed || (d.kind === 'ask_result' && d.hole === card.cursor))) {
        if (!D.writesResult(d) && R.isClosed(card.holeData[c.cursorAtCapture])) return out('read', 'captured_on_closed_hole', null);
        d = D.whichOf(frame, [c.cursorAtCapture, card.cursor].sort((a, b) => a - b));
      }
      if (d.targetHint) context = { ...d.targetHint, at: now(), version: card.version };
      if ((d.kind === 'ask_result' || d.reason === 'ignored') && d.aiEligible && cfg.aiEnabled && cfg.proposer) d = await withProposal(d, text, card, c);
      if (!current()) return out('reject', 'session_changed', null); // recheck after every await
      return act(d, card, c, {});
    }

    const options = (c) => ({ now: now(), id: c.id, keep: keepTracking, missed, remarks: cfg.remarks || 'unclear' });

    async function withProposal(d, text, card, c) {
      const hole = d.hole, par = card.holeData[hole]?.par ?? null;
      let raw;
      try { raw = await cfg.proposer({ prompt: PR.buildPrompt({ transcript: text, par }), transcript: text, par }); } catch { return d; }
      const now2 = await cfg.store.load(cfg.owner, cfg.roundId);
      if (!now2 || now2.version !== card.version || now2.status !== 'active' || (now2.expiresAt != null && now() > now2.expiresAt)) return d; // card changed or closed while waiting: drop the reply
      const p = PR.decodeProposal(raw, text, { par });
      if (!p.ok) return { ...d, proposalRejected: p.reason };
      return D.proposed(card, hole, p.change, p.evidence, options(c)) || d;
    }

    // ---------------------------------------------------------------- doing what was decided
    async function act(d, card, c, grants) {
      if (d.kind === 'undo') return undoTurn(c, card);
      d = unlikely(d, card);
      if (d.keep != null) keepTracking.add(d.keep);
      if (d.kind === 'commit' || d.kind === 'pending_par') return commit(d, card, c, grants);
      if (!QUESTIONS.includes(d.kind)) return { kind: d.kind, reason: d.reason, say: d.say ?? null, decision: d };
      let saved = null;
      if (d.save && d.save.length) { // what is certain is saved before the question is asked
        saved = await commit({ kind: 'commit', reason: 'recognised', changes: d.save, unheard: d.unheard }, card, c, grants);
        if (saved.kind !== 'commit' || !saved.card) return saved;
        card = saved.card;
      }
      const id = newId(), confirm = d.kind === 'confirm', holes = (d.question && d.question.holes) || [];
      let words = d.say;
      if (confirm) { // the read-back is the difference between the card now and the card a yes would make
        const then = R.preview(card, R.toEvents(d.changes), now());
        if (!then) return { kind: 'reject', reason: 'would_not_fit', say: SP.say.notSaved('That does not fit what is on the card.'), decision: d };
        words = d.ask || `${DL.speak(DL.between(card, then))}?` + (d.requireNumber ? ' Say yes and the number to save.' : '');
      }
      // The strokes this question is about. Its answer may place or move these and no others.
      const strokes = [...holes.flatMap(h => H.actsOf(card.holeData[h])), ...d.changes.flatMap(ch => ch.acts || []), ...((d.question && d.question.memo && d.question.memo.items) || [])].map(a => a.id);
      const question = { ...d.question, kind: d.kind, reason: d.reason, say: words, changes: d.changes, requireNumber: !!d.requireNumber };
      pending = { id, question, issuedAt: now(), version: card.version, cursor: card.cursor, savedFirst: !!saved,
        grant: { type: confirm ? 'readback' : 'answer', holes, expiresAt: now() + PROMPT_MS, version: card.version, strokes,
          closed: holes.filter(h => R.isClosed(card.holeData[h])), recount: d.reason === 'fewer_than_logged',
          ...(confirm ? { batch: R.toEvents(d.changes).map(({ auth, ...e }) => R.digest(e)) } : {}) } };
      return { kind: d.kind, reason: d.reason, say: saved && saved.say && !(saved.waiting && NAMED_IN_QUESTION.includes(d.reason)) ? `${saved.say} ${words}` : words, promptId: id, decision: d, ...(saved ? { receipt: saved.receipt, saved } : {}) };
    }

    /**
     * Overnight 2026-12-28: "driver 25" and "7 iron 15" were saved as heard. A phone that drops a digit writes a number
     * no golfer hits with that club, so a yardage outside the club's range is read back before it is saved, never fixed.
     */
    const RANGE = [[/^(?:mini )?driver$/i, 50, 400], [/wood$/i, 50, 330], [/hybrid$/i, 40, 300], [/iron$/i, 20, 280], [/wedge$/i, 5, 180]];
    function unlikely(d, card) {
      if (d.kind !== 'commit' || !d.changes || d.changes.some(ch => ch.auth || ch.clear || ch.hole == null)) return d;
      const old = new Set(Object.values(card.holeData).flatMap(h => H.actsOf(h)).map(a => a.id));
      const odd = d.changes.flatMap(ch => ch.acts || []).filter(a => !old.has(a.id) && a.type === 'swing' && a.status === 'counted' && a.total != null).some(a => {
        const yd = a.unit === 'm' ? a.total * 1.094 : a.total, r = RANGE.find(([re]) => re.test(a.club || ''));
        return yd < 10 || yd > 400 || (r && (yd < r[1] || yd > r[2]));
      });
      // A putt from more than 100 feet, or the same missed putt told twice ("30 foot putt missed", and again): read back,
      // because one more putt is one more stroke.
      const twice = d.changes.some(ch => { const was = H.counted(H.actsOf(card.holeData[ch.hole] || {})), now = H.counted(ch.acts || []), add = now.filter(a => !old.has(a.id));
        const prev = was[was.length - 1];
        return add.length === 1 && add[0].type === 'putt' && now.length === was.length + 1 && prev && prev.type === 'putt' && prev.made === false && !prev.madeGuess && prev.leave == null && add[0].made === false && (add[0].from ?? null) === (prev.from ?? null) && add[0].leave == null; });
      const far = d.changes.flatMap(ch => ch.acts || []).some(a => !old.has(a.id) && a.type === 'putt' && (a.from > 100 || a.leave > 100));
      const why = odd ? 'unlikely_yardage' : far ? 'unlikely_putt' : twice ? 'same_putt_twice' : null;
      return why ? { ...d, kind: 'confirm', reason: [d.reason, why].filter(Boolean).join(','), question: { ...(d.question || {}), holes: d.changes.map(ch => ch.hole) } } : d;
    }

    async function commit(d, card, c, grants, before) {
      const events = R.toEvents(d.changes);
      const batch = { batchId: c.batchId || `b:${c.id}`, owner: cfg.owner, roundId: cfg.roundId, events, before: before || R.beforeImage(card, events), cursorBefore: card.cursor, source: { captureId: c.id, channel: c.channel } };
      let res;
      if (!current()) return { kind: 'reject', reason: 'session_changed', say: null, decision: d };
      try { res = await transact(cur => R.apply(cur, batch, { now: now(), grants: grants || {} })); }
      catch (e) { return { kind: 'local_failed', reason: e && e.name || 'write_failed', say: SP.say.localFailed(), decision: d }; }
      pending = null;
      if (res.status === 'replay') return { kind: 'replay', reason: 'duplicate', say: null, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, decision: d };
      if (res.status === 'conflict') return { kind: 'conflict', reason: 'changed_since_capture', say: SP.say.conflict(res.hole), decision: d };
      if (res.status !== 'applied') return { kind: 'reject', reason: res.reason, say: res.reason === 'session_changed' ? null : SP.say.notSaved(res.reason === 'strokes_exceed_score' ? 'That score is lower than the strokes on the hole.' : 'Something did not match.'), decision: d };
      // What moved is read from the stored card: the reducer closes the hole and moves play in the same save.
      const movedTo = res.card.cursor !== card.cursor && !d.changes.some(ch => ch.playFrom) ? res.card.cursor : null;
      const own = d.kind === 'pending_par' || d.reason === 'skip' || d.reason === 'play_from' || d.reason === 'cleared' || d.reason === 'putt_ahead';
      const diff = DL.between(card, res.card), changed = DL.speak(diff);
      let said = [own && d.kind !== 'pending_par' ? d.say : null, ['cleared', 'putt_ahead'].includes(d.reason) ? null : changed ? `${changed}. ${DL.onlyWaiting(diff) ? '' : 'Saved.'}`.trim() : own || d.kind === 'pending_par' ? null : 'Already have that.', movedTo ? `Now on hole ${movedTo}.` : null].filter(Boolean).join(' ');
      if (res.card.complete && !card.complete) said += ' That was the last hole.';
      const strokes = Object.values(res.card.holeData).flatMap(h => H.actsOf(h)).filter(a => a.src && a.src.c === c.id && a.type === 'swing');
      missed = d.unheard && strokes.length ? { id: strokes[strokes.length - 1].id, what: d.unheard } : null;
      filled = d.filled ? { version: res.card.version, was: d.filled } : null;
      soFar = d.soFar ? { version: res.card.version, strokes: d.soFar } : null;
      const held = res.card.cursor && H.unresolved(H.actsOf(res.card.holeData[res.card.cursor]), 'words').filter(a => a.src && a.src.c === c.id || diff.some(x => x.altered.some(y => y.id === a.id))).length;
      if (held && said) said += ` Say "save it" to count ${held > 1 ? 'them' : 'it'}.`;
      if (d.soFar && said) said += ` That's ${d.soFar}.`;
      if (d.unheard && said) said += ` I didn't catch the ${d.unheard}.`;
      const behind = d.changes.some(ch => ch.playFrom) && res.card.cursor !== card.cursor && card.cursor ? H.unresolved(H.actsOf(res.card.holeData[card.cursor]), 'words') : [];
      if (behind.length) said = `${said || ''} Still holding ${DL.name(behind)} on hole ${card.cursor}.`.trim();
      if (['kept_note', 'announced', 'spot'].includes(d.reason) && d.say) said = d.say;
      if (d.reason === 'remark') said = null; // a remark filed on the open hole is silent (design brief)
      return { kind: d.kind, reason: d.reason, say: said, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, decision: d, card: res.card, waiting: DL.onlyWaiting(diff) };
    }

    async function manual(c, card) {
      if (!Number.isInteger(c.hole) || c.hole < 1 || c.hole > card.holes) return out('reject', 'hole_range', null);
      // The before-image is what the form showed when the golfer opened it, not what is stored now.
      return commit(D.manual(card, c.hole, c.fields || {}, options(c)), card, c, {}, c.before !== undefined ? { [c.hole]: c.before } : undefined);
    }

    async function undoTurn(c, card) {
      const target = c.batchId || [...card.log].reverse().find(id => card.applied[id] && !card.applied[id].undone && !card.applied[id].undoOf);
      if (!target) return out('read', 'nothing_to_undo', 'Nothing to undo.');
      context = null;
      let res;
      try { res = await transact(cur => R.undo(cur, { batchId: target, undoId: `u:${c.id}`, owner: cfg.owner, now: now() })); }
      catch (e) { return out('local_failed', 'write_failed', SP.say.localFailed()); }
      if (res.status === 'conflict') return out('conflict', 'changed_since', SP.say.conflict(res.hole));
      if (res.status === 'replay') return out('replay', 'duplicate', null);
      if (res.status !== 'applied') return out('reject', res.reason, null);
      pending = null;
      const changed = DL.speak(DL.between(card, res.card)), done = { kind: 'commit', reason: 'undo', say: `Undone.${changed ? ` ${changed}.` : ''}`, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, card: res.card };
      const q = D.standing(res.card); if (!q) return done; // the strokes are waiting again, so the question is open again
      const asked = await act(q, res.card, c, {});
      return { ...done, say: `${done.say} ${asked.say}`, promptId: asked.promptId };
    }

    /** Call when the question has finished playing. Only speech that starts after this can answer it. */
    function armPrompt(id, at = now()) { if (pending && pending.id === id) { pending.armedAt = at; return true; } return false; }

    return { handle, armPrompt, get pending() { return pending ? { id: pending.id, kind: pending.question.kind, say: pending.question.say } : null; } };
  }

  const out = (kind, reason, say) => ({ kind, reason, say });
  /** Could these words be a bare answer? Only used to decide what to do with words that came too early. */
  function answerShaped(f) {
    if ((f.leadingAffirm && !f.leadingAffirm.exclaim) || f.leadingDeny) return true;
    return f.tokens.filter(t => !t.p).length <= 2 && (f.unexplained.length === 1 || f.holes.length === 1);
  }

  return Object.freeze({ createEngine, PROMPT_MS });
});
