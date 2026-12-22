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
    return { schema: 1, owner, roundId, holes, cursor, start: cursor, status: 'active', expiresAt, version: 0, holeData, lastAdvance: null, applied: {}, log: [], sync: { pending: [], confirmed: null } };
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

  /*
   * Layer 3, write authorization (QA-007). Every hole event carries the authority that lets it touch its hole:
   *   open_hole    unnamed input; only the open cursor hole, never a closed hole, never after the last hole
   *   spoken_hole  the golfer named this hole in this capture: the quote must mention the hole
   *   answer       the golfer answered the app's question about this hole: results and counts only
   *   confirmed    an explicit yes from the closed set below to a read-back of exactly these events
   *   manual       the golfer picked the hole in the form (manual channel only)
   *   just_finished  a count said right after a score, before any full shot on the new hole (Ben, 2026-12-22):
   *                putts, chips or penalties only, only for the hole the last advance left
   * answer and confirmed need a live grant the engine issued with the question (QA-008): issued for these holes
   * and, for a read-back, for exactly these events; not expired; used once. The engine passes its grants with
   * apply(); an id it never issued, or one revoked by a "no", has none. spoken_hole needs hole grammar ("hole 3",
   * "the third", "number 3", "on 3" or the bare number), so "one putt" names no hole.
   * No authority, or the wrong one, rejects the whole batch. Nothing is inherited by default.
   */
  const EXPLICIT_YES = new Set(['yes', 'yeah', 'yep', 'yup', 'yea', 'ya', 'correct', "that's right", 'thats right', 'confirmed',
    'confirm', 'affirmative', 'save it', 'log it', 'record it', 'exactly']);
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, first: 1, second: 2, third: 3, fourth: 4,
    fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14,
    fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18 };
  const ORDINAL = (w) => /^(\d+)(st|nd|rd|th)$/.test(w) ? Number(w.replace(/\D/g, '')) : (/(st|nd|rd|th)$/.test(w) && NUM_WORDS[w] != null && !/^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)$/.test(w) ? NUM_WORDS[w] : null);
  const NUMBER = (w) => /^\d+$/.test(w) ? Number(w) : (NUM_WORDS[w] != null && ORDINAL(w) == null ? NUM_WORDS[w] : null);
  /** Hole grammar only: "hole 3", "number three", "#3", "the 3rd", "third", "on 3", "change 3 (to)", or the bare number alone. */
  function mentionsHole(quote, hole) {
    const w = String(quote || '').toLowerCase().split(/[^a-z0-9#]+/).filter(Boolean);
    for (let i = 0; i < w.length; i++) {
      if (ORDINAL(w[i]) === hole) return true;
      if (NUMBER(w[i]) === hole && i > 0 && ['hole', 'number', 'no', '#', 'on', 'change', 'changed', 'make', 'mark', 'set', 'put', 'fix', 'update', 'edit', 'correct', 'switch', 'adjust'].includes(w[i - 1])) return true;
      if (w[i].startsWith('#') && NUMBER(w[i].slice(1)) === hole) return true;
    }
    return w.length === 1 && NUMBER(w[0]) === hole;
  }
  const RESULT_LIKE = new Set(['RecordResult', 'CorrectResult', 'PendingResult', 'SetStats', 'AddStrokes', 'CloseHole']);
  const COUNT_LIKE = new Set(['SetStats', 'AddStrokes']);
  const bare = (e) => { const { auth, target, ...rest } = e; return rest; };
  /** How a stroke was struck and where it finished (shots.js). Closed keys and types: anything else is dropped. */
  const TEXT_DETAIL = ['strike', 'lie', 'miss', 'side', 'fromLie', 'kind', 'missed'], NUM_DETAIL = ['pinFt', 'pinYd', 'fromYd'];
  function shotDetail(s) {
    const o = {};
    for (const k of TEXT_DETAIL) if (typeof s[k] === 'string' && s[k] && s[k].length <= 24) o[k] = s[k];
    for (const k of NUM_DETAIL) if (typeof s[k] === 'number' && s[k] >= 0 && s[k] < 1000) o[k] = s[k];
    if (s.holed === true) o.holed = true;
    return o;
  }
  const puttDetail = (p) => ({ ...(typeof p.from === 'number' && p.from >= 0 && p.from < 300 ? { from: p.from } : {}), ...(typeof p.made === 'boolean' ? { made: p.made } : {}) });
  const chipDetail = (p) => ({ ...(typeof p.club === 'string' ? { club: p.club } : {}), ...shotDetail(p) });
  const STROKE_LIKE = new Set(['RecordShot', 'AddStrokes', 'AddNote', 'RemoveLastShots', 'DescribeLastShot']);
  // An event that names no target is unnamed input: the narrowest authority, the open hole only.
  function authorityOf(e) { return e.auth || (e.target !== 'named' ? { kind: 'open_hole' } : null); }
  function liveGrant(o, a, e) {
    const g = o.grants && o.grants[a.promptId];
    if (!g || g.used || !(o.now <= g.expiresAt) || !Array.isArray(g.holes) || !g.holes.includes(e.hole)) return null;
    return g;
  }
  function authorize(c, e, source, o = {}) {
    const a = authorityOf(e);
    if (!a || typeof a !== 'object') return 'no_authority';
    const closed = isClosed(c.holeData[e.hole]);
    switch (a.kind) {
      case 'open_hole':
        if (closed) return 'closed_hole';
        if (c.complete) return 'round_complete';
        return e.hole === c.cursor ? null : 'not_current';
      case 'spoken_hole': return mentionsHole(a.quote, e.hole) ? null : 'unproven_hole';
      case 'answer':
        if (!liveGrant(o, a, e)) return 'no_grant';
        return RESULT_LIKE.has(e.type) ? null : 'answer_not_a_result';
      case 'confirmed': {
        if (!EXPLICIT_YES.has(String(a.yes || '').toLowerCase())) return 'no_explicit_yes';
        const g = liveGrant(o, a, e);
        if (!g || !g.events) return 'no_grant';
        return g.events.includes(digest(bare(e))) ? null : 'not_what_was_read_back';
      }
      case 'manual': return source && source.channel === 'manual' ? null : 'not_manual';
      case 'just_finished': {
        if (!COUNT_LIKE.has(e.type) || !c.lastAdvance || c.lastAdvance.from !== e.hole || c.lastAdvance.to !== c.cursor) return 'not_just_finished';
        const open = c.holeData[c.cursor];
        if (c.holeData[e.hole].score == null || (open.shots || []).length || open.putts || open.chips || open.penalties || (open.held || []).length) return 'not_just_finished';
        return null;
      }
      default: return 'no_authority';
    }
  }

  /**
   * Build events from engine changes. A change carries its authority (`auth`); an unnamed change (`current`) gets
   * open_hole. A change with neither gets no authority, and the reducer rejects it: a hole is never assumed.
   * Within a change, details come before the result, because recording the result closes the hole and moves on.
   * Single strokes ("I chipped", a putter swing) add to the counts; a spoken count ("two putts") sets them.
   */
  function toEvents(changes) {
    const ev = [];
    for (const c of changes) {
      const auth = c.auth || (c.current ? { kind: 'open_hole' } : null);
      const t = { hole: c.hole, target: c.current ? 'current' : 'named', ...(auth ? { auth } : {}) };
      const st = {};
      for (const k of ['putts', 'chips', 'penalties']) if (c[k] != null) st[k] = c[k];
      if (Object.keys(st).length) for (const k of ['puttLog', 'chipLog']) if (c[k] && c[k].length) st[k] = c[k];
      if (c.looseLog) st.puttLog = c.looseLog; // putts described without saying how many there were
      if (Object.keys(st).length) ev.push({ type: 'SetStats', ...t, ...st });
      const add = {};
      for (const k of ['putts', 'chips', 'penalties']) if (c.add && c.add[k]) add[k] = c.add[k];
      if (Object.keys(add).length) for (const k of ['puttLog', 'chipLog']) if (c.add[k] && c.add[k].length) add[k] = c.add[k];
      if (Object.keys(add).length) ev.push({ type: 'AddStrokes', ...t, ...add });
      if (c.removeLast) ev.push({ type: 'RemoveLastShots', ...t, count: c.removeLast });
      for (const s of c.shots || []) ev.push({ type: 'RecordShot', ...t, club: s.club ?? null, ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...(s.mulligan ? { mulligan: true } : {}), ...shotDetail(s) });
      if (c.lastShot) ev.push({ type: 'DescribeLastShot', ...t, detail: c.lastShot });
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
      // One guard for every writer (layer 3): each event must carry authority for its hole.
      if (e.type === 'Navigate') return reject('no_authority'); // the cursor only moves when holes close
      if (e.hole != null) {
        const denied = authorize(next, e, batch.source, { now, grants: o.grants });
        if (denied) return reject(denied);
      }
      const err = step(next, e, now);
      if (err) return reject(err);
      settle(next, now);
    }
    reposition(next, now);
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
    const usedGrants = [...new Set(batch.events.map(e => e.auth).filter(a => a && (a.kind === 'answer' || a.kind === 'confirmed')).map(a => a.promptId))];
    return { status: 'applied', card: next, receipt: { batchId: batch.batchId, version: next.version }, usedGrants };
  }

  /**
   * Close-and-advance, inside the same batch: when the cursor hole is closed, move to the next open hole in
   * playing order; when none is left, the round is complete and takes no more unnamed input.
   */
  function settle(c, now) {
    if (c.complete || !isClosed(c.holeData[c.cursor])) return;
    reposition(c, now);
  }

  /**
   * Layer 4: where play is, worked out from the holes themselves after every batch and every Undo. The cursor
   * stays on an open hole; when it sits on a closed one it moves to the next open hole; the round is complete
   * only while no hole from the cursor on is open. A targeted Undo that reopens a later hole reopens play there.
   */
  function reposition(c, now) {
    // QA-008 B23: play is at the first open hole in playing order (from the starting hole, round the card), so
    // an Undo that reopens a hole behind the cursor puts play back there. Holes skipped on purpose are closed.
    const start = Number.isInteger(c.start) && c.start >= 1 && c.start <= c.holes ? c.start : 1;
    let to = null;
    for (let k = 0; k < c.holes; k++) { const n = ((start - 1 + k) % c.holes) + 1; if (!isClosed(c.holeData[n])) { to = n; break; } }
    if (to == null) { c.complete = true; return; }
    if (to !== c.cursor) c.lastAdvance = { from: c.cursor, to, at: now };
    c.cursor = to; c.complete = false;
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
      case 'SetStats': for (const k of ['putts', 'chips', 'penalties']) if (e[k] != null) h[k] = e[k];
        // A new count replaces the putt or chip details that went with the old one.
        if (e.putts != null || e.puttLog) { delete h.puttLog; if (e.puttLog) h.puttLog = e.puttLog.map(puttDetail); }
        if (e.chips != null) { delete h.chipLog; if (e.chipLog) h.chipLog = e.chipLog.map(chipDetail); }
        return null;
      // Each single stroke counts once: two "I chipped" reports are two chips.
      case 'AddStrokes':
        for (const k of ['putts', 'chips', 'penalties']) if (e[k] != null) {
          if (!Number.isInteger(e[k]) || e[k] < 1 || e[k] > 10) return 'bad_count';
          h[k] = (h[k] ?? 0) + e[k];
        }
        if (e.puttLog) h.puttLog = [...(h.puttLog || []), ...e.puttLog.map(puttDetail)];
        if (e.chipLog) h.chipLog = [...(h.chipLog || []), ...e.chipLog.map(chipDetail)];
        return null;
      // A mulligan is kept for the golfer's stats but is not a stroke.
      case 'RecordShot': (h.shots = h.shots || []).push({ club: e.club ?? null, ...(e.total != null ? { total: e.total, unit: e.unit } : {}), ...(e.mulligan === true ? { mulligan: true } : {}), ...shotDetail(e) }); return null;
      // Where the shot already on the card finished ("it landed in the rough"). Fills gaps only; never a stroke.
      case 'DescribeLastShot': {
        const s = h.shots && h.shots[h.shots.length - 1];
        if (!s || !e.detail) return 'no_shot';
        const d = shotDetail(e.detail); if (e.detail.total > 0 && e.detail.total < 1000) { d.total = e.detail.total; d.unit = e.detail.unit || 'yd'; }
        for (const [k, v] of Object.entries(d)) if (s[k] == null) s[k] = v;
        return null;
      }
      case 'RemoveLastShots':
        // Shots that belonged to the next hole ("those last two were on the next hole").
        if (!Number.isInteger(e.count) || e.count < 1 || !h.shots || e.count > h.shots.length) return 'bad_shot_move';
        h.shots.splice(h.shots.length - e.count, e.count); return null;
      // A remark kept for the golfer: never strokes, never closes the hole.
      case 'AddNote':
        if (typeof e.text !== 'string' || !e.text.trim()) return 'bad_note';
        (h.notes = h.notes || []).push(e.text.trim().slice(0, 280)); return null;
      case 'CloseHole': h.closed = true; return null;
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
      if (h.shots && (!Array.isArray(h.shots) || h.shots.some(s => !(typeof s.club === 'string' || s.club === null) || (s.total != null && !(s.total > 0 && s.total < 1000))))) return 'shot';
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
    reposition(next, now);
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

  /**
   * Stats read from the strokes as told. Each is null when the golfer did not say enough: nothing is guessed.
   * fairway: the tee shot on a par 4 or 5. gir: on the green with two strokes left for par.
   */
  function holeStats(h) {
    const shots = (h && h.shots || []).filter(s => !s.mulligan), first = shots[0];
    const lieOf = (s, k) => s.lie || (s.pinFt != null && !s.miss && k === shots.length - 1 && !h.chips && h.putts ? 'green' : null);
    let fairway = null, gir = null;
    if (first && h.par >= 4 && (first.lie || first.missed === 'fairway' || (/driver|wood|hybrid/i.test(first.club || '') && /left|right/.test(first.miss || '')))) fairway = first.lie === 'fairway';
    const on = shots.findIndex((s, k) => lieOf(s, k) === 'green' || s.holed);
    if (h && h.par != null && !h.penalties) { if (on >= 0) gir = on + 1 <= h.par - 2; else if (shots.length > h.par - 2 && shots.slice(0, h.par - 2).every(s => s.lie || s.miss)) gir = false; }
    return { fairway, gir, sand: shots.filter(s => s.lie === 'bunker').length, putts: h && h.puttLog || [] };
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

  return Object.freeze({ newCard, toEvents, beforeImage, apply, undo, invariant, reconcile, cardDigest, digest, stable, isClosed, nextOpen, totals, holeTotals, holeStats, shotDetail, authorize, mentionsHole, EXPLICIT_YES });
});
