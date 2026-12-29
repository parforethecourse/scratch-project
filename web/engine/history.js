/* Voice engine: the history of a hole. One ordered list of actions is the only record of what happened there.
 *
 * action = { id, type: swing|chip|putt|penalty|mulligan, status: counted|replay|unresolved|announced, why?, at, src: {c, q}, club?, details }
 *   counted     a stroke
 *   replay      a mulligan: kept, never a stroke
 *   unresolved  told, but waiting for the golfer: why 'replay' (was that a mulligan?), 'hole' (this hole or the next?),
 *               'next' (the golfer said it was on the next hole; it moves when this hole gets its score) or
 *               'tally' (the strokes and the score told with them disagree) or 'words' (told with words that have no
 *               role, account.js: outside the count, holding up nothing, until "save it" or a yes)
 *   announced   type mulligan only: "taking a mulligan", said before the swing. Not a stroke; the next swing uses it up
 *
 * Shots, putts, chips, penalties, their details and the stroke count are always worked out from that list by view().
 * Nothing else in the engine counts strokes. merge() is the only way new words join the list: it first works out
 * whether they retell actions already there. All functions are pure.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.history = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TYPES = ['swing', 'chip', 'putt', 'penalty', 'mulligan'];
  const COUNTER = { putt: 'putts', chip: 'chips', penalty: 'penalties' };
  const TEXT = ['strike', 'lie', 'miss', 'side', 'fromLie', 'kind', 'missed'], NUM = ['pinFt', 'pinYd', 'fromYd', 'aboutYd'];
  const clone = (v) => v == null ? v : JSON.parse(JSON.stringify(v));

  /** How a stroke was struck and where it finished. Closed keys and types: anything else is dropped. */
  function detail(s) {
    const o = {};
    for (const k of TEXT) if (typeof s[k] === 'string' && s[k] && s[k].length <= 24) o[k] = s[k];
    for (const k of NUM) if (typeof s[k] === 'number' && s[k] >= 0 && s[k] < 1000) o[k] = s[k];
    if (s.holed === true) o.holed = true;
    return o;
  }
  const distance = (s) => s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {};
  const counted = (acts) => acts.filter(a => a.status === 'counted');
  const count = (acts) => counted(acts).length;
  /** Strokes waiting on a question. Those held for their words are only listed when asked for by name. */
  const unresolved = (acts, why) => acts.filter(a => a.status === 'unresolved' && (why ? a.why === why : a.why !== 'words'));
  /** Everything that was hit, whatever its status. */
  const strokes = (acts) => acts.filter(a => a.type !== 'mulligan');
  const announced = (acts) => acts.find(a => a.type === 'mulligan') || null;
  /** Is anything on this hole still waiting for the golfer? A closed hole may not have any. */
  const waiting = (acts) => acts.some(a => a.status === 'unresolved' || a.status === 'announced');

  /** The hole's actions. A hole saved before actions existed is converted from its shots and counters. */
  function actsOf(h) {
    if (!h) return [];
    if (Array.isArray(h.acts)) return clone(h.acts);
    const out = [], put = (type, o) => out.push({ id: `old-${out.length + 1}`, type, status: 'counted', at: 0, ...o });
    for (const s of h.shots || []) { const { mulligan, club, ...rest } = s; put(club === 'Putter' ? 'putt' : 'swing', { club: club ?? null, ...rest, ...(mulligan ? { status: 'replay' } : {}) }); }
    for (const [type, n, log] of [['penalty', h.penalties], ['chip', h.chips, h.chipLog], ['putt', h.putts, h.puttLog]]) for (let k = 0; k < (n || 0); k++) put(type, (log && log[k]) || {});
    return out;
  }

  /** The hole as the rest of the app reads it. `h` keeps its par, score, notes; everything about strokes is replaced. */
  function view(h, acts) {
    const { shots, putts, chips, penalties, puttLog, chipLog, waiting, acts: _, ...rest } = h || {};
    const own = acts.filter(a => a.status !== 'unresolved' && a.type !== 'mulligan'), of = (type) => own.filter(a => a.type === type && a.status === 'counted');
    const out = { ...rest, shots: own.filter(a => a.type === 'swing' || (a.status === 'replay' && a.type === 'chip')).map(shotView) };
    for (const type of ['putt', 'chip', 'penalty']) {
      const list = of(type), key = COUNTER[type];
      if (list.length && !list.some(a => a.loose)) out[key] = list.length;
      else if (h && h[key] === 0 && !list.length) out[key] = 0; // "no putts" was said
    }
    const pl = of('putt').map(puttView), cl = of('chip').map(chipView);
    if (pl.some(p => p.from != null) || of('putt').some(a => a.made != null && !a.madeGuess)) out.puttLog = pl;
    if (cl.some(c => Object.keys(c).length)) out.chipLog = cl;
    const wait = acts.filter(a => a.status === 'unresolved');
    if (wait.length) out.waiting = wait.map(a => ({ ...shotView(a), type: a.type, why: a.why }));
    if (acts.length) out.acts = clone(acts);
    return out;
  }
  const shotView = (a) => ({ club: a.club ?? null, ...distance(a), ...(a.status === 'replay' ? { mulligan: true } : {}), ...detail(a) });
  const puttView = (a) => ({ ...(a.from != null ? { from: a.from } : {}), ...(a.made != null ? { made: a.made } : {}), ...(a.fromGuess ? { inferred: true } : {}) });
  const chipView = (a) => ({ ...(a.club ? { club: a.club } : {}), ...distance(a), ...detail(a) });

  /** What follows from the order: sand after a bunker, a first putt from where the ball stopped, a miss before another putt. */
  function derive(acts) {
    const live = acts.filter(a => a.status !== 'replay' && a.type !== 'mulligan' && a.why !== 'words');
    live.forEach((a, k) => {
      const p = live[k - 1];
      if ((a.type === 'swing' || a.type === 'chip') && a.fromGuess) { delete a.fromLie; delete a.fromGuess; }
      if (a.type === 'swing' && p && ['swing', 'chip'].includes(p.type) && p.lie === 'bunker' && !a.fromLie) { a.fromLie = 'bunker'; a.fromGuess = true; if (!a.club) a.kind = 'sand'; }
      if (a.type !== 'putt') return;
      if (a.fromGuess) { delete a.from; delete a.fromGuess; }
      if (a.madeGuess) { delete a.made; delete a.madeGuess; }
      if (a.from == null && p && !a.doubt) { const v = p.type === 'putt' ? p.leave : p.pinFt; if (v != null) { a.from = v; a.fromGuess = true; } } // doubt: its distance clashed with the one before, so none is guessed
      const next = live[k + 1];
      if (a.made == null && next && next.type === 'putt') { a.made = false; a.madeGuess = true; }
      if (a.made == null && !next && a.stated) { a.made = true; a.madeGuess = true; }
    });
    return acts;
  }

  // ---- joining new words to the list
  const same = (a, b) => a.type === b.type && (a.club ?? null) === (b.club ?? null);
  const near = (a, b) => a.type === b.type && (same(a, b) || a.club == null || b.club == null);
  function fill(a, b) { // b was told later: it adds to a, and corrects a number told again
    const o = { ...a };
    for (const [k, v] of Object.entries(b)) if (v != null && !['id', 'type', 'status', 'why', 'at', 'src', 'index', 'stated', 'loose', 'again'].includes(k)) { o[k] = v; if (k === 'from') delete o.fromGuess; if (k === 'made') delete o.madeGuess; if (k === 'fromLie') delete o.fromGuess; }
    if (b.stated) o.stated = true;
    return o;
  }

  /**
   * Do these new actions retell the ones on the hole? They do when they start with the same strokes in the same order
   * and either something was added that closes the story (a score, putts) or a distance is repeated exactly.
   * One swing said twice on its own is not a retelling, however alike the two are: only the golfer knows, so it is asked.
   * Returns the joined list and whether a distance proved it, or null.
   */
  function retell(acts, items, closes) {
    const live = counted(acts).filter(a => a.type !== 'penalty'), told = items.filter(a => a.type !== 'penalty');
    if (!live.length || !told.length || told[0].type !== 'swing' || live[0].type !== 'swing' || told.some(a => a.again)) return null;
    if (!closes && told.length === 1) return null;
    let k = 0, exact = 0; const pairs = new Map();
    for (const a of live) {
      const b = told[k]; if (!b) break;
      if (!(k === 0 ? same(a, b) : near(a, b))) return null;
      if (a.total != null && b.total != null && Math.abs(a.total - b.total) > 25) return null;
      if (a.total != null && a.total === b.total) exact++;
      pairs.set(a.id, b); k++;
    }
    const swings = (l) => l.filter(a => a.type === 'swing').length;
    if (swings(live) > swings(told) && !closes) return null;
    if (!closes && exact < swings(live)) return null;
    const joined = acts.map(a => pairs.has(a.id) ? fill(a, pairs.get(a.id)) : a);
    const used = new Set(pairs.values()), pen = counted(acts).filter(a => a.type === 'penalty').length;
    let skipPen = pen; // penalties already logged are retold too
    const rest = items.filter(b => !used.has(b) && !(b.type === 'penalty' && skipPen-- > 0));
    return { acts: [...joined, ...rest], exact: exact > 0, repeats: [...used].filter(b => b.type === 'swing').map(b => b.id) };
  }

  /**
   * "Two putts", then the whole hole from the tee: the putts already there are in the new telling. They keep their identity
   * and details and take their place in the order. Null when the hole already has a swing or the telling has fewer.
   */
  function complete(acts, items) {
    const live = counted(acts), of = (l, t) => l.filter(a => a.type === t);
    if (!live.length || live.some(a => a.type === 'swing') || !items.some(a => a.type === 'swing') || items.some(a => a.again)) return null;
    if (['putt', 'chip', 'penalty'].some(t => of(live, t).length > of(items, t).length)) return null;
    const left = { putt: of(live, 'putt'), chip: of(live, 'chip'), penalty: of(live, 'penalty') };
    return [...acts.filter(a => !live.includes(a)), ...items.map(b => { const a = left[b.type] && left[b.type].shift(); return a ? fill(a, b) : b; })];
  }

  /**
   * Join told items to a hole.
   * memo: { items: action[] (in spoken order), totals: {putts?, chips?, penalties?} counts said as a number,
   *         indexed: [{type:'putt', index, from?, made?}], closes: a score was said, fix: this is a correction }
   * `repeats` lists swings that were counted a second time only because the score needs them. A score cannot prove
   * that; the caller must have the golfer confirm it. noRepeat: the golfer said it was the same swing.
   * @returns {{acts:any[], retold:boolean, repeats?:string[]} | {conflict:string, said:number, have:number}}
   */
  function merge(h, memo, score, { noRepeat = false } = {}) {
    let acts = actsOf(h), retold = false, repeats = null;
    const items = memo.items || [];
    const again = memo.fix ? null : retell(acts, items, memo.closes || items.some(a => a.type === 'putt')), added = count([...acts, ...items]);
    let whole = memo.fix || !memo.closes ? null : complete(acts, items); // only a telling that ends the hole
    if (whole && added === score && count(whole) !== score) whole = null;
    if (whole) { acts = whole; retold = true; }
    else if (again) {
      const added = [...acts, ...items];
      // The same club and distance is the same swing. Without a distance two readings fit, and only one reaches the score.
      if (!again.exact && !noRepeat && again.repeats.length && score != null && count(added) === score && count(again.acts) !== score) { acts = added; repeats = again.repeats; }
      else { acts = again.acts; retold = true; }
    } else {
      const clear = new Set(); // "two putts" after putts already logged is the whole number, not two more
      if (!items.some(a => a.type === 'swing')) for (const type of ['putt', 'chip', 'penalty']) {
        const said = memo.totals && memo.totals[COUNTER[type]]; if (said == null) continue;
        const have = counted(acts).filter(a => a.type === type); if (!have.length) continue;
        clear.add(type);
        const told = items.filter(a => a.type === type);
        if (said < have.length && !memo.fix) return { conflict: COUNTER[type], said, have: have.length };
        have.slice(said).forEach(a => acts.splice(acts.indexOf(a), 1));
        have.slice(0, said).forEach((a, k) => { delete a.loose; a.stated = true; if (told[k]) Object.assign(a, fill(a, told[k])); });
        acts.push(...told.slice(have.length));
      }
      acts.push(...items.filter(a => !clear.has(a.type)));
    }
    for (const x of memo.indexed || []) {
      const { index, ...one } = x;
      const putts = () => acts.filter(a => a.type === 'putt' && a.status !== 'replay');
      while (putts().length < index) acts.push({ ...clone(one), id: `${one.id}-${putts().length + 1}`, from: undefined, made: undefined, status: one.status });
      const a = putts()[index - 1]; Object.assign(a, fill(a, one));
    }
    return { acts: derive(acts.map(({ again, ...a }) => clone(a))), retold, ...(repeats ? { repeats } : {}) };
  }

  /** What was told about a stroke, without its status, its record keeping and anything derive() worked out from the order. */
  function told(a) {
    const { id, status, why, at, src, stated, loose, fromGuess, madeGuess, ...x } = a;
    if (fromGuess) { delete x.from; delete x.fromLie; if (!x.club) delete x.kind; }
    if (madeGuess) delete x.made;
    return JSON.stringify(x, Object.keys(x).sort());
  }
  /** What changed between two lists: strokes added, removed, altered (club, distance, details) or settled (status). */
  function diff(before, after) {
    const was = new Map(before.map(a => [a.id, a])), now = new Map(after.map(a => [a.id, a]));
    return { added: after.filter(a => !was.has(a.id)), removed: before.filter(a => !now.has(a.id)),
      altered: after.filter(a => was.has(a.id) && told(a) !== told(was.get(a.id))),
      settled: after.filter(a => was.has(a.id) && was.get(a.id).status !== a.status) };
  }

  // ---- cards saved by an older version
  const SCHEMA = 2;
  /**
   * One hole from an older version, as actions. "Chipped with sand wedge" was stored there as a swing and a chip. Where
   * the strokes come to more than the score, a wedge beside a chip that says no club of its own is that chip. A hole
   * that still contradicts itself keeps its old fields and is marked, so it can be read, and fixed by a new score.
   */
  function convert(h, hole) {
    if (!h || h.legacy) return h;
    let acts = actsOf(h).map((a, k) => /^old-\d+$/.test(a.id) ? { ...a, id: `old-${hole}-${k + 1}` } : a);
    const over = () => h.score != null && count(acts) > h.score;
    for (const a of over() ? acts.filter(x => x.type === 'chip' && !x.club) : []) {
      const w = [...acts].reverse().find(x => x.type === 'swing' && x.status === 'counted' && /wedge/i.test(x.club || ''));
      if (!w || !over()) break;
      const { type, id, ...rest } = w; Object.assign(a, { ...rest, ...JSON.parse(told(a)) }); acts = acts.filter(x => x !== w);
    }
    if (over() || (waiting(acts) && (h.score != null || h.pending || h.closed))) return { ...h, legacy: true };
    return acts.length ? view(h, derive(acts)) : h;
  }
  /** The whole card, once. The saved undo steps are converted the same way, so Undo still matches what is on the card. */
  function migrate(card) {
    if (!card || (card.schema || 1) >= SCHEMA) return card;
    const c = clone(card), all = (holes) => { for (const n of Object.keys(holes || {})) holes[n] = convert(holes[n], Number(n)); };
    all(c.holeData);
    for (const a of Object.values(c.applied || {})) { all(a.inverse && a.inverse.holes); all(a.after && a.after.holes); }
    c.schema = SCHEMA;
    return c;
  }

  /** Null, or why a list is not a valid history. */
  function invalid(acts) {
    if (!Array.isArray(acts) || acts.length > 60) return 'acts';
    const ids = new Set();
    for (const a of acts) {
      if (!a || typeof a.id !== 'string' || !a.id || ids.has(a.id)) return 'act_id';
      ids.add(a.id);
      if (!TYPES.includes(a.type) || !['counted', 'replay', 'unresolved', 'announced'].includes(a.status) || (a.type === 'mulligan') !== (a.status === 'announced')) return 'act_type';
      if (a.status === 'unresolved' && !['replay', 'hole', 'next', 'tally', 'words', 'which'].includes(a.why)) return 'act_why'; // which: kept aside, its hole not known yet
      if (!(a.club == null || typeof a.club === 'string')) return 'shot';
      if (a.total != null && !(a.total > 0 && a.total < 1000)) return 'shot';
    }
    return acts.filter(a => a.type === 'mulligan').length > 1 ? 'act_type' : null;
  }

  return Object.freeze({ TYPES, COUNTER, SCHEMA, actsOf, view, derive, merge, retell, count, counted, unresolved, strokes, announced, waiting, told, diff, migrate, invalid, detail, clone });
});
