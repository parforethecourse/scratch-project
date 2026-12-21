/* Voice engine, step 3: the pure reducer. The only code that changes a card.
 *
 * A batch carries its owner, round, the exact events, and a before-image of every hole it touches.
 * apply() checks all preconditions, applies every event to a copy, validates invariants, and returns
 * the new card with an inverse for Undo. Nothing is partially applied. Same batch ID + same content is
 * a replay (no change). Same ID + different content is rejected.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.reducer = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * @typedef {{par?:number|null, score?:number, putts?:number, chips?:number, penalties?:number, shots?:{club:string,total?:number,unit?:string}[], pending?:{relative:number}}} Hole
   * @typedef {{schema:1, owner:string, roundId:string, holes:number, cursor:number, status:'active'|'closed', expiresAt?:number|null,
   *   version:number, holeData:Object<string,Hole>, lastAdvance:{from:number,to:number,at:number}|null,
   *   applied:Object<string,{digest:string, version:number, inverse:any, after:any, undone?:string, undoOf?:string}>, log:string[],
   *   sync:{pending:string[], confirmed:{revision:number,digest:string}|null}}} Card
   * @typedef {{type:'RecordResult'|'CorrectResult', hole:number, strokes:number}
   *   | {type:'PendingResult', hole:number, relative:number}
   *   | {type:'SetStats', hole:number, putts?:number, chips?:number, penalties?:number}
   *   | {type:'RecordShot', hole:number, club:string, total?:number, unit?:string}
   *   | {type:'Navigate', from:number, to:number}} Event
   * @typedef {{batchId:string, owner:string, roundId:string, events:Event[], before:Object<string,Hole|null>, cursorBefore:number, source?:any}} Batch
   */

  const stable = (v) => v === undefined ? 'null' : JSON.stringify(sortKeys(v));
  function sortKeys(v) {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v).sort()) if (v[k] !== undefined) o[k] = sortKeys(v[k]); return o; }
    return v;
  }
  /** FNV-1a, 32-bit, hex. Enough to bind an ID to its content; not a security hash. */
  function digest(v) { const s = stable(v); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const clone = (v) => v == null ? v : JSON.parse(JSON.stringify(v));

  /** @returns {Card} */
  function newCard({ owner, roundId, holes, pars = {}, cursor = 1, expiresAt = null }) {
    const holeData = {};
    for (let n = 1; n <= holes; n++) holeData[n] = { par: pars[n] ?? null, shots: [] };
    return { schema: 1, owner, roundId, holes, cursor, status: 'active', expiresAt, version: 0, holeData, lastAdvance: null, applied: {}, log: [], sync: { pending: [], confirmed: null } };
  }

  /**
   * A hole is closed once it has a score or a result waiting for its par (or was closed without a score).
   * Closed holes take only edits the golfer aimed at them by name; unnamed input goes to the open cursor hole.
   */
  const isClosed = (h) => !!h && (h.score != null || h.pending != null || h.closed === true);

  /** The next open hole after `from` in playing order, or null when every later hole is closed. */
  function nextOpen(card, from) {
    for (let n = from + 1; n <= card.holes; n++) if (!isClosed(card.holeData[n])) return n;
    return null;
  }

  /**
   * Build events from policy changes. Each hole event says how its hole was chosen: 'current' (the open cursor
   * hole, unnamed) or 'named' (the golfer named it, answered a question about it, or picked it in the form).
   * Within a change, details come before the result, because recording the result closes the hole and moves on.
   * Navigation is never an event: the reducer moves the cursor when the cursor hole closes.
   */
  function toEvents(changes) {
    const ev = [];
    for (const c of changes) {
      const t = { hole: c.hole, target: c.current ? 'current' : 'named' };
      const st = {};
      for (const k of ['putts', 'chips', 'penalties']) if (c[k] != null) st[k] = c[k];
      if (Object.keys(st).length) ev.push({ type: 'SetStats', ...t, ...st });
      if (c.removeLast) ev.push({ type: 'RemoveLastShots', ...t, count: c.removeLast });
      for (const s of c.shots || []) ev.push({ type: 'RecordShot', ...t, club: s.club, ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...(s.mulligan ? { mulligan: true } : {}) });
      if (c.note) ev.push({ type: 'AddNote', ...t, text: c.note });
      if (c.strokes != null) ev.push({ type: c.replace ? 'CorrectResult' : 'RecordResult', ...t, strokes: c.strokes });
      else if (c.relative != null) ev.push({ type: 'PendingResult', ...t, relative: c.relative });
    }
    return ev;
  }

  /** Before-image for the holes a set of events touches, taken from the card the decision was made on. */
  function beforeImage(card, events) {
    const out = {};
    for (const e of events) if (e.hole != null) out[e.hole] = clone(card.holeData[e.hole] ?? null);
    return out;
  }

  /** @param {Card} card @param {Batch} batch @param {{now?:number}} [o] */
  function apply(card, batch, o = {}) {
    const now = o.now ?? Date.now();
    if (!batch || typeof batch.batchId !== 'string' || !batch.batchId) return reject('bad_batch');
    if (batch.owner !== card.owner) return reject('owner');
    if (batch.roundId !== card.roundId) return reject('round');
    const content = digest({ owner: batch.owner, roundId: batch.roundId, events: batch.events });
    const prior = card.applied[batch.batchId];
    if (prior) return prior.digest === content ? { status: 'replay', card, receipt: { batchId: batch.batchId, version: prior.version } } : reject('id_reuse');
    if (card.status !== 'active' || (card.expiresAt != null && now > card.expiresAt)) return reject('closed');
    if (!Array.isArray(batch.events) || !batch.events.length || batch.events.length > 40) return reject('bad_batch');
    // Preconditions: every touched hole must still look exactly like it did when the golfer spoke.
    for (const [hole, img] of Object.entries(batch.before || {}))
      if (stable(card.holeData[hole] ?? null) !== stable(img)) return { status: 'conflict', card, hole: Number(hole) };
    for (const e of batch.events) if (e.hole != null && !(String(e.hole) in (batch.before || {}))) return reject('missing_before_image');
    const nav = batch.events.find(e => e.type === 'Navigate');
    if (nav && card.cursor !== nav.from) return { status: 'conflict', card, hole: nav.from };
    // The open hole the golfer was on when they spoke must still be the open hole.
    if (batch.cursorBefore != null && batch.cursorBefore !== card.cursor) return { status: 'conflict', card, hole: card.cursor };

    const next = clone(card);
    settle(next, now);
    for (const e of batch.events) {
      // One guard for every writer: unnamed input only reaches the open cursor hole; a closed hole only
      // changes when the golfer aimed at it. The whole batch is rejected otherwise.
      if (e.hole != null && e.type !== 'Navigate') {
        const target = e.target === 'named' ? 'named' : 'current';
        if (target === 'current') {
          if (isClosed(next.holeData[e.hole])) return reject('closed_hole');
          if (next.complete) return reject('round_complete');
          if (e.hole !== next.cursor) return reject('not_current');
        }
      }
      const err = step(next, e, now);
      if (err) return reject(err);
      settle(next, now);
    }
    const bad = invariant(next);
    if (bad) return reject(bad);
    const touched = Object.keys(batch.before);
    next.version = card.version + 1;
    next.applied[batch.batchId] = {
      digest: content, version: next.version,
      inverse: { holes: clone(batch.before), cursor: card.cursor, lastAdvance: clone(card.lastAdvance), complete: !!card.complete },
      after: { holes: Object.fromEntries(touched.map(h => [h, clone(next.holeData[h])])), cursor: next.cursor, complete: !!next.complete }
    };
    next.log.push(batch.batchId);
    next.sync.pending.push(batch.batchId);
    return { status: 'applied', card: next, receipt: { batchId: batch.batchId, version: next.version } };
  }

  /**
   * Close-and-advance, inside the same batch: when the cursor hole is closed, move to the next open hole in
   * playing order; when none is left, the round is complete and takes no more unnamed input.
   */
  function settle(c, now) {
    if (c.complete || !isClosed(c.holeData[c.cursor])) return;
    const to = nextOpen(c, c.cursor);
    if (to == null) { c.complete = true; return; }
    c.lastAdvance = { from: c.cursor, to, at: now };
    c.cursor = to;
  }

  function step(c, e, now) {
    const h = e.hole != null ? c.holeData[e.hole] : null;
    if (e.hole != null && (!Number.isInteger(e.hole) || e.hole < 1 || e.hole > c.holes || !h)) return 'hole_range';
    switch (e.type) {
      case 'RecordResult':
      case 'CorrectResult':
        if (e.type === 'RecordResult' && h.score != null) return 'occupied';
        h.score = e.strokes; delete h.pending; return null;
      case 'PendingResult': h.pending = { relative: e.relative }; return null;
      case 'SetStats': for (const k of ['putts', 'chips', 'penalties']) if (e[k] != null) h[k] = e[k]; return null;
      // A mulligan is kept for the golfer's stats but is not a stroke.
      case 'RecordShot': (h.shots = h.shots || []).push({ club: e.club, ...(e.total != null ? { total: e.total, unit: e.unit } : {}), ...(e.mulligan === true ? { mulligan: true } : {}) }); return null;
      case 'RemoveLastShots':
        // Shots that belonged to the next hole ("those last two were on the next hole").
        if (!Number.isInteger(e.count) || e.count < 1 || !h.shots || e.count > h.shots.length) return 'bad_shot_move';
        h.shots.splice(h.shots.length - e.count, e.count); return null;
      // A remark kept for the golfer: never strokes, never closes the hole.
      case 'AddNote':
        if (typeof e.text !== 'string' || !e.text.trim()) return 'bad_note';
        (h.notes = h.notes || []).push(e.text.trim().slice(0, 280)); return null;
      case 'CloseHole': h.closed = true; return null;
      case 'Navigate':
        if (e.to !== e.from + 1 || e.to > c.holes) return 'bad_navigation';
        c.cursor = e.to; c.lastAdvance = { from: e.from, to: e.to, at: now }; return null;
      default: return 'unknown_event';
    }
  }

  function invariant(c) {
    if (!Number.isInteger(c.cursor) || c.cursor < 1 || c.cursor > c.holes) return 'cursor';
    for (const [n, h] of Object.entries(c.holeData)) {
      const hole = Number(n);
      if (!Number.isInteger(hole) || hole < 1 || hole > c.holes) return 'hole_key';
      if (h.par != null && !(Number.isInteger(h.par) && h.par >= 3 && h.par <= 6)) return 'par';
      if (h.score != null && !(Number.isInteger(h.score) && h.score >= 1 && h.score <= 30)) return 'score';
      for (const k of ['putts', 'chips', 'penalties']) if (h[k] != null && !(Number.isInteger(h[k]) && h[k] >= 0 && h[k] <= 30)) return k;
      if (h.score != null && (h.putts ?? 0) + (h.chips ?? 0) + (h.penalties ?? 0) > h.score) return 'stats_exceed_score';
      if (h.pending && h.score != null) return 'pending_and_score';
      if (h.notes && (!Array.isArray(h.notes) || h.notes.some(n => typeof n !== 'string'))) return 'notes';
      if (h.shots && (!Array.isArray(h.shots) || h.shots.some(s => typeof s.club !== 'string' || (s.total != null && !(s.total > 0 && s.total < 1000))))) return 'shot';
    }
    return null;
  }

  /** Undo one batch exactly, as a new audited batch. Blocked if anything it touched changed since. */
  function undo(card, { batchId, undoId, owner, now = Date.now() }) {
    if (owner !== card.owner) return reject('owner');
    const a = card.applied[batchId];
    if (!a) return reject('unknown_batch');
    const prior = card.applied[undoId];
    if (prior) return prior.undoOf === batchId ? { status: 'replay', card, receipt: { batchId: undoId, version: prior.version } } : reject('id_reuse');
    if (a.undone) return reject('already_undone');
    if (card.status !== 'active' || (card.expiresAt != null && now > card.expiresAt)) return reject('closed');
    for (const [hole, img] of Object.entries(a.after.holes)) if (stable(card.holeData[hole]) !== stable(img)) return { status: 'conflict', card, hole: Number(hole) };
    if (a.inverse.cursor !== a.after.cursor && card.cursor !== a.after.cursor) return { status: 'conflict', card, hole: card.cursor };
    const next = clone(card);
    for (const [hole, img] of Object.entries(a.inverse.holes)) next.holeData[hole] = clone(img) ?? { par: null, shots: [] };
    // A batch that did not move the cursor (a correction of an earlier hole) must not move it back on Undo.
    if (a.inverse.cursor !== a.after.cursor || !!a.inverse.complete !== !!a.after.complete) {
      next.cursor = a.inverse.cursor;
      next.lastAdvance = clone(a.inverse.lastAdvance);
      next.complete = !!a.inverse.complete;
    }
    const bad = invariant(next);
    if (bad) return reject(bad);
    next.version = card.version + 1;
    next.applied[batchId].undone = undoId;
    next.applied[undoId] = { digest: digest({ undo: batchId }), version: next.version, undoOf: batchId, inverse: { holes: clone(a.after.holes), cursor: card.cursor, lastAdvance: clone(card.lastAdvance), complete: !!card.complete }, after: { holes: clone(a.inverse.holes), cursor: next.cursor, complete: !!next.complete } };
    next.log.push(undoId);
    next.sync.pending.push(undoId);
    return { status: 'applied', card: next, receipt: { batchId: undoId, version: next.version } };
  }

  /**
   * Round totals (Ben, 2026-12-21). Mulligans are stored per shot and are never strokes in a hole's score.
   * Net = the scores as recorded (mulligans left out). Gross = net plus the mulligans on those scored holes.
   * This is not the handicap net. Only holes with a score count.
   */
  /** One hole's two scores: net as recorded, gross with its mulligans added. Null until the hole has a score. */
  function holeTotals(h) {
    if (!h || h.score == null) return null;
    const mulligans = (h.shots || []).filter(s => s.mulligan).length;
    return { net: h.score, gross: h.score + mulligans, mulligans };
  }

  function totals(card) {
    let net = 0, mulligans = 0, holes = 0;
    for (const h of Object.values(card.holeData)) {
      const t = holeTotals(h);
      if (!t) continue;
      holes++; net += t.net; mulligans += t.mulligans;
    }
    return { holes, net, gross: net + mulligans, mulligans };
  }

  /** Content digest of what the account copy must match. */
  function cardDigest(card) { return digest({ owner: card.owner, roundId: card.roundId, holeData: card.holeData, cursor: card.cursor }); }

  /** Account acknowledgement: confirmed only if owner, round and digest match the local card. */
  function reconcile(card, ack) {
    if (!ack || ack.owner !== card.owner || ack.roundId !== card.roundId) return reject('owner');
    // H003-23: an acknowledgement must name the committed account revision and the exact local version it
    // stored. Missing, older or unrelated acknowledgements never clear pending work.
    if (!Number.isInteger(ack.revision) || ack.revision < 1) return reject('missing_revision');
    if (card.sync.confirmed && ack.revision <= card.sync.confirmed.revision) return reject('stale_ack');
    if (ack.version !== card.version) return { status: 'conflict', card, reason: 'version' };
    if (ack.digest !== cardDigest(card)) return { status: 'conflict', card, reason: 'digest' };
    const next = clone(card);
    next.sync = { pending: [], confirmed: { revision: ack.revision, digest: ack.digest } };
    return { status: 'confirmed', card: next };
  }

  function reject(reason) { return { status: 'rejected', reason }; }

  return Object.freeze({ newCard, toEvents, beforeImage, apply, undo, invariant, reconcile, cardDigest, digest, stable, isClosed, nextOpen, totals, holeTotals });
});
