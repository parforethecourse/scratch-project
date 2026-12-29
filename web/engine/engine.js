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
  const NAMED_IN_QUESTION = ['same_club', 'shots_exceed_total', 'close_previous', 'which_hole'];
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
   *   remarks?:'wait'|'save'}} cfg   remarks: a memo with other words in it waits for "save it" (Ben's rule, the default), or or is saved when the report itself is clear
   *   autoScore: when the ball is in the hole, the strokes logged are the score, saved without asking (Ben, 2026-12-28)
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
    /** A correction that moved a yardage a long way: read back, not saved. */
    let doubt = false, countWords = false;
    /** A stroke that was read back and never answered (the phone was already in the bag): { hole, what }. */
    let unanswered = null;
    /** The golfer said no to the count: a shot told next was left out of this hole. */
    let leftOut = null;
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
        current() ? scored(result, capture).then(r => standing(r, capture)).then(r => answered(r, capture)) : out('reject', 'session_changed', null));
      queue = run.catch(() => {});
      return run;
    }

    async function turn(c) {
      doubt = false;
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
      if (c.channel === 'undo') return (c.batchId ? null : await undoRecap(c, card)) || undoTurn(c, card);
      let text = HE.repair(String(c.text || '').trim(), card);
      if (!pending) text = aboutLast(text, card);
      if (!text) return out('read', 'empty', String(c.text || '').trim() ? 'No shot or score in that, so nothing saved.' : null);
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
      countWords = /\b(?:two|three|four|five|six|[2-6])\s+(?:shots?|strokes?|swings?)\b/i.test(text) && !/\b(?:in|total|all)\b/i.test(text);
      let frame = EV.check(A.analyze(text));

      // Round day 2026-12-29: "no gap wedge 60" to "Birdie, 3 on hole 1 ... Is that right?" is "no" and then the shot that was left out,
      // in one breath. It is heard as the two, so it scores the hole the same way.
      if (pending && pending.question.reason === 'auto_score' && pending.version === card.version && frame.leadingDeny && (frame.shots.length || frame.chips.length || frame.chipMentions.length || frame.penalties.length) && !frame.putts.length && !frame.results.length && !frame.holes.length) {
        const m = /^\s*(?:no|nope|nah|wrong|not quite|that's wrong)\b[\s,.!]*(?:i\s+(?:also\s+)?(?:hit|had)\s+(?:a\s+|my\s+)?|(?:you\s+)?(?:missed|forgot)\s+(?:my\s+|a\s+|the\s+)?)?(.+)$/i.exec(text);
        if (m && m[1].trim()) {
          const { cursorAtCapture, ...rest } = c, no = await turn({ ...c, id: c.id + 'n', text: 'no' });
          if (no.kind === 'read' && no.reason === 'cancelled' && leftOut === card.cursor) { const then = await turn({ ...rest, id: c.id + '~', text: m[1], promptId: null }); return { ...then, say: then.say }; }
          return no;
        }
      }
      { const r = await asideFirst(frame, text, c, card); if (r) return r; }
      { const r = await afterAuto(frame, text, c, card); if (r) return r; }
      // "Was that a mulligan?" was never answered and the hole is being finished: both strokes were hit, so both count, and the
      // score is read back with them in it.
      if (cfg.autoScore && card.cursor && !card.complete && !frame.shots.length && !frame.mulligans.length && (frame.putts.length || (PU.read(text, { last: 'green' }) || { putts: [] }).putts.length)) {
        const q = D.standing(card);
        if (q && q.reason === 'same_club') {
          if (!pending) await act(q, card, { ...c, id: c.id + '=' }, {});
          const p = pending, r = p && D.answer(p.question, EV.check(A.analyze('no')), card, options({ ...c, id: c.id + '-' }));
          if (r && r.kind === 'commit') {
            const s = await act({ ...r, changes: (r.changes || []).map(ch => ch.auth && ch.auth.kind === 'answer' ? { ...ch, auth: { ...ch.auth, promptId: p.id } } : ch) }, card, { ...c, id: c.id + '-' }, { [p.id]: p.grant });
            if (s.kind === 'commit' && s.card) { card = s.card; pending = null; unanswered = { hole: card.cursor, note: ' I counted the same club twice.' }; }
          }
        }
      }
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
      // Round day 2026-12-29: the count was read back and the page was reloaded before the answer. The question lived only in memory,
      // so the next tee shot was stuck on the hole. It is worked out again from the saved card: yes, no and the next shot answer it
      // as they would have before the reload.
      const lost = !pending ? countAsked(card) : null;
      if (lost && !frame.holes.length && !frame.question && !frame.undo) {
        const yesOnly = bareYes && (frame.saveIt || R.EXPLICIT_YES.has(String(frame.leadingAffirm.quote.text).toLowerCase())), noOnly = frame.leadingDeny && !EV.hasFacts(frame) && !frame.unexplained.length;
        if (yesOnly || lost.sure && frame.shots.length && !frame.leadingAffirm && !frame.leadingDeny) {
          const { cursorAtCapture, ...rest } = c, s = await act({ kind: 'commit', reason: 'auto_score', changes: [lost.change] }, card, { ...rest, id: c.id + '#' }, {});
          if (s.kind === 'commit' && s.card) {
            const said = `${SP.result(lost.change.strokes, lost.change.par, lost.hole)}. Saved.`;
            if (yesOnly) return { ...s, say: `${said}${s.card.complete ? ' That was the last hole.' : ` Now on hole ${s.card.cursor}.`}` };
            const next = await turn({ ...rest, id: c.id + '~' }); return { ...next, say: [said, next.say].filter(Boolean).join(' ') };
          }
        }
        if (noOnly) { leftOut = card.cursor; return out('read', 'cancelled', "Okay, no score yet. Tell me the shot I missed, or say undo."); }
      }
      // The count was read back, nobody answered, and the next shot is told: play has moved on, so the count is the score. Not
      // when a shot looks left out (distances well short of the hole, only putts, a penalty): then the usual question stands.
      if (pending && pending.question.reason === 'auto_score' && pending.question.sure && frame.shots.length && !frame.leadingAffirm && !frame.leadingDeny && !frame.holes.length && card.version === pending.version) {
        const ch = pending.question.changes; pending = null;
        const { cursorAtCapture, ...rest } = c, s = await act({ kind: 'commit', reason: 'auto_score', changes: ch }, card, { ...rest, id: c.id + '#' }, {});
        if (s.kind === 'commit' && s.card) { unanswered = null; const next = await turn({ ...rest, id: c.id + '~' }); return { ...next, say: [`${SP.result(ch[0].strokes, ch[0].par, ch[0].hole)}. Saved.`, next.say].filter(Boolean).join(' ') }; }
      }
      { const r = await movedOn(frame, text, card, c); if (r) return r; }
      if (pending) {
        const p = pending, late = now() - p.issuedAt > PROMPT_MS, r = late ? null : await toQuestion(p, frame, c, card);
        if (r && !r.fresh) return r;
        if (r) frame = r.fresh;
        if (p.question.kind === 'confirm' && p.question.reason !== 'auto_score' && card.cursor) {
          const on = new Set(H.actsOf(card.holeData[card.cursor]).map(a => a.id)), lost = p.question.changes.filter(ch => ch.hole === card.cursor).flatMap(ch => ch.acts || []).filter(a => !on.has(a.id) && a.status === 'counted');
          if (lost.length) unanswered = { hole: card.cursor, what: DL.name(lost) };
        }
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
      if (cfg.autoScore && leftOut != null && leftOut === card.cursor && !pending) { const ch = beforePutts(frame, card, c); if (ch) return act({ kind: 'commit', reason: 'left_out', changes: [ch] }, card, c, {}); }
      { const p = await green(text, card, c, true); if (p) return p; }
      if (recap(frame, card)) return out('read', 'recap', `I already have that. ${D.recite(card)}`);
      let r = owned(moved(await fresh(frame, text, c, card), frame, card), frame, card);
      if (r.kind === 'read' && r.reason === 'ignored' && !pending) r = await green(text, card, c, false) || r; // "made it", where the ordinary rules hear nothing
      if (r.kind === 'read' && ['ignored', 'not_moved'].includes(r.reason) && !pending && HE.finished(text)) r = await holedOut(card, c) || r;
      if (!r.say) r = await otherwise(r, frame, text, c, card) || r;
      if (r.kind === 'read' && !pending) r = await wholeEnd(text, card, c) || r; // strokes and then putts, where nothing else could take it whole
      return r.say ? r : { ...r, heard: { question: frame.question, here: frame.holes.length > 0 && frame.holes.every(h => h.hole === card.cursor) ? D.recite(card) : null, golf: frame.strokesSeen || frame.shots.length > 0 || EV.hasFacts(frame) || (frame.remarkWords || []).length > 0 } };
    }

    /**
     * "9 iron 140, no wait, 8 iron 140", "7 iron 150 actually 160": one stroke said, words that take it back, and one stroke
     * (or only a new yardage) after them: what follows was meant.
     *
     * QA 2026-12-28: "driver 250 fairway, no wind, 7 iron 150" lost the drive. "No", "actually", "sorry" and "oops" also just
     * go on talking, so with those the second stroke replaces the first only when it comes right after them and went about
     * as far. Otherwise both are strokes. A new yardage far from the first ("driver 215 actually 85") is read back.
     */
    const CLEAR_BACK = 'no[\\s,.]+wait|wait[\\s,.]+no|no[\\s,.]+no|no[\\s,.]+sorry|scratch that|strike that|i mean|correction|or rather|make (?:that|it)', SOFT_BACK = 'no|sorry|actually|oops|wait';
    const TAKE_BACK = new RegExp(`(?<!\\b(?:and|then))[\\s,.]+(?:(${CLEAR_BACK})|(${SOFT_BACK}))[\\s,.]+`, 'i');
    const CLUB_FIRST = /^(?:(?:it|that) was\s+|it's\s+|that's\s+|i hit\s+|i used\s+|hit\s+)?(?:my\s+|a\s+|an\s+|the\s+)?(?:driver|hybrid|(?:[2-9]|two|three|four|five|six|seven|eight|nine)[\s-]*(?:iron|wood|hybrid)|(?:pitching|gap|sand|lob)?\s*wedge)\b/i;
    const shotsIn = (t) => { const f = EV.check(A.analyze(t)); return f.shots.length && !f.results.length && !f.putts.length && !f.chips.length && !f.holes.length ? f.shots : []; };
    const farOff = (was, now) => Math.abs(was - now) > 0.25 * Math.max(was, now);
    function corrected(text) {
      const m = TAKE_BACK.exec(text); if (!m || m.index === 0) return text;
      const before = text.slice(0, m.index), rest = text.slice(m.index + m[0].length), after = rest.replace(/^(?:it was|it's|that's|that was)\s+/i, ''), clear = !!m[1];
      const one = shotsIn(before); if (one.length !== 1) return text;
      const two = shotsIn(after), last = /(\d{2,3})(\s*(?:yards?|yds))?[\s.!]*$/i.exec(before);
      if (two.length === 1 && (clear || CLUB_FIRST.test(after) && !(one[0].total != null && two[0].total != null && farOff(one[0].total, two[0].total)))) {
        // "Driver 240, make that 3 wood": another club, the same yardage.
        return two[0].total == null && last && CLUB_FIRST.test(after) && !/\d{2,3}/.test(after) ? after.replace(/[\s.!]*$/, '') + ' ' + last[1] + (last[2] || '') : after;
      }
      const n = /^(?:about\s+)?(\d{2,3})(\s*(?:yards?|yds))?[\s.!]*$/i.exec(after); if (!n || !last) return text;
      if (farOff(Number(last[1]), Number(n[1]))) doubt = true;
      return before.slice(0, last.index) + n[1] + (last[2] || '');
    }

    /** "It was 230", "it went 230", "that was a 3 wood", right after a stroke with its distance: about that stroke, not another. */
    function aboutLast(text, card) {
      const h = card.cursor && !card.complete ? card.holeData[card.cursor] : null, last = h ? H.counted(H.actsOf(h)).slice(-1)[0] : null;
      if (!last || last.type !== 'swing' || last.total == null || H.waiting(H.actsOf(h))) return text;
      const LEAD = '^(?:(?:no|well|actually|sorry|oh|wait)[\\s,]+)*(?:actually\\s+)?', m = new RegExp(`${LEAD}(?:it|that|that one)\\s+(?:was|went|only went|was only)\\s+(?:actually\\s+)?(?:about\\s+|like\\s+|more like\\s+)?(\\d{2,3})(?:\\s*(?:yards?|yds))?[\\s.!]*$`, 'i').exec(text) || /^change (?:that|it) to (\d{2,3})(?:\s*(?:yards?|yds))?[\s.!]*$/i.exec(text);
      if (m) { if (farOff(last.total, Number(m[1]))) doubt = true; return `make that ${m[1]}`; }
      const k = new RegExp(`${LEAD}(?:it|that|that one)\\s+was\\s+(?:actually\\s+)?(?:my\\s+|a\\s+|an\\s+|the\\s+)?((?:driver|hybrid|(?:[2-9]|two|three|four|five|six|seven|eight|nine)[\\s-]*(?:iron|wood|hybrid)|(?:pitching|gap|sand|lob)\\s+wedge))[\\s.!]*$`, 'i').exec(text);
      // Only a club of about the same length: "that was a 7 iron" after a driver is the next stroke.
      const LEN = (n) => { const t = String(n).toLowerCase().replace(/two|three|four|five|six|seven|eight|nine/g, w => ({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 })[w]), d = Number((/\d/.exec(t) || [0])[0]);
        return /driver/.test(t) ? 1 : /wood/.test(t) ? d / 2 + 0.5 : /hybrid/.test(t) ? (d || 4) : /iron/.test(t) ? d + 0.5 : /pitching/.test(t) ? 10.5 : /gap/.test(t) ? 11.5 : /sand/.test(t) ? 12.5 : /lob/.test(t) ? 13.5 : 99; };
      return k && last.club && Math.abs(LEN(k[1]) - LEN(last.club)) <= 2 && LEN(k[1]) !== LEN(last.club) ? `make that a ${k[1]}` : text;
    }

    // ---------------------------------------------------------------- the score from the strokes (Ben, 2026-12-28)
    /**
     * "2 putts, first from 20 feet then made a 3 footer": told once, back at the bag, when the hole is over. The ball is in, so
     * the strokes logged are the score. It is saved and said with every stroke in it, and nobody is asked for a number.
     * It is read back first, for a yes or no, only when a stroke looks left out: no stroke but putts, two or more under
     * par, distances that stop well short of the hole, water or out of bounds with no penalty, or a last putt not said to go in.
     */
    async function scored(r, c) {
      if (!cfg.autoScore) return r;
      // The strokes are saved and only their sum was going to be asked about: the sum is the score.
      if (r && r.promptId && r.saved && r.saved.card && r.reason === 'inferred_total' && pending && pending.id === r.promptId) { pending = null; r = r.saved; }
      if (!r || r.kind !== 'commit' || !r.card || r.promptId || pending || r.reason === 'undo' || r.reason === 'cleared' || !c || ['manual', 'undo'].includes(c.channel)) return r;
      let card = r.card; const hole = card.cursor, h = hole && !card.complete ? card.holeData[hole] : null;
      if (!h || R.isClosed(h) || !(r.decision && (r.decision.changes || []).some(ch => ch.hole === hole))) return r;
      let acts = H.actsOf(h); if (H.waiting(acts) || H.unresolved(acts).length || H.counted(acts).some(a => a.doubt)) return r; // a putt whose distance clashed: the count waits
      const isIn = (a) => a.holed || a.type === 'putt' && (a.made === true && !a.madeGuess || a.stated && a.made !== false);
      if (leftOut !== hole && r.reason !== 'left_out' && !inHole(lastHit(h)) && H.counted(acts).some(inHole)) return r; // only a "no" says a later shot belongs before the putts
      let hit = H.counted(acts), last = hit[hit.length - 1], moved = false;
      if (!last) return r;
      // A shot remembered after the ball was in goes before the putts, where it was hit.
      if (last.type !== 'putt' && !last.holed && hit.some(a => a.type === 'putt' && isIn(a))) {
        const first = acts.findIndex(a => a.type === 'putt'), end = acts.map(a => a.type).lastIndexOf('putt'), late = acts.slice(end + 1);
        acts = [...acts.slice(0, first), ...late, ...acts.slice(first, end + 1)]; hit = H.counted(acts); last = hit[hit.length - 1]; moved = true;
      }
      const told = hit.filter(a => a.type === 'putt' && a.src && String(a.src.c).split('+')[0] === String(c.id)).length;
      const open = last.type === 'putt' && last.made == null && !last.stated && told >= 2; // "first putt from 20, second from 3"
      if (!isIn(last) && !open) return r;
      const n = hit.length, par = h.par ?? null, putts = hit.filter(a => a.type === 'putt'), rest = hit.filter(a => a.type !== 'putt');
      const swings = rest.filter(a => a.type === 'swing'), yards = swings.reduce((t, a) => t + (a.unit === 'm' ? a.total * 1.094 : a.total || 0), 0);
      const short = h.yards != null && rest.every(a => a.type === 'penalty' || a.type === 'swing' && a.total != null) && h.yards - yards > (par != null && n < par ? 25 : 50) && !last.holed;
      const wet = rest.some(a => ['water', 'ob', 'hazard'].includes(a.lie)) && !rest.some(a => a.type === 'penalty');
      const asked = unanswered && unanswered.hole === hole ? unanswered : null;
      const over = (moved || leftOut === hole) && h.yards != null && yards - h.yards > 60;
      const why = over ? 'late' : asked ? 'unanswered' : open ? 'last_putt' : !rest.length ? 'only_putts' : wet ? 'no_penalty' : par != null && n <= par - 2 ? 'low' : short ? 'short' : null;
      const list = `${rest.map(a => DL.name([a])).join(', ')}${rest.length && putts.length ? ', ' : ''}${putts.length ? `${putts.length} putt${putts.length > 1 ? 's' : ''}${SP.describePutts(putts)}` : ''}`;
      const score = `${SP.result(n, par, hole)}: ${list}`;
      const change = { hole, par, strokes: n, current: true, ...(moved ? { acts: H.derive(JSON.parse(JSON.stringify(acts))) } : {}) };
      const cc = { ...c, id: c.id + '#' }; delete cc.cursorAtCapture; delete cc.batchId;
      if (why) {
        const note = why === 'late' ? ' I put that shot before your putts.' : asked ? asked.note || ` I asked about ${asked.what} and it is not counted.` : why === 'short' ? ` Those shots add up to ${Math.round(yards)} of ${h.yards} yards.` : why === 'no_penalty' ? ' No penalty stroke is counted.' : '';
        const q = await act({ kind: 'confirm', reason: 'auto_score', changes: [change], ask: `${score}.${note} Is that right?`, question: { holes: [hole], sure: why === 'low' && !short || why === 'last_putt' || !!(asked && asked.note) } }, card, cc, {});
        return { ...q, card, receipt: r.receipt };
      }
      const done = await act({ kind: 'commit', reason: 'auto_score', changes: [change] }, card, cc, {});
      if (done.kind !== 'commit' || !done.card) return { ...r, say: [r.say, done.say].filter(Boolean).join(' ') };
      unanswered = null; leftOut = null;
      // Too small a gap to stop play for, big enough to be a chip nobody mentioned.
      const gap = h.yards != null && !last.holed && rest.every(a => a.type === 'penalty' || a.type === 'swing' && a.total != null) ? h.yards - yards : 0;
      return { ...done, say: `${score}. Saved.${gap > 25 ? ` That's ${Math.round(yards)} of ${h.yards} yards, so say undo if you left out a chip.` : ''}${done.card.complete ? ' That was the last hole.' : ` Now on hole ${done.card.cursor}.`}` };
    }

    /**
     * The count scored() would read back for the open hole, worked out from the saved card alone (round day 2026-12-29), so the question
     * outlives a reload: { hole, change, sure }, or null when no such question would stand. What lives only in memory (a "no" to the
     * count, a read-back nobody answered) is not here; after a reload a shot that fits the gap is asked about instead (movedOn).
     */
    function countAsked(card) {
      if (!cfg.autoScore || card.complete || !card.cursor) return null;
      const hole = card.cursor, h = card.holeData[hole]; if (R.isClosed(h) || leftOut === hole) return null;
      const acts = H.actsOf(h); if (H.waiting(acts) || H.unresolved(acts).length || H.counted(acts).some(a => a.doubt)) return null;
      const hit = H.counted(acts), last = hit[hit.length - 1]; if (!last || last.type !== 'putt') return null;
      const memo = memoOf(last.src && last.src.c), told = hit.filter(a => a.type === 'putt' && memoOf(a.src && a.src.c) === memo).length;
      const open = last.made == null && !last.stated && told >= 2; if (!inHole(last) && !open) return null;
      const n = hit.length, par = h.par ?? null, rest = hit.filter(a => a.type !== 'putt'), swings = rest.filter(a => a.type === 'swing');
      const yards = swings.reduce((t, a) => t + (a.unit === 'm' ? a.total * 1.094 : a.total || 0), 0);
      const short = h.yards != null && rest.every(a => a.type === 'penalty' || a.type === 'swing' && a.total != null) && h.yards - yards > (par != null && n < par ? 25 : 50) && !last.holed;
      const wet = rest.some(a => ['water', 'ob', 'hazard'].includes(a.lie)) && !rest.some(a => a.type === 'penalty');
      const why = open ? 'last_putt' : !rest.length ? 'only_putts' : wet ? 'no_penalty' : par != null && n <= par - 2 ? 'low' : short ? 'short' : null;
      if (!why) return null;
      return { hole, sure: why === 'low' && !short || why === 'last_putt', change: { hole, par, strokes: n, current: true } };
    }

    /**
     * The hole was just scored by itself and nothing is hit on the next one. "Par" or "bogey" now is about the hole just played,
     * and a hole does not start with a putt. Without this the words would score, or fill, a hole not played yet.
     */
    async function afterAuto(frame, text, c, card) {
      const a = pending ? null : justScored(card); if (!a) return null;
      if (frame.holes.length || frame.shots.length || frame.question || !card.complete && card.cursor && H.actsOf(card.holeData[card.cursor]).length) return null;
      const h = card.holeData[a.hole];
      if (frame.results.length === 1 && !frame.putts.length && !frame.chips.length) {
        const x = frame.results[0], n = x.kind === 'strokes' ? x.value : h.par != null && typeof x.value === 'number' ? h.par + x.value : null; if (n == null) return null;
        if (n === a.strokes) return out('read', 'already_scored', `Hole ${a.hole} is already saved as ${SP.result(n, h.par, a.hole).split(' on hole')[0].toLowerCase()}.${card.cursor && !card.complete ? ` For this one, say "${RESULT_WORD(x, n)} on hole ${card.cursor}".` : ''}`);
        if (n < a.counted) return out('read', 'below_strokes', `I count ${a.counted} strokes on hole ${a.hole}: ${DL.name(H.strokes(H.actsOf(h)).filter(y => y.status === 'counted'))}. Say undo to take them back.`);
        return act({ kind: 'confirm', reason: 'auto_score_changed', changes: [{ hole: a.hole, par: h.par ?? null, strokes: n, replace: true, before: h.score, auth: { kind: 'spoken_hole', quote: `hole ${a.hole}` } }], question: { holes: [a.hole] } }, card, c, {}); // read back before it replaces the score
      }
      if (!card.complete && (frame.chips.length || frame.chipMentions.length) && !frame.results.length) return out('read', 'hole_done', `Hole ${a.hole} is saved as ${a.strokes}, and nothing is hit on hole ${card.cursor} yet. If you left out a chip, say undo and tell me the chip and the putts.`);
      const puttTalk = frame.putts.length || PU.read(text, { last: null });
      const P = H.counted(H.actsOf(h)).filter(y => y.type === 'putt'), t = PU.read(text, { last: null });
      if (t && t.putts.length === P.length && P.every(y => y.from == null || y.fromGuess)) return null; // the distances of putts already counted
      if (puttTalk) return out('read', 'hole_done', `Hole ${a.hole} is saved as ${a.strokes}${card.cursor && !card.complete ? `, and nothing is hit on hole ${card.cursor} yet` : ''}. To change the putts on hole ${a.hole}, say undo and tell me again.`);
      return null;
    }
    const RESULT_WORD = (x, n) => x.kind === 'strokes' ? n : ({ '-2': 'eagle', '-1': 'birdie', 0: 'par', 1: 'bogey', 2: 'double bogey', 3: 'triple bogey' })[x.value] || n;
    /** "No" to the count, and then the shot that was left out: it was hit before the putts, so it is read as if they were not there yet. */
    function beforePutts(frame, card, c) {
      if (card.complete || c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return null;
      if (!frame.shots.length && !frame.chips.length && !frame.chipMentions.length && !frame.penalties.length || frame.putts.length || frame.results.length || frame.holes.length) return null;
      const h = card.holeData[card.cursor], acts = H.actsOf(h), at = acts.findIndex(a => a.type === 'putt'); if (at < 0) return null;
      const { putts, puttLog, ...rest } = h, shown = { ...card, holeData: { ...card.holeData, [card.cursor]: { ...rest, acts: JSON.parse(JSON.stringify(acts.slice(0, at))) } } };
      const d = D.decide(frame, shown, options(c)); if (d.kind !== 'commit' || d.save || d.changes.length !== 1 || !d.changes[0].acts || d.changes[0].strokes != null) return null;
      const { shots, chips, penalties, add, ...ch } = d.changes[0];
      return { ...ch, acts: H.derive([...ch.acts, ...JSON.parse(JSON.stringify(acts.slice(at)))]) };
    }
    // ---------------------------------------------------------------- what the card itself says (Codex QA 2026-12-28)
    // Which hole was just finished, and which memo finished it, are read off the saved card and never kept in memory: a yes, a
    // correction and a reload used to lose them, and the next "bogey" then scored a hole nobody had played.
    const inHole = (a) => !!a && (a.holed || a.type === 'putt' && (a.made === true && !a.madeGuess || a.stated && a.made !== false));
    const lastHit = (h) => H.counted(H.actsOf(h)).slice(-1)[0];
    /** The hole just finished with its strokes logged, while nothing is on the next one yet: { hole, strokes, counted }. */
    function justScored(card) {
      if (!cfg.autoScore) return null;
      const adv = card.lastAdvance, cur = card.cursor && card.holeData[card.cursor];
      const hole = card.complete ? card.cursor : adv && adv.to === card.cursor && cur && !R.isClosed(cur) && !H.actsOf(cur).length ? adv.from : null, h = hole && card.holeData[hole];
      const last = h && h.score != null ? lastHit(h) : null; if (!last || !(last.type === 'putt' || last.holed)) return null;
      return { hole, strokes: h.score, counted: H.counted(H.actsOf(h)).length };
    }
    const memoOf = (id) => String(id).replace(/^[bu]:/, '').replace(/[#+~=>-]+$/, '');
    /**
     * One undo takes back the score and the recap it came from, and nothing else: a shot that was added after a "no" stays.
     * Null: the last thing saved was not such a score (a correction of it, another hole), so the ordinary undo is right.
     */
    async function undoRecap(c, card) {
      const a = justScored(card); if (!a) return null;
      const live = (k) => [...k.log].reverse().find(id => k.applied[id] && !k.applied[id].undone && !k.applied[id].undoOf);
      const top = card.applied[live(card)], was = top && top.inverse.holes[a.hole]; if (!was || was.score != null) return null;
      const putt = lastHit(card.holeData[a.hole]), memo = memoOf(putt.src && putt.src.c), ofMemo = (x) => memoOf(x.src && x.src.c) === memo;
      const keep = H.actsOf(card.holeData[a.hole]).filter(x => !ofMemo(x));
      let k = card, done = null;
      for (let n = 0; n < 8; n++) {
        const id = live(k); if (!id || !(a.hole in k.applied[id].inverse.holes)) break;
        const r = await undoTurn({ ...c, id: c.id + '-'.repeat(n) }, k); if (r.kind !== 'commit' || !r.card) return done || r;
        k = r.card; done = r; pending = null; if (!H.actsOf(k.holeData[a.hole]).some(ofMemo)) break;
      }
      if (!done) return null;
      const there = H.actsOf(k.holeData[a.hole]).map(x => x.id);
      if (keep.some(x => !there.includes(x.id)) && k.cursor === a.hole) {
        const { cursorAtCapture, batchId, ...rest } = c, put = await act({ kind: 'commit', reason: 'kept', changes: [{ hole: a.hole, par: k.holeData[a.hole].par ?? null, acts: H.derive(JSON.parse(JSON.stringify(keep)).map((x, i) => there.includes(x.id) ? x : { ...x, id: `${c.id}=.${i + 1}`, src: { ...x.src, c: c.id + '=' } })), current: true }] }, k, { ...rest, id: c.id + '=', text: '' }, {}); // told again by this memo
        if (put.kind === 'commit' && put.card) k = put.card;
      }
      leftOut = null; unanswered = null;
      const same = JSON.parse(JSON.stringify(k)), at = same.holeData[a.hole]; at.acts = H.actsOf(at).map(x => { const was = x.id.startsWith(`${c.id}=.`) ? keep[Number(x.id.slice(c.id.length + 2)) - 1] : null; return was || x; });
      const back = DL.speak(DL.between(card, same)); return { ...done, reason: 'undo', promptId: undefined, card: k, say: `Undone.${back ? ` ${back}.` : ''}` };
    }

    /**
     * The ball is in on this hole, its count was not saved, and another shot is told. Which hole that shot belongs to cannot be
     * worked out by putting it before the putts, so it never is. It is the next hole's, and this one stays open without a
     * score. Only a shot of just the length that is missing, and no tee shot, is asked about, and then nothing is written first.
     */
    async function movedOn(frame, text, card, c) {
      if (!cfg.autoScore || card.complete || !card.cursor || leftOut === card.cursor || c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return null;
      if (!frame.shots.length || frame.holes.length || frame.leadingAffirm || frame.leadingDeny || frame.question || frame.undo || frame.correction.length || frame.replaceTarget || /^(?:make|change|it was|that was)\b/i.test(text)) return null;
      const hole = card.cursor, h = card.holeData[hole], acts = H.actsOf(h), last = lastHit(h); if (R.isClosed(h) || H.waiting(acts) || H.unresolved(acts).length) return null;
      const asked = pending && pending.question.reason === 'auto_score' && pending.version === card.version; if (!inHole(last) && !(asked && last && last.type === 'putt')) return null;
      const to = R.nextOpen(card, hole); if (!to || to === hole) return null;
      const { cursorAtCapture, ...rest } = c, sw = H.counted(acts).filter(a => a.type === 'swing'), gap = h.yards != null && sw.every(a => a.total != null) ? h.yards - sw.reduce((t, a) => t + a.total, 0) : null;
      const y = frame.shots.length === 1 && !frame.putts.length && !frame.chips.length ? frame.shots[0].total : null, nx = card.holeData[to], tee = nx.par === 3 ? nx.yards == null || y >= 0.6 * nx.yards : y >= 140;
      // Round day 2026-12-29: "driver 180", "two putts", no answer, "pitching wedge 120" went on hole 2. A shot that could fill the gap
      // left on this hole is asked about, and kept aside on the card, counted on neither hole, until the hole is said.
      if (y != null && gap != null && (sw.length && gap > 25 && y <= gap + 25 || gap > 0 && Math.abs(gap - y) <= 25 && !tee)) {
        const ch = beforePutts(frame, card, c); if (ch) {
          pending = null; const n = H.counted(ch.acts).length, fresh = ch.acts.filter(a => !acts.some(b => b.id === a.id)), name = DL.name(fresh);
          const kept = { hole, par: h.par ?? null, current: true, acts: H.derive([...JSON.parse(JSON.stringify(acts)), ...JSON.parse(JSON.stringify(fresh)).map(a => ({ ...a, status: 'unresolved', why: 'which' }))]) };
          const q = await act({ kind: 'confirm', reason: 'which_hole', save: [kept], changes: [{ ...ch, strokes: n }], ask: `Was ${name} on hole ${hole}? Yes makes hole ${hole} a ${n}. No puts it on hole ${to}.`, question: { holes: [hole] } }, card, c, {});
          return { ...q, card: q.card || card };
        }
      }
      pending = null;
      const go = await turn({ ...rest, id: c.id + '>', text: `go to hole ${to}`, promptId: null }); if (go.kind !== 'commit' || !go.card || go.card.cursor !== to) return null;
      unanswered = null; const next = await turn({ ...rest, id: c.id + '~', promptId: null });
      return { ...next, card: next.card || go.card, say: [`Hole ${hole} has no score yet. I count ${H.counted(acts).length} and a shot may be missing.`, next.say].filter(Boolean).join(' ') };
    }

    // ---------------------------------------------------------------- a shot kept aside (round day 2026-12-29)
    /**
     * A shot that may belong to the hole just finished or the next one is kept on the card, counted on neither, until the golfer says
     * which. It is read off the card, so a reload or a missed question does not lose it. With the question open, yes and no are its
     * answer (toQuestion). Otherwise "hole 1", "hole 2", or yes or no after a reload, place it; anything else is play going on: the
     * next hole is opened, the shot stays aside on this one, and the memo is heard there.
     */
    async function asideFirst(frame, text, c, card) {
      if (!cfg.autoScore || c.moving || card.complete || !card.cursor || c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return null;
      const cur = card.cursor, aside = (n) => H.unresolved(H.actsOf(card.holeData[n]), 'which').length > 0;
      const hole = aside(cur) ? cur : Object.keys(card.holeData).map(Number).filter(n => n !== cur && aside(n)).sort((x, y) => y - x)[0] ?? null;
      if (hole == null || frame.undo) return null;
      const kept = H.unresolved(H.actsOf(card.holeData[hole]), 'which'), to = R.nextOpen(card, hole), asked = pending && pending.question.reason === 'which_hole' && pending.version === card.version;
      const plain = !EV.hasFacts(frame) && !frame.results.length && !frame.question, said = /^\s*(?:(?:it was|that was|that's|on)\s+)?(?:hole\s+|number\s+)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)[\s.!]*$/i.exec(text);
      const named = said ? (Number(said[1]) || WORD_N.indexOf(said[1].toLowerCase()) + 1) : frame.holes.length === 1 && plain ? frame.holes[0].hole : null;
      const yes = plain && frame.leadingAffirm && !frame.holes.length, no = plain && frame.leadingDeny && !frame.holes.length;
      if (hole !== cur) { // asked about at the bag, once play has gone on
        if (named === hole) return keptOn(card, c, hole, hole);
        if (named === cur && to === cur) return keptOn(card, c, hole, cur);
        return null;
      }
      if (asked && (yes || no)) return null; // the open question takes it
      if (asked) pending = null;
      if (named === hole || yes) return keptOn(card, c, hole, hole);
      if (named != null && named === to || no) return keptOn(card, c, hole, to);
      if (to == null) return null;
      const { cursorAtCapture, ...rest } = c;
      const go = await turn({ ...rest, id: c.id + '>', text: `go to hole ${to}`, promptId: null, moving: true }); if (go.kind !== 'commit' || !go.card || go.card.cursor !== to) return null;
      const next = await turn({ ...rest, id: c.id + '~', promptId: null });
      return { ...next, card: next.card || go.card, say: [`Hole ${hole} has no score yet, and I kept ${DL.name(kept)} aside. Say "hole ${hole}" or "hole ${to}" for it when you're at the bag.`, next.say].filter(Boolean).join(' ') };
    }
    const WORD_N = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen'];
    /** The shot kept aside on `from` goes on `to`, before the putts there. A finished hole that was waiting only for it is scored. */
    async function keptOn(card, c, from, to) {
      const cur = card.cursor, h = card.holeData[from], acts = H.actsOf(h), kept = H.unresolved(acts, 'which'), rest = acts.filter(a => !kept.includes(a));
      if (to == null) return out('read', 'which_hole', `${DL.name(kept)} is still aside on hole ${from}.`);
      const settled = kept.map(a => { const { why, ...x } = JSON.parse(JSON.stringify(a)); return { ...x, status: 'counted' }; }), cc = { ...c, id: c.id + '=' }; delete cc.cursorAtCapture;
      const auth = (n) => n === cur ? { current: true } : { auth: { kind: 'spoken_hole', quote: `hole ${n}` } };
      const before = (list) => { const at = list.findIndex(a => a.type === 'putt'); return H.derive(JSON.parse(JSON.stringify(at < 0 ? [...list, ...settled] : [...list.slice(0, at), ...settled, ...list.slice(at)]))); };
      if (to === from) {
        // Once play has gone on, the hole is scored from its strokes only when nothing else looks left out: par or worse, and the yards
        // told within 50 of the hole. Otherwise the shot is placed and the score waits for "hole 1 was a 4".
        const acts2 = before(rest), hit = H.counted(acts2), last = hit.slice(-1)[0], sw = hit.filter(a => a.type === 'swing'), yd = sw.every(a => a.total != null) ? sw.reduce((t, a) => t + a.total, 0) : null;
        const sure = h.par != null && hit.length >= h.par && h.yards != null && yd != null && Math.abs(h.yards - yd) <= 50;
        const score = from !== cur && h.score == null && inHole(last) && sure ? { strokes: hit.length } : {};
        const r = await act({ kind: 'commit', reason: 'left_out', changes: [{ hole: from, par: h.par ?? null, ...auth(from), acts: acts2, ...score }] }, card, cc, {});
        return from === cur || !r.card ? r : { ...r, say: score.strokes ? `${SP.result(score.strokes, h.par ?? null, from)}: ${DL.name(hit)}. Saved.` : `${DL.name(settled)} on hole ${from}. Saved. I count ${hit.length} there. Say "hole ${from} was" and the score to save it.` };
      }
      const there = card.holeData[to];
      if (R.isClosed(there)) return out('read', 'which_hole', `Hole ${to} already has a score, so ${DL.name(kept)} is still aside on hole ${from}. Say "hole ${to} was" and the score to change it.`);
      const changes = [{ hole: from, par: h.par ?? null, ...auth(from), acts: H.derive(JSON.parse(JSON.stringify(rest))) }, { hole: to, par: there.par ?? null, ...(to === cur ? { current: true } : { playFrom: true, auth: { kind: 'spoken_hole', quote: `hole ${to}` } }), acts: before(H.actsOf(there)) }];
      return act({ kind: 'commit', reason: to === cur ? 'left_out' : 'kept_aside', changes, say: `${DL.name(settled)} on hole ${to}. Saved. Hole ${from} has no score yet.` }, card, cc, {});
    }

    /** "Chipped on, then two putts, first from 10 feet then made a 2 footer": the strokes up to the green, and then the putts. */
    async function wholeEnd(text, card, c) {
      if (pending || card.complete || !card.cursor) return null;
      const at = /[\s,.]+(?:and\s+|then\s+|and then\s+)?(?:i\s+)?(?:had\s+|took\s+)?(?=(?:one|two|three|four|[1-4])[\s-]*(?:putts?|putted)\b|(?:the\s+|my\s+)?first\s+(?:putt|one)\b|(?:missed|made)\s+(?:a|the|my|it from|from)\s+(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty)|missed from\b)/i.exec(text);
      if (!at || at.index === 0) return null;
      const head = text.slice(0, at.index).trim(), tail = text.slice(at.index + at[0].length), told = PU.read(tail, { last: 'green' });
      if (!told || !told.putts.length || !told.putts.some(p => p.from != null || p.leave != null)) return null;
      const f = EV.check(A.analyze(head)); if (!f.shots.length && !f.chips.length && !f.chipMentions.length || f.results.length || f.putts.length || f.holes.length || f.moods.length || f.question) return null;
      const d = D.decide(f, card, options(c)); if (d.kind !== 'commit' || d.save) return null;
      const first = await act(d, card, c, {}); if (first.kind !== 'commit' || !first.card || H.waiting(H.actsOf(first.card.holeData[card.cursor]))) return first;
      const { cursorAtCapture, ...rest } = c, then = await green(tail, first.card, { ...rest, id: c.id + '+' }, true);
      if (!then) return { ...first, say: `${first.say} I didn't get the putts. Please say them again.` };
      return { ...then, say: [first.say, then.say].filter(Boolean).join(' '), card: then.card || first.card };
    }

    /** Putt talk and nothing else: distance, made or missed, and what was left. Null leaves the words to the ordinary rules. */
    async function green(text, card, c, measured) {
      if (card.complete || !card.cursor || c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return null;
      const h = card.holeData[card.cursor], acts = H.actsOf(h), hit = H.counted(acts), last = hit[hit.length - 1]; if (H.waiting(acts)) return null;
      const lie = !last ? null : last.type === 'putt' ? 'putt' : last.lie === 'green' || last.pinFt != null ? 'green' : 'other';
      let told = PU.read(text, { last: lie });
      // Round day 2026-12-29: "20 footer then 6 feet then tapped in from 2 feet" after driver 240 and gap wedge 60 on a 300-yard
      // hole. The yards told reach the hole, so the ball is on the green and those are putts, not where the wedge stopped.
      // The 4-hole replay showed the same when a shot was left out and the yards fall short: "20 feet then made it from 3" cannot be an
      // approach to 20 feet and a putt from 3, so it is two putts either way, and the count is then asked about as short of the hole.
      if (!told && lie === 'other') { const g = PU.read(text, { last: 'green' }); if (g && g.putts.length >= 2 && g.putts[0].from != null && !g.putts[0].onto) told = g; }
      if (!told) return null;
      if (told.unclear) return out('read', 'putts_unclear', `You said ${told.count} putt${told.count > 1 ? 's' : ''}, but the last one missed. Nothing saved. How many putts was it?`);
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
          if (P.every((y, i) => told.putts[i].from == null || told.putts[i].from === y.from) && P.every((y, i) => told.putts[i].made == null || told.putts[i].made === y.made)) return out('read', 'already_have', 'Already have that.');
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
      if (r && r.reason === 'cancelled' && p.question.reason === 'left_out') r.say = 'Okay, not saved. Tell me the shot again with its hole, like "gap wedge 60 on hole 2".';
      if (r && r.reason === 'cancelled' && p.savedFirst && p.question.reason.includes('unlikely_yardage')) r.say = 'Okay. The shot counts, with no distance. Say "it went" and the yards to fill it in.';
      if (r && r.reason === 'cancelled' && p.question.reason === 'which_hole') { pending = null; return keptOn(card, c, card.cursor, R.nextOpen(card, card.cursor)); }
      if (r && r.reason === 'cancelled' && p.question.reason === 'auto_score') leftOut = card.cursor;
      if (r && r.reason === 'cancelled' && p.question.reason === 'auto_score') r.say = "Okay, no score yet. Tell me the shot I missed, or say undo.";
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
      if (d.kind === 'undo') return await undoRecap(c, card) || undoTurn(c, card);
      d = unlikely(d, card);
      // A distance said and not on the card means the putts were read wrong ("first from 20, made the next one from 3" was one putt
      // made from 20). Nothing is saved rather than that.
      // What is saved before a question is checked too (round day 2026-12-29: "7 iron 165 two putts from 20 and 3" lost the 3 that way).
      let doubted = null;
      if (cfg.autoScore && c.text && ['commit', 'confirm'].includes(d.kind) && d.changes.length) for (const ch of [...(d.save || []), ...d.changes]) {
        const then = R.preview(card, R.toEvents([...(d.save || []), ...d.changes]), now()); if (!then) break;
        const had = new Set(H.actsOf(card.holeData[ch.hole]).map(a => a.id)), all = H.actsOf(then.holeData[ch.hole]); if (!all.some(a => a.type === 'putt' && !had.has(a.id))) continue;
        const on = new Set(all.flatMap(a => [a.from, a.made === true ? null : a.leave, a.pinFt, a.total])), lost = PU.feet(HE.repair(String(c.text), card)).filter(n => !on.has(n));
        if (lost.length) return { ...out('read', 'distance_unplaced', `I couldn't place ${lost.join(' and ')} feet, so I didn't save the putts. Say it like this: first from 20 feet, then made a 3 footer.`) };
        // Round day 2026-12-29: one putt left 6 feet and the next was from 2, or the approach stopped 20 feet away and the first putt
        // was from 3. They cannot both be right, and a putt may be missing between them. The putts are kept, so the hole is known to be
        // over, but neither distance is saved, the putt is marked, and the hole is not scored by itself.
        const clash = PU.clash(H.counted(all));
        if (clash) {
          const fix = (x) => !x.acts ? x : { ...x, acts: H.derive(JSON.parse(JSON.stringify(x.acts)).map(a => { if (a.id === clash.b) { delete a.from; delete a.fromGuess; a.doubt = true; } if (a.id === clash.a && !had.has(a.id)) delete a.leave; return a; })) };
          d = { ...d, changes: d.changes.map(fix), ...(d.save ? { save: d.save.map(fix) } : {}) }; delete d.soFar; doubted = clash; break; // no "That's 4." for a yes to save
        }
      }
      if (doubted) { const r = await act(d, card, { ...c, text: '' }, grants); return r.kind === 'commit' || r.promptId ? { ...r, say: `${r.say ? r.say + ' ' : ''}You said ${doubted.left} feet and then a putt from ${doubted.from} feet, so I left both out, and hole ${card.cursor} has no score yet.` } : r; }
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
      return { kind: d.kind, reason: d.reason, say: saved && saved.say && !((saved.waiting || d.reason === 'which_hole') && NAMED_IN_QUESTION.includes(d.reason)) ? `${saved.say} ${words}` : words, promptId: id, decision: d, ...(saved ? { receipt: saved.receipt, saved } : {}) };
    }

    /**
     * Overnight 2026-12-28: "driver 25" and "7 iron 15" were saved as heard. A phone that drops a digit writes a number
     * no golfer hits with that club, so a yardage outside the club's range is read back before it is saved, never fixed.
     */
    const RANGE = [[/^(?:mini )?driver$/i, 100, 400], [/wood$/i, 100, 330], [/hybrid$/i, 90, 300], [/^[1-6] iron$/i, 90, 280], [/^7 iron$/i, 75, 250], [/^8 iron$/i, 65, 230], [/^9 iron$/i, 55, 210], [/wedge$/i, 5, 180]];
    function unlikely(d, card) {
      if (d.kind !== 'commit' || !d.changes || d.changes.some(ch => ch.auth || ch.clear || ch.hole == null)) return d;
      const old = new Set(Object.values(card.holeData).flatMap(h => H.actsOf(h)).map(a => a.id));
      // From trouble, or said to be a punch, or in a hole told with its score: a short one is no surprise.
      const all = d.changes.flatMap(ch => ch.acts || []), easy = (a) => { const p = all[all.indexOf(a) - 1]; return a.strike || d.changes.some(ch => ch.strokes != null) || p && ['trees', 'rough', 'bunker', 'water', 'ob'].includes(p.lie) || /\b(?:punch|pitch(?!ing)|bump|chip|knock|half|lay|laid)/i.test(a.src && a.src.q || ''); };
      const isOdd = (a) => {
        if (old.has(a.id) || a.type !== 'swing' || a.status !== 'counted' || a.total == null) return false;
        const yd = a.unit === 'm' ? a.total * 1.094 : a.total, r = RANGE.find(([re]) => re.test(a.club || ''));
        return yd < 10 || yd > 400 || (r && (yd < r[1] && !easy(a) || yd > r[2]));
      };
      const odd = all.some(isOdd);
      // A putt from more than 100 feet, or the same missed putt told twice ("30 foot putt missed", and again): read back,
      // because one more putt is one more stroke.
      const twice = d.changes.some(ch => { const was = H.counted(H.actsOf(card.holeData[ch.hole] || {})), now = H.counted(ch.acts || []), add = now.filter(a => !old.has(a.id));
        const prev = was[was.length - 1];
        return add.length === 1 && add[0].type === 'putt' && now.length === was.length + 1 && prev && prev.type === 'putt' && prev.made === false && !prev.madeGuess && prev.leave == null && add[0].made === false && (add[0].from ?? null) === (prev.from ?? null) && add[0].leave == null; });
      const far = d.changes.flatMap(ch => ch.acts || []).some(a => !old.has(a.id) && a.type === 'putt' && (a.from > 100 || a.leave > 100));
      // "Hit two shots with my wedge" closed the hole as an eagle. "N shots" may count only some of the strokes, so it is asked.
      const low = countWords && d.reason !== 'auto_score' && d.changes.some(ch => ch.strokes != null);
      const why = doubt ? 'big_correction' : low ? 'part_of_hole' : odd ? 'unlikely_yardage' : far ? 'unlikely_putt' : twice ? 'same_putt_twice' : null;
      // The stroke was hit, whatever the phone wrote for the yardage. It counts now and only the yardage waits, so a question
      // nobody hears (the phone is back in the bag) never costs a stroke.
      if (cfg.autoScore && why === 'unlikely_yardage' && !d.save) {
        const odds = all.filter(isOdd), bare = JSON.parse(JSON.stringify(d.changes)); for (const ch of bare) for (const a of ch.acts || []) if (odds.some(o => o.id === a.id)) { delete a.total; delete a.unit; }
        return { ...d, kind: 'confirm', reason: [d.reason, why].filter(Boolean).join(','), save: bare, ask: `Did you say ${odds.map(o => `${o.club} ${o.total}`).join(' and ')}?`, question: { ...(d.question || {}), holes: d.changes.map(ch => ch.hole) } };
      }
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
