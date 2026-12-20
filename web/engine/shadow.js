/* Voice engine: silent shadow mode (step 1 of the integration plan in docs/Voice-Engine.md).
 *
 * fromAppState() makes a detached, read-only engine card from the app's existing state. It never
 * returns a reference into app data and refuses incomplete or inconsistent input instead of guessing.
 * shadowDecide() runs only pure analysis and policy on that copy: no storage, speech, provider call,
 * prompt or cursor change. compare() classifies how the engine's decision differs from what the
 * existing pipeline actually did, using categories only (no transcript, quote or account data).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const dep = (n, p) => node ? require(p) : root.ScratchVoice[n];
  const api = factory(dep('analyze', './analyze.js'), dep('policy', './policy.js'), dep('reducer', './reducer.js'));
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.shadow = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (A, P, R) {
  'use strict';
  const int = (v) => v == null || v === '' ? null : (Number.isInteger(Number(v)) ? Number(v) : NaN);

  /**
   * @param {any} state the app's data object (rounds, active, notes)
   * @param {{owner:string, version?:number, now?:number}} meta
   * @returns {{ok:true, card:any}|{ok:false, reason:string}}
   */
  function fromAppState(state, meta) {
    try {
      if (!state || !meta || typeof meta.owner !== 'string' || !meta.owner) return no('owner');
      const a = state.active;
      if (!a || a.mode !== 'round') return no('no_active_round');
      const r = (state.rounds || []).find(x => x && x.id === a.roundId);
      if (!r) return no('round_missing');
      const holes = int(r.holes);
      if (!(holes >= 1 && holes <= 36)) return no('round_length');
      const cursor = int(a.hole);
      if (!(cursor >= 1 && cursor <= holes)) return no('cursor');
      const card = R.newCard({ owner: meta.owner, roundId: String(r.id), holes, cursor });
      const seen = new Set();
      for (const h of r.holeData || []) {
        const n = int(h && h.hole);
        if (!(n >= 1 && n <= holes) || seen.has(n)) return no('hole_data');
        seen.add(n);
        const out = card.holeData[n];
        const par = int(h.par);
        if (Number.isNaN(par)) return no('par');
        out.par = par;
        for (const k of ['score', 'putts', 'chips', 'penalties']) {
          const v = int(h[k]);
          if (Number.isNaN(v)) return no(k);
          if (v != null && !h.scorePending) out[k] = v;
        }
        if (Array.isArray(h.shots)) out.shots = h.shots.map(s => ({ club: String(s.club || ''), ...(s.total != null ? { total: Number(s.total), unit: 'yd' } : {}) }));
      }
      // The most recent automatic advance in this round, if it led to the current hole.
      const last = [...(state.notes || [])].reverse().find(n => n && n.roundId === r.id && n.kind === 'saved' && !n.undone && n.completedHole != null);
      if (last && int(last.nextHole) === cursor) {
        const at = Date.parse(last.completedAt || last.createdAt || '');
        if (Number.isFinite(at)) card.lastAdvance = { from: int(last.completedHole), to: cursor, at };
      }
      card.version = Number.isInteger(meta.version) ? meta.version : 0;
      card.status = r.closedAt || r.status === 'closed' ? 'closed' : 'active';
      if (R.invariant(card)) return no('invariant:' + R.invariant(card));
      return { ok: true, card: JSON.parse(JSON.stringify(card)) };
    } catch (e) {
      return no('exception');
    }
  }
  const no = (reason) => ({ ok: false, reason });

  /** Pure decision on a detached card. Never throws; returns null on any internal error. */
  function shadowDecide(text, card, now) {
    try { return P.decide(A.analyze(String(text || '')), card, { now }); } catch { return null; }
  }

  /**
   * Compare the engine's decision with the existing pipeline's actual result.
   * @param {any} decision from shadowDecide
   * @param {{writes:{hole:number, score?:number}[], cursorAfter:number}} actual what the old path changed
   * @param {any} card the shadow card (state before the turn)
   * @returns {string} one category
   */
  function compare(decision, actual, card) {
    if (!decision) return 'engine_error';
    const engineWrites = ['commit', 'pending_par'].includes(decision.kind) ? decision.changes : [];
    const oldWrites = actual.writes || [];
    if (!engineWrites.length && !oldWrites.length) return decision.kind === 'read' ? 'both_no_write' : 'both_no_write_engine_asks';
    if (engineWrites.length && !oldWrites.length) return 'engine_writes_old_does_not';
    if (!engineWrites.length && oldWrites.length) return decision.kind === 'confirm' ? 'old_writes_engine_reads_back' : decision.kind === 'read' ? 'old_writes_engine_ignores' : 'old_writes_engine_asks';
    const key = (w) => `${w.hole}:${w.score ?? w.strokes ?? '-'}`;
    const a = engineWrites.map(key).sort().join(','), b = oldWrites.map(key).sort().join(',');
    if (a !== b) return engineWrites.some(e => !oldWrites.some(o => o.hole === e.hole)) ? 'different_hole' : 'different_total';
    const engineCursor = decision.advance ? decision.advance.to : card.cursor;
    return engineCursor === actual.cursorAfter ? 'same' : 'different_advance';
  }

  return Object.freeze({ fromAppState, shadowDecide, compare });
});
