/* Voice engine: what the phone wrote down, read with the card in hand (Ben, 2026-12-27).
 *
 *   clearing(text)       "clear my strokes", "clear that hole": an order to empty a hole, or null
 *   repair(text, card)   spellings only the open hole can settle: "a bogey on all three" while playing hole 3
 *   guesses(text)        another reading of words that made no sense as written. Never saved: always read back first
 *
 * An order to clear is known by word classes. Every word has to belong to one, so a sentence that merely contains
 * "clear" ("cleared the water", "don't clear my strokes") is never taken for one.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./lexicon.js') : root.ScratchVoice.lexicon);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.hearing = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L) {
  'use strict';
  const set = (s) => new Set(s.split(' '));
  const CLEAR = set('clear erase wipe reset'), HEARD_CLEAR = set('clean claire klear'); // the second set is "clear" misheard
  const REMOVE = set('delete remove scratch scrap'); // with one stroke these mean undo, so they need "strokes" or a hole number
  const STROKES = set('strokes shots strikes stokes swings everything'), HOLE = set('hole whole hold haul');
  const FROM = set('from on for off in of at'), DET = set('my the all that this those these it');
  const FILL = set('please out up away just can could you i want need to and no nope okay ok hey actually number entire current now again score');
  const PREVIOUS = set('last previous prior'), SOUNDS = { ...L.NUMBER_SOUNDS, won: 1 };
  const ordinal = (w) => { const m = /^(\d+)(?:st|nd|rd|th)$/.exec(w || ''), i = L.ORDINALS.indexOf(w); return m ? Number(m[1]) : i > 0 ? i : null; };
  const number = (w) => /^\d{1,2}$/.test(w || '') ? Number(w) : L.UNITS.indexOf(w) > 0 ? L.UNITS.indexOf(w) : null;
  const wordsOf = (text) => String(text || '').toLowerCase().replace(/[’]/g, "'").split(/[^a-z0-9']+/).filter(Boolean);

  /** The holes a short phrase names. `used`: the words that did it. "Clear all three strokes" counts strokes and names none. */
  function named(W) {
    const holes = [], used = new Set();
    W.forEach((w, i) => {
      const last = i === W.length - 1, prev = W[i - 1], lead = prev === 'number' ? W[i - 2] : prev;
      if (ordinal(w) != null && HOLE.has(W[i + 1])) { holes.push(ordinal(w)); used.add(i); return; }
      if (number(w) != null) {
        used.add(i);
        if (!STROKES.has(W[i + 1])) holes.push(number(w));
      } else if (SOUNDS[w] && last && (HOLE.has(lead) || lead === 'all' && FROM.has(W[i - 2]))) { holes.push(SOUNDS[w]); used.add(i); }
    });
    return { holes: [...new Set(holes)], used };
  }

  /** @returns {null | {hole:number|null, several?:boolean, previous?:boolean, whole:boolean, sure:boolean}} */
  function clearing(text) {
    const W = wordsOf(text); if (!W.length || W.length > 16) return null;
    const { holes, used } = named(W), known = (w, i) => CLEAR.has(w) || HEARD_CLEAR.has(w) || REMOVE.has(w) || STROKES.has(w) || HOLE.has(w) || FROM.has(w) || DET.has(w) || FILL.has(w) || PREVIOUS.has(w) || used.has(i);
    const where = { hole: holes.length === 1 ? holes[0] : null, ...(holes.length > 1 ? { several: true } : {}) };
    // "I haven't had a shot yet on hole three", "those weren't strokes": what is on the hole is wrong. Asked, never assumed.
    const said = W.join(' ');
    if (/^(?:no )?i (?:haven't|have not|didn't|did not) (?:even )?(?:had|hit|have|taken|take|made|make|played|play) (?:a|any|my)?(?: first)? ?(?:shots?|strokes?|balls?)\b/.test(said) && W.length <= 13 ||
        /^(?:no )?(?:those|these|they) (?:weren't|aren't|were not|are not|wasn't) (?:my |real |even )?(?:strokes|shots|swings)(?: at all)?(?: (?:on|from) .{1,16})?$/.test(said)) return { ...where, whole: false, sure: false };
    if (!W.every(known)) return null;
    const verb = W.findIndex(w => CLEAR.has(w) || HEARD_CLEAR.has(w) || REMOVE.has(w)); if (verb < 0) return null;
    const strokes = W.some(w => STROKES.has(w)), hole = W.some(w => HOLE.has(w)) || holes.length > 0, strong = W.some(w => CLEAR.has(w));
    if (!strokes && !hole) return null;
    if (!strong && W.some(w => REMOVE.has(w)) && !strokes && !holes.length) return null; // "delete that hole" is still an undo
    if (!strong && W.some(w => HEARD_CLEAR.has(w)) && !W.slice(verb + 1).some(w => DET.has(w)) && !holes.length) return null;
    // "Strokes from hole three" are the strokes; "hole three", or both said as things to clear, is the hole with its score.
    const at = W.findIndex(w => HOLE.has(w)); let k = at - 1; while (k > 0 && (DET.has(W[k]) || PREVIOUS.has(W[k]) || ordinal(W[k]) != null || W[k] === 'current')) k--;
    const whole = W.includes('score') || !strokes || at >= 0 && !FROM.has(W[k]);
    return { ...where, ...(W.some((w, i) => PREVIOUS.has(w) && HOLE.has(W[i + 1])) ? { previous: true } : {}), whole, sure: true };
  }

  // ---- club and yardage by their place: [number] [iron, wood, hybrid] [yards], or [kind] wedge [yards]
  const TENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const HUNDRED = { one: 1, won: 1, a: 1, two: 2, to: 2, too: 2, three: 3, 1: 1, 2: 2, 3: 3 };
  const tensRe = Object.keys(TENS).join('|'), unitRe = 'one|two|three|four|five|six|seven|eight|nine|[1-9]', NOT_FEET = '(?!\\s*-?\\s*(?:feet|foot|ft|footers?|inch|inches|putts?|degrees?)\\b)';
  const CLUBBY = '(?:drivers?|drive|woods?|irons?|hybrids?|wedge|sandwich|degrees?|hit it|hit that|went|carried|about|around|like|maybe|roughly|from|[2-9]i|pw|sw|gw|lw)';
  const below = (t, u) => (TENS[t.toLowerCase()] ?? Number(t)) + (u ? number(u.toLowerCase()) : 0);
  /** Hundreds the way golfers say them: "one fifty five", "two forty", "1 55", "2:40", "one oh five", "a hundred and fifty". */
  function yardages(text) {
    const after = (_, pre, h, t, u) => `${pre}${HUNDRED[h.toLowerCase()] * 100 + below(t, u)}`;
    return text
      // "128 hours", "162 years" after a club: yards.
      .replace(new RegExp(`\\b(${CLUBBY}\\s+(?:[a-z]+\\s+){0,4}?\\d{2,3}\\s+)(?:hours?|years?|yarns?|yours|yaards|jars|guards|cards)\\b(?!\\s+(?:old|ago|later))`, 'gi'), '$1yards')
      // "Hundred and sixty" with the "one" lost.
      .replace(new RegExp(`\\b(${CLUBBY}\\s+)hundred\\b`, 'gi'), '$1one hundred')
      .replace(/(^|[^\w])(?<!\b(?:hole|at|number)\s)(one|two|three|[123])\s+(?:oh|zero)[\s-]+(one|two|three|four|five|six|seven|eight|nine|[1-9])\b(?!\s*(?:am|pm|feet|foot))/gi, (_, pre, h, u) => `${pre}${HUNDRED[h.toLowerCase()] * 100 + number(u.toLowerCase())}`)
      .replace(/\b([12]):([0-5]\d)\b(?!\s*(?:am|pm|a\.m|p\.m|o'clock))/gi, (m, h, t, at, all) => new RegExp(CLUBBY + '\\s*$', 'i').test(all.slice(0, at)) || /^\s*yards?/i.test(all.slice(at + m.length)) ? h + t : m)
      .replace(new RegExp(`\\b(${CLUBBY}\\s+)(one|won|two|three|[123])\\s+(?:oh|o|zero)[\\s-]+(${unitRe})\\b${NOT_FEET}`, 'gi'), (_, pre, h, u) => `${pre}${HUNDRED[h.toLowerCase()] * 100 + number(u.toLowerCase())}`)
      .replace(new RegExp(`\\b(${CLUBBY}\\s+)(one|won|two|three|[123])[\\s-]+(${tensRe}|[1-9]\\d)(?:[\\s-]+(${unitRe}))?\\b${NOT_FEET}`, 'gi'), after)
      .replace(new RegExp(`(^|[^\\w])(?<!hole )(one|two|[12])[\\s-]+(${tensRe}|[1-9]\\d)(?:[\\s-]+(${unitRe}))?(?=\\s+(?:yards?|yds?|out|away|to\\s+go|to\\s+the\\s+(?:pin|hole|flag|green))\\b)`, 'gi'), after)
      .replace(new RegExp(`\\b(?:(a|one|two|three|[123])\\s+hundred|([123])00)\\s+(?:and\\s+)?(${tensRe}|[1-9]\\d)(?:[\\s-]+(${unitRe}))?\\b${NOT_FEET}`, 'gi'), (m, w, d, t, u) => String((w ? HUNDRED[w.toLowerCase()] : Number(d)) * 100 + below(t, u)));
  }

  const DIGIT = { ate: 8, ape: 8, eighth: 8, sex: 6, sick: 6, sixth: 6, sics: 6, for: 4, fore: 4, fourth: 4, find: 5, fine: 5, fife: 5, hive: 5, fifth: 5, night: 9, mine: 9, nigh: 9, ninth: 9, tree: 3, free: 3, third: 3, threw: 3, evan: 7, heaven: 7, seventh: 7, to: 2, too: 2 };
  const digitRe = Object.keys(DIGIT).join('|'), SMALL = '[2-9]|two|three|four|five|six|seven|eight|nine', YARDS = `(?=\\s+(?:(?:about|around|like|maybe)\\s+)?(?:(?:[4-9]\\d|[1-3]\\d\\d)|(?:one|two|[12])[\\s-]+(?:oh|${tensRe}|[1-9]\\d)|(?:forty|fifty|sixty|seventy|eighty|ninety)|(?:a|one|two)?\\s*hundred)\\b${NOT_FEET})`;
  const START = "(^|[.,;!?]\\s*|\\b(?:my|a|an|the|hit|with|then|and|took|used|by|ok|okay|yes|yeah|yep|so|was)\\s+)";
  const re = (s) => new RegExp(s, 'gi'), KIND = { pitching: '(?:pitching|pitchin|pitch\\s+(?:and|in|an|n)|picture|pitcher|pigeon)', sand: '(?:sand|send|san|sam|stand|sanded)', gap: '(?:gap|cap|gab|gaff|get)', lob: '(?:lob|lab|love|log|lobe|lop|rob)' };
  const WEDGE = '(?:wedges?|wedged|wage|wages|which|witch|what|wet|edge|wag|watch|ways)';
  function clubs(text) {
    let s = text;
    for (const [k, v] of Object.entries(KIND)) s = s.replace(re(`${START}(?:${v}\\s+wedge\\b|${v}\\s*${WEDGE}\\b(?:${YARDS}|(?=\\s*$)))`), (m, pre) => /^(?:get|stand|watch)\s/i.test(m.slice(pre.length)) && !/wedge/i.test(m) ? m : `${pre}${k} wedge`);
    s = s.replace(re(`${START}(?:drive\\s+(?:her|or|are|a)|diver|drivers|dryer|drier|fiver|striver)\\b(?=\\s+(?:(?:about|around|like)\\s+)?[123]\\d\\d\\b)`), '$1driver')
      .replace(/\bhigh\s*(?:bread|brid|bred|breed|bird)\b/gi, 'hybrid')
      .replace(re(`${START}([3-9])11${YARDS}`), '$1$2 iron')
      .replace(re(`${START}(?:foreign|for\\s+iron|for\\s+an?\\s+iron)${YARDS}`), '$14 iron').replace(re(`${START}(?:sick|six)\\s+(?:siren|sirens|i\\s+earn)\\b`), '$16 iron').replace(re(`${START}(?:a\\s*)?(?:tire|tiring)\\s*(?:in|and|on)?${YARDS}`), '$18 iron');
    // A club noun has a number in front of it, whatever word the phone wrote there.
    s = s.replace(re(`${START}(${digitRe})\\s+(irons?|woods?|hybrids?)\\b(?!\\s+(?:shot|play|covers?)\\b)`), (m, pre, d, c) => `${pre}${DIGIT[d.toLowerCase()]} ${c.toLowerCase().replace(/s$/, '')}`);
    s = s.replace(re(`\\b(${SMALL})\\s+(irons|woods|hybrids)\\b${YARDS}`), (m, d, c) => `${d} ${c.slice(0, -1)}`);
    // Between a club number and a yardage only a club noun can stand: by its sound it is wood, or else iron.
    s = s.replace(re(`${START}(${SMALL})\\s+(would|wouldn't|word|what|wood|hood|wud|blood|good|world|wooded|on|in|and|an|earn|urn|i\\s+earn|hour\\s+in|our\\s+in|iran|ironing|ironed|iris|aren|arm|horn|errand|iring|hiring|siren|iring)${YARDS}`), (m, pre, d, x) => {
      const n = number(d.toLowerCase()), wood = /^(?:w|hood|blood|good)/i.test(x) && [3, 4, 5, 7, 9].includes(n); return `${pre}${n} ${wood ? 'wood' : 'iron'}`;
    });
    // Half a yardage is no yardage: "driver 2" is asked for again, not saved as two yards.
    return s.replace(/\b(driver|woods?|irons?|hybrids?|wedge)\s+[1-9]\s*[.!]?$/i, '$1');
  }

  // ---- what an unknown club sounds closest to. Only ever asked.
  const NAMES = [...['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'].map(n => n + ' iron'), 'three wood', 'five wood', 'seven wood', 'driver', 'hybrid', 'three hybrid', 'four hybrid', 'five hybrid', 'pitching wedge', 'gap wedge', 'sand wedge', 'lob wedge'];
  const edits = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = r; } return p[b.length]; };
  function closest(said) {
    const m = /^(?:(?:ok|okay|so|then|and|i|just|hit|used|took|my|a|an|the|with)\s+)*?((?:[a-z0-9']+\s+){1,4}?)(?:(?:about|around|went|like)\s+)*(\d{2,3})(?:\s*(?:yards?|yds?))?((?:\s+(?:on|onto|in|short|left|right|long|of|the|green|fairway|rough|bunker))*)[.!]?$/i.exec(said); if (!m) return null;
    const heard = m[1].toLowerCase().replace(/\b(?:my|a|an|the|hit|i|with)\b(?=\s+\S)/g, (w, at) => at === 0 ? '' : w).replace(/[2-9]/g, d => L.UNITS[Number(d)]).replace(/[^a-z]/g, ''); if (heard.length < 4) return null;
    const ranked = NAMES.map(n => { const t = n.replace(' ', ''); return { n, d: edits(heard, t) / Math.max(heard.length, t.length) }; }).sort((a, b) => a.d - b.d);
    return ranked[0].d <= 0.45 && ranked[1].d - ranked[0].d >= 0.05 ? `${ranked[0].n} ${m[2]}${m[3]}` : null;
  }

  const CLUB = '(?:driver|hybrid|(?:[2-9]|two|three|four|five|six|seven|eight|nine)[\\s-]*(?:iron|wood|hybrid)|(?:(?:pitching|gap|sand|lob)\\s+)?wedge)', NUM = `(?:\\d{2,3}|(?:one|two)\\s+(?:oh\\s+)?(?:${tensRe}|${unitRe})(?:\\s+(?:${unitRe}))?|(?:${tensRe})(?:\\s+(?:${unitRe}))?)`;
  const yds = (s) => { const w = s.toLowerCase().split(/\s+/); if (/^\d+$/.test(w[0])) return Number(w[0]); if (HUNDRED[w[0]] && w.length > 1) return HUNDRED[w[0]] * 100 + (w[1] === 'oh' ? number(w[2]) : below(w[1], w[2])); return below(w[0], w[1]); };
  /** QA 2026-12-28: distances told in another order, and words that name a chance or a count, not a score. */
  function golfTalk(text, card) {
    const par = card.cursor && card.holeData[card.cursor] ? card.holeData[card.cursor].par : null;
    return text
      // "Lob wedge went 20" was saved as a score of 20.
      .replace(new RegExp(`\\b(${CLUB})\\s+(?:that\\s+)?(?:only\\s+)?(?:went|flew|carried|traveled|travelled|goes)\\s+(?:about\\s+|like\\s+|only\\s+)?(${NUM})\\b(?!\\s*-?\\s*(?:feet|foot|ft|footers?|inch|inches|yards?|yds?|left|right|over|under|out|to|percent))`, 'gi'), (m, c, n) => `${c} ${yds(n)} yards`)
      // "180 with my driver", "150 yards with my 7 iron", "150 7 iron": the distance first. Only as a clause of its own.
      .replace(new RegExp(`(^|[,.;]\\s*|\\b(?:then|and)\\s+)((?:i\\s+)?(?:hit\\s+(?:it\\s+)?)?)(?:about\\s+)?(${NUM})\\s*(?:yards?|yds?)?\\s+(?:with|on|off|using)?\\s*(?:my\\s+|a\\s+|an\\s+|the\\s+)?(${CLUB})(?=\\s*(?:$|[,.;!]|\\b(?:then|and|on|in|to)\\b))`, 'gi'), (m, pre, hit, n, c) => { const v = yds(n); return v >= 10 && v <= 400 ? `${pre}${c} ${v} yards` : m; })
      // "Had a look at birdie" was saved as a birdie: a chance is not a score.
      .replace(/\b(?:had|have|got|gave myself|with|another|a)\s+(?:a\s+|an\s+)?(?:good\s+|great\s+|nice\s+|decent\s+|real\s+)?(?:look|looks|chance|shot|run|try|crack)\s+(?:at|for)\s+(?:a\s+|the\s+|my\s+)?(?:par|birdie|bogey|eagle)(?:\s+from\s+\S+(?:\s+(?:feet|foot|ft))?)?/gi, ' ')
      // "Double par" was saved as par.
      .replace(/^(?:(?:i\s+)?(?:made|got|took|had)\s+)?(?:a\s+)?double\s+par[\s.!]*$/i, m => par ? `made ${2 * par}` : m)
      // Not hit yet.
      .replace(/^(?:i'?m\s+|i\s+was\s+)?thinking\s+(?:about\s+|of\s+)?(?:hitting\s+|a\s+|my\s+)?/i, "I think I'll hit ")
      .trim();
  }

  /** "On all three" is "on hole three" only while hole three is being played; anywhere else it may mean three holes. */
  function repair(text, card) {
    text = String(text)
      // Ben, 2026-12-27 evening: nobody hits "a 3 foot" off a tee, "I'm hit my" is "I hit my", "maid" is "made", and "for boo" is a bogey cut short.
      .replace(/\b([3579]|three|five|seven|nine)\s+(?:foot|feet)\s+(?=off\s+(?:the\s+)?(?:tee|tea|t|team)\b)/gi, '$1 wood ')
      .replace(/\bi'?m\s+(?=hit\s+(?:my|a|an|the|it)\b)/gi, 'I ')
      .replace(/\bmaid\s+(?=(?:tap|it|my|a|the|that|par|birdie|bogey|\d)\b)/gi, 'made ')
      .replace(/\bfor\s+(?:a\s+|my\s+)?(?:boo|bo|boge|bogie|bogy|boogy|bowie|bookie|buggy)[\s.!]*$/i, 'for bogey')
      // Overnight 2026-12-28: "double boogie" was saved as a bogey, one stroke short. A double or triple keeps its size.
      .replace(/\b(double|triple|quadruple|quad)[\s-]+(?:bogie|boogie|bogy|boogy|bogies|boogies|bogeys|bogey's|buggy|bowie|bookie|boge|boo)\b/gi, (_, k) => `${k.toLowerCase()} bogey`)
      // "Made a part" at the end is a par: a putt that is made is "the putt" or "my putt", and one more putt changes the count.
      .replace(/\b(made|got|make|making)\s+(?:a\s+)?(?:part|parr|pars)(?=[\s.!]*$|\s+(?:on|there|again|today|for|here)\b)/gi, '$1 a par')
      // "Hit my 3 foot 200 yards": nobody hits a stroke that is three feet long and two hundred yards; it was a wood.
      .replace(/\b([357]|three|five|seven)\s+(?:foot|feet)\s+(?=(?:about\s+|around\s+)?[1-3]\d\d\b(?!\s*(?:feet|foot|ft)\b))/gi, '$1 wood ')
      // "3 would 2:15", "driver 3:10": the phone wrote the yardage as a time. Only with a club and no word of time.
      .replace(/\b([1-3]):([0-5]\d)\b(?!\s*(?:am|pm|a\.m|p\.m|o'clock|tee\s+time))/gi, (m, h, t, at, all) => /\b(?:drivers?|drive|her|woods?|would|blood|irons?|hybrids?|wedges?|which|witch|wage|sandwich|[2-9]\s*i)\b[^.!?]{0,20}$/i.test(all.slice(0, at)) && !/\b(?:time|clock|minutes?|hours?|tee\s+time|at)\s*$/i.test(all.slice(0, at)) ? h + t : m)
      // "Putt from 2 5 feet": one distance with a space in it, not putts from 2 and 5 feet.
      .replace(/\b(from|a|an|my|the)\s+([1-9])\s+([0-9])(?=\s*-?\s*(?:feet|foot|ft|footers?)\b)/gi, '$1 $2$3')
      // "To putts from 30 and 3": a count of putts, at the start or after a verb.
      .replace(/(^|\b(?:had|took|with|and|then|i|it)\s+)(?:to|too)\s+(?=(?:putts|puts|pots)\b)/gi, '$1two ')
      .replace(/\b(one|two|three|four|[1-4])\s+(?:pots|putz|puts)(?=\s*(?:$|[.,!]|(?:the|my)?\s*first\b|from\b|for\b|\d))/gi, '$1 putts')
      // "Par on hole too": the hole's number heard as a word, at the end of what was said.
      .replace(/\b(on|for|from)\s+(?:hole|whole|hold)\s+(to|too)(?=[\s.!]*$)/gi, '$1 hole 2');
    text = golfTalk(clubs(yardages(yardages(clubs(String(text))))), card);
    const cur = card.cursor; if (!cur) return text;
    return text.replace(/\b(on|from)\s+(all|hold|whole|haul)\s+([a-z]+|\d{1,2})\b(?=\s*(?:$|[.,!?;:]|(?:and|so|but|i|yet)\b))/gi, (m, prep, _, w) => {
      const n = number(w.toLowerCase()) ?? SOUNDS[w.toLowerCase()]; return n === cur ? `${prep} hole ${n}` : m;
    });
  }

  function guesses(text) {
    const said = String(text || '').trim(), out = [];
    // "99 135": the club number and "iron" run together.
    const m = /^([4-9])\1\s+(\d{2,3})(?:\s*(?:yards?|yds?))?[.!]?$/i.exec(said); if (m && Number(m[2]) >= 60) out.push(`${m[1]} iron ${m[2]}`);
    // "If I have three wood 192": a wish has no yardage of its own.
    const f = /^if\s+(?:i\s+)?(?:have|had|hit)\s+((?:my\s+|a\s+)?(?:\S+\s+){1,3}\d{2,3}(?:\s*(?:yards?|yds?))?)[.!]?$/i.exec(said); if (f) out.push(`I hit ${f[1]}`);
    const near = closest(yardages(said)); if (near && !out.length) out.push(near);
    return out;
  }

  /** "This is a 400 yard par four": the hole, not a shot. @returns {{yards:number, text:string}|null} what is left without it */
  function holeLength(text) {
    const m = /[,.]?\s*\b(?:(?:and\s+)?(?:this|it|that|the hole|this hole)(?:'s|\s+is|\s+was)\s+|on\s+(?:a|this)\s+)(?:a\s+|an\s+|about\s+)*(\d{2,3})[\s-]*(?:yards?|yds?)?[\s-]+(?:par|part|car|bar)[\s-]*(?:3|4|5|6|three|four|for|five|six)\b[.!]?/i.exec(text);
    return m && Number(m[1]) >= 60 ? { yards: Number(m[1]), text: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim() } : null;
  }
  /** "That completes hole one", "go to the next hole": the golfer is done here. */
  const finished = (text) => wordsOf(text).length <= 12 && /\b(?:complete[sd]?|finish(?:ed|es)?|done|ends?|over)\b.*\b(?:hole|whole|hold|one)\b|\b(?:hole|whole)\b.*\b(?:complete[sd]?|finished|done|over)\b|\bnext\s+(?:hole|whole|hall|hold)\b/i.test(text) && !/\b(?:not|isn't|haven't|n't|almost|before|when|if|until|he|she|they|partner|buddy|wife|friend)\b/i.test(text);
  /** One word in answer to "what did you make?": what it sounds like, then the phone's own other choices. */
  const answers = (text, alternatives) => [...(/^(?:a\s+|for\s+)?(?:car|bar|far|are|part|pa|parr|char|pars|park|pour|poor|tar)[.!]?$/i.test(String(text).trim()) ? ['par'] : []), ...(/^(?:a\s+)?(?:boo|bo|bogie|bowie|bookie|buggy|boogie|boogy)[.!]?$/i.test(String(text).trim()) ? ['bogey'] : []), ...(alternatives || [])];
  return Object.freeze({ holeLength, finished, answers, clearing, repair, guesses });
});
