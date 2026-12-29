/* Voice engine: talk on the green (Ben, 2026-12-27: "we need to add distance to putts").
 *
 *   read(text, on)    the putts one memo tells: [{from, made, leave}], or null when it is not only about putting
 *   apply(told, acts) those putts on the strokes already there
 *   stats(cards)      make % by distance, how close the lags finish and three-putts by first-putt distance, as counts
 *
 * Like an order to clear (hearing.js), putt talk is known by word classes and every word has to belong to one. A memo
 * with a club, a chip, a yardage or another player in it is left to the ordinary rules. Distances are feet. Only what
 * was said is kept: a putt told without a distance has none, and is left out of the numbers.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./lexicon.js') : root.ScratchVoice.lexicon, node ? require('./history.js') : root.ScratchVoice.history);
  if (node) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.putting = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, H) {
  'use strict';
  const set = (s) => new Set(s.split(' ')), MAX_FT = 150;
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const ORD = { first: 1, second: 2, third: 3, fourth: 4, '1st': 1, '2nd': 2, '3rd': 3, '4th': 4 }, SOUND = { to: 2, too: 2, for: 4, fore: 4, won: 1, ate: 8 };
  const FT = set('feet foot ft footer footers foots'), INCH = set('inch inches');
  const PUTT = set('putt putts put puts putted putting putter lag lagged lagging'), PUTT_SOUND = set('part parts pot pet but butt pat putz'); // after "30 foot", "first", "my"
  const MADE = set('made make holed sank sunk drained buried canned drained'), MISS = set('missed miss missing'), TAP = set('tap tapped tapping tap-in gimme');
  const SIDE = set('left right low high'), PAST = set('past by long beyond'), SHORT = set('short shy');
  const LEFT = set('left leave leaving leaves within ran rolled went blew'), HAVE = set("have i've got facing");
  const FILL = set("i my the a an it that this was is and then so but just about around like maybe roughly probably of on in at up out from with hole cup pin green had one ones um uh okay ok yeah alright finally long little nice hit was from's it's its that's me myself next last another again time away stopped came lipped slid burned edge goes dropped fell");
  const RESULT = { par: 1, birdie: 1, bogey: 1, double: 1, triple: 1, eagle: 1, birdy: 1, boogie: 1, bogie: 1 };

  // "Made a 3 footer to end the hole": the ending says nothing new, and its "to" is not where a putt stopped.
  const ENDING = /[\s,]*\b(?:to|and|that)?\s*(?:end(?:ed|s)?|finish(?:ed|es)?|close[ds]?|complete[ds]?)(?:\s+(?:out|off|up))?(?:\s+(?:it|(?:the|that|this|on|off)\s+(?:the\s+)?(?:hole|whole|hold|haul)))?(?=\s*(?:[.,!]|$))/g;
  function split(text) {
    const raw = String(text || '').toLowerCase().replace(/[’′]/g, "'").replace(ENDING, ' ')
      // The second putt, in other words (Codex QA 2026-12-28): "made the next one from 3", "the comeback", "knocked in the 3 footer".
      .replace(/\b(?:the\s+|my\s+)?(?:come\s?backer|come\s?back|return)(?:\s+(?:putt|one))?\b/g, ' the next one').replace(/\bcoming back\b/g, ' ')
      .replace(/\b(?:knocked|rolled|poured|brushed|tucked|rattled|stroked|dropped|putted|curled|hit|got|put)\s+(?:in\s+(?=(?:the|a|my|that)\s+(?:next|last|second|third|\S+(?:\s+\S+)?[\s-]*(?:foot|feet|ft|')))|(?:it|that)\s+in\b)/g, ' made ')
      .replace(/\b(made|missed|holed|sank|drained|buried)\s+(?:the\s+|my\s+)?(?:next|last)(?:\s+(?:one|putt))?\b/g, ' next one $1 ').replace(/(\d)\s*'(?!\w)/g, '$1 feet ').replace(/(\d)\s*-?\s*(ft|foot|feet|footer|footers|inch|inches)\b/g, '$1 $2 ')
      .replace(/\btap[ -]?in\b/g, 'tap').replace(/\bno good\b/g, 'missed').replace(/\b(two|three|four|2|3|4)[ -]?putt?ed\b/g, '$1 putts').replace(/\b(one|two|three|four)[ -](footers?|foot)\b/g, '$1 $2').replace(/[.,;:!]+(?=\s|$)/g, ' , ').replace(/(\w)-(\w)/g, '$1 $2');
    const w = raw.split(/\s+/).filter(Boolean), T = [];
    const num = (i) => /^\d{1,3}(\.\d)?$/.test(w[i] || '') ? [Number(w[i]), 1] : TENS[w[i]] ? (L.UNITS.indexOf(w[i + 1]) > 0 && L.UNITS.indexOf(w[i + 1]) < 10 ? [TENS[w[i]] + L.UNITS.indexOf(w[i + 1]), 2] : [TENS[w[i]], 1]) : L.UNITS.indexOf(w[i]) > 0 ? [L.UNITS.indexOf(w[i]), 1] : null;
    for (let i = 0; i < w.length;) {
      let n = num(i);
      if (!n && ['a', 'half'].includes(w[i]) && FT.has(w[i + 1])) n = [w[i] === 'half' ? 0.5 : 1, 1];
      if (!n && w[i] === 'half' && w[i + 1] === 'a' && FT.has(w[i + 2])) n = [0.5, 2];
      if (!n && w[i] === 'couple' && (w[i + 1] === 'of' || FT.has(w[i + 1]))) n = [2, w[i + 1] === 'of' ? 2 : 1];
      if (!n && SOUND[w[i]] && (FT.has(w[i + 1]) || INCH.has(w[i + 1])) && i > 0) n = [SOUND[w[i]], 1]; // "left it to feet"
      if (!n) { T.push({ w: w[i] }); i++; continue; }
      let [v, k] = n, unit = null; i += k;
      if (w[i] === 'and' && w[i + 1] === 'a' && w[i + 2] === 'half') { v += 0.5; i += 3; }
      if (FT.has(w[i])) { unit = 'ft'; i++; while (FT.has(w[i])) i++; if (w[i] === 'and' && w[i + 1] === 'a' && w[i + 2] === 'half') { v += 0.5; i += 3; } }
      else if (INCH.has(w[i])) { unit = 'ft'; v = Math.max(0.1, Math.round(v / 1.2) / 10); i++; }
      const art = T.length > 0 && ['a', 'the', 'my', 'from'].includes(T[T.length - 1].w); if (T.length && T[T.length - 1].w === 'a') T.pop();
      if (v === 1 && !unit && !PUTT.has(w[i]) && !(T.length && T[T.length - 1].w === 'from')) { T.push({ w: 'one' }); continue; } // "the first one", not a distance; "made it from 1" is
      T.push({ n: v, unit, art });
    }
    return T;
  }

  /**
   * @param {{last: 'putt'|'green'|'other'|null}} on what the stroke before this memo was
   * @returns {null | {putts: {from?:number, made?:boolean, leave?:number, onto?:boolean, more?:boolean}[], ahead?: number, result?: string}}
   *   onto: said of the putt already on the card. ahead: the putt still to be hit.
   */
  function read(text, on) {
    const T = split(text), N = T.length; if (!N || N > 45 || /\?/.test(text)) return null;
    const w = (i) => (T[i] && T[i].w) || '', any = (s) => T.some(t => s.has(t.w));
    const dist = T.filter(t => t.n != null && t.unit).length, green = on.last === 'putt' || on.last === 'green';
    // A sound-alike of "putt" counts where only the noun can stand.
    T.forEach((t, i) => { if (PUTT_SOUND.has(t.w) && (T[i - 1] && T[i - 1].n != null && T[i - 1].unit || ORD[w(i - 1)] || w(i - 1) === 'my' || i > 0 && ['next', 'last'].includes(w(i - 1)) || RESULT[w(i - 1)] && t.w !== 'part')) t.w = 'putt'; }); // "my birdie butt"
    const putter = any(PUTT) || T.some(t => ORD[t.w]) && dist > 0 || /\bfooters?\b/i.test(text) && (T.some(t => MADE.has(t.w) || MISS.has(t.w)) || any(TAP)) || dist >= 2 && any(MISS) && (any(MADE) || any(TAP));
    if (!putter && !green) return null;
    if (T.some(t => t.w === 'hit' || t.w === 'stopped') && !any(PUTT)) return null; // "hit it to 10 feet" is an approach
    if (!T.every((t, i) => t.n != null || t.w === ',' || PUTT.has(t.w) || MADE.has(t.w) || MISS.has(t.w) || TAP.has(t.w) || SIDE.has(t.w) || PAST.has(t.w) || SHORT.has(t.w) || LEFT.has(t.w) || HAVE.has(t.w) || FILL.has(t.w) || ORD[t.w] || RESULT[t.w] || t.w === 'to' || t.w === 'for')) return null;
    // "From 25 and 1": the last distance of a list, not the word "one".
    const counted = T.some((t, i) => t.n != null && !t.unit && PUTT.has(w(i + 1)));
    T.forEach((t, i) => { if (t.w === 'one' && (['and', ',', 'then'].includes(w(i - 1)) && T[i - 2] && T[i - 2].n != null || counted && T[i - 1] && T[i - 1].n != null) && (i === N - 1 || w(i + 1) === ',')) { delete t.w; t.n = 1; t.unit = null; } });
    const putts = []; let cur = null, count = null, result = null, have = false, listed = null;
    const open = (o = {}) => { cur = { ...o }; putts.push(cur); return cur; };
    const done = () => cur && (cur.made != null || cur.leave != null);
    // "First from 20 feet, then made a 3 footer", "then made it from 3": made or missed belongs to the putt whose distance
    // comes after it, when the putt being told already has one. With a count said, it is also the next one: "2 putts, first from 20, then made it".
    const nextOne = (i) => {
      if (!cur || cur.from == null || done()) return false;
      let k = i + 1; while (T[k] && ['a', 'an', 'the', 'it', 'that', 'my', 'from', 'putt', 'one', 'next', 'second', 'third', 'last', 'about', 'around', 'like', 'in'].includes(T[k].w)) k++;
      const n = T[k]; if (n && n.n != null && (n.unit || w(k - 1) === 'from') && (n.art || k === i + 1) && !PAST.has(w(k + 1)) && !SHORT.has(w(k + 1))) return true;
      return count != null && cur.index != null && cur.index < count && putts.length < count && ['then', 'and', ','].includes(w(i - 1));
    };
    for (let i = 0; i < N; i++) {
      const t = T[i], a = w(i - 1), b = w(i + 1);
      if (t.n != null) {
        if (!t.unit && b && PUTT.has(b) || !t.unit && ['had', 'took'].includes(a) && PUTT.has(b)) { if (count != null || t.n > 6 || !Number.isInteger(t.n)) return null; count = t.n; i++; continue; }
        let p = i - 1; while (p >= 0 && ['about', 'around', 'like', 'maybe', 'roughly', 'probably', 'just', 'a', 'the', 'it', 'me', 'myself', 'with', 'that', 'one'].includes(w(p))) p--;
        let q = p; while (q >= 0 && (ORD[w(q)] || PUTT.has(w(q)) || ['the', 'my'].includes(w(q)))) q--;
        const lead = w(p), after = b === 'and' ? '' : b, leaves = lead === 'to' || LEFT.has(lead) && !(lead === 'left' && MISS.has(w(p - 1))) || LEFT.has(w(q)) && q >= 0 || PAST.has(lead) || SHORT.has(lead) || SHORT.has(after) || PAST.has(after) && after !== 'by' || after === 'by' || after === 'left' && !MISS.has(a) && !['it', 'the', 'me', 'myself', 'that', 'my', 'a'].includes(w(i + 2)) && !(T[i + 2] && T[i + 2].n != null) || after === 'away' || after === 'to' && w(i + 2) === 'go' || w(i + 1) === 'from' && ['hole', 'cup', 'pin'].includes(w(i + 3));
        if (!t.unit && !leaves && lead !== 'from' && !(cur && PUTT.has(a)) && !(count != null && !cur && (PUTT.has(a) || a === ',') && T.slice(i).filter(x => x.n != null).length === count && T.slice(i).every(x => x.n != null || ['and', ',', 'then'].includes(x.w))) && !(listed && ['and', ',', 'then'].includes(a)) && !(listed && count != null && T[i - 1] && T[i - 1].n != null)) return null; // a bare number has to stand where a distance stands ("three putts from 30 6 and 2": a list after a count, round day 2026-12-29)
        if (!(t.n > 0 && t.n <= MAX_FT)) return null;
        if (leaves) {
          if (!cur || cur.leave != null) { if (cur || on.last !== 'putt') { if (cur) return null; if (!any(PUTT)) return null; open(); } else open({ onto: true }); }
          if (cur.made === true) return null;
          cur.leave = t.n; cur.made = false;
        } else {
          // "Putt it to 3 feet from 30": the distance it was hit from can come after where it stopped.
          const own = cur && cur.from == null && !cur.onto && (cur.leave == null || lead === 'from' && cur.made === false) && !(done() && ['and', 'then', ','].includes(a) && !(lead === 'from' && cur.leave != null));
          if (!own) open();
          cur.from = t.n; if (have) cur.ahead = true; listed = cur;
        }
        have = false; continue;
      }
      if (ORD[t.w]) { if (putts[ORD[t.w] - 1] && putts.length === ORD[t.w] && !putts[ORD[t.w] - 1].index) { cur = putts[ORD[t.w] - 1]; cur.index = ORD[t.w]; continue; }
        if (!cur || cur.from != null || done() || cur.index) open(); cur.index = ORD[t.w]; continue; }
      if (HAVE.has(t.w) && !(t.w === 'got' && b === 'it') || t.w === 'putting' || t.w === 'had' && a === 'i' && /^(a|an)?$/.test(b) && T[i + 1] && T[i + 1].n != null) { if (!done() || !cur) have = t.w !== 'had'; else { cur = null; have = true; } continue; }
      if (t.w === 'next' || t.w === 'another') { if (cur && cur.fresh && cur.from == null && cur.leave == null) { delete cur.fresh; cur.more = true; } else if (cur) open(); else open({ more: true }); continue; }
      const tap = TAP.has(t.w), in_ = (t.w === 'went' || t.w === 'dropped' || t.w === 'fell' || t.w === 'goes' || t.w === 'rolled') && b === 'in' || t.w === 'in' && ['putt', 'one', 'it', 'the'].concat('footer').some(x => x === a) && b === 'the' && w(i + 2) === 'hole' || t.w === 'dropped' || t.w === 'in' && T[i - 1] && T[i - 1].n != null && b === 'the' && w(i + 2) === 'hole';
      if (MADE.has(t.w) || tap || in_) {
        // "Made the tap in" is one putt; "missed, tapped in" and "missed tapped in" are two (overnight 2026-12-28: the second was dropped).
        if (tap && t.w !== 'tapped' && t.w !== 'tapping' && a !== ',' && (MADE.has(a) || MISS.has(a) || ['the', 'a', 'my', 'that', 'his', 'her'].includes(a) && (MISS.has(w(i - 2)) || MADE.has(w(i - 2))))) continue;
        // "Putted from 12 feet, tapped in", "first from 16, then a tap in": a tap-in told after a longer putt is the next putt
        // (round day 2026-12-29: these were one putt made from 12, or the 16 was put on the tap-in).
        let j = i - 1; while (['a', 'an', 'the', 'my'].includes(w(j))) j--;
        if (tap && cur && cur.from != null && cur.from > 3 && cur.made == null && cur.leave == null && [',', 'then', 'and'].includes(w(j))) { cur.made = false; open(); cur.made = true; cur.tap = true; have = false; continue; }
        if (!cur || done() || nextOne(i)) open(cur ? {} : { fresh: true });
        cur.made = true; if (tap) cur.tap = true; have = false; continue;
      }
      if (MISS.has(t.w) || ['lipped', 'slid', 'burned'].includes(t.w)) {
        if (cur && cur.made === false && ['lipped', 'slid', 'burned'].includes(t.w)) continue;
        if (!cur || done() || nextOne(i)) open(cur ? {} : { fresh: true });
        cur.made = false; have = false; continue;
      }
      if (SHORT.has(t.w) && cur && cur.made == null && !(T[i + 1] && T[i + 1].n != null)) { cur.made = false; continue; }
      // "Birdie putt", "par putt": names the putt, not the score. Overnight 2026-12-28: "birdie putt from 12 feet missed" and
      // "left my birdie putt 2 feet short" were saved as birdies. It is the score only when that putt is said to go in:
      // "made my birdie putt", "sank the par putt". Anything else is a putt and no score.
      if (RESULT[t.w] && PUTT.has(b)) { const made = [w(i - 1), w(i - 2), w(i - 3)].some(x => MADE.has(x) || TAP.has(x)) && ![w(i - 1), w(i - 2), w(i - 3)].some(x => MISS.has(x) || LEFT.has(x) || x === 'hit'); result = made ? { word: t.w, of: null, named: true } : result; continue; }
      if (RESULT[t.w]) { result = { word: t.w, of: a === 'for' || ['my', 'the', 'a'].includes(a) || PUTT.has(b) ? cur : null }; continue; } // "for par" is the score only when that putt went in last
    }
    const told = putts.filter(p => p.from != null || p.leave != null || p.made != null);
    if (told.length !== putts.length && putts.some(p => p.index && !told.includes(p))) return null;
    if (!told.length) return null;
    // "I have 18 feet", "putting from 18": still to be hit.
    if (told.length === 1 && told[0].ahead && told[0].made == null && count == null) return { putts: [], ahead: told[0].from };
    if (told.some((p, k) => p.made === true && k < told.length - 1)) return null; // a putt that went in is the last one
    if (count != null) {
      if (told.length > count || told.some(p => p.onto) || on.last === 'putt') return null;
      const last = told[told.length - 1];
      if (told.length < count) { if (last.made === true) told.splice(told.length - 1, 0, ...Array.from({ length: count - told.length }, () => ({ made: false }))); else while (told.length < count) told.push({}); }
      told.forEach((p, k) => { if (k < count - 1) p.made = false; }); if (told[count - 1].made === false) return { putts: [], unclear: 'last_missed', count }; told[count - 1].made = true;
    }
    told.forEach((p, k) => { if (k < told.length - 1 && p.made == null) p.made = false; delete p.ahead; });
    const end = told[told.length - 1], score = result && (result.named ? end.made === true : !result.of || count != null || result.of === end && end.made === true) ? result.word : null;
    return { putts: told, ...(count != null ? { count } : {}), ...(score ? { result: score } : {}) };
  }

  /** The strokes with these putts on them, or null when they do not fit. `make(putt)` gives a new stroke its id and source. */
  function apply(told, acts, make) {
    const out = JSON.parse(JSON.stringify(acts)), last = () => out.filter(a => a.status === 'counted').slice(-1)[0];
    if (told.ahead != null) {
      const p = last(); if (!p || p.made === true || p.holed) return null;
      if (p.type === 'putt') { p.leave = told.ahead; p.made = false; delete p.madeGuess; } else { p.pinFt = told.ahead; if (p.type === 'swing' && !p.lie) p.lie = 'green'; }
      return H.derive(out);
    }
    for (const [k, t] of told.putts.entries()) {
      const p = k === 0 ? last() : null, open = p && p.type === 'putt' && (p.made == null || p.madeGuess) && p.leave == null;
      if (k === 0 && p && (p.made === true && !p.madeGuess || p.holed)) return null;
      // "Made it", "missed it", "left it 3 feet short", said of the putt already told.
      if (k === 0 && (t.onto || t.fresh && open && (t.from == null || t.from === p.from) && !t.tap)) {
        if (!p || p.type !== 'putt' || t.onto && p.made === true && !p.madeGuess) return null;
        if (t.made != null) { p.made = t.made; delete p.madeGuess; } if (t.leave != null) p.leave = t.leave; if (t.from != null) { p.from = t.from; delete p.fromGuess; } continue;
      }
      if (k === 0 && t.fresh && t.made === false && t.from == null && p && p.type === 'putt' && p.leave == null) return null; // "missed it" twice: the same miss, or another?
      out.push(make({ ...(t.from != null ? { from: t.from } : {}), ...(t.made != null ? { made: t.made } : {}), ...(t.leave != null ? { leave: t.leave } : {}), ...(told.count != null ? { stated: true } : {}) }));
    }
    return H.derive(out);
  }

  // ---- numbers
  const BANDS = [[0, 3, '3 ft and in'], [3, 5, '4-5 ft'], [5, 7, '6-7 ft'], [7, 10, '8-10 ft'], [10, 19.99, '11-19 ft'], [19.99, Infinity, '20+ ft']];
  const bandOf = (ft) => BANDS.findIndex(([lo, hi]) => ft > lo && ft <= hi);
  /**
   * Every putt with a distance, from finished and open holes, as counts: "2 of 5" is always there beside any percent.
   * Nothing is guessed (overnight 2026-12-28):
   *  - a putt went in when that was said, or when it ended a hole whose logged strokes add up to its score;
   *    on a hole with strokes missing, the last putt logged may not have been the last one hit, so it counts nowhere
   *  - what was left comes from what was said ("left it 3 feet"), else from where the next putt was hit from
   *  - a putt whose distance or outcome is not known counts in no band, and is counted under noDistance or unknownResult
   * threePutts: holes whose putts are all known (the last one went in, or the strokes add up to the score), by where the first
 *   putt was from.
   */
  function stats(cards, lagFrom = 20, good = 3) {
    const bands = BANDS.map(([lo, hi, label]) => ({ lo, hi, label, tries: 0, made: 0, left: [] })), lag = { from: lagFrom, good, tries: 0, close: 0, left: [] };
    const three = BANDS.map(([, , label]) => ({ label, holes: 0, three: 0 })); let noDistance = 0, unknownResult = 0, total = 0, threeNoDistance = 0, holesKnown = 0, threeTotal = 0;
    for (const card of [].concat(cards).filter(Boolean)) for (const h of Object.values(card.holeData)) {
      const hit = H.counted(H.actsOf(h)), P = hit.filter(a => a.type === 'putt'), end = hit[hit.length - 1];
      // Strokes missing from the hole, and no count of putts said: the putts logged may not be all of them (QA 2026-12-28).
      const complete = h.score != null && hit.length === h.score, all = h.score == null || complete || P.some(p => p.stated) || P.length >= 3;
      P.forEach((p, k) => {
        total++; const next = P[k + 1], made = p.made ?? (complete && p === end && !p.loose ? true : null), left = made ? 0 : p.leave ?? (next && next.from != null ? next.from : null);
        if (p.from == null) { noDistance++; return; }
        if (made == null) { unknownResult++; return; }
        const b = bands[bandOf(p.from)]; if (!b) return;
        b.tries++; if (made) b.made++; else if (left != null) b.left.push(left);
        if (p.from >= lagFrom && left != null) { lag.tries++; if (left <= good) lag.close++; if (!made) lag.left.push(left); }
      });
      // Three-putts: only holes that ended with a putt that went in, so the count of putts is the whole count.
      if (P.length && all && end && end.type === 'putt' && (end.made === true || complete && end.made !== false) && !(h.score != null && hit.length > h.score)) {
        holesKnown++; if (P.length >= 3) threeTotal++;
        if (P[0].from == null) { threeNoDistance++; continue; }
        const t = three[bandOf(P[0].from)]; if (t) { t.holes++; if (P.length >= 3) t.three++; }
      }
    }
    const avg = (l) => l.length ? Math.round(10 * l.reduce((x, y) => x + y, 0) / l.length) / 10 : null, pct = (k, n) => n ? Math.round(100 * k / n) : null;
    return { total, noDistance, unknownResult, bands: bands.map(({ left, lo, hi, ...b }) => ({ ...b, pct: pct(b.made, b.tries), avgLeft: avg(left) })),
      lag: { from: lagFrom, good, tries: lag.tries, close: lag.close, pct: pct(lag.close, lag.tries), avgLeft: avg(lag.left) },
      threePutts: { holes: holesKnown, three: threeTotal, noDistance: threeNoDistance, bands: three.map(t => ({ ...t, pct: pct(t.three, t.holes) })) } };
  }
  /** "2 of 5", the count always, and the percent only beside it. */
  const count = (k, n) => n ? `${k} of ${n}` : 'none yet';
  /** Every distance in feet that was said, so what is saved can be checked against it. */
  function feet(text) {
    const T = split(text), on = new Set(), nx = (i) => (T[i + 1] && T[i + 1].w) || '';
    T.forEach((t, i) => {
      if (t.n == null || t.n > MAX_FT) return;
      if (t.unit || t.n <= 60 && T[i - 1] && T[i - 1].w === 'from' && !/^(?:yards?|yds?|out)$/.test(nx(i))) { on.add(i); return; }
      // "From 30 6 and 2", "from 20 and 3": the rest of a list of feet (round day 2026-12-29: these were dropped and nobody was told).
      let j = i - 1; while (j >= 0 && ['and', ',', 'then'].includes(T[j].w)) j--;
      if (on.has(j) && !T[j].unit && t.n <= 60 && !PUTT.has(nx(i)) && !/^(?:yards?|yds?|out|iron|wood|hybrid)$/.test(nx(i))) on.add(i);
    });
    return T.filter((t, i) => on.has(i)).map(t => t.n);
  }

  /**
   * Two distances that cannot both be right (round day 2026-12-29): where a stroke stopped (a putt's leave, an approach's pinFt) and
   * where the putt after it was hit from. Putts are read to within 2 feet or 40%, an approach from the fairway to within 3 feet or half.
   * A distance that was only guessed is not checked. Null when they agree.
   */
  function clash(hit) {
    for (let k = 1; k < hit.length; k++) {
      const a = hit[k - 1], b = hit[k]; if (b.type !== 'putt' || b.from == null || b.fromGuess || a.made === true || a.holed) continue;
      const left = a.type === 'putt' ? (a.leaveGuess ? null : a.leave) : a.pinFtGuess ? null : a.pinFt; if (left == null) continue;
      const big = Math.max(left, b.from), slack = a.type === 'putt' ? Math.max(2, 0.4 * big) : Math.max(3, 0.5 * big);
      if (Math.abs(left - b.from) > slack) return { left, from: b.from, a: a.id, b: b.id };
    }
    return null;
  }

  return Object.freeze({ read, apply, stats, count, feet, clash });
});
