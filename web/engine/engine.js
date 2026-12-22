/* Voice engine: the single entry point. Every input (speech, typed, Live transcript, manual form, Undo,
 * a spoken yes/no) goes through handle(). One turn at a time per owner and round.
 *
 *   capture -> analyze -> policy -> (optional AI proposal -> confirmation) -> reducer -> store -> receipt -> speech
 *
 * The golfer only hears "Saved" after the store has written the new card. Not wired into the app yet.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const dep = (n, p) => node ? require(p) : root.ScratchVoice[n];
  const api = factory(dep('analyze', './analyze.js'), dep('policy', './policy.js'), dep('reducer', './reducer.js'), dep('proposal', './proposal.js'), dep('speech', './speech.js'), dep('sequence', './sequence.js'), dep('validate', './validate.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.engine = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A, P, R, PR, SP, SEQ, V) {
  'use strict';
  const PROMPT_MS = 90000;

  /**
   * @typedef {{id:string, owner:string, roundId:string, channel:'speech'|'typed'|'live'|'manual'|'undo',
   *   text?:string, promptId?:string|null, startedAt:number,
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
    /** @type {null|{id:string, kind:string, issuedAt:number, version:number, decision:any, frame:any, before:any, cursor:number, hole?:number}} */
    let pending = null, context = null;
    // Layer 3 grants (QA-008): issued with each question that can lead to a write, for its holes (and, for a
    // read-back, its exact events); usable only while this turn answers that question; used once; revoked on "no".
    const grants = new Map();
    let answering = null;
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
      answering = null;
      for (const [id, g] of grants) if (!(now() <= g.expiresAt) || g.used) grants.delete(id);
      if (!c || c.owner !== cfg.owner || c.roundId !== cfg.roundId) return out('reject', 'stale_owner_or_round', null);
      const card = await cfg.store.load(cfg.owner, cfg.roundId);
      if (!card) return out('reject', 'no_round', null);
      if (card.status !== 'active' || (card.expiresAt != null && now() > card.expiresAt)) { pending = null; return out('reject', 'round_closed', 'This round is closed. Nothing saved.'); }

      // H003-19: the same capture delivered twice is answered once, before any parsing or provider call.
      if (seen.has(c.id) || card.applied['b:' + c.id] || card.applied['u:' + c.id]) return out('replay', 'duplicate_capture', null);
      seen.add(c.id); if (seen.size > 500) seen.delete(seen.values().next().value);
      if (!current()) return out('reject', 'session_changed', null);

      if (c.channel === 'manual') return manual(c, card);
      if (c.channel === 'undo') return undoTurn(c, card);

      const text = String(c.text || '').trim();
      if (!text) return out('read', 'empty', null);
      // Layer 1 reads the words; layer 2 keeps only facts that report this golfer's shot in this round.
      let frame = V.validate(A.analyze(text));
      // Hands-free undo: only these whole utterances, and only when no question is open.
      if (!pending && /^\W*(?:no\W+)?(?:undo(?: (?:that|it|the last one))?|(?:scratch|delete|erase|remove|cancel) (?:that|it|the last one)|take (?:that|it) (?:off|back))\W*$/i.test(text)) return undoTurn(c, card);

      if (pending && now() - pending.issuedAt > PROMPT_MS) pending = null;
      // QA-008 B4/B5: capture metadata is checked before any question handler sees the words. Speech captured on
      // another hole than the open one cannot answer the open question: dropped, question kept.
      if (pending && c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor) return out('read', 'capture_mismatch', null);
      const qualified = pending?.kind === 'confirm' && pending.decision.reason.split(',').includes('qualifying_remark');
      // Only words that could answer the question are held to its timing rules; anything else is heard fresh.
      const answerShaped = isAnswer(frame) || (qualified && (!!frame.leadingAffirm || !!frame.leadingDeny || (frame.results.length > 0 && !frame.holes.length)));
      if (pending && (c.promptId !== pending.id || !Number.isFinite(c.startedAt) || (pending.armedAt != null ? c.startedAt < pending.armedAt : c.startedAt <= pending.issuedAt) || c.startedAt > now() || ((cfg.requireArmedPrompt || qualified) && pending.armedAt == null))) {
        // Speech captured before the question was asked cannot answer it.
        if (answerShaped) return out('reject', 'early_answer', null);
        pending = null;
      } else if (!pending && answerShaped && frame.leadingAffirm && !hasFacts(frame) && !(frame.remarkWords || []).length) {
        return out('reject', 'nothing_to_confirm', null);
      }
      if (pending) {
        const p = pending;
        if (card.version !== p.version || card.cursor !== p.cursor) {
          pending = null;
          return out('conflict', 'stale_prompt', 'The card changed. Please repeat the hole and result.');
        }
        if (p.kind === 'ask_sequence') {
          const r = await sequenceAnswer(p, frame, text, card, c);
          if (r) return r;
          pending = null; // not an answer: heard fresh below
        } else if (qualified) {
          // Never reinterpret a denial or echoed result as an independent scoring turn.
          if (frame.leadingDeny) {
            pending = null;
            return out('read', 'cancelled', 'Okay, not saved.');
          }
          const expected = p.decision.changes[0].strokes;
          const explicit = /^yes[.!]?$/i.test(text) ||
            (A.replyRole(frame, p.kind) === 'affirm' && /^yes[, ]/i.test(text) &&
             frame.tokens.some(t => t.num === expected));
          if (!explicit || (p.decision.requireNumber && !frame.tokens.some(t => t.num === expected))) {
            // A casual yes ("yeah", "sure") gets the question once more, saying which words count. Anything
            // else is not an answer: the question is dropped (nothing saved) and the words are heard fresh,
            // so a question can never trap the conversation.
            // A bare result with no hole ("bogey") echoes the question, so it is an answer attempt too.
            const casual = frame.leadingAffirm || A.replyRole(frame, p.kind) === 'affirm' || (frame.results.length > 0 && !frame.holes.length);
            if (casual && !p.reasked) {
              const again = await act(p.decision, p.frame, card, c);
              if (again && again.kind === 'confirm' && again.say) again.say = `Please say yes or no. ${again.say}`;
              if (pending) pending.reasked = true;
              return again;
            }
            pending = null;
            if (casual) return out('read', 'not_saved', 'Not saved.');
          }
        }
        const role = pending && p.kind !== 'ask_sequence' ? A.replyRole(frame, p.kind) : 'new';
        // A reply that opens with yes or no is an answer: an unclear one gets the question once more.
        // Anything else is not an answer: drop the question and treat the words as a fresh utterance.
        if (role === 'ambiguous' && (frame.leadingAffirm || frame.leadingDeny)) {
          if (!p.reasked) { p.reasked = true; return { kind: p.kind, reason: 'ambiguous_answer', say: `Please say yes or no. ${p.decision.say}`, promptId: p.id }; }
          pending = null; return out('read', 'not_saved', 'Not saved.');
        }
        // A result without a hole, given while the app is asking which hole, still lacks the hole: ask once more.
        if (pending && p.kind === 'ask_target' && frame.results.length && !frame.holes.length) {
          if (!p.reasked) { p.reasked = true; return { kind: p.kind, reason: 'missing_target', say: p.decision.say, promptId: p.id }; }
          pending = null; return out('read', 'not_saved', 'Not saved.');
        }
        if (role === 'ambiguous' || role === 'new') pending = null;
        if (pending) answering = p.id;
        const r = pending ? await answer(p, frame, c, card) : null;
        answering = null;
        if (r && !r.fresh) return r;
        if (r && r.fresh) frame = r.fresh;
        pending = null;
      }
      let decision = P.decide(frame, card, { now: now() });
      // A quiet hole reference from just before ("Hole seven." ... "Birdie.") owns a bare result that follows.
      const hint = context && now() - context.at <= PROMPT_MS && card.version === context.version ? context : null;
      context = null;
      if (hint && ['commit', 'confirm', 'pending_par'].includes(decision.kind) && decision.changes.length && decision.changes.every(ch => ch.current) && frame.results.length) {
        if (hint.hole != null && hint.hole >= 1 && hint.hole <= card.holes) {
          decision = P.decide(frame, card, { now: now(), forcedHole: hint.hole, answering: 'result' });
          // A hole mentioned in an earlier breath is a hint, not authority: another hole is read back first.
          if (hint.hole !== card.cursor && decision.kind === 'commit' && decision.changes.length === 1)
            decision = { ...decision, kind: 'confirm', reason: 'hinted_hole', say: SP.say.confirm(decision.changes[0], false) };
        }
        else decision = { kind: 'ask_target', reason: 'earlier_reference', changes: [], say: SP.say.askTarget(null) };
      }
      // After the last hole, unnamed input has nowhere to go.
      if (card.complete && decision.changes.some(ch => ch.current))
        return out('read', 'round_complete', 'That was the last hole. Name a hole to change a score.');
      // Layer 2 capture check, before any shot-order question (QA-007 03): words captured on a hole that has
      // closed since carry no unnamed authority. Dropped silently.
      if (V.staleCapture(c, card, decision)) return out('read', 'captured_on_closed_hole', null);
      // Putts, chips or a penalty said right after a score, before any stroke on the new hole, belong to the hole
      // just finished (Ben, 2026-12-22). A count that does not fit that score is asked about, never forced in.
      // A hole told shot by shot with no score: keep the strokes now, then read back the count. Whatever the
      // answer is ("yes", "par", or the next tee shot), the strokes already told are not lost.
      const count = decision.changes[0];
      if (decision.kind === 'confirm' && decision.reason === 'inferred_total' && decision.changes.length === 1 && count.current) {
        const { strokes, ...told } = count;
        const first = { kind: 'commit', reason: 'recognised', changes: [told], advance: null, say: null };
        const score = { hole: count.hole, par: count.par, strokes, current: true };
        return saveThenAsk(first, { ...decision, changes: [score], say: SP.say.confirm(score, true) }, frame, card, c);
      }
      const late = afterScore(decision, frame, card);
      if (late) return late.kind === 'commit' ? commit(late, card, c, null) : act(late, frame, card, c);
      // Shot order (Ben): every shot goes on the open hole unless the order of clubs says a score was skipped.
      const seq = shotOrder(decision, frame, card);
      if (seq) return seq(c);
      if (decision.reason === 'ignored' && decision.targetHint) context = { ...decision.targetHint, at: now(), version: card.version };
      // H003-14: "this hole" means the hole that was current when the golfer started speaking.
      if (c.cursorAtCapture != null && c.cursorAtCapture !== card.cursor && (decision.changes.some(ch => ch.current) || (decision.kind === 'ask_result' && decision.hole === card.cursor))) {
        const cands = [c.cursorAtCapture, card.cursor].sort((a, b) => a - b);
        decision = { kind: 'ask_target', reason: 'cursor_moved_during_capture', changes: [], candidates: cands, say: SP.say.askTarget(null, cands) };
        pending = null;
        return act(decision, frame, card, c);
      }
      if ((decision.kind === 'ask_result' || decision.reason === 'ignored') && decision.aiEligible && cfg.aiEnabled && cfg.proposer) decision = await withProposal(decision, text, card);
      if (!current()) return out('reject', 'session_changed', null); // H003-21/22: recheck after every await
      return act(decision, frame, card, c);
    }

    function afterScore(decision, frame, card) {
      const ch = decision.changes[0], adv = card.lastAdvance;
      if (decision.kind !== 'commit' || decision.changes.length !== 1 || !ch.current || ch.strokes != null || ch.relative != null || (ch.shots || []).length || ch.lastShot || ch.removeLast) return null;
      const n = ch.add || ch;
      if (!['putts', 'chips', 'penalties'].some(k => n[k] != null)) return null;
      if (!adv || adv.to !== card.cursor || !card.holeData[adv.from] || card.holeData[adv.from].score == null) return null;
      const open = card.holeData[card.cursor], done = card.holeData[adv.from];
      if ((open.shots || []).length || open.putts || open.chips || open.penalties) return null;
      const after = (k) => ch.add ? (done[k] || 0) + (ch.add[k] || 0) : ch[k] ?? done[k] ?? 0;
      const shots = (done.shots || []).filter(s => !s.mulligan).length;
      if (shots + after('putts') + after('chips') + after('penalties') > done.score)
        return { kind: 'ask_result', reason: 'late_detail_exceeds_score', changes: [], hole: adv.from, say: `That doesn't fit ${done.score} on hole ${adv.from}. What did you make there?` };
      const { current, note, ...rest } = ch;
      const change = { ...rest, hole: adv.from, par: done.par ?? null, auth: { kind: 'just_finished' } };
      return { ...decision, reason: 'just_finished', changes: [change], say: SP.say.saved([change], null) };
    }

    /**
     * Shot order for an unnamed report of shots or putts on the open hole. Each shot is checked in the order
     * spoken. Shots before a break are saved; from the break on they wait for "<club> on hole N still?".
     * Reaching par + 4 saves first, then asks once, lightly. Returns a turn runner, or null when nothing applies.
     */
    function shotOrder(decision, frame, card) {
      const ch = decision.changes[0];
      if (decision.kind !== 'commit' || frame.results.length || decision.changes.length !== 1 || !ch.current || ch.strokes != null || ch.hole !== card.cursor) return null;
      if (ch.add && !(ch.shots || []).length) { const many = !keepTracking.has(card.cursor) ? SEQ.tooMany(card.holeData[card.cursor], (ch.add.putts || 0) + (ch.add.chips || 0)) : null;
        if (!many) return null;
        const ask = { kind: 'ask_sequence', reason: 'too_many', changes: [], held: null, hole: card.cursor, say: SEQ.pickUpLine(many.total, card.cursor, card.version) };
        return (c) => saveThenAsk(decision, ask, frame, card, c); }
      const hole = card.holeData[card.cursor], shots = ch.shots || [];
      // Said as a mulligan up front ("took a mulligan with the driver"): layer 1 bound the replay to that one
      // shot, so it is recorded as one and nothing is asked.
      if (shots.some(s => s.mulligan)) return null;
      const sim = { shots: [...(hole.shots || [])], putts: hole.putts };
      let k = -1, brk = null;
      for (let i = 0; i < shots.length; i++) { brk = SEQ.breaks(sim, shots[i].club); if (brk) { k = i; break; } sim.shots.push(shots[i]); }
      if (brk) {
        const held = { kind: 'commit', reason: 'held_shot', changes: [{ hole: card.cursor, par: hole.par ?? null, current: true, shots: shots.slice(k) }] };
        const nxt = R.nextOpen(card, card.cursor);
        // Brief wording: "Are you on the next hole? What did you finish with on this one?"
        const say = brk.reason === 'same_club' ? SEQ.mulliganLine(shots[k].club, card.cursor, card.version)
          : nxt != null ? `Are you on hole ${nxt}? What did you finish with on hole ${card.cursor}?` : `${shots[k].club} on hole ${card.cursor} still?`;
        const ask = { kind: 'ask_sequence', reason: brk.reason, changes: [], held, hole: card.cursor, say };
        if (k === 0 && !['putts', 'chips', 'penalties'].some(f => ch[f] != null)) return (c) => act(ask, frame, card, c);
        const first = { ...decision, changes: [{ ...ch, shots: shots.slice(0, k) }] };
        return (c) => saveThenAsk(first, ask, frame, card, c);
      }
      const added = shots.length + Math.max(0, (ch.putts ?? 0) - (hole.putts ?? 0)) + Math.max(0, (ch.chips ?? 0) - (hole.chips ?? 0)) +
        Math.max(0, (ch.penalties ?? 0) - (hole.penalties ?? 0)) + (ch.add ? (ch.add.putts || 0) + (ch.add.chips || 0) + (ch.add.penalties || 0) : 0);
      const many = !keepTracking.has(card.cursor) ? SEQ.tooMany(hole, added) : null;
      if (many) {
        const ask = { kind: 'ask_sequence', reason: 'too_many', changes: [], held: null, hole: card.cursor, say: SEQ.pickUpLine(many.total, card.cursor, card.version) };
        return (c) => saveThenAsk(decision, ask, frame, card, c);
      }
      return null;
    }

    async function saveThenAsk(first, ask, frame, card, c) {
      const r1 = await commit(first, card, c, null);
      if (r1.kind !== 'commit' || !r1.card) return r1;
      const q = await act(ask, frame, r1.card, c);
      return { ...q, say: `${r1.say} ${q.say}`, receipt: r1.receipt, saved: r1 };
    }

    /**
     * One batch closes the open hole and puts the held or moved shots on the next open hole. The reducer moves
     * the cursor when the result closes the hole, so the shots after it land on the new open hole, and one Undo
     * reverses all of it.
     */
    function closeWithShots(d, card, cur, shots, move) {
      d.changes = d.changes.map(ch => ch.hole === cur && move ? { ...ch, removeLast: move } : ch);
      const nxt = R.nextOpen(card, cur);
      if (shots.length && nxt != null) d.changes = [...d.changes, { hole: nxt, par: card.holeData[nxt]?.par ?? null, current: true, shots }];
      return d;
    }

    async function withProposal(decision, text, card) {
      const hole = decision.hole;
      const par = card.holeData[hole]?.par ?? null;
      let raw;
      try { raw = await cfg.proposer({ prompt: PR.buildPrompt({ transcript: text, par }), transcript: text, par }); } catch { return decision; }
      const fresh = await cfg.store.load(cfg.owner, cfg.roundId);
      if (!fresh || fresh.version !== card.version || fresh.status !== 'active' || (fresh.expiresAt != null && now() > fresh.expiresAt)) return decision; // card changed or closed while waiting: drop the reply
      const d = PR.decodeProposal(raw, text, { par });
      if (!d.ok) return { ...decision, proposalRejected: d.reason };
      const change = { hole, par, ...d.change, current: hole === card.cursor };
      const h = card.holeData[hole];
      if (h && h.score != null && change.strokes != null && h.score !== change.strokes) { change.replace = true; change.before = h.score; }
      const advance = change.strokes != null && hole === card.cursor && !change.replace && hole < card.holes && card.holeData[hole + 1]?.score == null ? { from: hole, to: hole + 1 } : null;
      return { kind: 'confirm', reason: 'ai_proposal', changes: [change], advance, evidence: d.evidence, say: SP.say.confirm(change, false) };
    }

    async function act(decision, frame, card, c) {
      if (decision.kind === 'commit' || decision.kind === 'pending_par') return commit(decision, card, c, null);
      if (['confirm', 'ask_target', 'ask_result', 'ask_sequence'].includes(decision.kind)) {
        const events = decision.changes.length ? R.toEvents(decision.changes) : [];
        pending = { id: newId(), kind: decision.kind, issuedAt: now(), version: card.version, decision, frame, before: R.beforeImage(card, events), cursor: card.cursor, hole: decision.hole };
        grants.clear();
        const holes = decision.kind === 'confirm' ? [...new Set(decision.changes.map(ch => ch.hole))] : decision.kind === 'ask_target' ? [] : [decision.hole].filter(h => h != null);
        if (holes.length) grants.set(pending.id, { holes, expiresAt: now() + PROMPT_MS, events: decision.kind === 'confirm' ? events.map(e => R.digest(bareEvent(e))) : null });
        return { kind: decision.kind, reason: decision.reason, say: decision.say, promptId: pending.id, decision };
      }
      return { kind: decision.kind, reason: decision.reason, say: decision.say ?? null, decision };
    }

    async function commit(decision, card, c, before) {
      const events = R.toEvents(decision.changes);
      const batch = { batchId: c.batchId || `b:${c.id}`, owner: cfg.owner, roundId: cfg.roundId, events, before: before || R.beforeImage(card, events), cursorBefore: card.cursor, source: { captureId: c.id, channel: c.channel } };
      let res;
      if (!current()) return { kind: 'reject', reason: 'session_changed', say: null, decision };
      try {
        const live = answering && grants.has(answering) ? { [answering]: grants.get(answering) } : {};
        res = await transact(cur => R.apply(cur, batch, { now: now(), grants: live }));
      } catch (e) {
        return { kind: 'local_failed', reason: e && e.name || 'write_failed', say: SP.say.localFailed(), decision };
      }
      pending = null;
      for (const id of res.usedGrants || []) grants.delete(id);
      if (res.status === 'replay') return { kind: 'replay', reason: 'duplicate', say: null, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, decision };
      if (res.status === 'conflict') return { kind: 'conflict', reason: 'changed_since_capture', say: SP.say.conflict(res.hole), decision };
      if (res.status !== 'applied') return { kind: 'reject', reason: res.reason, say: res.reason === 'session_changed' ? null : SP.say.notSaved('Something did not match.'), decision };
      // A confirmed read-back is announced as saved only now, after the write succeeded.
      const kind = decision.kind === 'pending_par' ? 'pending_par' : 'commit';
      // What moved is read from the stored card: the reducer closes the hole and advances in the same save.
      const movedTo = res.card.cursor !== card.cursor ? res.card.cursor : null;
      let said = decision.kind === 'pending_par' ? decision.say + (movedTo ? ` Now on hole ${movedTo}.` : '') : SP.say.saved(decision.changes, movedTo);
      if (res.card.complete && !card.complete) said += ' That was the last hole.';
      // A remark filed on the open hole is silent (design brief): no receipt.
      if (decision.reason === 'remark') said = null;
      return { kind, reason: decision.kind === 'confirm' ? 'confirmed' : decision.reason, say: said, receipt: { ...res.receipt, local: 'saved', account: 'pending' }, decision, card: res.card };
    }

    /** Handle a capture made while a question was pending. Returns null to treat it as a new statement. */
    async function answer(p, frame, c, card) {
      // Layer 3: only an explicit yes from the closed set confirms. "right", "sure", "ok" are not a yes.
      const yesWord = frame.leadingAffirm && !frame.leadingAffirm.exclaim ? String(frame.leadingAffirm.quote.text).toLowerCase() : null;
      const yes = !!yesWord && R.EXPLICIT_YES.has(yesWord);
      if (p.kind === 'confirm' && yesWord && !yes) {
        if (!p.reasked) { p.reasked = true; return { kind: 'confirm', reason: 'explicit_yes_needed', say: `Please say yes or no. ${p.decision.say}`, promptId: p.id }; }
        pending = null; return out('read', 'not_saved', 'Not saved.');
      }
      const no = !!frame.leadingDeny;
      const numbers = frame.tokens.filter(t => t.num != null).map(t => t.num);
      if (p.kind === 'confirm') {
        const change = p.decision.changes[0];
        if (yes) {
          if (p.decision.changes.length === 1 && change.strokes != null) {
            if (p.decision.requireNumber && !numbers.includes(change.strokes)) return { kind: 'confirm', reason: 'number_required', say: `Say yes ${change.strokes} to save ${change.strokes} on hole ${change.hole}.`, promptId: p.id };
            if (numbers.length && !numbers.includes(change.strokes)) { pending = null; return { kind: 'reject', reason: 'number_mismatch', say: SP.say.cancelled(change.hole) }; }
          }
          return commit(confirmed(p, yesWord), card, c, p.before);
        }
        if (no) {
          // QA-008 A4/B8: "no" revokes the read-back and its grant before the rest of the words are read. A new
          // value for the same hole ("no, I made a six") is read back once more; anything else is heard fresh.
          grants.delete(p.id); answering = null; pending = null;
          const rest = stripLead(frame);
          if (hasFacts(rest)) {
            const valueOnly = !rest.holes.length && !rest.shots.length && (rest.results.length || rest.putts.length || rest.chips.length || rest.penalties.length);
            if (!valueOnly) return { fresh: rest };
            const d = P.decide(rest, card, { now: now(), forcedHole: change.hole, answering: 'confirm' });
            if (!['commit', 'confirm', 'pending_par'].includes(d.kind) || !d.changes.length) return act(d, frame, card, c);
            const again = { ...d, kind: 'confirm', reason: 'denied_new_value', changes: d.changes.map(ch => { const { auth, ...x } = ch; return { ...x, current: false }; }) };
            again.say = again.changes.length === 1 ? SP.say.confirm(again.changes[0], false) : SP.say.confirmMany(again.changes);
            return act(again, frame, card, c);
          }
          // QA-007 01: "no" ends the question and every authority it carried. Nothing is asked again, so the
          // next words are heard fresh on the open hole.
          pending = null;
          return out('read', 'cancelled', 'Okay, not saved.');
        }
        return null;
      }
      if (p.kind === 'ask_target') {
        const hole = frame.holes.length === 1 ? frame.holes[0].hole : (!hasFacts(frame) && frame.unexplained.length === 1 ? frame.unexplained[0].value : null);
        if (hole == null) return no ? (pending = null, { kind: 'read', reason: 'cancelled', say: 'Okay, not saved.' }) : null;
        if (hole < 1 || hole > card.holes) return { kind: 'ask_target', reason: 'out_of_range', say: SP.say.outOfRange(hole, card.holes), promptId: p.id };
        pending = null;
        // The golfer named the hole in this answer: that is spoken evidence for it.
        const said = frame.holes.length === 1 ? frame.holes[0].quote.text : spoken(c);
        const d = P.decide(p.frame, card, { now: now(), forcedHole: hole, answering: 'target', authority: { kind: 'spoken_hole', quote: said } });
        return act(d, p.frame, card, c);
      }
      if (p.kind === 'ask_result') {
        if (no && !hasFacts(frame)) { pending = null; return { kind: 'read', reason: 'cancelled', say: 'Okay.' }; }
        if (p.hole == null) return null;
        let f = frame;
        if (!hasFacts(frame) && frame.unexplained.length === 1 && !frame.holes.length) {
          const u = frame.unexplained[0];
          f = { ...frame, unexplained: [], results: [{ seg: u.seg, kind: 'strokes', value: u.value, quote: u.quote, via: 'answer', at: 0 }] };
        }
        if (!hasFacts(f)) return null;
        pending = null;
        const d = P.decide(f, card, { now: now(), forcedHole: p.hole, answering: 'result', authority: answerAuth(p, spoken(c)) });
        if (p.decision.reason === 'close_previous' && d.kind === 'commit')
          return commit(closeWithShots(d, card, p.hole, p.decision.carry || [], p.decision.removeLast || 0), card, c, null);
        return act(d, f, card, c);
      }
      return null;
    }

    /**
     * Answer to "Driver on hole 1 still?". Yes or the same hole logs the shot there. No, a later hole or "new"
     * closes the open hole first: a score in the answer ("no, I finished with a birdie") is saved on the open
     * hole, otherwise one question asks for it; then the held shot goes on the next hole.
     * Returns null when the words are not an answer.
     */
    async function sequenceAnswer(p, frame, text, card, c) {
      const cur = p.hole, heldShots = p.decision.held ? p.decision.held.changes[0].shots : [];
      const nxt = R.nextOpen(card, cur);
      const named = frame.holes.map(h => h.hole).concat(!hasFacts(frame) && frame.unexplained.length === 1 ? [frame.unexplained[0].value] : []);
      const result = frame.results.some(r => !r.negated);
      // QA-007 02: a score for a named hole ("I made a bogey on hole two") is saved on that hole, never moved to
      // the open hole and never read as the open hole's score. The open hole keeps no inferred score. The held
      // shot goes with the golfer: to the named hole when it is a later open hole, otherwise to the open hole.
      if (result && named.length && !named.includes(cur)) {
        pending = null;
        const d = P.decide(stripLead(frame), card, { now: now() });
        const target = named.length === 1 && named[0] > cur && !R.isClosed(card.holeData[named[0]]) ? named[0] : cur;
        if (heldShots.length && ['commit', 'confirm'].includes(d.kind)) {
          const ch = d.changes.find(x => x.hole === target);
          if (ch) ch.shots = [...(ch.shots || []), ...heldShots];
          else if (target === cur) d.changes = [{ hole: cur, par: card.holeData[cur]?.par ?? null, current: true, shots: heldShots }, ...d.changes];
        }
        return act(d, frame, card, c);
      }
      // "Are you on hole 2?": yes means a new hole, no means still this one. Other questions ask "still here?".
      const askedNext = ['longer_club', 'after_putts'].includes(p.decision.reason) && nxt != null;
      const later = named.some(h => h > cur) || SEQ.laterHole(text) || (askedNext && !!frame.leadingAffirm && !SEQ.staysOnHole(text));
      // "Was that a mulligan?": mulligan words or yes record it as a mulligan (kept, not a stroke); "it counts",
      // a re-tee, a lost ball or no record a normal stroke on this hole. Explicit words win over yes/no.
      if (p.decision.reason === 'same_club' && !later && !result) {
        // Polarity bound to the mulligan word; only an explicit yes means yes ("right" is not an answer).
        const asMulligan = V.mulliganAnswer(frame, text, SEQ);
        // "right" or "sure" sound like a yes but are not one: ask once more instead of dropping the held shot.
        if (asMulligan == null && frame.leadingAffirm && !p.reasked) { p.reasked = true; return { kind: 'ask_sequence', reason: 'explicit_yes_needed', say: `Please say yes or no. ${p.decision.say}`, promptId: p.id }; }
        if (asMulligan == null) return null;
        pending = null;
        const h = p.decision.held, first = h.changes[0];
        const shots = first.shots.map((s, i) => i === 0 && asMulligan ? { ...s, mulligan: true } : s);
        return commit({ ...h, changes: [{ ...first, shots }] }, card, c, null);
      }
      const same = !later && ((askedNext ? !!frame.leadingDeny : !!frame.leadingAffirm) || named.includes(cur) || SEQ.staysOnHole(text));
      // "those last couple were on the next hole", in any wording: move that many logged shots forward.
      const move = later ? Math.min(SEQ.movedCount(text), (card.holeData[cur].shots || []).length) : 0;
      const carry = [...(move ? card.holeData[cur].shots.slice(-move) : []), ...heldShots];
      if (result) {
        pending = null;
        const d = P.decide(stripLead({ ...frame, holes: [] }), card, { now: now(), forcedHole: cur, answering: 'result', authority: answerAuth(p, text) });
        if (d.kind !== 'commit') return act(d, frame, card, c);
        // A score alone closes the hole. Held clubs go to the next hole when the golfer said so, after putts, or
        // for a tee club; otherwise the held club was this hole's last shot.
        // The question asked what the golfer finished with, so a score closes this hole and the held shot moves on.
        if (later || askedNext || frame.leadingDeny || p.decision.reason !== 'longer_club') return commit(closeWithShots(d, card, cur, carry, move), card, c, null);
        d.changes = d.changes.map(ch => ch.hole === cur ? { ...ch, shots: [...(ch.shots || []), ...heldShots] } : ch);
        return commit(d, card, c, null);
      }
      if (same && (askedNext || !frame.leadingDeny)) {
        pending = null;
        if (p.decision.reason === 'too_many') { keepTracking.add(cur); return out('read', 'keep_counting', 'Okay, still counting.'); }
        return commit(p.decision.held, card, c, null);
      }
      if (later || (!askedNext && frame.leadingDeny)) {
        pending = null;
        const ask = { kind: 'ask_result', reason: 'close_previous', changes: [], hole: cur, carry, removeLast: move, say: `What did you finish with on hole ${cur}?` };
        return act(ask, frame, card, c);
      }
      return null;
    }

    async function manual(c, card) {
      const hole = c.hole, f = c.fields || {};
      if (!Number.isInteger(hole) || hole < 1 || hole > card.holes) return out('reject', 'hole_range', null);
      const change = { hole, par: card.holeData[hole]?.par ?? null, auth: { kind: 'manual' } };
      for (const k of ['putts', 'chips', 'penalties']) if (f[k] != null) change[k] = f[k];
      if (f.score != null) { change.strokes = f.score; if (card.holeData[hole]?.score != null) change.replace = true; }
      const decision = { kind: 'commit', reason: 'manual', changes: [change], advance: null, say: SP.say.saved([change], null) };
      // The before-image is what the form showed when the golfer opened it, not what is stored now.
      const events = R.toEvents(decision.changes);
      const before = c.before !== undefined ? { [hole]: c.before } : R.beforeImage(card, events);
      return commit(decision, card, c, before);
    }

    async function undoTurn(c, card) {
      const target = c.batchId || [...card.log].reverse().find(id => card.applied[id] && !card.applied[id].undone && !card.applied[id].undoOf);
      if (!target) return out('read', 'nothing_to_undo', 'Nothing to undo.');
      let res;
      try {
        res = await transact(cur => R.undo(cur, { batchId: target, undoId: `u:${c.id}`, owner: cfg.owner, now: now() }));
      } catch (e) { return out('local_failed', 'write_failed', SP.say.localFailed()); }
      if (res.status === 'conflict') return out('conflict', 'changed_since', SP.say.conflict(res.hole));
      if (res.status === 'replay') return out('replay', 'duplicate', null);
      if (res.status !== 'applied') return out('reject', res.reason, null);
      pending = null;
      return { kind: 'commit', reason: 'undo', say: 'Undone.', receipt: { ...res.receipt, local: 'saved', account: 'pending' }, card: res.card };
    }

    /** Call when the question has finished playing. Only speech that starts after this can answer it. */
    function armPrompt(id, at = now()) { if (pending && pending.id === id) { pending.armedAt = at; return true; } return false; }

    return { handle, armPrompt, get pending() { return pending ? { id: pending.id, kind: pending.kind, say: pending.decision.say } : null } };
  }

  const out = (kind, reason, say) => ({ kind, reason, say });
  const spoken = (c) => String(c && c.text || '').trim();
  /** Answer authority: the golfer answered this prompt; the reducer allows results and counts with it. */
  function bareEvent(e) { const { auth, target, ...rest } = e; return rest; }
  function answerAuth(p, words) { return { kind: 'answer', promptId: p.id, quote: String(words || '').slice(0, 200) }; }
  /** Stamp an explicit yes on every change of a read-back that has no authority of its own. */
  function confirmed(p, yesWord) {
    return { ...p.decision, changes: p.decision.changes.map(ch => ch.current || ch.auth ? ch : { ...ch, auth: { kind: 'confirmed', promptId: p.id, yes: yesWord } }) };
  }
  function hasFacts(f) { return !!(f.results.length || f.putts.length || f.chips.length || f.penalties.length || f.shots.length || f.chipMentions.length); }
  function isAnswer(f) {
    if (f.leadingAffirm && !f.leadingAffirm.exclaim) return true;
    if (f.leadingDeny) return true;
    const words = f.tokens.filter(t => !t.p);
    return words.length <= 2 && (f.unexplained.length === 1 || f.holes.length === 1);
  }
  function stripLead(f) { return { ...f, leadingDeny: null, correction: f.correction.filter(x => !x.leading) }; }

  return Object.freeze({ createEngine, PROMPT_MS });
});
