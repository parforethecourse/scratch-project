/* Voice engine, layer 0: scope. What does each qualifying word govern, and what does each number count?
 *
 * Runs on the tokens before any fact is read. It answers two questions and nothing else:
 *   1. Is this a report of play here and now? A plan or wish governs what follows it. A closing "that was his", "don't
 *      save that" or "no wait" points back at all of it.
 *   2. Which words are beside the report? "Could be worse", "two geese watching", "my handicap is 4" are taken out, so
 *      they can neither cancel a stroke nor become one.
 * Facts are found by shape (club, count and noun, score word), so unknown words need no list. The word sets here are the
 * closed classes of English: pronouns, modals, negations, question words, copulas.
 */
(function (root, factory) {
  const L = typeof module === 'object' && module.exports ? require('./lexicon.js') : root.ScratchVoice.lexicon;
  const S = typeof module === 'object' && module.exports ? require('./shots.js') : root.ScratchVoice.shots;
  const api = factory(L, S);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.scope = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, S) {
  'use strict';
  const set = (s) => new Set(s.split(',').map(x => x.trim()));
  const MODAL = set("could, couldn't, should, shouldn't, would, wouldn't, might, must, can, can't, cannot, may, shoulda, coulda, woulda, oughta, i'd, it'd, that'd"), WANT = set('wish, wished, need, needed, want, wanted, hope, hoped, hoping, if, unless, intend, intended, aim, aiming, supposed');
  const THINK = set('guess, guessed, thought, think, figured, bet, love, hate, swear, mean');
  const PLAN_LEAD = set("i'll, i'd, will, let's, lets, gonna, gotta, planning, ideally, hopefully, wanna, unless, dreams, dream, imagine, pretend, suppose, tomorrow, if, wish, wished, hope, hoping, intend, intended, would, wouldn't, could, should, shoulda, might, want, need");
  const PLAN_NOUN = set('plan, idea, goal, play, strategy, aim, dream, hope, intention, target, thinking'), COPULA = set("is, are, was, were, am, be, been, i'm, we're, they're"), PRESENT = set("is, are, am, be, i'm, we're, says, say, calls");
  const NEG = set("not, wasn't, isn't, aren't, didn't, don't, doesn't, never, ain't, won't, nobody, nothing, without, hardly"), WH = set("what, what's, how, how's, who, who's, where, where's, why, when, whose");
  const STATES = new Set(['i', "i'm", 'he', "he's", 'she', "she's", 'they', "they're", 'that', "that's", 'thats', 'it', "it's", 'this', 'those', 'these']);
  const AUX = set('did, do, does, is, are, was, were, have, has, am'), PRON = set('i, you, we, he, she, they, it, that, this, my, those, these, anyone, anybody');
  const SUBJECT = set("i, we, it, that, you, this, they, and, but, eagle, birdie, par, bogey"), DET = set('a, an, the, my, our, another, that, this, one'), SELF_PAST = set('hit, made, got, took, putted, chipped, pitched, missed, finished, ended, went, used, drove, holed, sank, had');
  const ASKS = set("score, scored, make, made, count, counted, strokes, stroke, putts, hole, holes, number, club, hit, card, shot, shots, total, par, bogey, birdie, eagle, double, lie, lying"), RECORD = set('save, log, record, write, enter, add, keep, put, mark');
  const UNDO = set('scratch, cancel, delete, erase, disregard, ignore, forget, strike, nevermind, undo, scrap'), OBJECT = set('from, card, scorecard, my, that, it, all, this, everything, those, them, the, whole, thing, of, one, hole, last, please, just, about, entry, no, actually, wait, oops, sorry, mind, for, now, down, me, never, on, second');
  const KIN = new Set([...L.OTHER, 'cousin', 'uncle', 'aunt', 'nephew', 'niece', 'grandpa', 'grandma', 'neighbor', 'neighbour', 'girlfriend', 'boyfriend', 'coworker', 'playing partner', 'stepdad', 'grandson', 'mate']), OWNED = set('his, her, hers, their, theirs, your, yours');
  const PEOPLE = set('people, men, women, children, geese, deer, sheep, fish, mice, feet of'), COUNTED = set('putt, putts, chip, chips, stroke, strokes, shot, shots, penalty, penalties, putted, chipped, pitches, pitch');
  const UNIT = new Set([...Object.keys(L.DISTANCE_UNITS), 'degree', 'times', 'footer', 'footers']), SINGLE_UNIT = set("mph, am, pm, o'clock, oclock, percent, ahead, behind, bucks, degrees, seconds, minutes, dollars"), NOT_PLURAL = set("is, was, this, yes, thanks, plus, us, its, it's, that's, as, his, across, always, was, says, birdies, bogeys, pars, eagles, guess, pass, miss, holes, has, does");
  const LIES = [...S.LIE.keys()].filter(x => !x.includes(' ')), ENDS = new Set([...LIES, 'short', 'long', 'left', 'right', 'ob', 'out', 'into', 'onto', 'on', 'over', 'went', 'finished', 'landed']);
  // What may stand in front of a number that is the score. Anything else in front of it is what the number is about.
  const BEFORE_SCORE = new Set([...L.INTERJECTIONS, ...L.SOFT_BREAK, ...L.TOTAL_VERBS, ...L.CHIP_WORDS, ...L.PUTT_WORDS, ...L.PENALTY_WORDS, ...Object.keys(L.RESULT_NOUNS), ...Object.keys(L.RESULT_VERBS), ...LIES, ...COUNTED,
    'in', 'on', 'me', 'for', 'with', 'just', 'now', 'done', 'hole', 'par', 'yes', 'yeah', 'yep', 'no', 'to', 'a', 'an', 'the', 'my', 'it', 'that', 'this', 'there', 'today', 'total', 'score', 'say', 'call', 'saved', 'walked', 'about', 'up', 'off', 'out', 'short', 'long', 'left', 'right', 'over', 'under', 'of', 'or', 'not', 'at', 'number', 'another', 'only', 'was', 'is', 'again', 'solid', 'last', 'next', 'all', 'down', 'lying', 'from', 'hit', 'missed', 'finished', 'holed', 'around', 'like', 'maybe', 'probably', 'actually', 'wait', 'meant', 'twice', 'then', 'change', 'make', 'correction', 'oops', 'sorry', 'had', 'have', 'got', 'get', 'needed', 'were', 'one', 'pin', 'cup', 'front', 'back', 'nine', 'first', 'second', 'third', 'ob', 'bounds', 'i', 'we', 'you', 'be', 'been', 'take', 'took', 'equals', 'as', 'into', 'instead', 'think', 'guess', 'yesterday']);

  /** @param {string} text @param {any[]} tokens @returns {{kind:null|'plan'|'other'|'past'|'cancel'|'hold'|'elsewhere', text:string, asides:{s:number,e:number}[]}} */
  function read(text, tokens) {
    const W = [];
    for (const t of tokens) {
      if (t.p) { if (W.length) { W[W.length - 1].stop = true; if (!',:#'.includes(t.t)) W[W.length - 1].hard = true; } continue; }
      if (t.num != null || t.ord != null) { W.push({ w: t.t, n: t.num, ord: t.ord, s: t.s, e: t.e }); continue; }
      let at = t.s; for (const part of t.t.split(' ')) { W.push({ w: part, s: at, e: Math.min(t.e, at + part.length) }); at += part.length + 1; }
      W[W.length - 1].e = t.e;
    }
    const w = (i) => (W[i] ? W[i].w : ''), n = (i) => (W[i] ? W[i].n : null), N = W.length;
    const asides = [], cutAway = (a, b) => { if (a < b) asides.push({ s: W[a].s, e: W[b - 1].e }); };
    const out = (kind) => {
      let t = text; for (const x of asides) t = t.slice(0, x.s) + ';' + ' '.repeat(Math.max(0, x.e - x.s - 1)) + t.slice(x.e);
      return { kind, text: t, asides, maybe, doubt, told: told.filter(x => !asides.some(a => x.s >= a.s && x.s < a.e)) };
    };

    // ---- facts by shape
    /** Words taken by a club here, or 0. */
    const club = (i) => {
      if (n(i) != null && L.CLUB_KINDS.has(w(i + 1)) && n(i) <= 15) return 2;
      if (n(i) >= 44 && n(i) <= 64 && w(i + 1) === 'degree') return w(i + 2) === 'wedge' ? 3 : 2;
      for (const k of [2, 1]) { const x = W.slice(i, i + k).map(y => y.w).join(' '); if (L.NAMED_CLUBS[x] != null && L.NAMED_CLUBS[x] !== 'Putter') return k; }
      return 0;
    };
    /** "Two putts", "a chip", "three easy putts": words taken by a count of strokes, or 0. */
    const count = (i) => { if (!(n(i) != null && n(i) <= 15 || ['a', 'couple', 'another'].includes(w(i)))) return 0; for (let k = 1; k <= 3; k++) { if (w(i + k) === 'practice') return 0; if (COUNTED.has(w(i + k))) return W[i + k - 1].stop ? 0 : k + 1; if (W[i + k - 1].stop || n(i + k) != null || DET.has(w(i + k)) || !w(i + k)) return 0; } return 0; };
    const result = (i) => L.RESULT_NOUNS[w(i)] != null || L.RESULT_VERBS[w(i)] != null;
    const own = (i) => { const k = club(i); if (!k) return false; for (let j = i + k; j < i + k + 3 && W[j] && !W[j - 1].stop && !club(j); j++) if (n(j) > 20 || ENDS.has(w(j))) return true; return false; };
    const fact = (i) => club(i) || count(i) || (result(i) ? 1 : 0) || (S.SWING.has(w(i)) || L.CHIP_WORDS.has(w(i)) || S.HOLED.has(w(i)) && w(i) !== 'made' || L.PENALTY_WORDS.has(w(i)) ? 1 : 0);
    const pastVerb = (i) => SELF_PAST.has(w(i)) || S.SWING.has(w(i)) || /ed$/.test(w(i)) && !WANT.has(w(i)) && !['needed', 'missed'].includes(w(i));
    /** "I hit", "I just made": the golfer says what they did. "Had hit" is not that. */
    const did = (i) => { if (w(i) !== 'i' && w(i) !== 'we') return false; let j = i + 1; while (['just', 'then', 'also', 'actually', 'finally'].includes(w(j))) j++; return pastVerb(j) && !(w(j) === 'had' && (pastVerb(j + 1) || ['to', 'hoped'].includes(w(j + 1)))) && (w(j) !== 'had' || !!count(j + 1)); };
    /** "Par would have been nice": what stands before the modal is wished for. "Par, could have been worse" compares, and "par, can you believe it" asks. */
    const governs = (i) => w(i).startsWith('would') && !w(i).endsWith("n't") && (w(i + 1) === 'be' || ['have', 'of'].includes(w(i + 1)) && w(i + 2) === 'been') && !W.slice(i + 1, i + 5).some(x => /^(worse|better|closer|\w+er)$/.test(x.w) && x.w !== 'never');
    /** Does the talk go back to what happened here? */
    const starts = (i) => own(i) || !!count(i) && !['be', 'been'].includes(w(i - 1)) && !(w(i + count(i) - 1) === 'putt' && n(i) > 1 && (w(i - 1) === 'i' || MODAL.has(w(i - 1)) || w(i - 1) === 'to')) || did(i) && (() => { for (let j = i + 1; j < i + 7 && W[j]; j++) if (fact(j) || n(j) != null) return true; return false; })() ||
      result(i) && !(DET.has(w(i - 1)) || ['be', 'been', 'for', 'make', 'made', 'get', 'got', 'had', 'have', 'is', 'on'].includes(w(i - 1))) ||
      /ed$/.test(w(i)) && (S.SWING.has(w(i)) || L.CHIP_WORDS.has(w(i)) || S.HOLED.has(w(i))) || w(i) === 'splashed' || ['chip', 'chipped', 'pitched'].includes(w(i)) && ['on', 'to', 'close', 'onto', 'back', 'up'].includes(w(i + 1)) || w(i) === 'penalty' ||
      ['made', "that's", 'thats', 'got', 'took', 'scored', 'carded', 'shot'].includes(w(i)) && (n(i + 1) != null || DET.has(w(i + 1)) && (n(i + 2) != null || result(i + 2)) || result(i + 1)) && !['have', "i'd", 'should', 'could', 'would', 'if'].includes(w(i - 1)) ||
      ['tapped', 'sank', 'drained', 'holed', 'drained'].includes(w(i)) || S.HOLED.has(w(i)) && ['the', 'my', 'that', 'both'].includes(w(i + 1)) && ['putt', 'putts'].some(x => x === w(i + 2) || x === w(i + 3)) && !['have', 'to', "i'd"].includes(w(i - 1)) ||
      n(i) != null && n(i) <= 15 && (i === N - 1 || W[i].hard) && !club(i) && !club(i - 1) && !['be', 'been', 'a', 'an', 'the', 'my', 'hit', 'hits', 'used', 'took', 'take', 'use', 'needed', 'need', 'or', 'make', 'made', 'get', 'got', 'for', 'than', 'of', 'at', 'this', 'that', 'want', 'is', 'was', 'number', 'have', 'had'].includes(w(i - 1));
    const nextStart = (i) => { let j = i; while (j < N && !starts(j)) { if (W[j - 1] && W[j - 1].stop && j > i) break; j++; } return j; };
    let F = 0; while (F < N && !(club(F) || count(F) || result(F))) F++;
    let maybe = null, doubt = false;
    const told = []; for (let i = 0; i < N; i++) { const k = club(i); if (k) { for (let j = i + k; j < i + k + 3 && W[j] && !W[j - 1].stop && !club(j); j++) if (n(j) > 30 && n(j) < 450 && !club(j) && !['feet', 'foot', 'footer'].includes(w(j + 1))) { told.push({ s: W[i].s, e: W[i + k - 1].e, total: n(j) }); break; } i += k - 1; } }
    // "Six, can we skip this one", "birdie, would you believe it": the score, then talk.
    const first = n(0) != null && n(0) <= 15 && !club(0) && !count(0) || result(0);
    if (F >= N && !first) {
      if (W.filter((x, i) => x.n != null && !(x.n === 1 && ['this', 'that', 'the'].includes(w(i - 1)))).length !== 1 || W.some(x => /^(skip|start|begin|mov|play|go$|tee)/.test(x.w))) return out(null);
      numbers(0);
      return out(null);
    }
    // With a score and no stroke told there is nothing for a remark to stand beside: those words keep their read-back.
    const strokes = W.some((x, i) => club(i) || count(i));

    // ---- pointers back: the last words say what all of it was
    const lastFact = (() => { let e = 0; for (let i = 0; i < N; i++) { const k = club(i) || count(i) || (result(i) ? 1 : 0); if (k) { e = i + k; i += k - 1; } } return e; })();
    for (let i = Math.max(1, F + 1); i < N; i++) {
      if (i < lastFact) continue;
      let j = i; while (['no', 'actually', 'oops', 'sorry', 'please', 'and', 'wait', 'just'].includes(w(j))) j++;
      const undo = UNDO.has(w(j)) && !(w(j) === 'forget' && w(j - 1) === "don't") ? j + 1 : w(j) === 'never' && w(j + 1) === 'mind' ? j + 2 : ["don't", 'dont'].includes(w(j)) && RECORD.has(w(j + 1)) ? j + 2 : w(j) === 'do' && w(j + 1) === 'not' && RECORD.has(w(j + 2)) ? j + 3 : 0;
      if (undo) { let k = undo; while (OBJECT.has(w(k))) k++; if (k === N || ['by', 'back', 'on', 'over', 'near'].includes(w(k)) && k > undo || UNDO.has(w(j)) && k > undo && k >= N - 1) { if (strokes) return out('cancel'); } }
      if (W.slice(i).every(x => ['no', 'wait', 'hold', 'hang', 'on', 'a', 'second', 'sec', 'minute', 'actually', 'oh', 'um', 'uh'].includes(x.w)) && W.slice(i).some((x, k) => x.w === 'wait' && (k > 0 || i === lastFact || W[i - 1].stop) || ['hold', 'hang'].includes(x.w) && w(i + k + 1) === 'on')) { if (strokes) return out('hold'); }
      // "Hit my 7 iron, wait for the yardage": the rest is still to come.
      if (w(i) === 'wait' && w(i + 1) === 'for' && (i === lastFact || W[i - 1].stop) && ['it', 'yardage', 'distance', 'number', 'numbers'].includes(w(N - 1)) && N - i <= 5) { if (strokes) return out('hold'); }
      if (w(i) === 'for') { let k = i + 1; while (['my', 'our', 'the', 'other', 'that'].includes(w(k))) k++; if (strokes && k === N - 1 && KIN.has(w(k))) return out('other'); }
      // "That was his", "those were her shots", "that was my brother".
      const c = ["that's", 'thats', "it's"].includes(w(i)) ? i + 1 : ['that', 'it', 'those', 'these', 'this'].includes(w(i)) && ['was', 'were', 'is', 'are'].includes(w(i + 1)) ? i + 2 : 0;
      if (c) { let k = c; while (['all', 'actually', 'for', 'really', 'by', 'just'].includes(w(k))) k++; if (OWNED.has(w(k)) || w(k) === 'what' && ['he', 'she', 'they'].includes(w(k + 1)) || KIN.has(w(k)) || ['my', 'our', 'the'].includes(w(k)) && KIN.has(w(k + 1))) { if (strokes) return out('other'); } }
    }
    for (let i = lastFact; i < N; i++) for (const k of [2, 1]) { const x = W.slice(i, i + k).map(y => y.w).join(' '); if (strokes && i + k <= N && L.OFF_ROUND.has(x) && /^(last|that|back|other) /.test(x)) return out('past'); }
    if (w(N - 2) === 'if' && w(N - 1) === 'only' && (result(N - 3) || n(N - 3) != null && n(N - 3) < 16 && !club(N - 4))) return out('plan');
    for (let i = 0; i < N; i++) if (n(i) >= 1950 && n(i) <= 2099 && ['in', 'since', 'from', 'of', 'year'].includes(w(i - 1))) return out('past');
    for (let i = 0; i < N; i++) {
      const rel = w(i) === 'next' && ['hole', 'tee', 'one'].includes(w(i + 1)) ? i + 2 : w(i) === 'hole' && w(i + 1) === 'after' && ['this', 'that', 'next'].includes(w(i + 2)) ? i + 3 : 0; if (!rel || w(i - 1) === 'the' && ['made', 'missed', 'holed', 'sank', 'drained'].includes(w(i - 2))) continue;
      if (w(i + 1) === 'one' && !(i === 0 || w(i - 1) === 'the' && ['on', 'for', 'to'].includes(w(i - 2)))) continue;
      if (i > F && [...COPULA, 'looks', 'will', 'should', 'has', 'plays'].includes(w(rel))) { cutAway(i, nextStart(rel)); continue; }
      if (i > F ? ['on', 'for'].includes(w(i - 1)) || w(i - 1) === 'the' && ['on', 'for'].includes(w(i - 2)) : i === 0) return out('elsewhere');
    }

    // ---- a plan or wish in front governs what follows, up to "but" or a new "I hit"
    let from = 0;
    {
      let k = F; while (k > 0 && (DET.has(w(k - 1)) || ['with', 'for', 'about', 'of'].includes(w(k - 1)))) k--;
      let v = k - 1; if (['hit', 'hitting', 'go', 'play', 'use', 'take', 'make', 'get', 'swing', 'hits'].includes(w(v))) v--;
      const lead = W.slice(0, k).map(x => x.w), inf = w(v) === 'to' && v < k - 1 && !['had', 'managed', 'able', 'tried', 'trying', 'decided', 'chose', 'got', 'forced', 'went', 'used', 'back'].includes(w(v - 1));
      const ing = /ing$/.test(w(k - 1)) && ["i'm", 'am', 'was', "we're", 'keep'].includes(w(k - 2)), asks = lead.some(x => WH.has(x) || AUX.has(x)) && ['did', 'do', 'was', 'is', 'can', 'what', 'how', 'which'].includes(lead[0]);
      const noun = lead.some((x, i) => PLAN_NOUN.has(x) && !['i', 'to'].includes(w(i - 1))) && lead.some(x => COPULA.has(x)), present = !lead.includes('should') && PRESENT.has(w(v < k - 1 ? v : k - 1)) && !['it', 'that', 'this', 'here', 'there', 'hole'].includes(w((v < k - 1 ? v : k - 1) - 1));
      const command = lead.some((x, i) => RECORD.has(x) || ['change', 'make', 'give', 'fix', 'correct'].includes(x) && i < 6);
      const wants = lead.findIndex((x, i) => PLAN_LEAD.has(x) && !(x === 'should' && w(i + 1) === 'be') && !(w(i + 1) === 'you' && command) && !(['will', "i'll"].includes(x) && ['take', 'record', 'log'].includes(w(i + 1))));
      // Words in front that say something is, or tell someone to do it, and none that it was done: read back, not saved.
      if (k > 0 && !asks && !lead.some((x, i) => did(i) || n(i) != null) && (lead.some((x, i) => ['is', 'are', 'be'].includes(x) && !['it', 'that', 'this', 'here', 'there'].includes(w(i - 1)) || x === 'to' && ['play', 'hit', 'go', 'be', 'do', 'get'].includes(w(i + 1))) || ['is', 'are'].includes(lead[k - 1]) || ['give', 'put', 'hand', 'say'].includes(lead[0]) && !['me', 'it', 'that', 'us', 'down', 'i'].includes(lead[1]))) doubt = true;
      if (!asks && !command && k > 0 && !lead.some((x, i) => did(i) && !['wish', 'if', 'that', 'only', 'hope', 'say', 'had'].includes(w(i - 1))) && !NEG.has(lead[0]) && (inf || ing || noun || present || wants >= 0 || lead[0] === 'had' && ['i', 'we'].includes(lead[1]))) {
        let e = k; for (e = k; e < N; e++) { if (['but', 'instead'].includes(w(e))) { e++; break; } if (did(e) && !['wish', 'if', 'that', 'when', 'had'].includes(w(e - 1)) || W[e - 1].hard && e > k && !['would', 'could'].includes(w(e))) break; }
        if (e >= N) return out('plan'); cutAway(0, e); from = e;
      } else if (['needed', 'wanted'].some(x => lead.includes(x)) && own(F) && k - 1 > Math.max(lead.lastIndexOf('needed'), lead.lastIndexOf('wanted'))) {
        cutAway(0, k); from = k; // "I needed a good one": the wish has its own object
      } else if (NEG.has(lead[0]) && !lead.some((x, i) => i < 4 && i > 0 && (S.SWING.has(x) || RECORD.has(x) || ['make', 'made', 'get', 'got', 'want', 'have'].includes(x)) && !['i', 'we'].includes(w(i - 1))) && (own(F) || lead.some((x, i) => did(i)))) {
        const d = lead.findIndex((x, i) => did(i)); cutAway(0, d >= 0 ? d : k); from = d >= 0 ? d : k; // "not my best drive": about the shot that follows, not against it
      }
    }

    // A bare score and then talk ("six, can we skip this one"). Talk that denies it, wishes for it, names another
    // score or says where it belongs is not a remark and keeps its read-back.
    if (!strokes && first && !W.slice(1).some(x => ASKS.has(x.w)) && !governs(1) && (!/(n't|not)$/.test(w(1)) || PRON.has(w(2))) && w(1) !== 'where' &&
      (MODAL.has(w(1)) || WH.has(w(1)) && F >= N || AUX.has(w(1)) && PRON.has(w(2))) &&
      (!W.slice(1).some((x, i) => n(i + 1) != null && x.n !== 1 || result(i + 1)) || ['have', 'of'].includes(w(2)) && w(3) === 'been')) { cutAway(1, N); return out(null); }
    if (!strokes && first && F < N && (w(1) === 'not' || /n't$/.test(w(1)) && !PRON.has(w(2)))) doubt = true; // "par can't be right"
    if (!strokes) { if (first && F >= N) numbers(0); else if (W.filter(x => x.n != null).length === 1 && W.some((x, i) => n(i) != null && w(i + 1) === 'holes')) numbers(0); return out(null); }
    // ---- words beside the report
    for (let i = from, seen = n(from) != null && n(from) <= 15 && !club(from) && !count(from); i < N; i++) {
      const k = club(i) || count(i) || (result(i) ? 1 : 0); if (k) { seen = true; }
      if (!seen) { if (fact(i)) seen = true; continue; }
      const t = w(i);
      let open = null; const scored = i > 0 && (result(i - 1) || n(i - 1) != null || w(i - 1) === 'i' && (result(i - 2) || n(i - 2) != null));
      if (MODAL.has(t) || WANT.has(t)) { if (!(t === 'needed' && (count(i + 1) || n(i + 1) != null)) && !(MODAL.has(t) && w(i + 1) === 'you' && W.slice(i + 2, i + 6).some(x => RECORD.has(x.w) || x.w === 'make')) && !(['want', 'need', 'wanted'].includes(t) && w(i + 1) === 'to' && ['change', 'fix', 'add', 'record', 'log'].includes(w(i + 2)))) open = 'modal'; }
      else if (THINK.has(t) && !scored && W.slice(from, i).some((x, k) => own(from + k)) && !W.slice(i, nextStart(i + 1)).some(x => LIES.includes(x.w))) open = 'modal'; // "bogey I think" is doubt about the score and stays
      else if (WH.has(t) && !['when'].includes(t) || AUX.has(t) && PRON.has(w(i + 1)) && !(['was', 'is', 'were'].includes(t) && W[i - 1] && !W[i - 1].stop && ['that', 'it', 'which', 'this', 'ball', 'one', 'putt', 'shot'].includes(w(i - 1))) && !(['have', 'has', 'do'].includes(t) && w(i + 1) !== 'you' && ['i', 'we'].includes(w(i - 1)))) open = 'asks';
      else if (NEG.has(t) && w(i + 1) !== 'mind' || t === 'no' && !['wait', 'that', 'it', 'i', 'make', 'scratch', 'actually', 'penalty', 'mulligan', ''].includes(w(i + 1)) && n(i + 1) == null && !result(i + 1) && !club(i + 1)) open = 'neg';
      else if (['we', "we're"].includes(t) && !did(i) || t === 'we' && /ed$/.test(w(i + 1)) && !fact(i + 1) || t === 'we' && w(i + 1) === 'had' && w(i + 2) === 'to' || t === "there's" || t === 'there' && ['is', 'are', 'was', 'were'].includes(w(i + 1))) open = 'scene';
      if (!open) { i += Math.max(0, k - 1); continue; }
      let a = i; while (a > from && SUBJECT.has(w(a - 1)) && !W[a - 1].stop && (open !== 'neg' || ['i', 'it', 'that', 'we', 'you', 'they'].includes(w(a - 1))) && !(result(a - 1) && !(open === 'modal' && governs(i))) && !(result(a - 1) && (DET.has(w(a - 2)) || ['for', 'made', 'got', 'saved'].includes(w(a - 2))))) a--;
      if (open === 'modal' && governs(i) && !W.slice(a, i).some((x, k) => result(a + k))) for (let k = 1; k <= 4; k++) if (count(a - k) === k) { a -= k; break; } // "two putts would be nice"
      const e = nextStart(i + 1), part = W.slice(i, e).map(x => x.w);
      if (open === 'asks' && part.some((x, k) => ASKS.has(x) && !(x === 'hit' && false)) || text.slice(W[i].s, (W[e - 1] || W[i]).e + 2).includes('?') && part.some(x => ASKS.has(x))) { i = e - 1; continue; }
      if (open === 'neg') {
        if (part.includes('mine')) return out('other'); // "not mine"
        if (part.some((x, k) => LIES.includes(x))) { i = e - 1; continue; } // "never left the rough"
        const facts = part.some((x, k) => result(i + k) || n(i + k) != null || club(i + k)), before = W.slice(from, a).some((x, k) => result(from + k)) || W.slice(from, a).some((x, k) => ["that's", 'made', 'got'].includes(x.w) && n(from + k + 1) != null);
        if (facts && (before || part.some((x, k) => club(i + k) && W.slice(i + 1, i + k).every(y => DET.has(y.w) || y.w === 'with' || S.SWING.has(y.w)))) || part.some(x => ['count', 'counted', 'mulligan', 'penalty', 'provisional'].includes(x) || RECORD.has(x)) || !facts && ['make', 'made', 'sink', 'sank', 'drop', 'putt', 'hole', 'go', 'reach', 'get'].includes(part[1])) { i = e - 1; continue; }
      }
      cutAway(a, e); i = e - 1;
    }
    numbers(from);
    // Talk after the score that makes a statement of its own, and is none of the remarks above, may be about the
    // report ("par I was talking about Mike", "par is what the pro shot"). Adding up cannot settle that: read back.
    const left = []; for (let i = lastFact; i < N; i++) if (!asides.some(x => W[i].s >= x.s && W[i].s < x.e)) left.push(i);
    const recording = (i) => RECORD.has(w(i)) || RECORD.has(w(i).replace(/ing$/, 'e')) || RECORD.has(w(i).replace(/ing$/, ''));
    if (result(lastFact - 1) && left.some((i, k) => k < left.length - 1 && (STATES.has(w(i)) && !['one', 'hole'].includes(w(i + 1)) && !(w(i) === 'it' && w(i + 1) === 'is' && i + 2 === N) || k === 0 && COPULA.has(w(i))) || recording(i))) doubt = true;
    return out(null);

    // ---- what each small number counts
    function numbers(lo) {
      let any = false; const gone = (i) => asides.some(x => W[i].s >= x.s && W[i].s < x.e);
      const facty = (i) => club(i) || count(i) || result(i) || fact(i) || LIES.includes(w(i)) || n(i) != null || COUNTED.has(w(i));
      for (let i = lo; i < N; i++) {
        if (n(i) == null || n(i) > 20 || gone(i) || !Number.isInteger(n(i))) continue;
        if (club(i) || i > 0 && club(i - 1) === 2 && n(i - 1) != null) { i += club(i) ? club(i) - 1 : 0; continue; }
        const b = w(i + 1), c = w(i + 2), byPutter = W.slice(i + 1, i + 8).some((x, k, l) => (x.w === 'putter' || x.w === 'flat' || x.w === 'flatstick') && l.slice(0, k).some(y => y.w === 'with' || y.w === 'on'));
        if (count(i)) { i += count(i) - 1; continue; }
        if (UNIT.has(b) || byPutter || !(b === 'more' && c === 'holes') && ['over', 'under', 'on', 'more', 'for', 'straight'].includes(b)) continue;
        if (['am', 'pm'].includes(b) && w(i - 1) === 'at') continue; // a time of day may point elsewhere (decide.js asks)
        const end = !W[i].stop, plural = (x) => PEOPLE.has(x) || x.length > 3 && /s$/.test(x) && !NOT_PLURAL.has(x) && !COUNTED.has(x) && !UNIT.has(x) && !/(ss|'s)$/.test(x);
        const right = end && (SINGLE_UNIT.has(b) || n(i) !== 1 && plural(b) || n(i) !== 1 && !W[i + 1]?.stop && b && !facty(i + 1) && !BEFORE_SCORE.has(b) && (plural(c) || COUNTED.has(c) && b === 'practice') || b === 'practice' || b === 'of' && ['us', 'them'].includes(c) || b === 'more' && c === 'holes' || b === 'holes' && ['to', 'left', 'more', 'remaining', 'behind', 'ahead'].includes(c));
        let p = i - 1; while (p >= lo && ['a', 'an', 'the', 'number'].includes(w(p)) && !W[p].stop) p--;
        const numbered = w(i - 1) === 'number' && !['on', 'at', 'hole', 'for', 'to', 'make', 'change', ''].includes(w(i - 2));
        let left = false;
        if (p >= lo && !W[p].stop && w(p) !== 'par') {
          if (COPULA.has(w(p))) { let h = p - 1; while (['just', 'only', 'actually', 'probably', 'still', 'really', 'now'].includes(w(h))) h--; left = ["i'm", "we're", "they're"].includes(w(p)) || ['i', 'we'].includes(w(h)) && ['am', 'are'].includes(w(p)) || h >= lo && n(h) == null && W[h].ord == null && !['that', 'it', 'this', 'score', 'total', 'which', 'hole', 'i', 'final', 'one', 'be', 'have', 'answer', 'result'].includes(w(h)) && !result(h) && !club(h) && !COUNTED.has(w(h)); }
          else if (w(p) === 'for') left = p > lo && W[p - 1].ord == null && n(p - 1) == null && !facty(p - 1) && !BEFORE_SCORE.has(w(p - 1)) && !/(ed|ly|in|on|out|up|down|off)$/.test(w(p - 1)) && !PRON.has(w(p - 1)) && !DET.has(w(p - 1)) && !['good', 'me'].includes(w(p - 1)); // "table for 4", but "two putts for 4"
          else if (w(p) === 'at' || w(p) === 'of') left = p > lo && !facty(p - 1) && !['total', 'score', 'finished', 'made', 'was', 'on', 'me', 'it', 'one', 'that', 'i', 'was', 'ended'].includes(w(p - 1)) && !BEFORE_SCORE.has(w(p - 1));
          else left = numbered || !BEFORE_SCORE.has(w(p)) && !facty(p) && !S.SWING.has(w(p)) && !/(ed|ly)$/.test(w(p)) && !L.HISTORY.has(w(p)) && !(L.CLUB_KINDS.has(w(p)) || L.NAMED_CLUBS[w(p)] != null || w(p) === 'degree');
        }
        // "He made 4", "the marshal said 4", "we started at 4": the clause around the number has a subject of its own.
        if (!left && !right && (F >= N || i > F)) {
          let r = i - 1; while (r >= lo && !W[r].stop && !gone(r) && !["that's", "it's", 'thats', 'its', 'i', "i'm", "i'll", 'so', 'and', 'then', 'but'].includes(w(r)) && !(facty(r) && !['made', 'shot', 'had'].includes(w(r)) && !S.SWING.has(w(r))) && !['putter', 'stick', 'flatstick'].includes(w(r))) r--;
          const run = W.slice(r + 1, i).map(x => x.w), verb = run.findIndex(x => COPULA.has(x) || L.TOTAL_VERBS.has(x) && !['for', 'with', 'down'].includes(x) || /ed$|^said$|^has$/.test(x));
          if (verb > 0) left = run.slice(0, verb).some((x, k) => ['he', 'she', 'they', 'we', 'you'].includes(x) || KIN.has(x) || !BEFORE_SCORE.has(x) && !DET.has(x) && !/(ly|ed)$/.test(x) && !COPULA.has(x) && !['just', 'finally', 'final', 'score', 'card', 'which', 'hole', 'answer', 'also', 'be', 'll', 'gives'].includes(x));
        }
        if (!right && !left) continue;
        if (left && !right && !COPULA.has(w(p)) && !numbered && !['at', 'of'].includes(w(p)) && (i === N - 1 || W[i].stop)) maybe = { value: n(i), s: W[i].s, e: W[i].e, text: text.slice(W[Math.max(p, 0)].s, W[i].e) }; // "easy four", "cart four": nobody can tell, so it is read back
        let a = i, e = i + 1;
        const owner = (() => { if (!['has', 'have', 'had'].includes(w(i - 1)) || W[i - 1].stop) return -1; for (let k = i - 2, m = 0; k >= lo && m < 4 && !W[k].stop && !gone(k); k--, m++) if (DET.has(w(k)) || PRON.has(w(k))) return k; return -1; })();
        if (owner >= 0) a = owner; // "my wedge has 4 grooves": the whole clause is about the wedge
        else if (left) { while (a > lo && !W[a - 1].stop && !(facty(a - 1) && !(n(a - 1) != null && !count(a - 2))) && !gone(a - 1)) a--; if (a > i - 1) a = Math.max(lo, i - 1); }
        else if (w(i - 1) === 'for' && /ing$/.test(w(i - 2)) && i - 2 >= lo) a = i - 2;
        else { while (a > lo && ['with', 'and', 'the', 'had', 'took', 'a'].includes(w(a - 1)) && !W[a - 1].stop) a--; }
        while (e < N && !starts(e) && !(W[e - 1].stop)) { if (result(e) && !DET.has(w(e - 1))) break; e++; }
        cutAway(a, e); any = true; i = e - 1;
      }
      return any;
    }
  }
  return Object.freeze({ read });
});
