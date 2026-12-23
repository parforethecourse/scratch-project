/* Voice engine: the single entry point. Every input (speech, typed, Live transcript, manual form, Undo, a spoken
 * yes or no) goes through handle(), one turn at a time per owner and round:
 *
 *   capture -> analyze -> decide (or answer) -> reducer -> store -> receipt -> speech
 *
 * This file does the plumbing: loading, duplicate captures, whether words may answer the open question, permissions
 * for that question, saving, and what is said back. It never looks inside golf facts; decide.js makes every decision.
 * The golfer only hears "Saved" after the store has written the new card. Not wired into the app yet.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const dep = (n, p) => node ? require(p) : root.ScratchVoice[n];
  const api = factory(dep('analyze', './analyze.js'), dep('evidence', './evidence.js'), dep('decide', './decide.js'), dep('reducer', './reducer.js'), dep('proposal', './proposal.js'), dep('speech', './speech.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.engine = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A, EV, D, R, PR, SP) {
  'use strict';
  const PROMPT_MS = 90000;
  const QUESTIONS = ['confirm', 'ask_target', 'ask_result', 'ask_sequence'];

  /**
   * @typedef {{id:string, owner:string, roundId:string, channel:'speech'|'typed'|'live'|'manual'|'undo',
   *   text?:string, promptId?:string|null, startedAt:number, cursorAtCapture?:number,
   *   hole?:number, fields?:{score?:number,putts?:number,chips?:number,penalties?:number}, before?:any, batchId?:string}} Capture
   * @typedef {{kind:string, reason?:string, say:string|null, receipt?:any, promptId?:string, decision?:any, card?:any}} Outcome
   */

  /**
   * @param {{store:any, owner:string, roundId:string, now?:()=>number, newId?:()=>string,
   *   proposer?:(input:{prompt:string, transcript:string, par:number|null})=>Promise<unknown>, aiEnabled?:boolean}} cfg
   */
  function createEngine(cfg) {
    const now = cfg.now || (() => Date.now());
    let counter = 0;
    const newId = cfg.newId || (() => `v${now().toString(36)}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    /** The open question: { id, issuedAt, armedAt, version, cursor, question, grant, savedFirst }. */
    let pending = null, context = null;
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
        return reduce(cur);
      });
    }

    /** Serialise turns. */
    function handle(capture) {
      const run = queue.then(() => turn(capture)).then(result =>
        current() ? result : out('reject', 'session_changed', null));
      queue = run.catch(() => {});
      return run;
    }

    async function turn(c) {
      if (!c || c.owner !== cfg.owner || c.roundId !== cfg.roundId) return out('reject', 'stale_owner_or_round', null);
      let card = await cfg.store.load(cfg.owner, cfg.roundId);
      if (!card) return out('reject', 'no_round', null);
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

      const bareYes = answerShaped(frame) && frame.leadingAffirm && !EV.hasFacts(frame) && !(frame.remarkWords || []).length;
      if (pending) {
        const p = pending, late = now() - p.issuedAt > PROMPT_MS, r = late ? null : await toQuestion(p, frame, c, card);
        if (r && !r.fresh) return r;
        if (r) frame = r.fresh;
        pending = null;
        // The golfer played on. Strokes that were waiting only for the score to be settled are kept.
        if (!r && p.question.hold && card.version === p.version && !frame.leadingDeny) {
          const kept = await commit({ kind: 'commit', reason: 'recognised', changes: p.question.hold }, card, { ...c, batchId: `h:${p.id}` }, {});
          if (kept.card) card = kept.card;
        }
        if (late && bareYes) return out('reject', 'nothing_to_confirm', null);
      } else if (bareYes) return out('reject', 'nothing_to_confirm', null);
      return fresh(frame, text, c, card);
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
      // "Taking a mulligan" before the ball is hit is remembered for the next shot on that hole.
      if (announced && (announced.hole !== card.cursor || now() - announced.at > 10 * 60000)) announced = null;
      if (announced) o.announced = announced.hole;
      let d = D.decide(frame, card, o);
      if (D.announcesMulligan(frame, card)) { announced = { hole: card.cursor, at: now() }; return out('read', 'mulligan_next', 'Okay, mulligan.'); }
      if (frame.shots.length) announced = null;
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

    let announced = null;
    const options = (c) => ({ now: now(), id: c.id, keep: keepTracking });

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
        saved = await commit({ kind: 'commit', reason: 'recognised', changes: d.save }, card, c, grants);
        if (saved.kind !== 'commit' || !saved.card) return saved;
        card = saved.card;
      }
      const id = newId(), confirm = d.kind === 'confirm';
      const question = { ...d.question, kind: d.kind, reason: d.reason, say: d.say, changes: d.changes, requireNumber: !!d.requireNumber };
      pending = { id, question, issuedAt: now(), version: card.version, cursor: card.cursor, savedFirst: !!saved,
        grant: { type: confirm ? 'readback' : 'answer', holes: question.holes || [], expiresAt: now() + PROMPT_MS, version: card.version,
          ...(confirm ? { batch: R.toEvents(d.changes).map(({ auth, ...e }) => R.digest(e)) } : {}) } };
      return { kind: d.kind, reason: d.reason, say: saved && !d.quietSave && saved.say ? `${saved.say} ${d.say}` : d.say, promptId: id, decision: d, ...(saved ? { receipt: saved.receipt, saved } : {}) };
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
      let said = own ? d.say + (movedTo ? ` Now on hole ${movedTo}.` : '') : SP.say.saved(d.changes, movedTo);
      if (res.card.complete && !card.complete) said += ' That was the last hole.';
      if (d.reason === 'remark') said = null; // a remark filed on the open hole is silent (design brief)
      return { kind: d.kind, reason: d.reason, say: said, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, decision: d, card: res.card };
    }

    async function manual(c, card) {
      if (!Number.isInteger(c.hole) || c.hole < 1 || c.hole > card.holes) return out('reject', 'hole_range', null);
      // The before-image is what the form showed when the golfer opened it, not what is stored now.
      return commit(D.manual(card, c.hole, c.fields || {}, options(c)), card, c, {}, c.before !== undefined ? { [c.hole]: c.before } : undefined);
    }

    async function undoTurn(c, card) {
      const target = c.batchId || [...card.log].reverse().find(id => card.applied[id] && !card.applied[id].undone && !card.applied[id].undoOf);
      if (!target) return out('read', 'nothing_to_undo', 'Nothing to undo.');
      let res;
      try { res = await transact(cur => R.undo(cur, { batchId: target, undoId: `u:${c.id}`, owner: cfg.owner, now: now() })); }
      catch (e) { return out('local_failed', 'write_failed', SP.say.localFailed()); }
      if (res.status === 'conflict') return out('conflict', 'changed_since', SP.say.conflict(res.hole));
      if (res.status === 'replay') return out('replay', 'duplicate', null);
      if (res.status !== 'applied') return out('reject', res.reason, null);
      pending = null;
      return { kind: 'commit', reason: 'undo', say: 'Undone.', receipt: { ...res.receipt, local: 'saved', account: 'pending' }, card: res.card };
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
