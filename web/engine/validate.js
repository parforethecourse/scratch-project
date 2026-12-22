/* Voice engine, layer 2: context validation (QA-007 architecture).
 *
 * analyze.js (layer 1) reports what was said, with evidence on each fact. This layer decides, from that evidence
 * alone, whether each fact is a report of the golfer's own shot in this round:
 *   - mood:       a fact in a clause about another round or imagined play is not a report ("I can make par",
 *                 "I made par that round", "imagine I made par");
 *   - action:     a club the golfer owns, bought or lost is not a swing ("I bought a new driver");
 *   - sound:      a score heard only through a sound match on an everyday word ("I got a pear", "a buggy for the
 *                 day") has no authority unless something else in the capture is golf: a hole, a club, a count,
 *                 or the word said on its own ("Boogie.");
 *   - capture:    speech captured on a hole that has since closed never becomes an unnamed shot on the new hole.
 * Dropped facts are listed in frame.dropped. A capture left with no facts is silent: never a question.
 * Who the fact belongs to (self / other / group) is evidence from layer 1 (frame.subjects); the policy keeps
 * other golfers out. Which hole and whether a write is allowed are decided by the policy and the reducer (layer 3).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.validate = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FACT_KEYS = ['results', 'putts', 'chips', 'chipMentions', 'penalties', 'shots', 'putterSwings'];
  const EXPLICIT_YES = new Set(['yes', 'yeah', 'yep', 'yup', 'yea', 'ya', 'correct', "that's right", 'thats right', 'confirmed',
    'confirm', 'affirmative', 'save it', 'log it', 'record it', 'exactly']);

  function clauseOf(frame, f) {
    if (f.at != null && frame.tokens[f.at]) return frame.tokens[f.at].clause;
    const tok = frame.tokens.find(t => t.seg === f.seg);
    return tok ? tok.clause : -1;
  }

  function hasFacts(f) { return FACT_KEYS.some(k => (f[k] || []).length); }

  /** @returns the frame with facts that are not reports of this shot removed, and frame.dropped explaining why. */
  function validate(frame) {
    if (!frame || frame.validated) return frame;
    const f = { ...frame, dropped: [], validated: true };
    for (const k of FACT_KEYS) f[k] = [...(frame[k] || [])];
    const drop = (k, keep, reason) => {
      const before = f[k];
      f[k] = before.filter(keep);
      for (const x of before) if (!f[k].includes(x)) f.dropped.push({ fact: k, reason, quote: x.quote && x.quote.text });
    };

    // Mood: another round or imagined play, clause by clause ("Bogey. I can make par next time" keeps the bogey).
    const moodClauses = new Map((frame.moods || []).map(m => [m.clause, m.kind]));
    if (moodClauses.size) for (const k of FACT_KEYS) drop(k, x => !moodClauses.has(clauseOf(frame, x)), 'mood');

    // Action: owning a club is not hitting it.
    drop('shots', sh => sh.verb !== 'possession', 'possession');

    // Sound: a score heard only through an everyday word needs independent golf context.
    const slips = (frame.soundAlike || []).filter(s => s.cls === 'result' && s.everyday);
    if (slips.length) {
      // "Boogie." said on its own is a score report; "I got a pear" has an everyday reading and nothing golf.
      const content = frame.tokens.filter(t => !t.p && !['ok', 'okay', 'so', 'well', 'um', 'uh', 'oh', 'ugh', 'man', 'yeah', 'and'].includes(t.t));
      const context = frame.holes.length || f.shots.length || f.putts.length || f.chips.length || f.penalties.length || f.chipMentions.length || content.length <= 1;
      if (!context) drop('results', r => !slips.some(s => r.quote && s.outAt >= r.quote.s && s.outAt < r.quote.e), 'sound_only');
    }
    return f;
  }

  /**
   * Capture check, before any shot-order question: words captured while an earlier hole was open, which has
   * closed since, carry no unnamed authority. Returns a reason to drop the decision silently, or null.
   */
  function staleCapture(c, card, decision) {
    if (!c || c.cursorAtCapture == null || c.cursorAtCapture === card.cursor) return null;
    const h = card.holeData[c.cursorAtCapture];
    const closed = !!h && (h.score != null || h.pending != null || h.closed === true);
    if (!closed) return null;
    const unnamed = (decision.changes || []).filter(ch => ch.current);
    if (!unnamed.length || unnamed.some(ch => ch.strokes != null || ch.relative != null)) return null;
    return 'captured_on_closed_hole';
  }

  /** An explicit yes from the closed set. "right", "sure", "ok" are not one. */
  function explicitYes(frame) {
    const w = frame && frame.leadingAffirm && !frame.leadingAffirm.exclaim ? String(frame.leadingAffirm.quote.text).toLowerCase() : null;
    return w && EXPLICIT_YES.has(w) ? w : null;
  }

  /**
   * Answer to "Was that a mulligan?": true (a replay, not a stroke), false (it counts) or null (not an answer).
   * Polarity is bound to the mulligan word: "not a mulligan" and "no breakfast ball, it counts" are false.
   */
  function mulliganAnswer(frame, text, SEQ) {
    const m = frame.mulligans || [];
    if (m.some(x => x.negated)) return false;
    if (frame.leadingDeny) return false;
    if (SEQ.saysCounts(text)) return false;
    if (m.length || SEQ.saysMulligan(text)) return true;
    if (explicitYes(frame)) return true;
    if (SEQ.staysOnHole(text)) return false;
    return null;
  }

  return Object.freeze({ validate, staleCapture, explicitYes, mulliganAnswer, hasFacts, EXPLICIT_YES });
});
