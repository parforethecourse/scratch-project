/* Voice engine: what a save changes, worked out from the card before and the card after. Nothing else is allowed to
 * describe a change: the read-back, the receipt and the words after Undo all come from here, so a yes can only ever
 * cover what was said out loud. Pure.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./history.js') : root.ScratchVoice.history, node ? require('./speech.js') : root.ScratchVoice.speech);
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.delta = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, SP) {
  'use strict';

  /** Per hole that changed: its strokes by what happened to them, and its result. Moves are matched across the round. */
  function between(before, after) {
    const home = new Map(), out = [];
    for (const [n, h] of Object.entries(before.holeData)) for (const a of H.actsOf(h)) home.set(a.id, Number(n));
    const now = new Map(); for (const [n, h] of Object.entries(after.holeData)) for (const a of H.actsOf(h)) now.set(a.id, Number(n));
    for (const n of Object.keys(after.holeData).map(Number)) {
      const was = before.holeData[n] || {}, is = after.holeData[n], a = H.actsOf(was), b = H.actsOf(is), d = H.diff(a, b);
      const c = { hole: n, par: is.par ?? null, was: a, is: b, added: d.added.filter(x => !home.has(x.id)), movedIn: d.added.filter(x => home.has(x.id)),
        removed: d.removed.filter(x => !now.has(x.id)), movedOut: d.removed.filter(x => now.has(x.id)), settled: d.settled, altered: d.altered.filter(x => !d.settled.includes(x)),
        score: is.score !== was.score ? { from: was.score ?? null, to: is.score ?? null } : null,
        pending: JSON.stringify(is.pending) !== JSON.stringify(was.pending) ? is.pending || null : undefined,
        counts: Object.values(H.COUNTER).filter(k => is[k] !== was[k] && is[k] === 0), closed: !!is.closed !== !!was.closed ? !!is.closed : undefined };
      if (c.score || c.pending !== undefined || c.counts.length || c.closed !== undefined || ['added', 'movedIn', 'removed', 'movedOut', 'settled', 'altered'].some(k => c[k].length)) out.push(c);
    }
    return out;
  }

  const ORD = ['', '', 'second', 'third', 'fourth', 'fifth', 'sixth'];
  const swing = (a) => ({ club: a.club ?? null, ...(a.total != null ? { total: a.total } : {}), ...(a.status === 'replay' ? { mulligan: true } : {}), ...H.detail(a) });
  const many = (n, word) => n === 1 ? word : `${n} ${word === 'penalty' ? 'penalties' : word + 's'}`;
  const list = (l) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;

  /** Swings by club, then how many chips, penalties and putts: "5 Wood 203, Sand Wedge and 2 putts". */
  function name(acts) {
    const out = acts.filter(a => a.type === 'swing').map(a => SP.describeShot(swing(a)));
    for (const type of ['chip', 'penalty', 'putt']) { const n = acts.filter(a => a.type === type).length; if (n) out.push(many(n, type)); }
    return list(out);
  }

  /** One hole's change as a list of phrases. Every stroke that was added, moved, altered, freed, held or removed is in one of them. */
  function phrases(c) {
    const out = [], here = (a) => a.status === 'counted' || a.status === 'replay';
    // A score that settles strokes that were waiting is said with every stroke of the hole, so the count can be checked by ear.
    const seen = c.is.filter(here), fresh = c.score && c.settled.some(here) ? seen : [...c.added, ...c.movedIn, ...c.settled].filter(here);
    // Swings in playing order. The same club again is always called a repeat, so nobody approves one without hearing it.
    for (const a of seen.filter(x => x.type === 'swing' && fresh.includes(x))) {
      const nth = a.club && a.status !== 'replay' ? seen.slice(0, seen.indexOf(a) + 1).filter(x => x.type === 'swing' && x.club === a.club).length : 1;
      out.push((nth > 1 ? `a ${ORD[nth] || nth + 'th'} ` : '') + SP.describeShot(swing(a)));
    }
    for (const type of ['chip', 'penalty', 'putt']) {
      const add = fresh.filter(a => a.type === type), all = seen.filter(a => a.type === type && a.status === 'counted'); if (!add.length) continue;
      const told = type === 'putt' ? SP.describePutts(add) : type === 'chip' && add.length === 1 ? SP.describeChip(add[0]) : '';
      const free = add.filter(a => a.status === 'replay').length, more = all.length > add.length - free;
      const loose = type === 'putt' && all.some(a => a.loose); // "tapped in for bogey": a putt, not how many there were
      out.push((loose ? `at least ${add.length} putt${add.length > 1 ? 's' : ''}` : c.score && !more && !free ? `${add.length} ${type === 'penalty' ? add.length === 1 ? 'penalty' : 'penalties' : add.length === 1 ? type : type + 's'}` : more ? `${add.length === 1 ? 'another ' + type : add.length + ' more ' + type + 's'}, ${all.length} in all` : many(add.length, type)) + (free ? ' mulligan' : '') + told);
    }
    for (const k of c.counts) out.push(`no ${k}`);
    for (const a of c.altered) out.push(...altered(a, c.was.find(x => x.id === a.id), c));
    if (c.removed.some(a => a.type === 'mulligan') && !fresh.some(a => a.status === 'replay')) out.push('no mulligan');
    const none = c.removed.filter(a => a.why === 'words'); if (none.length) out.push(`left out ${name(none)}`);
    const off = c.removed.filter(a => a.type !== 'mulligan' && a.why !== 'words'); if (off.length) out.push(`took off ${name(off)}`);
    // Strokes that moved are named on the hole they went to.
    const held = [...c.added, ...c.movedIn, ...c.settled].filter(a => a.status === 'unresolved'); if (held.length) out.push(`holding ${name(held)}`);
    if (c.added.some(a => a.type === 'mulligan')) out.push('next swing is a mulligan');
    return out;
  }
  function altered(a, was, c) {
    if (a.type === 'swing' && a.pinYd !== was.pinYd && a.pinYd != null && ['club', 'total', 'lie', 'miss', 'pinFt', 'strike'].every(k => a[k] === was[k])) return [`${a.pinYd} left after ${a.club || 'that shot'}`];
    if (a.type === 'swing' && was.total == null && a.total != null && a.club && ['club', 'lie', 'miss', 'pinFt', 'strike'].every(k => a[k] === was[k])) return [`added ${a.total}${a.unit === 'm' ? ' meters' : ''} to your ${a.club}`];
    if (a.type === 'swing') return [a.club && !was.club ? `that shot was ${SP.describeShot(swing(a))}` : a.club !== was.club ? `${SP.describeShot(swing(a))}, not ${was.club || 'a shot'}` : `${a.club || 'last shot'} now${SP.describeShot({ ...swing(a), club: ' ', kind: undefined }).replace(/\s+/g, ' ').replace(/\s$/, '') || ' plain'}`];
    if (a.type === 'putt') { const d = SP.describePutts([a]).replace(/^, /, ''); return [d ? `putt ${d}` : a.made ? 'putt made' : 'putt missed']; }
    return [`${a.type}${a.type === 'chip' ? SP.describeChip(a) : ''}`];
  }

  /** The whole change in one breath. The result comes first, then the strokes, then the hole when there was no result. */
  function speak(changes) {
    const all = changes.map(c => {
      const bits = phrases(c), head = c.score && c.score.to != null ? SP.result(c.score.to, c.par, c.hole) + (c.score.from != null ? ` instead of ${c.score.from}` : '')
        : c.score ? `score ${c.score.from} taken off hole ${c.hole}` : c.pending ? SP.pendingResult(c.pending.relative, c.hole) : null;
      const text = [head, ...bits].filter(Boolean).join(', ');
      if (!text) return null;
      return cap(text) + (head || markOnly(c) ? '' : ` on hole ${c.hole}`);
    }).filter(Boolean);
    return all.join('. ');
  }
  const strokesIn = (c) => [...c.added, ...c.movedIn, ...c.settled, ...c.altered, ...c.removed];
  const plain = (c) => !c.score && c.pending === undefined && !c.counts.length && c.closed === undefined;
  /** Only an early mulligan call came or went. */
  const markOnly = (c) => plain(c) && strokesIn(c).every(a => a.type === 'mulligan');
  /** Nothing was settled: strokes held for a question, or a mulligan call. "Saved" would say too much. */
  const onlyWaiting = (changes) => changes.every(c => plain(c) && strokesIn(c).every(a => a.type === 'mulligan' || a.status === 'unresolved') && c.altered.every(a => a.why === 'words'));
  const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;

  return Object.freeze({ between, speak, onlyWaiting, phrases, name });
});
