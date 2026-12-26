// @ts-check
/**
 * Shot-order model (Ben, 2026-12-20). On one hole a golfer's clubs get shorter: driver, then irons, then wedges,
 * then putter. Every shot is logged on the current hole unless the order breaks that pattern, which usually means
 * the golfer finished the hole without reporting the score:
 *   - a clearly longer club than the last one on this hole (more than one club longer), or
 *   - any full club after putts were recorded on this hole.
 * Typical carries are for comparing clubs only; they are never saved and need not match any golfer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.ScratchVoice = root.ScratchVoice || {}).sequence = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** One club is about 10 yards; a club this much longer than the last one still fits one hole (layup, then a longer approach). */
  const ONE_CLUB = 10;
  /** "A much longer club" (Ben): three clubs or more. A 5 iron and then a 3 iron is an ordinary long hole. */
  const MUCH_LONGER = 30;
  /** Carry at or above which a club is a full swing club (about a 9 iron and longer). */
  const FULL_CLUB = 115;
  /** Carry at or above which a club is a tee club (long irons, hybrids, woods, driver). */
  const TEE_CLUB = 170;
  const NAMED = { 'driver': 230, 'mini driver': 220, 'pitching wedge': 105, 'gap wedge': 95, 'approach wedge': 95, 'wedge': 95,
    'sand wedge': 80, 'lob wedge': 65, 'putter': 0 };

  /** Typical carry in yards for comparing two clubs, or null when the club is unknown. */
  function carry(club) {
    const c = String(club || '').toLowerCase().trim();
    if (c in NAMED) return NAMED[c];
    const loft = c.match(/^(\d{2}) degree wedge$/);
    if (loft) return Math.max(50, Math.round(105 - 2.8 * (Number(loft[1]) - 46)));   // 46 pitching wedge, 60 lob wedge
    const m = c.match(/^(\d{1,2})\s*(iron|wood|hybrid|rescue|utility)$/);
    if (!m) return null;
    const n = Number(m[1]);
    if (m[2] === 'wood') return n >= 1 && n <= 9 ? 230 - 10 * n : null;             // 3 wood 200, 5 wood 180
    if (m[2] === 'iron') return n >= 1 && n <= 9 ? 205 - 10 * n : null;             // 5 iron 155, 9 iron 115
    return n >= 1 && n <= 7 ? 210 - 10 * n : null;                                  // hybrids: 3 hybrid 180
  }

  /**
   * Does logging `club` on this hole break the shot order?
   * @param {{shots?: {club:string}[], putts?: number|null}} hole the current hole as stored
   * @param {string} club the first club of the new report
   * @returns {null | {reason: 'longer_club'|'after_putts', last: string|null}}
   */
  function breaks(hole, club) {
    const next = carry(club);
    if (next == null || !hole) return null;
    // Brief: a tee club after putts means a new hole. A shorter club after putts stays quiet on the open hole.
    if (hole.putts != null && hole.putts > 0 && next >= TEE_CLUB) return { reason: 'after_putts', last: 'Putter' };
    if (hole.holed) return { reason: 'after_putts', last: 'Putter' }; // the ball is in the hole: any swing is on the next one
    const all = hole.shots || [];
    // Ben: the same club twice in a row (not putter) asks whether the second was a mulligan.
    const prevShot = all[all.length - 1];
    if (prevShot && prevShot.club === club && next > 0) return { reason: 'same_club', last: prevShot.club };
    const shots = all.filter(s => carry(s.club) != null && !s.mulligan);
    if (!shots.length) return null;
    const last = shots[shots.length - 1];
    const prev = /** @type {number} */ (carry(last.club));
    // Short-game clubs swap freely around the green (lob wedge, then sand wedge), so only a full club asks.
    return next >= prev + MUCH_LONGER && next >= FULL_CLUB ? { reason: 'longer_club', last: last.club } : null;
  }

  /**
   * Strokes already on the hole plus the new shots reach par + 4 (Ben: "maybe time to pick up").
   * @param {{shots?: any[], putts?: number|null, penalties?: number|null, par?: number|null, score?: number|null}} hole
   * @param {number} added shots in the new report
   */
  function tooMany(hole, added) {
    if (!hole || hole.par == null || hole.score != null) return null;
    // Every stroke counts once: swings (not mulligans), chips, putts and penalties.
    const total = (hole.shots || []).filter(s => !s.mulligan).length + (hole.chips || 0) + (hole.putts || 0) + (hole.penalties || 0) + added;
    return total >= hole.par + PICK_UP ? { reason: 'too_many', total } : null;
  }
  const PICK_UP = 4;

  // Ben: a light jest, never the same words every time.
  const PICK_UP_LINES = [
    (n, h) => `That's ${n} on hole ${h}. Still on this one, or time to pick up?`,
    (n, h) => `${n} shots on hole ${h} so far. Still battling this hole?`,
    (n, h) => `Hole ${h} is putting up a fight, that's ${n}. Still on it, or were some of those on the next hole?`,
    (n, h) => `I've got ${n} on hole ${h}. Want me to keep counting, or should we call it?`
  ];
  const MULLIGAN_LINES = [
    (club, h) => `${club} again on hole ${h}. Was that a mulligan?`,
    (club, h) => `Another ${club} on hole ${h}. Was that one a mulligan?`,
    (club, h) => `Back-to-back ${club} on hole ${h}. Mulligan?`
  ];
  function mulliganLine(club, h, turn) { return MULLIGAN_LINES[Math.abs(turn) % MULLIGAN_LINES.length](club, h); }
  /** "mulligan", "breakfast ball", "do-over", "freebie", "didn't count": the shot does not count. */
  function saysMulligan(text) { return /\b(mulligan|mully|breakfast\s+ball|do[\s-]?over|freebie|redo|re-?do|(?:does|did)\s*n[o']?t\s+count|not\s+counting)\b/i.test(String(text || '')); }
  /** "it counts", "count it", "re-tee", "out of bounds", "lost ball", "penalty", "provisional": a real stroke. */
  function saysCounts(text) { return /\b(counts?|counted|counting\s+it|re-?tee|reteed|out\s+of\s+bounds|o\.?b\.?|lost|penalty|provisional|water|real\s+one|for\s+real)\b/i.test(String(text || '')) && !/\b(?:does|did)\s*n[o']?t\s+count\b/i.test(String(text || '')); }

  function pickUpLine(n, h, turn) { return PICK_UP_LINES[Math.abs(turn) % PICK_UP_LINES.length](n, h); }

  const NUM = { one: 1, single: 1, two: 2, couple: 2, pair: 2, three: 3, few: 3, four: 4, five: 5, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5 };
  /**
   * How many logged shots the golfer says belonged to the next hole, in their own words: "the last two",
   * "those last couple", "last shot", "the previous 3", "two of those". 0 when no count is given.
   */
  function movedCount(text) {
    const t = String(text || '').toLowerCase();
    const patterns = [/\b(?:last|previous|past|final)\s+(\w+)/, /\b(\w+)\s+of\s+(?:those|these|them|the\s+shots|my\s+shots)\b/,
      /\b(?:those|these)\s+(\w+)/, /\b(\w+)\s+(?:shots|strokes|swings)\b/];
    for (const re of patterns) { const m = t.match(re); if (m && NUM[m[1]] != null) return NUM[m[1]]; }
    if (/\b(?:last|previous|that)\s+(?:shot|one|swing|stroke)\b/.test(t)) return 1;
    if (/\b(?:last|previous|those)\s+(?:shots|strokes|ones)\b/.test(t)) return 2; // "those last shots": usually a couple
    return 0;
  }
  /** "keep tracking", "keep counting", "still on it", "yeah still here", "carry on": stay on this hole. */
  function staysOnHole(text) {
    return /\b(keep|still|same|carry\s+on|continue|counting|tracking|going|this\s+hole|not\s+done)\b/i.test(String(text || ''));
  }
  /** "next hole", "new hole", "moved on", "teed off on", "already on": a later hole. */
  function laterHole(text) {
    return /\b(next|new|different|moved\s+on|teed\s+off|already\s+on|on\s+to)\b/i.test(String(text || ''));
  }

  /** "pick up", "I'm done", "give me the max": finished with this hole. */
  function gaveUp(text) { return /\b(pick(?:ed|ing)?\s+(?:it\s+)?up|give\s+up|gave\s+up|done|quit|max)\b/i.test(String(text || '')) && !/\bnot\s+done\b/i.test(String(text || '')); }

  return Object.freeze({ gaveUp, carry, breaks, tooMany, pickUpLine, mulliganLine, saysMulligan, saysCounts, movedCount, staysOnHole, laterHole, ONE_CLUB, FULL_CLUB, TEE_CLUB, PICK_UP });
});
