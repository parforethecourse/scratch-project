/* Voice engine: does every word of a memo have a role?
 *
 * Ben's rule (2026-12-23): plain golf talk saves by itself. A memo with any other word in it waits for "save it" or a yes.
 * So this file never asks what a strange word means, or whether it sounds harmless. A word is accounted for when it is
 *   golf      a club, a distance, a stroke, where the ball finished, a result, a hole
 *   grammar   a closed-class word that does not point at someone else, another time, a doubt or a plan
 * and everything else is open. It reads the memo as it was heard, before anything is taken out of it, so nothing that
 * other parts leave out as a remark can be forgotten here.
 *
 *   read(text, repaired)   words that are open, [] when there are none. `repaired`: heard words analyze.js read as golf words
 *   command(text)          { text, save, refused }: "save it" at the end, spoken as an order of its own, taken off the memo
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./lexicon.js') : root.ScratchVoice.lexicon, node ? require('./shots.js') : root.ScratchVoice.shots);
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.account = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, S) {
  'use strict';
  const set = (s) => new Set(s.split(/\s+/).filter(Boolean)), single = (...lists) => lists.flatMap(l => [...l]).flatMap(x => String(x).split(' '));

  /** Everyday words that sit inside golf terms ("next to", "other cut", "free one") and say something else on their own. */
  const NOT_GOLF = set('practice other try attempt lost left free over back do one number way day round score ahead group behind before last there');
  const GOLF = new Set([
    ...single(Object.keys(L.RESULT_NOUNS), Object.keys(L.RESULT_VERBS), Object.keys(L.TOTAL_NOUNS), L.ACE, L.CLUB_KINDS, Object.keys(L.NAMED_CLUBS), Object.keys(L.DISTANCE_UNITS), L.ORDINALS,
      L.REMARK_WORDS, L.REMARK_PLACES, L.DIRECTIONS, L.OBJECT_NOUNS, L.SHOT_VERBS, L.CHIP_WORDS, L.PUTT_WORDS, L.PENALTY_WORDS, L.MULLIGAN_WORDS, S.LIE.keys(), S.SWING.keys(), S.HOLED, S.MISSED, S.WORDS).filter(w => !NOT_GOLF.has(w)),
    ...set('club clubs ball balls shot shots stroke strokes hole holes green greens fairways pin pins flagstick yardage tee tees box teed lag links downhill uphill hill greenside front beside pipe spin divot tailwind headwind sideways high unplayable retee re hundred degree wedges irons woods hybrids bogeys pars birdies eagles total')
  ]);
  const GRAMMAR = set(`a an the and then so but in on at to of from with by up down out off into onto over under through across along past near around inside outside
    it its it's that that's thats this these those there here my me i i'm im i've ive myself mine was is were are be been am had have has did do done
    got get gets getting made make makes took take takes taking went go goes going gone came come comes coming hit had shot scored carded recorded gave put left found needed used
    too very just only again finally still even more both all some any each enough another also as than after because while when
    away back right left once twice today now one first second third last whole every
    landed ran rolled finished ended turned stayed settled kept started called finish end
    couple few much many little bit lot ok okay oh ah well uh um hmm yes yeah yep please hey claude
    actually correction change changed sorry oops wait though instead meant mean bad mistake pretty`);
  /** Orders to the app. As a memo's last words, on their own, they are the golfer's go-ahead. */
  const SAVE = /(^|[\s.,!?;:-])(?:(?:please|okay|ok|and|yes|yeah|so|now|just)[\s,]+)*(save|log|record|keep)\s+(it|that|this|them)(?:[\s,]+(?:please|thanks|thank you|claude))*[\s.!]*$/i;
  /** After these, "save it" is what the putt did, what was asked, refused or planned. */
  const NOT_AN_ORDER = set(`to not don't dont do never didn't did i i'll i'd you'll he she they we we'll will would could should shall may might can can't cannot won't wouldn't shouldn't must gonna gotta
    let let's if when before until unless or who nobody somebody someone`);

  /** Golf words as a phone may write them: tee, pin, putt. */
  const HEARD_AS = set('tea teas pen pens put puts pot pots bogie boogie buggy');

  const wordsOf = (text) => String(text).toLowerCase().replace(/[’]/g, "'").split(/[^a-z0-9']+/).map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
  const number = (w) => /^\d{1,3}$/.test(w || '') || L.UNITS.includes(w) || L.TENS[w] != null || /^\d+(st|nd|rd|th)$/.test(w || '');

  /** Words that may stand between a refusal or a wish and its "save it": "don't ever save it", "to just save it". */
  const BETWEEN = (w) => w !== 'only' && /ly$/.test(w || '') || ['you', 'dare', 'ever', 'even', 'just', 'quite', 'somehow'].includes(w);
  const TOLD = set('say says said'), REFUSE = set(`don't dont never not`);

  /** `text` without the closing order. `save`: it was one. `refused`: the golfer said not to. */
  function command(text) {
    const m = String(text).match(SAVE); if (!m) return { text, save: false };
    const before = text.slice(0, m.index), W = wordsOf(before.split(/[.,!?;:]/).pop());
    if (/\?\s*$/.test(text)) return { text, save: false };
    if (!/[.,!?;:]\s*$/.test(before + m[1])) {
      let i = W.length - 1; while (i >= 0 && BETWEEN(W[i])) i--;
      const prev = W[i], asked = W[i + 1] === 'you' && ['can', 'could', 'will', 'would'].includes(prev); // "can you save it"
      if (prev && !asked && (NOT_AN_ORDER.has(prev) || TOLD.has(prev) || ['me', 'us'].includes(prev) && ['tell', 'tells', 'told'].includes(W[i - 1]))) return { text, save: false, refused: REFUSE.has(prev) && !['i', 'we', 'he', 'she', 'they'].includes(W[i - 1]) };
    }
    return { text: before.trim() ? before : 'save it', save: true };
  }

  function read(text, repaired) {
    const fixed = new Set((repaired || []).map(x => x.heard.toLowerCase())), W = wordsOf(text), open = [];
    W.forEach((w, i) => {
      const next = W[i + 1], ok = (() => {
        if (number(w) || fixed.has(w)) return true;
        // "For par", "for me", "for two putts", "for a six". "For Leo" and "for the video" are for something else.
        // "Mark me down for", "put it down as": how a report is handed over. On its own "mark" may be a person.
        if (['mark', 'put', 'write', 'jot'].includes(w) && ['me', 'it', 'that', 'us'].includes(next) && W[i + 2] === 'down') return true;
        if (w === 'down' && ['me', 'it', 'that', 'us'].includes(W[i - 1]) && ['mark', 'put', 'write', 'jot'].includes(W[i - 2])) return true;
        if (w === 'for') { let k = i + 1; while (['a', 'an', 'the', 'my', 'another'].includes(W[k])) k++; return k >= W.length || number(W[k]) || GOLF.has(W[k]) || ['me', 'myself', 'once'].includes(W[k]); }
        if (w === 'no') return i === 0 || ['more', 'putt', 'putts', 'chip', 'chips', 'penalty', 'penalties', 'mulligan', 'mulligans', 'wait', 'actually'].includes(next) || number(next);
        if (w === 'which') return ['was', 'is'].includes(next); // "my second shot, which was my 7 iron"
        if (w === 'next' && next === 'to') return true;
        if (w === 'next') return ['one', 'hole', 'tee', 'putt', 'shot', 'chip', 'swing'].includes(next);
        if (w === 'about') return number(next); // "about 5 feet"
        if (w === 'should') return next === 'be' || next === 'have'; // "that should be a 6": a correction, which decide.js handles
        // "To rescue it": here the club word is what was done, not what it was done with.
        if ((w === 'rescue' || w === 'wedge') && W[i - 1] === 'to') return false;
        return GOLF.has(w) || GRAMMAR.has(w) || HEARD_AS.has(w);
      })();
      if (!ok) open.push(w);
    });
    return open;
  }
  /** Is one of the open words the golfer's own doubt about the report ("I might be wrong", "unless I forgot a stroke")? */
  const OWN_DOUBT = new Set([...single(L.HEDGE), ...set('wrong off recount miscounted forgot forget unless')].filter(w => !['kind', 'sort', 'of', 'or', 'like', 'pretty'].includes(w)));
  const doubts = (open, text) => open.some(w => OWN_DOUBT.has(w)) || /\bnot (?:really |too |so |quite )?sure\b|\bi could be (?:off|wrong)\b/i.test(text);
  return Object.freeze({ read, command, doubts });
});
