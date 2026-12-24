/* Voice engine: evidence. Is each fact a report of this golfer's own finished action in this round?
 *
 * analyze.js cuts the words into statements: one subject and what is said about it. "Yesterday I made bogey but today I
 * made par" is two, so one cannot spoil or vouch for the other. For each fact this file asks, of its own statement only:
 *   who       the golfer, someone else, a group, or nobody named
 *   when      this round, or another day or place
 *   happened  done, or imagined, planned, practised, owned
 * A fact that fails is dropped and listed in frame.dropped. Nothing left means silence, never a question.
 * Answers ("yes", "that was a mulligan") are held to the same tests.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./lexicon.js') : root.ScratchVoice.lexicon);
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.evidence = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L) {
  'use strict';
  const FACTS = ['results', 'putts', 'chips', 'chipMentions', 'penalties', 'shots', 'putterSwings', 'indexedPutts'];
  const YES = new Set(['yes', 'yeah', 'yep', 'yup', 'yea', 'ya', 'correct', "that's right", 'thats right', 'confirmed', 'confirm', 'affirmative', 'save it', 'log it', 'record it', 'exactly']);
  const words = (frame) => frame.tokens.filter(t => !t.p);

  const who = (frame, f) => frame.subjects[statementOf(frame, f)] || 'implicit';
  function statementOf(frame, f) {
    const t = (f.at != null && frame.tokens[f.at]) ||  (f.quote && frame.tokens.find(x => x.s >= f.quote.s)) || frame.tokens.find(x => x.seg === f.seg);
    return t ? t.stmt : -1;
  }
  const hasFacts = (f) => FACTS.some(k => (f[k] || []).length);

  function check(frame) {
    if (!frame || frame.checked) return frame;
    const f = { ...frame, dropped: [], checked: true };
    for (const k of FACTS) f[k] = [...(frame[k] || [])];
    const drop = (keys, bad, reason) => { for (const k of keys) f[k] = f[k].filter(x => { const b = bad(x, k); if (b) f.dropped.push({ fact: k, reason, quote: x.quote && x.quote.text }); return !b; }); };
    const elsewhere = new Set((frame.moods || []).map(m => m.stmt));
    if (elsewhere.size) {
      drop(FACTS, x => elsewhere.has(statementOf(frame, x)), 'mood');
      f.mulligans = frame.mulligans.map(m => elsewhere.has(frame.tokens[m.at].stmt) ? { ...m, elsewhere: true } : m);
    }
    // Words around someone else's shot, or another day's, raise no doubt about this golfer's own.
    const theirs = new Set([...elsewhere, ...Object.keys(frame.subjects).filter(k => frame.subjects[k] === 'other').map(Number)]);
    if (theirs.size) for (const k of ['holes', 'futures', 'history', 'locations', 'unexplained', 'hedges', 'times', 'aggregate', 'correction']) f[k] = (frame[k] || []).filter(x => !theirs.has(statementOf(frame, x)));
    if (theirs.size) f.requiresTarget = !!(f.history.length || f.locations.length || f.times.length || f.deictic === 'ambiguous' || f.correction.length || f.unexplained.length);
    drop(['shots'], s => s.verb === 'possession', 'possession');
    // A golf word guessed from the sound of an everyday word ("I got a pear", "two pots") is not evidence. It counts when
    // it is all that was said ("Boogie."), or, for a stroke word, when something else in the words is plainly golf.
    const slips = (frame.soundAlike || []).filter(s => s.everyday && s.cls !== 'club_kind'), inside = (x, s) => x.quote && s.outAt >= x.quote.s && s.outAt < x.quote.e;
    if (slips.length && words(frame).filter(t => !L.INTERJECTIONS.has(t.t)).length > 1) {
      const heard = (x) => !slips.some(s => inside(x, s)), sure = f.shots.some(x => x.club && x.club !== 'Putter' && (x.total != null || !slips.some(s => s.cls === 'club' && inside(x, s)))) || ['results', 'putts', 'chips', 'chipMentions', 'penalties'].some(k => f[k].some(heard));
      drop(FACTS, x => slips.some(s => (s.cls === 'result' || !sure) && inside(x, s)), 'sound_only');
    }
    return f;
  }

  /** Only the "yes" or "no" at the front of an answer. Who and when still come from the whole sentence. */
  function leadOnly(f) {
    const lead = (f.leadingAffirm || f.leadingDeny), end = lead ? lead.quote.e : 0;
    const none = Object.fromEntries(FACTS.map(k => [k, []]));
    return { ...f, ...none, mulligans: [], correction: [], tokens: f.tokens.filter(t => t.p || t.s < end), text: lead ? lead.quote.text : '' };
  }
  function withoutLead(f) { return { ...f, leadingDeny: null, leadingAffirm: null, correction: f.correction.filter(x => !x.leading) }; }

  const GLUE = new Set(['it', "it's", 'its', 'that', "that's", 'thats', 'this', 'was', 'is', 'a', 'an', 'the', 'i', "i'm", 'did', 'please', 'just', 'one', 'that one', 'on', 'to', 'so', 'and', 'well', 'made', 'got', 'had', 'took', 'taking', 'take', 'call', 'calling', 'count', 'as', 'my', 'me', 'for', 'again', 'hit', 'of', 'strokes', 'stroke', 'save']);
  /** Is this yes nothing but a yes (with the value read back, if any)? "Yes but cancel" and "yes that was his" are not. */
  function plainYes(frame, change) {
    if (frame.question) return false;
    if (Object.values(frame.subjects).some(s => !['self', 'implicit'].includes(s)) || (frame.moods || []).length) return false;
    for (const t of words(frame)) {
      if (YES.has(t.t) || GLUE.has(t.t) || L.INTERJECTIONS.has(t.t) || t.num != null) continue;
      const r = frame.results.find(x => frame.tokens[x.at] === t);
      if (r && change.strokes != null && (r.kind === 'strokes' ? r.value === change.strokes : change.par != null && change.par + r.value === change.strokes)) continue;
      return false;
    }
    return !frame.holes.some(h => h.hole !== change.hole);
  }

  /**
   * Answer to "Was that a mulligan?": true (free), false (it counts), 'unclear' (ask once more), null (not an answer).
   * Free needs a clear yes about this golfer's own shot, here and now, with nothing in the sentence that could undo it.
   */
  function mulligan(frame, SEQ) {
    const text = frame.text, own = Object.values(frame.subjects).every(s => ['self', 'implicit'].includes(s)) && !frame.othersNamed;
    const real = own && !(frame.moods || []).length && !frame.futures.length;
    const lead = frame.leadingAffirm && !frame.leadingAffirm.exclaim ? String(frame.leadingAffirm.quote.text).toLowerCase() : null, casual = lead || words(frame).every(t => ['ok', 'okay'].includes(t.t));
    const says = frame.mulligans.some(m => !m.negated) || SEQ.saysMulligan(text), denies = frame.mulligans.some(m => m.negated) || SEQ.saysCounts(text);
    if (frame.question) return null;
    if (frame.leadingDeny) return says && !denies && real ? 'unclear' : false;
    if (!real) return lead ? 'unclear' : null;
    if (denies) return false;
    const extra = !frame.mulligans.some(m => m.said) && words(frame).some(t => !YES.has(t.t) && !GLUE.has(t.t) && !L.INTERJECTIONS.has(t.t) && !L.MULLIGAN_WORDS.has(t.t) && t.role !== 'club' && !L.NAMED_CLUBS[t.t] && !["doesn't", "didn't", 'mully', 'does', 'not'].includes(t.t));
    if (says) return extra ? 'unclear' : true;
    if (frame.results.length || frame.shots.length || frame.putts.length || frame.chipMentions.length || frame.putterSwings.length) return null;
    if (casual) return YES.has(lead) && !extra ? true : 'unclear';
    return SEQ.staysOnHole(text) ? false : null;
  }

  return Object.freeze({ check, who, statementOf, hasFacts, withoutLead, leadOnly, plainYes, mulligan });
});
