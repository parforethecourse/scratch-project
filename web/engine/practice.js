/* Practice sets by voice: chips, putts and bunker shots told in bulk (Ben, 2026-12-30).
 *
 * One memo can describe one set or several: how many, from where, which club, what kind of shot and how they finished.
 * "hit 20 putts from 5 feet, made 18" or "chipped 10 from 20 feet with my sand wedge, high and soft, 5 inside 5 feet".
 * Ben's phrases are examples, so this works by word classes and roles, not by sentence patterns: every number gets a
 * role (count, made, missed, inside, distance, radius, club), and a number with no role is read back, never dropped.
 *
 * Practice never reaches the round engine: the practice page sends its words here only, so nothing can touch a hole.
 * Anything not said stays null. When the words disagree (5 of 20 against 10 chips, made more than were hit, "18 or 19")
 * one short question is asked, and the set waits for the answer.
 *
 * Stored record (localStorage "scratch.practice-sets.v1" = {version:1, sets:[...]}), the app's practiceSessions[].drills
 * record plus optional fields: id, date (local YYYY-MM-DD), at (ISO time), kind "Putting" | "Chipping" | "Bunker",
 * attempts, success, distance, unit "ft" | "yd", radius (feet), club, flight "high" | "low", style, note (the words).
 *   Putts: success = holed when radius is null; with a radius it is lag putting and success = finished inside it.
 *   Chips and bunker shots: success = finished inside radius. holed, onGreen, upDown and out are their own counts.
 *   close: [{count, radius}] when more than one inside count was said. distances: [...] when one set covers several.
 *   approx: true when "about" was said.
 * Plain JavaScript, no AI, no network.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.practice = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  let LEX = null;
  try { LEX = typeof module === 'object' && module.exports ? require('./lexicon.js') : root.ScratchVoice && root.ScratchVoice.lexicon; } catch (_) { LEX = null; }
  const asList = (v, fallback) => v ? [...v] : fallback;
  const OTHER = new Set(asList(LEX && LEX.OTHER, ['he', 'she', 'they', 'partner', 'buddy', 'friend', 'wife', 'husband', 'dad', 'mom', 'brother', 'sister', 'son', 'daughter', 'coach', 'opponent', 'someone']));
  ['coach', 'pro', 'teacher', 'instructor', 'everybody', 'everyone', 'nobody', 'kids', 'he\'s', 'she\'s'].forEach(w => OTHER.add(w));
  const AFFIRM = asList(LEX && LEX.AFFIRM, ['yes', 'yeah', 'yep', 'correct', 'right', 'sure']);
  const DENY = asList(LEX && LEX.DENY, ['no', 'nope', 'nah', 'wrong', 'cancel']);

  const KEY = 'scratch.practice-sets.v1';
  const KINDS = { Putting: 'putts', Chipping: 'chips', Bunker: 'bunker shots' };
  const ONE = { Putting: 'putt', Chipping: 'chip', Bunker: 'bunker shot' };

  // ---------- words to a normal form ----------
  const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
    'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const unitRe = UNITS.join('|'), tensRe = Object.keys(TENS).join('|');
  const P = (s) => '\u27E6' + s + '\u27E7'; // a placeholder that no word can contain

  /** Number words to digits. "twenty five" = 25, "a dozen" = 12, "three and a half" = 3.5. */
  function digits(s) {
    s = s.replace(new RegExp(`\\b(${tensRe})[\\s-]+(${UNITS.slice(1, 10).join('|')})\\b`, 'g'), (m, a, b) => String(TENS[a] + UNITS.indexOf(b)));
    s = s.replace(new RegExp(`\\b(${tensRe})\\b`, 'g'), (m) => String(TENS[m]));
    s = s.replace(/\bhalf (?:a )?dozen\b/g, '6').replace(/\b(?:a|one) dozen\b/g, '12');
    s = s.replace(/\b(?:a|one) hundred(?: and)?(?: (\d+))?\b/g, (m, n) => String(100 + (n ? Number(n) : 0)));
    s = s.replace(new RegExp(`\\b(${unitRe})\\b`, 'g'), (m) => String(UNITS.indexOf(m)));
    s = s.replace(/\b(\d+) dozen\b/g, (m, n) => String(12 * n));
    s = s.replace(/\b(\d+) and (?:a )?half\b/g, (m, n) => n + '.5').replace(/\b(\d+) and a quarter\b/g, (m, n) => n + '.25');
    s = s.replace(/\b(?:a|1) half\b/g, 'half');
    return s;
  }

  /** Clubs, written out, so their numbers ("my 56", "8 iron") are never read as counts. */
  const CLUBS = [
    [/\b(?:sand ?wedge|sandy|sammy|s ?w|sw)\b/g, 'SW'], [/\b(?:lob ?wedge|l ?w|lw)\b/g, 'LW'], [/\b(?:gap ?wedge|approach wedge|g ?w|gw|a ?w|aw|u ?w|uw)\b/g, 'GW'],
    [/\b(?:pitching ?wedge|p ?wedge|p ?w|pw)\b/g, 'PW'], [/\b(?:putter|flat ?stick)\b/g, 'Putter'],
    [/\b(\d)(?:\s*-\s*|\s*)(?:iron|i)\b/g, (n) => n + ' Iron'], [/\b(\d)(?:\s*-\s*|\s*)(?:hybrid|rescue|h)\b/g, (n) => n + ' Hybrid'],
    [/\b(\d)(?:\s*-\s*|\s*)(?:wood|w)\b/g, (n) => n + ' Wood'], [/\bdriver\b/g, 'Driver'],
    [/\b([4-6]\d)\s*(?:°|degrees?|deg|degree wedge)(?:\s*wedge)?\b/g, (n) => n + '°'],
    [/\b(?:with|using|w\/)\s+(?:my|the|a|an|our)?\s*([4-6]\d)\b(?!\s*(?:ft|yd|in\b|more|of|putts?|chips?|times|balls|shots|pct))/g, (n) => n + '°'],
    [/\b(?:hit|chipped|pitched)\s+(?:my|the|a|an|our)\s*([4-6]\d)\b(?!\s*(?:ft|yd|in\b|more|of|putts?|chips?|times|balls|shots|from|pct))/g, (n) => n + '°', true],
    [/\b([4-6]\d)\s+wedge\b/g, (n) => n + '°'], [/\bwedge\b/g, 'Wedge']
  ];
  function takeClubs(s, found) {
    for (const [re, name, keepVerb] of CLUBS) {
      s = s.replace(re, (m, n) => {
        const club = typeof name === 'function' ? name(n) : name;
        found.push(club);
        if (keepVerb) { const verb = m.match(/^(\w+)/)[1]; return /^(hit|chipped|pitched)$/.test(verb) ? verb + ' ' + P('club') : P('club'); }
        return P('club');
      });
    }
    return s;
  }

  /** Shot style. Only what was said: "not a bump and run" is not low, and it is not high either. */
  function takeStyle(s, out) {
    s = s.replace(/\b(?:not|wasn'?t|weren'?t|no|never)\s+(?:a\s+|an\s+|really\s+)?(?:bump (?:and|n|&) runs?|chip (?:and|n) runs?|runners?|low ones?)\b/g, () => { out.not = 'low'; return ' '; });
    s = s.replace(/\b(?:not|wasn'?t|weren'?t|no)\s+(?:a\s+|really\s+)?(?:flops?|high ones?|lobs?)\b/g, () => { out.not = 'high'; return ' '; });
    const low = /\b(?:bump (?:and|n|&) runs?|chip (?:and|n|&) runs?|runners?|low (?:ones|chips|runners)|hit (?:it|them|em) low|ran (?:it|them|em) up|bumped|stingers?|low and running|low runner)\b/;
    const high = /\b(?:flops?|flopped|lobs?|lobbed|high (?:and|&|n) soft|higher (?:and|&) soft|high soft|soft (?:and|&) high|high ones|hit (?:it|them|em) high|high lofted|lofted|floaters?)\b/;
    const check = /\b(?:spinners?|check(?:ed)? (?:up|and stop)|one hop and stop|hop and stop|zippers?)\b/;
    const l = s.match(low), h = s.match(high), c = s.match(check);
    // A style that names the shot ("20 bump and runs", "10 flops") still says they were chips.
    const keep = (m) => /s$/.test(m) && /runs|runners|flops|lobs|floaters|stingers/.test(m) ? ' chips ' : /\b(?:flop|lob|bump|chip and run|runner|floater)\b/.test(m) && !/(?:hit|ran) (?:it|them|em)/.test(m) ? ' chip ' : ' ';
    if (l) { out.flight = 'low'; out.style = 'bump and run'; s = s.replace(low, keep); }
    if (h) { out.flight = out.flight ? null : 'high'; out.style = /flop/.test(h[0]) ? 'flop' : /lob/.test(h[0]) ? 'lob' : 'high and soft'; s = s.replace(high, keep); }
    if (c) { out.style = (out.style ? out.style + ', ' : '') + 'checking spin'; s = s.replace(check, ' '); }
    if (!out.flight && /\b(?:higher|high)\b/.test(s) && /\b(?:soft|softer|land(?:ed)? soft)\b/.test(s)) { out.flight = 'high'; out.style = 'high and soft'; }
    return s;
  }

  function normal(text) {
    let s = ' ' + String(text || '').replace(/[\u2018\u2019\u2032`]/g, "'").replace(/[\u201C\u201D\u2033]/g, '"').toLowerCase() + ' ';
    s = s.replace(/[!?]/g, ' . ').replace(/\s+/g, ' ');
    s = s.replace(/\bmump\b|\bbum\b|\bbumper\b/g, 'bump').replace(/\bbump[-\s]*(?:and|n|&)[-\s]*run/g, 'bump and run').replace(/\bchip[-\s]*(?:and|n|&)[-\s]*run/g, 'chip and run');
    s = s.replace(/\bsandwedge\b/g, 'sand wedge').replace(/\blobwedge\b/g, 'lob wedge').replace(/\bgapwedge\b/g, 'gap wedge');
    s = s.replace(/\b(?:every single one|every one|each one|everyone of them|all of them|all of em|every 1|all \d+ of them)\b/g, (m) => /\d/.test(m) ? m : 'all');
    s = s.replace(/\bevery(?:thing)?\b(?! (?:other|day|time|single))/g, 'all').replace(/\bnone of them\b|\bnot one\b|\bnot a single one\b|\bzero of them\b/g, 'none');
    s = s.replace(/\bhalf of them\b|\bhalf of those\b/g, 'half');
    s = digits(s);
    s = s.replace(/(\d),(\d{3})\b/g, '$1$2');
    s = s.replace(/(\d)\s*(?:percent|per cent|%|pct)/g, '$1 pct');
    s = s.replace(/(\d+(?:\.\d+)?)[\s-]*(?:footers?|foot[\s-]+putts?|ft[\s-]+putts?|'[\s-]*putts?)\b/g, '$1 ft putts');
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:'|ft\b\.?|foot\b|feet\b)/g, '$1 ft ');
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:yards?\b|yds?\b\.?)/g, '$1 yd ').replace(/(\d+(?:\.\d+)?)\s*(?:inches|inch\b|")/g, '$1 in ');
    s = s.replace(/\b(?:a|one) (foot|ft|yard|yd)\b/g, (m, u) => '1 ' + (u[0] === 'f' ? 'ft' : 'yd'));
    // "ft" with no number before it, from "5 '" splits, is left as is.
    return s.replace(/\s+/g, ' ');
  }

  // ---------- vocabulary of roles ----------
  const KIND_WORDS = [
    ['Bunker', /\b(?:bunker shots?|bunkers|bunker|sand shots?|splash(?:es| shots?)?|trap shots?|explosion shots?|out of the sand|from the sand|in the sand)\b/],
    ['Putting', /\b(?:lag putts?|lags|putts?|putted|putting|putt(?:er)? reps?)\b/],
    ['Chipping', /\b(?:chips?|chipped|chipping|pitch(?:es|ed|ing)?|pitch shots?|flops?|flopped|flop shots?|lob shots?|bump and runs?|chip and runs?|wedge shots? around the green)\b/]
  ];
  const kindIn = (s) => { for (const [k, re] of KIND_WORDS) if (re.test(s)) return k; return null; };
  const KIND_NOUN = '(?:lag |short |long |uphill |downhill |straight |breaking |left to right |right to left |sidehill |little |quick |practice |greenside |more |other |extra |easy |hard |tough |flop |pitch |chip |bump and run |sand |bunker |splash |fairway |high |low |soft )*' +
    '(?:putts?|lags|chips?|pitch(?:es)?|flops?|lobs?|bump and runs?|chip and runs?|bunker shots?|bunkers|sand shots?|splash shots?|splashes|trap shots?|shots)';
  const KIND_VERB = /\b(chipped|putted|pitched|flopped|splashed|lagged|chipping|putting|pitching)\b/;
  const VERB = '(?:hit|hitting|did|took|tried|attempted|rolled|practiced|practised|worked on|went through|ran through|knocked|stroked|chipped|putted|pitched|flopped|splashed|lagged)';
  const APPROX = '(?:about|around|roughly|maybe|like|probably|approximately|close to|nearly|almost|some|over|just over|just under|under|at least)';
  const SUCCESS_VERBS = '(?:made|make|holed|hold|sank|sunk|sink|drained|knocked in|rolled in|buried|canned|dropped|poured in|got in|hit in|made it)';
  const NUMQ = '(\\d+(?:\\.\\d+)?|all|none|half|most)';

  const say = (n) => String(n);
  const ft = (n, u) => `${n} ${u === 'yd' ? (n === 1 ? 'yard' : 'yards') : n === 1 ? 'foot' : 'feet'}`;

  /** Remove time, money, holes, break and the like, so those numbers are never counts. */
  function takeNoise(s, ignored) {
    return s.replace(/\b(?:for |in |about |like )?(\d+(?:\.\d+)?) (?:minutes?|mins?|hours?|hrs?|seconds?|secs?|pm|am|p m|a m|o'?clock|bucks|dollars|holes|days?|weeks?|months?|years?|times? a week|balls? on the range|range balls?|buckets?)\b/g, (m) => { ignored.push(m.trim()); return ' '; })
      .replace(/\b(\d+(?:\.\d+)?) (?:in|ft|cups?) (?:of )?(?:break|left|right|outside|of the hole break)\b/g, (m) => { ignored.push(m.trim()); return ' '; })
      .replace(/\b(?:hole|number|#) ?(\d+)\b/g, (m) => { ignored.push(m.trim()); return ' '; });
  }

  /** "18, no, 17" is 17. "18 or 19" is a doubt. */
  function takeCorrections(s, doubts) {
    s = s.replace(/\b(\d+(?:\.\d+)?)( (?:ft|yd|in))?,? (?:no,? |nope,? |sorry,? |wait,? |i mean,? |i meant,? |actually,? |or rather,? |make that,? |scratch that,? |correction,? )+(?:it was |it's |make it |make that )?(\d+(?:\.\d+)?)\b/g, (m, a, u, b) => b + (u || ''));
    s = s.replace(/\b(\d+(?:\.\d+)?) or (\d+(?:\.\d+)?)\b(?! (?:ft|yd|in)? ?(?:putts?|chips?))/g, (m, a, b) => { doubts.push([Number(a), Number(b)]); return P('doubt' + (doubts.length - 1)); });
    return s;
  }

  /** "5/20", "5 of 20", "5 out of the 20", "18 for 20". */
  function takeFractions(s, fr) {
    return s.replace(/\b(\d+|all|none|half)\s*(?:\/|out of|of|for)\s*(?:the |my |those |these |them |all )?(\d+)\b(?! (?:ft|yd|in)\b)(?! pct)/g, (m, a, b) => {
      fr.push({ num: a === 'all' ? Number(b) : a === 'none' ? 0 : a === 'half' ? Number(b) / 2 : Number(a), den: Number(b) });
      return ' ' + P('f' + (fr.length - 1)) + ' ';
    });
  }

  const nOf = (w, attempts) => w === 'all' ? attempts : w === 'none' ? 0 : w === 'half' ? (attempts == null ? null : attempts / 2) : w === 'most' ? null : Number(w);

  // ---------- one memo to sets ----------
  /**
   * @param {string} text
   * @param {{kind?:string|null}} [ctx] kind of the last set, used only for "then 20 more from 10 feet"
   * @returns {{sets:object[], problems:object[], ignored:string[], unused:number[], commands:string[]}}
   */
  function parse(text, ctx = {}) {
    const ignored = [], doubts = [], fr = [], clubs = [], style = {};
    let s = normal(text);
    s = takeClubs(s, clubs);
    s = takeStyle(s, style);
    s = takeNoise(s, ignored);
    s = takeCorrections(s, doubts);
    s = takeFractions(s, fr).replace(/\s+/g, ' ');

    // Someone else's numbers are not Ben's: "my buddy made 8 of 10" is dropped whole.
    s = s.split(/(?=[.,;])|(?= and (?:my|his|her|our|the|a) )|(?= but )/).map(c => {
      const w = c.replace(/^[.,;\s]*(?:and|but|then|while)?\s*/, '').split(/\s+/).slice(0, 3).map(x => x.replace(/[^a-z']/g, ''));
      const lead = w[0] === 'my' || w[0] === 'his' || w[0] === 'her' || w[0] === 'our' || w[0] === 'the' ? w[1] : w[0];
      if (lead && OTHER.has(lead) && /\d|\u27E6/.test(c)) { ignored.push(c.replace(/^[.,;\s]+/, '').trim()); return c.match(/^[.,;]/) ? c[0] + ' ' : ' '; }
      return c;
    }).join('').replace(/\s+/g, ' ');
    // Plans and questions are not practice that happened.
    const plan = /\b(?:going to|gonna|i'?ll|will|want to|wanna|plan(?:ning)? to|should|need to|tomorrow|next time|let'?s|i'?d like to|hope to|hoping to|aim to)\b/.test(s) && !/\b(?:hit|made|chipped|putted|did|holed|missed|got)\b/.test(s.replace(/\b(?:going to|gonna|want to|plan to|need to|hope to) \w+/g, ' '));
    const question = (/\?\s*$/.test(String(text)) || /^\s*(?:how|what|why|when|where|which|who)\b/.test(s)) && !/\b(?:made|hit|chipped|putted|holed|did)\b (?:\d|\u27E6)/.test(s);
    if (plan || question) return { sets: [], problems: [], ignored, unused: [], commands: [], skipped: plan ? 'plan' : 'question' };

    // Heads: where a set starts, and how many were hit.
    const heads = [];
    // One number starts one set, however many patterns find it.
    const addHead = (i, n, opts, at) => { const h = heads.find(x => x.at === at); if (h) { for (const k of ['kind', 'each', 'sets', 'split', 'frac']) if (h[k] == null && opts[k] != null) h[k] = opts[k]; if (opts.approx) h.approx = true; h.inherit = h.inherit && opts.inherit; h.i = Math.min(h.i, i); return; } heads.push({ i, at, ...opts, n }); };
    const numAt = (m, tok) => m.index + m[0].indexOf(tok, m[0].search(/\d|\u27E6/));
    // "20 putts", "20 5 ft putts", "about 30 lag putts", "18 of 20 putts" (a fraction token)
    for (const m of s.matchAll(new RegExp(`(?:\\b${APPROX} )?(\\d+|\\u27E6f\\d+\\u27E7) (?:(?:\\d+(?:\\.\\d+)? (?:ft|yd)|\\u27E6club\\u27E7) )?${KIND_NOUN}\\b`, 'g'))) {
      const tok = m[1], isF = tok.startsWith('\u27E6');
      const before = s.slice(Math.max(0, m.index - 12), m.index);
      if (/\b(?:within|inside|in|to|of|from|at)\s*$/.test(before) && !isF) continue; // "inside 5 ft putts"? no: a radius or distance
      // "made 3 putts" in a set that already has a head is a result, handled later
      if (!isF && new RegExp(`${SUCCESS_VERBS}\\s*(?:${APPROX} )?$`).test(s.slice(0, m.index).trim() + ' ') && heads.length) continue;
      addHead(m.index, isF ? null : Number(tok), { frac: isF ? Number(tok.slice(2, -1)) : null, approx: /^\D/.test(m[0]) && new RegExp(`^${APPROX}`).test(m[0]), kind: kindIn(m[0]), shots: /shots$/.test(m[0]) && !kindIn(m[0]) }, numAt(m, m[1]));
    }
    // "chipped 10", "hit 20 from 5 feet", "putted about 30"
    for (const m of s.matchAll(new RegExp(`\\b${VERB} (?:${APPROX} )?(?:another |more |a |an )?(\\d+)(?: (?:more|balls|shots|times|reps|of them|in a row))?\\b(?! (?:ft|yd|in|pct)\\b)`, 'g'))) {
      const verbKind = kindIn(m[0].split(' ')[0]) || (KIND_VERB.test(m[0]) ? kindIn(m[0]) : null);
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 40);
      if (/^\s*(?:sets|rounds|groups|batches) of\b/.test(after)) continue;
      if (!verbKind && !/^\s*(?:more )?(?:from|at|of)\s/.test(after) && !kindIn(after.slice(0, 25))) continue;
      addHead(m.index, Number(m[1]), { approx: new RegExp(`\\b${APPROX} \\d`).test(m[0]), kind: verbKind || kindIn(after.slice(0, 25)) }, numAt(m, m[1]));
    }
    // "then 20 from 10 feet", "20 more from 15 feet"
    for (const m of s.matchAll(/\b(?:then |and |next |another |also |plus )?(\d+) (?:more |others? |extra )?(?:from|at) (?=\d+(?:\.\d+)? (?:ft|yd)|\d+\b)/g)) {
      const before = s.slice(Math.max(0, m.index - 14), m.index);
      if (new RegExp(`${SUCCESS_VERBS}\\s*$|missed\\s*$|\\b(?:within|inside|left|got)\\s*$`).test(before)) continue;
      addHead(m.index, Number(m[1]), { kind: null, inherit: true }, numAt(m, m[1]));
    }
    // "3 sets of 10 putts": three sets of ten
    for (const m of s.matchAll(new RegExp(`\\b(\\d+) (?:sets|rounds|groups|batches) of (\\d+)\\b`, 'g'))) addHead(m.index, Number(m[2]), { sets: Number(m[1]), kind: kindIn(s.slice(m.index, m.index + 50)) }, m.index + m[0].lastIndexOf(m[2]));
    // "20 balls", "20 of them", "20 reps": a count when the memo names the kind and nothing else gave one
    if (kindIn(s)) for (const m of s.matchAll(/\b(\d+) (?:balls|shots|reps|of them|of those|attempts|tries|total|in total)\b(?! (?:were|was|went|finished|ended|made|inside|within|got|on|in|stayed|came|from the|out))/g)) {
      const before = s.slice(Math.max(0, m.index - 14), m.index);
      if (new RegExp(`${SUCCESS_VERBS}\\s*$|missed\\s*$|\\b(?:within|inside|got|left)\\s*$`).test(before)) continue;
      addHead(m.index, Number(m[1]), { kind: null }, m.index);
    }
    // Speech run together: "1020 foot chips" is most likely 10 chips from 20 feet, but it is asked, not assumed.
    for (const m of s.matchAll(new RegExp(`\\b(\\d{3,4}) (ft|yd) ${KIND_NOUN}\\b`, 'g'))) {
      const d = m[1], cut = d.length === 3 ? 1 : 2, a = Number(d.slice(0, cut)), b = Number(d.slice(cut));
      if (Number(d) < 100 || !a || !b) continue;
      addHead(m.index, a, { kind: kindIn(m[0]), split: { attempts: a, distance: b, unit: m[2], heard: Number(d) } }, m.index);
    }
    // "then 10 more": the same kind, and the same distance unless another is said
    for (const m of s.matchAll(/\b(?:then|and|plus|did|hit) (?:another )?(\d+) more\b(?! (?:from|at|ft|yd))/g)) addHead(m.index, Number(m[1]), { kind: null, inherit: true, same: true }, numAt(m, m[1]));
    // "10 each from 3, 6 and 9 feet"
    for (const m of s.matchAll(new RegExp(`\\b(\\d+) (?:${KIND_NOUN} )?(?:each|apiece|a piece|from each|at each|per distance|at every distance)\\b`, 'g'))) addHead(m.index, Number(m[1]), { each: true, kind: kindIn(s.slice(m.index, m.index + 60)) }, numAt(m, m[1]));
    heads.sort((a, b) => a.i - b.i);

    // No head: a fraction can be one ("made 18 of 20 from 5 feet"). Otherwise these are results for the last set.
    const firstF = s.match(/\u27E6f(\d+)\u27E7/);
    if (!heads.length && firstF) heads.push({ i: firstF.index, n: null, frac: Number(firstF[1]), kind: null });
    if (!heads.length) return { sets: [], problems: [], ignored, unused: [], commands: [], results: results(s, null, fr, doubts, ignored, text) };

    const sets = [], problems = [], unused = [];
    heads.forEach((h, k) => {
      const start = k === 0 ? 0 : h.i, end = k + 1 < heads.length ? heads[k + 1].i : s.length;
      let seg = s.slice(start, end);
      // The head's own number is spoken for: blank it so it is not read again as a result or a distance.
      const at = h.at - start, numLen = h.at != null && at >= 0 && at < seg.length ? (seg.slice(at).match(/^\d+/) || [''])[0].length : 0;
      if (numLen) seg = seg.slice(0, at) + ' '.repeat(numLen) + seg.slice(at + numLen);
      if (h.split) seg = seg.replace(new RegExp(`\\b${h.split.heard} (ft|yd)\\b`), (m) => ' '.repeat(m.length));
      const r = results(seg, h, fr, doubts, ignored, text);
      if (h.split) { r.distance = h.split.distance; r.unit = h.split.unit; }
      let kind = h.kind || kindIn(seg) || (k === 0 && !heads.slice(1).some(x => x.kind) ? kindIn(s) : null);
      if (!kind && (h.inherit || k > 0) && sets.length) kind = sets[sets.length - 1].kind;
      if (!kind && k === 0 && ctx.kind && h.inherit) kind = ctx.kind;
      // "made" with feet and nothing else said is putting: chips and bunker shots are "holed".
      if (!kind && r.madeVerb && !r.holedVerb && (r.distance == null || r.unit === 'ft')) kind = 'Putting';
      let attempts = h.n, approx = !!h.approx || r.approx;
      if (h.frac != null) { const f = fr[h.frac]; f.used = true; attempts = f.den; if (r.success == null && r.inside == null && r.missed == null && r.made == null) r.success = f.num; }
      const base = { kind, attempts, success: null, distance: r.distance, unit: r.unit || (r.distance != null ? null : 'ft'), radius: null,
        club: null, flight: null, style: null, note: String(text).trim(), approx: approx || undefined };
      // Club and style belong to the set they were said in; with one set, to it.
      const segClubs = (seg.match(/\u27E6club\u27E7/g) || []).length;
      if (heads.length === 1) { const cs = [...new Set(clubs.filter(c => c !== 'Putter'))]; base.club = cs.length === 1 ? cs[0] : null; if (cs.length > 1) base.clubs = cs; }
      else if (segClubs) { const before = (s.slice(0, start).match(/\u27E6club\u27E7/g) || []).length; base.club = clubs[before] && clubs[before] !== 'Putter' ? clubs[before] : null; }
      if (heads.length === 1 || seg === s) { base.flight = style.flight || null; base.style = style.style || null; }
      if (kind === 'Putting') { base.club = null; base.flight = null; }
      if (r.distances && r.distances.length > 1) { base.distance = null; base.distances = r.distances; }
      if (h.same && base.distance == null && !base.distances && sets.length) { const p0 = sets[sets.length - 1]; base.distance = p0.distance; base.unit = p0.unit; if (p0.club && !base.club) base.club = p0.club; }
      // Results, by role.
      const n = attempts;
      let success = null;
      if (kind === 'Putting') {
        if (r.inside != null) { success = nOf(r.inside, n); base.radius = r.radius; if (r.made != null) base.holed = nOf(r.made, n); }
        else if (r.made != null) success = nOf(r.made, n);
        else if (r.success != null) success = r.success;
        if (r.missed != null && n != null) { const m = nOf(r.missed, n); if (success == null && base.radius == null) success = n - m; else if (base.radius == null && success + m !== n) r.mismatch = { made: success, missed: m }; }
      } else {
        if (r.inside != null) { success = nOf(r.inside, n); base.radius = r.radius; }
        if (r.made != null || r.holed != null) base.holed = nOf(r.holed ?? r.made, n);
        if (r.success != null && success == null) { if (r.successIsInside || r.radius != null) { success = r.success; base.radius = r.radius; } else if (!kind) { success = r.success; base._generic = true; } else base.holed = r.success; }
        if (r.missed != null && n != null && base.holed == null && success == null) { /* "missed 4" on chips: missed what? kept as a note */ base.missedNote = nOf(r.missed, n); }
      }
      if (r.close && r.close.length > 1) base.close = r.close.map(c => ({ count: nOf(c.count, n), radius: c.radius }));
      if (r.onGreen != null) base.onGreen = nOf(r.onGreen, n);
      if (r.upDown != null) base.upDown = nOf(r.upDown, n);
      if (r.out != null) base.out = r.out === 'left' ? null : nOf(r.out, n);
      if (r.leftIn != null && n != null) base.out = n - nOf(r.leftIn, n);
      if (r.pct != null && n != null) { const v = n * r.pct / 100; if (success == null) success = Math.round(v); if (Math.abs(v - Math.round(v)) > .01) base.approx = true; }
      base.success = success;
      // Ladders and repeats: "10 each from 3, 6 and 9 feet, made 10, 8 and 5", "3 sets of 10 putts, made 9, 8 and 10"
      const many = h.each && r.distances && r.distances.length > 1 ? r.distances.map(d => ({ distance: d })) : h.sets > 1 ? Array.from({ length: Math.min(h.sets, 20) }, () => ({})) : null;
      if (many) {
        const list = r.list || [];
        const value = (i) => list[i] == null ? null : r.listVerb === 'missed' ? (n == null ? null : n - list[i]) : list[i];
        many.forEach((x, i) => {
          const one = { ...base, ...x, success: list.length ? value(i) : base.success };
          if (x.distance != null) delete one.distances;
          if (r.listRadius != null) one.radius = r.listRadius;
          if (r.listVerb === 'holed' && one.kind !== 'Putting') { one.holed = list[i] ?? null; one.success = base.success; }
          sets.push(one);
        });
        if (list.length && list.length !== many.length) problems.push({ type: 'ladder', set: sets.length - 1, said: list.length, distances: many.length });
        return;
      }
      sets.push(base);
      const i = sets.length - 1;
      // What needs one question.
      if (r.doubt) problems.push({ type: 'doubt', set: i, field: r.doubt.field, options: r.doubt.options });
      if (h.frac == null && r.fracDen != null && n != null && r.fracDen !== n) problems.push({ type: 'count', set: i, options: [n, r.fracDen], num: r.fracNum, field: r.fracField });
      if (!kind) problems.push({ type: 'kind', set: i });
      if (n == null) problems.push({ type: 'attempts', set: i });
      if (n != null && success != null && success > n) problems.push({ type: 'over', set: i, success });
      for (const f of ['holed', 'onGreen', 'upDown', 'out']) if (n != null && base[f] != null && base[f] > n) problems.push({ type: 'over', set: i, field: f, success: base[f] });
      if (r.mismatch) problems.push({ type: 'mismatch', set: i, ...r.mismatch });
      if (r.distance != null && !r.unit && kind && kind !== 'Putting') problems.push({ type: 'unit', set: i, distance: r.distance });
      if (r.distance != null && !r.unit && kind === 'Putting') base.unit = 'ft';
      if (r.distances && r.distances.length > 1 && !h.each && r.distSep === 'and' && n != null) problems.push({ type: 'each', set: i, distances: r.distances });
      if (r.half && n != null && n % 2) base.approx = true;
      if (h.split) problems.unshift({ type: 'split', set: i, ...h.split });
      // A number with no role is read back.
      for (const x of (r.rest || '').replace(/\u27E6[^\u27E7]*\u27E7/g, ' ').matchAll(/\b\d+(?:\.\d+)?\b/g)) unused.push(Number(x[0]));
    });
    for (const s2 of sets) { if (!s2.unit && (s2.distance == null || s2.kind === 'Putting')) s2.unit = 'ft'; if (s2.approx === undefined) delete s2.approx; if (s2.distances === undefined) delete s2.distances; }
    return { sets, problems, ignored, unused, commands: [] };
  }

  /** The numbers in a piece of a memo, by role. */
  function results(seg, head, fr, doubts, ignored, raw) {
    const r = { distance: null, unit: null, radius: null, inside: null, made: null, missed: null, holed: null, success: null, onGreen: null, upDown: null, out: null, leftIn: null, pct: null, close: [], list: null, approx: false };
    let s = ' ' + seg + ' ';
    const other = (i) => { const w = s.slice(Math.max(0, i - 40), i).trim().split(/\s+/).slice(-4); return w.some(x => OTHER.has(x.replace(/[^a-z']/g, ''))) && !w.includes('i'); };
    const eat = (m) => { s = s.replace(m, ' '.repeat(m.length)); };
    const fracAt = (tok) => { const k = Number(tok.slice(2, -1)); return fr[k]; };
    if (new RegExp(`\\b${APPROX} (?:\\d|\\u27E6f)`).test(s)) r.approx = true;
    // Doubts: "18 or 19"
    for (const m of s.matchAll(/\u27E6doubt(\d+)\u27E7/g)) { const [a, b] = doubts[Number(m[1])]; const before = s.slice(0, m.index); const field = new RegExp(`(?:${SUCCESS_VERBS}|missed)\\s*$`).test(before.trim() + ' ') ? 'success' : /(?:within|inside)\s*$/.test(before) ? 'radius' : /(?:from|at)\s*$/.test(before) ? 'distance' : head && head.i != null && m.index < 6 ? 'attempts' : 'success'; r.doubt = { field, options: [a, b] }; if (field === 'success') r.madeVerb = true; }
    // Distances: ranges and lists first. "from 3 to 9 ft", "from 3, 6 and 9 ft", "between 3 and 6 ft", "3-6 ft"
    let m;
    const listRe = /\b(?:from|at|between)? ?(\d+(?:\.\d+)?)(?: ?(ft|yd))? ?(?:,|and|to|-|through|thru|or) ?(?:then )?(\d+(?:\.\d+)?)(?: ?(ft|yd))?(?: ?(?:,|and) ?(\d+(?:\.\d+)?)(?: ?(ft|yd))?)?(?: ?(?:,|and) ?(\d+(?:\.\d+)?))? (ft|yd)\b/;
    if ((m = s.match(listRe)) && /\b(?:from|at|between)\b/.test(m[0]) && !/\b(?:within|inside)\s*$/.test(s.slice(0, m.index))) {
      const nums = [m[1], m[3], m[5], m[7]].filter(Boolean).map(Number);
      r.distances = nums; r.unit = m[8]; r.distSep = /\bto\b|-|through|thru|between/.test(m[0]) && nums.length === 2 && !/between \d+(?:\.\d+)? (?:ft |yd )?and/.test(m[0]) ? 'range' : /between/.test(m[0]) ? 'range' : 'and';
      if (r.distSep === 'range') r.distances = nums;
      eat(m[0]);
    }
    // Lists, for ladders and sets: "made 10, 8 and 5", "got 4, 3 and 1 inside 3 ft"
    const LIST = '(\\d+)(?: ?, ?| and | then )(\\d+)(?:(?: ?, ?| and | then )(\\d+))?(?:(?: ?, ?| and | then )(\\d+))?(?:(?: ?, ?| and | then )(\\d+))?';
    const li = s.match(new RegExp(`\\b(?:got|had|left|put|made|holed|sank|knocked in)? ?${LIST} (?:inside|within|in) (\\d+(?:\\.\\d+)?) ?(ft|in)\\b`));
    if (li && (head && (head.each || head.sets))) { r.list = li.slice(1, 6).filter(Boolean).map(Number); r.listRadius = Number(li[6]) * (li[7] === 'in' ? 1 / 12 : 1); eat(li[0]); }
    const lm = head && (head.each || head.sets) ? s.match(new RegExp(`\\b(${SUCCESS_VERBS}|missed) ${LIST}\\b(?! (?:ft|yd|in)\\b)(?! (?:inside|within))`)) : null;
    if (lm && !r.list) { r.list = lm.slice(2, 7).filter(Boolean).map(Number); r.listVerb = /^miss/.test(lm[1]) ? 'missed' : /holed/.test(lm[1]) ? 'holed' : 'made'; r.madeVerb = true; if (!(head && (head.each || head.sets))) { r[r.listVerb] = String(r.list[0]); } eat(lm[0]); }
    // Inside counts with a radius: "5 were within 5 ft", "got 4 inside 3 ft", "15 inside 3 ft", "5/20 within 5 ft", "all inside a foot"
    const insideRe = new RegExp(`(?:\\b(?:got|left|had|put|finished|stopped|ended up|ended|rolled|knocked|leaving)\\s+)?(?:${APPROX} )?(\\u27E6f\\d+\\u27E7|${NUMQ.slice(1, -1)})\\s+(?:of (?:them|those|these) |more |shots |chips |putts |balls )?(?:were |was |ended up |ended |finished |stopped |got |came |rolled |are |within |inside )*(?:(?:to )?within|inside(?: of)?|in(?:side)? a|to|in) (\\d+(?:\\.\\d+)?) ?(ft|in|yd)(?: circle)?\\b`, 'g');
    for (const x of s.matchAll(insideRe)) {
      if (other(x.index)) { ignored.push(x[0].trim()); eat(x[0]); continue; }
      let count = x[1]; const rad = Number(x[2]) * (x[3] === 'in' ? 1 / 12 : x[3] === 'yd' ? 3 : 1);
      if (count.startsWith('\u27E6')) { const f = fracAt(count); f.used = true; count = f.num; if (!head || head.frac == null) { r.fracDen = f.den; r.fracNum = f.num; r.fracField = 'inside'; } }
      r.close.push({ count, radius: Math.round(rad * 100) / 100 });
      eat(x[0]);
    }
    // "within 5 ft" with no count before it: the radius for a count said elsewhere ("5 of 20 were close, within 5 ft").
    const bareRad = s.match(/\b(?:within|inside(?: of)?|in a) (\d+(?:\.\d+)?) ?(ft|in|yd)\b/);
    if (r.close.length) { r.inside = r.close[0].count; r.radius = r.close[0].radius; r.successIsInside = true; }
    // Made, holed, missed
    for (const x of s.matchAll(new RegExp(`\\b(?:i |and |then )?(${SUCCESS_VERBS}|missed|miss) (?:${APPROX} |only |just |exactly |another |the first |the last |every )?(\\u27E6f\\d+\\u27E7|\\u27E6doubt\\d+\\u27E7|${NUMQ.slice(1, -1)})(?: pct)?(?!\\w)`, 'g'))) {
      if (other(x.index)) { ignored.push(x[0].trim()); eat(x[0]); continue; }
      const verb = x[1], missed = /^miss/.test(verb); let v = x[2];
      if (v.startsWith('\u27E6doubt')) { eat(x[0]); continue; }
      if (/ pct$/.test(x[0])) { r.pct = Number(v); if (missed) r.pct = 100 - r.pct; r.madeVerb = true; eat(x[0]); continue; }
      if (v.startsWith('\u27E6f')) { const f = fracAt(v); f.used = true; v = f.num; if (!head || head.frac == null) { r.fracDen = f.den; r.fracNum = f.num; r.fracField = missed ? 'missed' : 'made'; } else if (missed && head.frac != null) { /* "missed 2 of 20" as the head */ r.missed = f.num; r.madeVerb = true; eat(x[0]); continue; } }
      if (missed) { r.missed = v; r.madeVerb = true; } else if (/holed|hold/.test(verb)) { r.holed = v; r.holedVerb = true; if (r.made == null) r.made = v; } else { r.made = v; r.madeVerb = true; }
      if (v === 'half') r.half = true;
      eat(x[0]);
    }
    // "18 went in", "18 dropped", "made 18" said as "18 made"
    for (const x of s.matchAll(new RegExp(`\\b(?:${APPROX} )?(\\u27E6f\\d+\\u27E7|${NUMQ.slice(1, -1)}) (?:of (?:them|those|these) )?(?:went in|dropped|fell|were made|made|in the hole|in the cup|holed|were holed|found the hole|i made|went down)\\b`, 'g'))) {
      if (other(x.index)) { ignored.push(x[0].trim()); eat(x[0]); continue; }
      let v = x[1]; if (v.startsWith('\u27E6f')) { const f = fracAt(v); f.used = true; v = f.num; if (!head || head.frac == null) { r.fracDen = f.den; r.fracNum = f.num; r.fracField = 'made'; } }
      if (/holed/.test(x[0])) { r.holed = v; r.holedVerb = true; }
      if (r.made == null) r.made = v; r.madeVerb = true; eat(x[0]);
    }
    // "50 percent" with no verb is how many were made.
    const bp = s.match(/\b(\d+(?:\.\d+)?) pct\b/); if (bp && r.pct == null) { r.pct = Number(bp[1]); r.madeVerb = true; eat(bp[0]); }
    // On the green, up and down, out of the bunker
    for (const x of s.matchAll(new RegExp(`\\b(?:got |hit |put |had |kept )?${NUMQ} (?:of (?:them|those) )?(?:on|onto|hit|found|stayed on|held|reached) (?:the )?greens?\\b|\\b(?:on|hit|found) (?:the )?greens? ${NUMQ}\\b`, 'g'))) { r.onGreen = x[1] || x[2]; eat(x[0]); }
    for (const x of s.matchAll(new RegExp(`\\b(?:got )?up and down ${NUMQ}(?: times)?\\b|\\b${NUMQ} (?:up and downs?|ups and downs|saves)\\b`, 'g'))) { r.upDown = x[1] || x[2]; eat(x[0]); }
    for (const x of s.matchAll(new RegExp(`\\b(?:got|hit|got out|splashed|blasted) ${NUMQ} (?:of (?:them|those) )?(?:out|onto the green)\\b|\\b${NUMQ} (?:got out|came out|out of the (?:bunker|sand|trap)|escaped|were out)\\b|\\bgot out (?:with )?${NUMQ}\\b|\\b${NUMQ} out\\b(?! of)`, 'g'))) { r.out = x[1] || x[2] || x[3] || x[4]; eat(x[0]); }
    for (const x of s.matchAll(new RegExp(`\\bleft ${NUMQ} (?:in|still in) (?:the )?(?:bunker|sand|trap)\\b|\\b${NUMQ} (?:stayed|were left) in (?:the )?(?:bunker|sand|trap)\\b`, 'g'))) { r.leftIn = x[1] || x[2]; eat(x[0]); }
    // A fraction that was not used above, in a piece with no head: "5/20 were close"
    for (const x of s.matchAll(/\u27E6f(\d+)\u27E7/g)) { const f = fr[Number(x[1])]; if (f.used || head && head.frac === Number(x[1])) continue; if (!bareRad) continue; f.used = true; r.inside = f.num; r.radius = Number(bareRad[1]); r.successIsInside = true; if (!head || head.frac == null) { r.fracDen = f.den; r.fracNum = f.num; } eat(x[0]); }
    if (r.inside == null && bareRad && !r.close.length) {
      // "close, within 5 ft" with no count: radius only. A count may come later.
      const cnt = s.match(new RegExp(`\\b${NUMQ} (?:of (?:them|those) )?(?:were |was )?(?:close|good|good ones|tight|kick ?ins?|gimmes?)\\b`));
      if (cnt) { r.inside = cnt[1]; r.radius = Number(bareRad[1]) * (bareRad[2] === 'in' ? 1 / 12 : bareRad[2] === 'yd' ? 3 : 1); r.successIsInside = true; eat(cnt[0]); }
      eat(bareRad[0]);
    }
    // Single distance: "from 5 ft", "5 ft putts", "at 20 yd", "from 20" (no unit)
    if (!r.distances) {
      const d = s.match(/\b(?:from|at|of|out|away from|off)? ?(\d+(?:\.\d+)?) (ft|yd)\b/) || s.match(/\b(?:from|at) (\d+(?:\.\d+)?)\b(?! (?:pct|in)\b)/);
      if (d) { r.distance = Number(d[1]); r.unit = d[2] || null; eat(d[0]); }
    }
    r.rest = s;
    return r;
  }


  // ---------- questions ----------
  function ask(problem, set) {
    const noun = set.kind ? KINDS[set.kind] : 'shots';
    switch (problem.type) {
      case 'doubt': return problem.field === 'distance' ? `Was it ${problem.options[0]} or ${problem.options[1]} ${set.unit === 'yd' ? 'yards' : 'feet'}?` : `Was it ${problem.options[0]} or ${problem.options[1]}?`;
      case 'count': return `Was that ${problem.options[0]} ${noun} or ${problem.options[1]}?`;
      case 'kind': return set.attempts != null ? `Were those ${set.attempts} putts, chips or bunker shots?` : 'Were those putts, chips or bunker shots?';
      case 'attempts': return `How many ${noun} was that?`;
      case 'over': return `You said ${problem.success} from ${set.attempts}. How many ${noun} did you hit?`;
      case 'mismatch': return `You said ${problem.made} made and ${problem.missed} missed from ${set.attempts}. How many did you make?`;
      case 'unit': return `Was that ${problem.distance} feet or ${problem.distance} yards?`;
      case 'each': return `Was that ${set.attempts} from each distance, or ${set.attempts} in all?`;
      case 'split': return `I heard ${problem.heard}. Was that ${problem.attempts} ${noun} from ${ft(problem.distance, problem.unit)}?`;
      case 'ladder': return null;
      default: return null;
    }
  }

  /** Apply an answer to the set it was asked about. Returns false when the words don't answer it. */
  function answer(problem, set, words, sets) {
    const s = normal(words), num = (s.match(/\b(\d+(?:\.\d+)?)\b/) || [])[1], n = num == null ? null : Number(num);
    switch (problem.type) {
      case 'doubt': {
        const pick = problem.options.includes(n) ? n : /\b(?:first|former)\b/.test(s) ? problem.options[0] : /\b(?:second|latter|last)\b/.test(s) ? problem.options[1] : n;
        if (pick == null) return false;
        if (problem.field === 'attempts') set.attempts = pick; else if (problem.field === 'distance') set.distance = pick; else if (problem.field === 'radius') set.radius = pick; else set.success = pick;
        return true;
      }
      case 'split': {
        if (yes(s) && !/\d/.test(s)) return true;
        if (no(s) && !/\d/.test(s)) { set.attempts = null; set.distance = null; return 'again'; }
        const more = parse(words, {}); const x = more.sets[0];
        if (x && x.attempts) { set.attempts = x.attempts; set.distance = x.distance ?? set.distance; if (x.unit) set.unit = x.unit; return true; }
        return false;
      }
      case 'count': { const pick = problem.options.includes(n) ? n : null; if (pick == null) return false; set.attempts = pick; return true; }
      case 'kind': {
        const k = kindIn(s) || (/\bsand|bunker|trap|splash/.test(s) ? 'Bunker' : null); if (!k) return false; set.kind = k;
        if (k === 'Putting') { set.club = null; set.flight = null; }
        // "8 out of 10" said with no verb: holed for putts. For chips it could mean holed or close, so it is not kept.
        if (k !== 'Putting' && set._generic) { set.unusedResult = set.success; set.success = null; }
        delete set._generic; return true;
      }
      case 'attempts': case 'over': { if (n == null || n <= 0) return false; set.attempts = n; return true; }
      case 'mismatch': { if (n == null) return false; set.success = n; return true; }
      case 'unit': { const u = /\b(?:yd|yards?)\b/.test(s) ? 'yd' : /\b(?:ft|feet|foot)\b/.test(s) ? 'ft' : null; if (!u) return false; set.unit = u; return true; }
      case 'each': {
        if (/\b(?:each|every|apiece|a piece|per)\b/.test(s)) {
          // The results were said for all of them together, so they can't be split between the distances.
          const ds = set.distances, i = sets.indexOf(set), counts = ['success', 'holed', 'onGreen', 'upDown', 'out'].filter(k => set[k] != null);
          const one = { ...set }; delete one.distances; for (const k of counts) { if (k === 'success') one.success = null; else delete one[k]; }
          if (counts.length) one.unusedResult = null;
          sets.splice(i, 1, ...ds.map((d, j) => ({ ...one, distance: d, unusedResult: j === 0 && counts.length ? set[counts[0]] : undefined })));
          sets.forEach(x => { if (x.unusedResult === undefined) delete x.unusedResult; });
          return true;
        }
        if (/\b(?:all|total|altogether|in all|combined|overall)\b/.test(s)) return true;
        return false;
      }
      default: return false;
    }
  }

  /** What was saved, said back in one short line. */
  function describe(set) {
    const noun = set.kind ? (set.attempts === 1 ? ONE[set.kind] : KINDS[set.kind]) : 'shots';
    const where = set.distance != null ? ` from ${ft(set.distance, set.unit)}` : set.distances ? ` from ${set.distances.join(' to ')} ${set.unit === 'yd' ? 'yards' : 'feet'}` : '';
    const club = set.club ? `, ${clubWords(set.club)}` : '';
    const style = set.style ? `, ${set.style}` : '';
    const parts = [];
    if (set.kind === 'Putting') {
      if (set.radius != null) parts.push(`${set.success == null ? 'how many' : set.success} inside ${ft(set.radius)}`);
      else if (set.success != null) parts.push(`${set.success} made`);
      if (set.holed != null && set.radius != null) parts.push(`${set.holed} holed`);
    } else {
      if (set.success != null) parts.push(`${set.success} inside ${ft(set.radius)}`);
      if (set.holed != null) parts.push(`${set.holed} holed`);
    }
    if (set.close) set.close.slice(1).forEach(c => parts.push(`${c.count} inside ${ft(c.radius)}`));
    if (set.onGreen != null) parts.push(`${set.onGreen} on the green`);
    if (set.out != null) parts.push(`${set.out} out`);
    if (set.upDown != null) parts.push(`${set.upDown} up and down`);
    const result = parts.length ? ', ' + parts.join(', ') : ', no result said';
    return `${set.approx ? 'About ' : ''}${set.attempts ?? '?'} ${noun}${where}${club}${style}${result}`;
  }
  function clubWords(c) { return { SW: 'sand wedge', LW: 'lob wedge', GW: 'gap wedge', PW: 'pitching wedge', Wedge: 'wedge' }[c] || (/°$/.test(c) ? c.replace('°', ' degree') : c.toLowerCase()); }

  // ---------- the log: memos in, sets saved, one question at a time ----------
  const isUndo = (s) => /^\s*(?:undo|undo (?:that|it|the last(?: one| set)?)|scratch that|delete (?:that|the last(?: one| set)?|it)|take (?:that|it) back|remove (?:that|the last(?: one| set)?)|never mind that last one|forget (?:that|the last one))\s*\.?\s*$/.test(s);
  const isSummary = (s) => /\b(?:summary|sum it up|how did i do|how'?d i do|wrap (?:it )?up|that'?s it for (?:today|the day|now)|done for (?:today|the day|now)|end (?:the |my |this )?(?:session|practice)|finish (?:the |my |this )?(?:session|practice)|i'?m done|all done|that'?s all)\b/.test(s);
  const isCancel = (s) => /^\s*(?:never ?mind|cancel|forget it|forget that|stop|don'?t save(?: it| that)?|scratch that)\s*\.?\s*$/.test(s);
  const isSkip = (s) => /^\s*(?:skip(?: it)?|i don'?t know|don'?t know|dunno|not sure|no idea|i'?m not sure|i forget|i forgot|leave it|pass)\s*\.?\s*$/.test(s);
  const yes = (s) => AFFIRM.some(w => new RegExp(`^\\s*${w}\\b`).test(s)), no = (s) => DENY.some(w => new RegExp(`^\\s*${w}\\b`).test(s));

  /**
   * @param {{storage?:Storage, key?:string, today?:()=>string, now?:()=>string, makeId?:()=>string}} o
   */
  function createLog(o = {}) {
    const key = o.key || KEY, storage = o.storage || null;
    const today = o.today || (() => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); });
    const now = o.now || (() => new Date().toISOString());
    let seq = 0; const makeId = o.makeId || (() => 'ps-' + Date.now().toString(36) + '-' + (++seq));
    let state = load(), pending = null;
    function load() { try { const x = storage && JSON.parse(storage.getItem(key)); if (x && x.version === 1 && Array.isArray(x.sets)) return { version: 1, sets: x.sets, undo: Array.isArray(x.undo) ? x.undo : [] }; } catch (_) {} return { version: 1, sets: [], undo: [] }; }
    function save() { if (storage) storage.setItem(key, JSON.stringify(state)); }
    function keep(sets) {
      const saved = sets.map(x => { const v = { id: makeId(), date: today(), at: now(), ...x }; for (const k of Object.keys(v)) if (v[k] === undefined) delete v[k]; delete v.missedNote; delete v._generic; delete v.unusedResult; return v; });
      state.sets.push(...saved); state.undo.push({ op: 'add', ids: saved.map(x => x.id) }); save();
      return saved;
    }
    const lastSet = () => { const t = today(); for (let i = state.sets.length - 1; i >= 0; i--) if (state.sets[i].date === t) return state.sets[i]; return null; };

    /** Ask the next open question, or keep what is ready. */
    function next(draft) {
      const p = draft.problems.find(x => ask(x, draft.sets[x.set]));
      if (p) { pending = { ...draft, problem: p }; return { kind: 'question', say: ask(p, draft.sets[p.set]), saved: [] }; }
      pending = null;
      const ok = draft.sets.filter(x => x.attempts != null && x.kind);
      const saved = keep(ok), dropped = draft.sets.length - ok.length;
      const unusedResult = draft.sets.map(x => x.unusedResult).filter(x => x != null);
      let line = saved.length ? 'Saved ' + saved.map(describe).join('. And ') + '.' : 'Nothing saved.';
      if (unusedResult.length) draft.unused = [...(draft.unused || []), ...unusedResult];
      if (dropped) line += ` I left out ${dropped === 1 ? 'one set' : dropped + ' sets'} with no count.`;
      const unused = [...new Set(draft.unused || [])];
      if (saved.length && unused.length) line += ` I didn't use the ${unused.length === 1 ? unused[0] : unused.slice(0, -1).join(', ') + ' and ' + unused[unused.length - 1]}.`;
      const ladder = draft.problems.find(x => x.type === 'ladder');
      if (ladder) line += ` I heard ${ladder.said} results for ${ladder.distances} distances, so the rest have none.`;
      return { kind: saved.length ? 'saved' : 'none', say: line, saved };
    }

    /** Not known: the doubtful value of the open question is saved as not said, where the set can still stand. */
    function drop(d) {
      const p = d.problems.find(x => ask(x, d.sets[x.set])); if (!p) return;
      const set = d.sets[p.set];
      if (p.type === 'count' || p.type === 'over') { if (p.field && p.field !== 'inside' && set[p.field] != null && p.field !== 'made' && p.field !== 'missed') set[p.field] = null; else set.success = null; }
      if (p.type === 'doubt') set[p.field === 'distance' ? 'distance' : p.field === 'radius' ? 'radius' : p.field === 'attempts' ? 'attempts' : 'success'] = null;
      if (p.type === 'mismatch') set.success = null;
      if (p.type === 'unit') { set.distance = null; set.unit = 'ft'; }
      if (p.type === 'split') { set.attempts = null; set.distance = null; }
      if (p.type === 'kind' && set._generic) { set.success = null; }
      d.problems = d.problems.filter(x => x !== p);
    }
    function handle(text) {
      const raw = String(text || '').trim(), s = normal(raw).trim();
      if (!s) return { kind: 'none', say: '', saved: [] };
      if (pending) {
        const p = pending.problem, set = pending.sets[p.set];
        if (isCancel(s) || no(s) && !/\d/.test(s) && !['kind', 'split'].includes(p.type)) { pending = null; return { kind: 'cancelled', say: 'Okay, nothing saved from that.', saved: [] }; }
        if (isSkip(s)) { drop(pending); return next(pending); }
        // A whole new set, said instead of an answer: the open one is kept with its doubtful values left out.
        const fresh = parse(raw, { kind: lastSet() && lastSet().kind });
        if (fresh.sets.some(x => x.attempts != null && x.kind && (x.distance != null || x.distances || x.success != null))) {
          const old = pending; while (old.problems.some(x => ask(x, old.sets[x.set]))) drop(old);
          const kept = next(old), r = handle(raw);
          return { ...r, say: (kept.saved.length ? kept.say + ' ' : '') + r.say, saved: [...kept.saved, ...r.saved] };
        }
        const answered = answer(p, set, raw, pending.sets);
        if (answered) {
          pending.problems = pending.problems.filter(x => x !== p);
          if (answered === 'again') pending.problems.unshift({ type: 'attempts', set: p.set });
          // Problems point at set numbers, and an "each" answer may have added sets. Recheck what is left.
          if (p.type === 'each') { const again = []; pending.problems = again; }
          pending.problems = pending.problems.filter(x => !(x.type === 'over' && pending.sets[x.set] && pending.sets[x.set].success <= pending.sets[x.set].attempts));
          if (p.type === 'count' || p.type === 'attempts') { const st = pending.sets[p.set]; if (st.success != null && st.success > st.attempts) pending.problems.unshift({ type: 'over', set: p.set, success: st.success }); }
          return next(pending);
        }
        return { kind: 'question', say: ask(p, set), saved: [], repeat: true };
      }
      if (isUndo(s)) {
        const u = state.undo.pop(); if (!u) return { kind: 'none', say: 'Nothing to undo.', saved: [] };
        if (u.op === 'add') { const gone = state.sets.filter(x => u.ids.includes(x.id)); state.sets = state.sets.filter(x => !u.ids.includes(x.id)); save(); return { kind: 'undo', say: 'Removed ' + gone.map(describe).join('. And ') + '.', saved: [] }; }
        if (u.op === 'edit') { const i = state.sets.findIndex(x => x.id === u.before.id); if (i >= 0) state.sets[i] = u.before; save(); return { kind: 'undo', say: 'Put back ' + describe(u.before) + '.', saved: [] }; }
      }
      if (isSummary(s) && !/\d/.test(s)) return { kind: 'summary', say: '', saved: [] };
      const last = lastSet();
      const p = parse(raw, { kind: last && last.kind });
      if (!p.sets.length && p.ignored.some(x => OTHER.has((x.match(/^(?:and |but )?(?:my |his |her |our |the )?([a-z']+)/) || [])[1]))) return { kind: 'none', say: "That sounded like someone else's numbers, so I didn't save it.", saved: [] };
      if (p.skipped) return { kind: 'none', say: p.skipped === 'plan' ? "That sounds like a plan, so I didn't save anything." : 'I only log practice here. Ask for a summary when you are done.', saved: [] };
      if (p.sets.length) return next(p);
      // No new set: results or a correction for the last one.
      if (p.results && last) {
        const r = p.results, before = JSON.parse(JSON.stringify(last)), changed = [];
        const correcting = /\b(?:actually|make that|make it|no,? it was|i mean|correction|change (?:that|it) to|it was)\b/.test(s);
        const bare = s.match(/^(?:no,? |actually,? |sorry,? |make (?:that|it) |correction,? |it was |change (?:that|it) to )+(\d+)(?: (ft|yd|putts?|chips?|shots|bunker shots))?\s*\.?$/);
        if (bare) {
          const v = Number(bare[1]);
          if (bare[2] === 'ft' || bare[2] === 'yd') { last.distance = v; last.unit = bare[2]; changed.push('distance'); }
          else if (bare[2]) { last.attempts = v; changed.push('attempts'); }
          else if (last.success != null || last.kind === 'Putting' && last.radius == null) { if (last.attempts != null && v > last.attempts) { last.attempts = v; changed.push('attempts'); } else { last.success = v; changed.push('result'); } }
          else { last.attempts = v; changed.push('attempts'); }
        } else {
          const fill = (field, v) => { if (v == null) return; if (last[field] == null || correcting) { if (last[field] !== v) { last[field] = v; changed.push(field); } } };
          const n = last.attempts;
          if (last.kind === 'Putting') {
            if (r.inside != null) { fill('success', nOf(r.inside, n)); if (last.radius == null || correcting) last.radius = r.radius; }
            else if (r.made != null) fill('success', nOf(r.made, n));
            else if (r.missed != null && n != null) fill('success', n - nOf(r.missed, n));
          } else {
            if (r.inside != null) { fill('success', nOf(r.inside, n)); if (last.radius == null || correcting) last.radius = r.radius; }
            if (r.holed != null || r.made != null) fill('holed', nOf(r.holed ?? r.made, n));
          }
          if (r.onGreen != null) fill('onGreen', nOf(r.onGreen, n));
          if (r.upDown != null) fill('upDown', nOf(r.upDown, n));
          if (r.out != null) fill('out', nOf(r.out, n));
          if (r.distance != null && (last.distance == null || correcting)) { last.distance = r.distance; last.unit = r.unit || last.unit || 'ft'; changed.push('distance'); }
          if (r.pct != null && n != null) fill('success', Math.round(n * r.pct / 100));
        }
        if (changed.length) {
          if (last.success != null && last.attempts != null && last.success > last.attempts) { Object.assign(last, before); return { kind: 'none', say: `That's more than the ${last.attempts} you hit, so I left it as it was.`, saved: [] }; }
          state.undo.push({ op: 'edit', before }); save();
          return { kind: 'edited', say: 'Changed it: ' + describe(last) + '.', saved: [last] };
        }
      }
      return { kind: 'none', say: "I didn't catch a practice set in that. Try: 20 putts from 5 feet, made 18.", saved: [] };
    }
    return {
      handle,
      get pending() { return pending ? { ask: ask(pending.problem, pending.sets[pending.problem.set]), type: pending.problem.type } : null; },
      sets: (date) => state.sets.filter(x => !date || x.date === date),
      remove(id) { const i = state.sets.findIndex(x => x.id === id); if (i < 0) return false; const [gone] = state.sets.splice(i, 1); state.undo.push({ op: 'add', ids: [] }); save(); return gone; },
      reload() { state = load(); pending = null; },
      dates: () => [...new Set(state.sets.map(x => x.date))].sort()
    };
  }

  return { parse, normal, createLog, describe, ask, KEY };
});
