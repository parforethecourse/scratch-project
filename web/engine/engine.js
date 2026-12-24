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
  const api = factory(dep('analyze', './analyze.js'), dep('evidence', './evidence.js'), dep('decide', './decide.js'), dep('reducer', './reducer.js'), dep('proposal', './proposal.js'), dep('speech', './speech.js'), dep('history', './history.js'), dep('delta', './delta.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.engine = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A, EV, D, R, PR, SP, H, DL) {
  'use strict';
  const PROMPT_MS = 90000;
  // These questions say which strokes they are about, so a receipt that they are being held would only repeat it.
  const NAMED_IN_QUESTION = ['same_club', 'shots_exceed_total', 'close_previous'];
  const QUESTIONS = ['confirm', 'ask_target', 'ask_result', 'ask_sequence'];

  /**
   * @typedef {{id:string, owner:string, roundId:string, channel:'speech'|'typed'|'live'|'manual'|'undo',
   *   text?:string, promptId?:string|null, startedAt:number, cursorAtCapture?:number,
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
    /** Where the ball lay, as the golfer said it: { hole, yards, after } with the strokes told on the hole by then. */
    let spot = null;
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
        current() ? answered(result, capture) : out('reject', 'session_changed', null));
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
      const text = String(c.text || '').trim();
      if (!text) return out('read', 'empty', null);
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
      if (frame.spots && !frame.question && card.cursor && !card.complete) {
        const r = stood(frame, card); if (r.d) return act(r.d, card, c, {});
        frame = r.frame;
      }
      // Right after "That's 4.", a number on its own is the golfer's score, also when it differs.
      const n = frame.unexplained[0], alone = n && frame.unexplained.length === 1 && !EV.hasFacts(frame) && frame.tokens.every(t => t.p || t.num != null || t.used);
      if (soFar && soFar.version === card.version && alone && !frame.leadingDeny) frame = { ...frame, unexplained: [], results: [{ ...n, kind: 'strokes', via: 'whole', at: frame.tokens.findIndex(t => t.s >= n.quote.s) }] };
      const r = owned(moved(await fresh(frame, text, c, card), frame, card), frame, card);
      return r.say ? r : { ...r, heard: { question: frame.question, golf: frame.strokesSeen || frame.shots.length > 0 || EV.hasFacts(frame) || (frame.remarkWords || []).length > 0 } };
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
        : r.reason === 'intent' ? "Nothing saved. Tell me once you've hit it."
        : f.golf ? "I didn't get a shot or a score from that. Nothing saved, say it again."
        : 'No shot or score in that, so nothing saved.';
      return { ...r, say };
    }

    /** "I was at 200, now I'm at 50": 150 for the stroke between. Only from numbers the golfer said; one missing leaves it blank. */
    function stood(frame, card) {
      const hole = card.cursor, told = H.actsOf(card.holeData[hole]).filter(a => a.type !== 'mulligan'), n = told.length, last = told[n - 1], shot = frame.shots[0], { now: at } = frame.spots;
      const ahead = !!frame.announced, strokes = n + (shot && !ahead ? 1 : 0); // "I'm at 200 hitting 7 iron": the spot comes before the stroke
      const from = frame.spots.before ?? (at != null && !ahead && spot && spot.hole === hole && spot.after === strokes - 1 ? spot.yards : null)
        ?? (at != null && !ahead ? (told[strokes - 2] || {}).pinYd ?? null : null); // "150 left" after the stroke before
     
      const here = at ?? frame.spots.before; spot = { hole, yards: here, after: at == null || ahead ? (at == null && last && last.total == null && last.type === 'swing' ? n - 1 : n) : strokes };
      const total = from != null && at != null ? from - at : null;
      const say = (reason, words) => ({ d: { kind: 'read', reason, say: words, changes: [] } });
      if (shot) return { frame: { ...frame, shots: shot.total == null && total > 0 ? [{ ...shot, total, unit: 'yd' }] : frame.shots } };
      if (total != null) return total > 0 ? { d: D.measured(card, total, frame.endOnly) } : say('no_yardage', `You said ${from} and then ${at}, so I can't work out a yardage. Nothing changed.`);
      if (frame.endOnly && last && last.type === 'swing' && last.total == null && last.lie == null) return { d: D.measured(card, null, frame.endOnly) };
      const open = last && last.type === 'swing' && last.club && last.total == null;
      return say('spot', !open ? `Okay, ${here} yards out.` : at != null ? `Okay, ${here} out now. Where did you hit the ${last.club} from?` : `Okay, ${last.club} from ${here}. How far out are you now?`);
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
      const r = D.answer(p.question, frame, card, options(c));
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
      const own = d.kind === 'pending_par' || d.reason === 'skip' || d.reason === 'play_from';
      const diff = DL.between(card, res.card), changed = DL.speak(diff);
      let said = [own && d.kind !== 'pending_par' ? d.say : null, changed ? `${changed}. ${DL.onlyWaiting(diff) ? '' : 'Saved.'}`.trim() : own || d.kind === 'pending_par' ? null : 'Already have that.', movedTo ? `Now on hole ${movedTo}.` : null].filter(Boolean).join(' ');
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
      if (d.reason === 'kept_note' || d.reason === 'announced') said = d.say;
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
