/* Voice engine: the reducer. The only code that changes a card, and it works nothing out for itself.
 *
 * decide.js has already built each hole's next list of actions. A batch carries those lists, any score, its owner and
 * round, and a before-image of every hole it touches. apply() checks permission by comparing each list with the one on
 * the card, writes them to a copy, checks the card still makes sense, and returns the new card with an inverse for
 * Undo. Nothing is partly applied. Same batch ID + same content is a replay; same ID + different content is rejected.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./history.js') : root.ScratchVoice.history);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.reducer = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H) {
  'use strict';

  /**
   * @typedef {{type:'WriteActs', hole:number, acts:any[], none?:string[]} | {type:'RecordResult'|'CorrectResult', hole:number, strokes:number}
   *   | {type:'PendingResult', hole:number, relative:number} | {type:'AddNote', hole:number, text:string}
   *   | {type:'ClearHole', hole:number, result:boolean}   empties a hole; `result` takes its score and notes off too
   *   | {type:'SetYards', hole:number, yards:number} | {type:'SkipHole', hole:number} | {type:'PlayFrom', hole:number}} Event  each also carries `auth`
   * @typedef {{batchId:string, owner:string, roundId:string, events:Event[], before:Object<string,any>, cursorBefore:number, source?:any}} Batch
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
    return { schema: H.SCHEMA, owner, roundId, holes, cursor, start: cursor, status: 'active', expiresAt, version: 0, holeData, lastAdvance: null, applied: {}, log: [], sync: { pending: [], confirmed: null } };
  }

  /**
   * A hole is closed once it has a score or a result waiting for its par (or was closed without a score).
   * Closed holes take only edits the golfer aimed at them by name; unnamed input goes to the open cursor hole.
   */
  const isClosed = (h) => !!h && (h.score != null || h.pending != null || h.closed === true);

  /** The first open hole in playing order (from the starting hole, round the card), leaving out `except`. */
  function nextOpen(card, except) {
    const start = Number.isInteger(card.start) && card.start >= 1 && card.start <= card.holes ? card.start : 1;
    for (let k = 0; k < card.holes; k++) { const n = ((start - 1 + k) % card.holes) + 1; if (n !== except && !isClosed(card.holeData[n])) return n; }
    return null;
  }

  /*
   * Write authorization. Every event carries the authority that lets it touch its hole:
   *   open_hole      unnamed input; only the open hole being played
   *   spoken_hole    the golfer named this hole: the quote must be a hole phrase and nothing else ("hole 3", "the third").
   *                  "The second from 3 feet" is a putt and names no hole; "hole 2 was 1" names hole 2, not hole 1.
   *   answer         the golfer answered the app's question about this hole. Needs an `answer` grant for this version of
   *                  the card, which lists the strokes the question was about. Only those may be settled or moved.
   *   confirmed      an explicit yes to a read-back. Needs a `readback` grant, which holds the exact events in order and
   *                  the card version. All of them, once each, or none.
   *   manual         the golfer picked the hole in the form (manual channel only)
   *   just_finished  putts, chips or penalties said right after a score, before any stroke on the new hole
   * Permission covers a kind of change, not just a hole. transition() names what each may do to a stroke that is already
   * there. A stroke leaves a hole only by moving to another in the same batch, being miscounted (putts, chips,
   * penalties), or never having been settled. Undo is the one way to take back a swing.
   * The two grants are different things and neither can stand in for the other. The engine issues them with its
   * questions; they expire, and are used once.
   */
  const EXPLICIT_YES = new Set(['yes', 'yeah', 'yep', 'yup', 'yea', 'ya', 'correct', "that's right", 'thats right', 'confirmed',
    'confirm', 'affirmative', 'save it', 'log it', 'record it', 'exactly']);
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, first: 1, second: 2, third: 3, fourth: 4,
    fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14,
    fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18 };
  const ORDINAL = (w) => /^(\d+)(st|nd|rd|th)$/.test(w) ? Number(w.replace(/\D/g, '')) : (/(st|nd|rd|th)$/.test(w) && NUM_WORDS[w] != null && !/^(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)$/.test(w) ? NUM_WORDS[w] : null);
  const NUMBER = (w) => /^\d+$/.test(w) ? Number(w) : (NUM_WORDS[w] != null && ORDINAL(w) == null ? NUM_WORDS[w] : null);
  const HOLE_LEAD = new Set(['hole', 'number', 'no', '#', 'on', 'at', 'for', 'the', 'to', 'of', 'change', 'changed', 'make', 'mark', 'set', 'put', 'fix', 'update', 'edit', 'correct', 'switch', 'adjust', 'and', 'or']);
  const HOLE_TAIL = new Set(['hole', 'was', 'is', 'were', 'and', 'or']);
  /** Is the quote a hole phrase for this hole? Every word must belong to the phrase, so "one putt" and "second from 3" fail. */
  function mentionsHole(quote, hole) {
    const w = String(quote || '').toLowerCase().split(/[^a-z0-9#]+/).filter(Boolean).flatMap(x => x.length > 1 && x[0] === '#' ? ['#', x.slice(1)] : [x]);
    let found = false, any = false, value = false; // value: past "was"/"to", numbers are what the hole gets, not which hole it is
    for (let i = 0; i < w.length; i++) {
      const n = NUMBER(w[i]) ?? ORDINAL(w[i]);
      if (n != null) { if (!value) { any = true; if (n === hole) found = true; } continue; }
      if (any && ['was', 'is', 'were', 'to', 'make', 'for'].includes(w[i])) { value = true; continue; }
      if (['hole', 'number', '#'].includes(w[i])) value = false;
      if (HOLE_LEAD.has(w[i]) || HOLE_TAIL.has(w[i])) continue;
      return false;
    }
    return found;
  }
  const bare = (e) => { const { auth, ...rest } = e; return rest; };
  const COUNTS = new Set(['putt', 'chip', 'penalty']);
  function liveGrant(o, a, e, type) {
    const g = o.grants && o.grants[a.promptId];
    if (!g || g.type !== type || g.used || !(o.now <= g.expiresAt) || !Array.isArray(g.holes) || !g.holes.includes(e.hole)) return null;
    return g;
  }
  /** Null, or why this permission does not cover this change to strokes already on the round. */
  function transition(kind, d, o, closed) {
    const moved = o.moved || new Set(), asked = o.strokes || new Set(), unsettled = (a) => a.type === 'mulligan' || a.status === 'unresolved' && ['tally', 'words'].includes(a.why);
    if (kind === 'just_finished') return d.removed.length || d.altered.length || d.settled.length || !d.added.every(x => COUNTS.has(x.type) && x.status === 'counted' && !moved.has(x.id)) ? 'not_just_finished' : null;
    if (kind === 'answer') {
      if (!d.added.every(x => COUNTS.has(x.type) || asked.has(x.id))) return 'answer_not_a_result';
      if (!d.settled.every(x => asked.has(x.id)) || !d.altered.every(x => COUNTS.has(x.type) || asked.has(x.id))) return 'answer_not_about_that';
    }
    if (kind === 'spoken_hole' && closed && d.settled.length) return 'closed_hole';
    if (!d.added.every(x => !moved.has(x.id) || o.same(x))) return 'moved_stroke_changed';
    const may = (a) => moved.has(a.id) ? kind !== 'answer' || asked.has(a.id) : unsettled(a) || COUNTS.has(a.type) && (kind !== 'answer' || o.recount);
    return d.removed.every(may) ? null : 'removes_a_stroke';
  }
  /** The hole play came from: the one just finished, or the one before the open hole. */
  function previousHole(c) {
    if (!c.cursor) return null;
    return c.lastAdvance && c.lastAdvance.to === c.cursor ? c.lastAdvance.from : c.cursor > 1 ? c.cursor - 1 : null;
  }
  /** Why this event may not touch its hole, or null. `c` is the card as it stands when the event is applied. */
  function authorize(c, e, source, o = {}) {
    const a = e.auth;
    if (!a || typeof a !== 'object') return 'no_authority';
    const closed = isClosed(c.holeData[e.hole]);
    if (e.type === 'ClearHole' && closed && a.kind !== 'confirmed') return 'closed_hole'; // a finished hole is only emptied after a yes
    const d = e.type === 'WriteActs' ? H.diff(H.actsOf(c.holeData[e.hole]), e.acts || []) : null;
    switch (a.kind) {
      case 'open_hole':
        if (e.type === 'PlayFrom') return 'unproven_hole'; // skipping the open hole ("skip this one") needs no number
        if (closed) return 'closed_hole';
        if (c.complete) return 'round_complete';
        return e.hole !== c.cursor ? 'not_current' : d ? transition(a.kind, d, o, closed) : null;
      case 'spoken_hole': return !mentionsHole(a.quote, e.hole) ? 'unproven_hole' : d ? transition(a.kind, d, o, closed) : null;
      // "On the previous hole": what is said of a stroke already there, never a new one or the score, and only the hole the card itself says came before.
      case 'previous_hole': return !/^(previous|last|prior) hole$/.test(a.quote || '') || previousHole(c) !== e.hole || !d ? 'unproven_hole' : d.added.length || d.removed.length || d.settled.length ? 'closed_hole' : null;
      case 'answer': {
        const g = liveGrant(o, a, e, 'answer');
        if (!g) return 'no_grant';
        if (g.version !== o.version) return 'card_changed';
        if (['AddNote', 'SkipHole', 'SetYards', 'ClearHole'].includes(e.type)) return 'answer_not_a_result';
        // A score that was already there may change only if the question was about a hole that had one.
        if (e.type === 'CorrectResult' && !(g.closed || []).includes(e.hole)) return 'answer_not_about_that';
        return d ? transition(a.kind, d, { ...o, strokes: new Set(g.strokes || []), recount: !!g.recount }, closed) : null;
      }
      case 'confirmed':
        if (!EXPLICIT_YES.has(String(a.yes || '').toLowerCase())) return 'no_explicit_yes';
        return liveGrant(o, a, e, 'readback') ? null : 'no_grant'; // the exact events are checked for the whole batch in apply()
      case 'manual': return source && source.channel === 'manual' ? null : 'not_manual';
      case 'just_finished': {
        if (!d || transition(a.kind, d, o, closed)) return 'not_just_finished';
        if (!c.lastAdvance || c.lastAdvance.from !== e.hole || c.lastAdvance.to !== c.cursor) return 'not_just_finished';
        return c.holeData[e.hole].score == null || H.strokes(H.actsOf(c.holeData[c.cursor])).length ? 'not_just_finished' : null;
      }
      default: return 'no_authority';
    }
  }

  /** A yes covers exactly what was read back: the same events, in order, once each, on the same version of the card. */
  function readbackMismatch(card, events, o) {
    const said = events.filter(e => e.auth && e.auth.kind === 'confirmed');
    if (!said.length) return null;
    const g = o.grants && o.grants[said[0].auth.promptId];
    if (!g || g.type !== 'readback' || said.some(e => e.auth.promptId !== said[0].auth.promptId) || said.length !== events.length) return 'no_grant';
    if (g.version !== card.version) return 'card_changed';
    const want = g.batch || [];
    return want.length === said.length && want.every((d, k) => d === digest(bare(said[k]))) ? null : 'not_what_was_read_back';
  }

  /**
   * Events for the changes decide.js made. The strokes come before the score, because the score closes the hole and
   * play moves on. A change with no authority stays without one, and is rejected: a hole is never assumed.
   */
  function toEvents(changes) {
    const ev = [];
    for (const c of changes) {
      const auth = c.auth || (c.current ? { kind: 'open_hole' } : null), t = { hole: c.hole, ...(auth ? { auth } : {}) };
      if (c.clear) { ev.push({ type: 'ClearHole', ...t, result: !!c.whole }); continue; }
      if (c.playFrom) ev.push({ type: 'PlayFrom', ...t });
      if (c.acts) ev.push({ type: 'WriteActs', ...t, acts: c.acts, ...(c.none ? { none: c.none } : {}) });
      if (c.skip) ev.push({ type: 'SkipHole', ...t }); // closes the hole, so its strokes come first
      if (c.yards != null) ev.push({ type: 'SetYards', ...t, yards: c.yards });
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
    // The open hole the golfer was on when they spoke must still be the open hole.
    if (batch.cursorBefore != null && batch.cursorBefore !== card.cursor) return { status: 'conflict', card, hole: card.cursor };

    const wrong = readbackMismatch(card, batch.events, o);
    if (wrong) return reject(wrong);
    // One identity for the whole round. A stroke already on the card may change hole in one batch, as the same stroke.
    const home = new Map();
    for (const [n, h] of Object.entries(card.holeData)) for (const a of H.actsOf(h)) if (h.acts) home.set(a.id, { hole: Number(n), told: H.told(a) });
    const writes = batch.events.filter(e => e.type === 'WriteActs' && Array.isArray(e.acts)), moved = new Set();
    for (const e of writes) for (const a of e.acts) if (a && home.has(a.id) && home.get(a.id).hole !== e.hole) moved.add(a.id);
    const same = (a) => home.get(a.id).told === H.told(a), heard = batch.source && batch.source.captureId;
    // A new stroke must come from the words being saved now, or from the ones a question was asked about.
    if (heard) for (const e of writes) for (const a of e.acts) if (a && !home.has(a.id) && a.src && a.src.c !== heard && !((e.auth && o.grants && o.grants[e.auth.promptId] || {}).strokes || []).includes(a.id)) return reject('stroke_from_elsewhere');

    const next = clone(card);
    reposition(next, now);
    for (const e of batch.events) {
      // One guard for every writer: each event must carry authority for its hole.
      if (!Number.isInteger(e.hole) || !next.holeData[e.hole]) return reject(e.hole == null ? 'no_authority' : 'hole_range');
      const denied = authorize(next, e, batch.source, { now, grants: o.grants, version: card.version, moved, same });
      if (denied) return reject(denied);
      const err = step(next, e, now);
      if (err) return reject(err);
      reposition(next, now);
    }
    const bad = invariant(next);
    if (bad) return reject(bad);
    const touched = Object.keys(batch.before);
    next.version = card.version + 1;
    next.applied[batch.batchId] = {
      digest: content, version: next.version,
      inverse: { holes: clone(batch.before), cursor: card.cursor, start: card.start, lastAdvance: clone(card.lastAdvance), complete: !!card.complete },
      after: { holes: Object.fromEntries(touched.map(h => [h, clone(next.holeData[h])])), cursor: next.cursor, start: next.start, complete: !!next.complete }
    };
    next.log.push(batch.batchId);
    next.sync.pending.push(batch.batchId);
    const usedGrants = [...new Set(batch.events.map(e => e.auth).filter(a => a && (a.kind === 'answer' || a.kind === 'confirmed')).map(a => a.promptId))];
    return { status: 'applied', card: next, receipt: { batchId: batch.batchId, version: next.version }, usedGrants };
  }

  /**
   * Where play is, worked out from the holes themselves after every event and every Undo: the first open hole in playing
   * order. An Undo that reopens a hole behind puts play back there. With no open hole left the round is complete.
   */
  function reposition(c, now) {
    const to = nextOpen(c, null);
    if (to == null) { c.complete = true; return; }
    if (to !== c.cursor) c.lastAdvance = { from: c.cursor, to, at: now };
    c.cursor = to; c.complete = false;
  }

  function step(c, e) {
    const h = c.holeData[e.hole];
    switch (e.type) {
      case 'RecordResult':
      case 'CorrectResult':
        if (e.type === 'RecordResult' && h.score != null) return 'occupied';
        h.score = e.strokes; delete h.pending; delete h.closed;
        if (h.legacy && H.count(H.actsOf(h)) <= h.score) delete h.legacy;
        return null;
      case 'PendingResult': h.pending = { relative: e.relative }; return null;
      case 'WriteActs': {
        const bad = H.invalid(e.acts); if (bad) return bad;
        const next = H.view(h, e.acts);
        if (next.legacy && !(next.score != null && H.count(e.acts) > next.score)) delete next.legacy;
        for (const k of e.none || []) if (['putts', 'chips', 'penalties'].includes(k) && next[k] == null) next[k] = 0;
        c.holeData[e.hole] = next; return null;
      }
      case 'ClearHole': {
        const { score, pending, closed, legacy, notes, putts, chips, penalties, ...rest } = h;
        c.holeData[e.hole] = H.view(e.result ? rest : { ...rest, ...(score != null ? { score } : {}), ...(pending ? { pending } : {}), ...(closed ? { closed } : {}) }, []); return null;
      }
      // A remark kept for the golfer: never strokes, never closes the hole.
      case 'AddNote':
        if (typeof e.text !== 'string' || !e.text.trim()) return 'bad_note';
        (h.notes = h.notes || []).push(e.text.trim().slice(0, 280)); return null;
      case 'SkipHole': if (isClosed(h)) return 'occupied'; h.closed = true; return null;
      case 'SetYards': if (!(Number.isInteger(e.yards) && e.yards > 0 && e.yards < 1000)) return 'yards'; h.yards = e.yards; return null;
      case 'PlayFrom': if (isClosed(h)) return 'occupied'; c.start = e.hole; return null;
      default: return 'unknown_event';
    }
  }

  /** The card these changes would make, or null when they could not be saved. Permission is not checked: nothing is written. */
  function preview(card, events, now = Date.now()) {
    const next = clone(card);
    reposition(next, now);
    for (const e of events) { if (!next.holeData[e.hole] || step(next, e)) return null; reposition(next, now); }
    return invariant(next) ? null : next;
  }

  function invariant(c) {
    const ids = new Set();
    if (!Number.isInteger(c.cursor) || c.cursor < 1 || c.cursor > c.holes) return 'cursor';
    for (const [n, h] of Object.entries(c.holeData)) {
      const hole = Number(n);
      if (!Number.isInteger(hole) || hole < 1 || hole > c.holes) return 'hole_key';
      if (h.par != null && !(Number.isInteger(h.par) && h.par >= 3 && h.par <= 6)) return 'par';
      if (h.score != null && !(Number.isInteger(h.score) && h.score >= 1 && h.score <= 30)) return 'score';
      for (const k of ['putts', 'chips', 'penalties']) if (h[k] != null && !(Number.isInteger(h[k]) && h[k] >= 0 && h[k] <= 30)) return k;
      // The rule every route obeys: a score is never lower than the strokes known on its hole.
      // A hole an older version left contradicting itself is set apart until its score or strokes are told again.
      if (h.score != null && !h.legacy && H.count(H.actsOf(h)) > h.score) return 'strokes_exceed_score';
      // Nothing may be left waiting on a hole that is finished: it would never be asked about again.
      if (isClosed(h) && !h.legacy && H.waiting(H.actsOf(h))) return 'unplaced_strokes';
      for (const a of h.acts || []) { if (ids.has(a.id)) return 'stroke_in_two_places'; ids.add(a.id); }
      if (h.acts && stable(H.view(h, h.acts)) !== stable(h)) return 'history_mismatch';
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
    if (a.inverse.start !== a.after.start) next.start = a.inverse.start;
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
    next.applied[undoId] = { digest: digest({ undo: batchId }), version: next.version, undoOf: batchId, inverse: { holes: clone(a.after.holes), cursor: card.cursor, start: card.start, lastAdvance: clone(card.lastAdvance), complete: !!card.complete }, after: { holes: clone(a.inverse.holes), cursor: next.cursor, start: next.start, complete: !!next.complete } };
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

  return Object.freeze({ newCard, toEvents, beforeImage, apply, preview, undo, invariant, reconcile, cardDigest, digest, stable, isClosed, nextOpen, totals, holeTotals, holeStats, authorize, mentionsHole, previousHole, EXPLICIT_YES });
});
