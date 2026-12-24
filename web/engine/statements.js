/* Voice engine, layer 1c: statements. Who is each part of the talk about, and when?
 *
 * A statement is one subject and what is said about it. "Dave made bogey and I made par" is two, and so is "yesterday I
 * made bogey but today I made par". Facts take their actor and time from their own statement and from nothing else, so
 * one person's or one day's words can neither spoil nor vouch for another's.
 *
 * A new statement starts at a hard stop, at "but", and at a new subject with its own verb, unless that subject sits
 * inside a thought ("I think he made par"). A statement with no subject of its own carries on from the one before.
 * Everything here is a word class plus position. There are no phrases.
 */
(function (root, factory) {
  const L = typeof module === 'object' && module.exports ? require('./lexicon.js') : root.ScratchVoice.lexicon;
  const S = typeof module === 'object' && module.exports ? require('./shots.js') : root.ScratchVoice.shots;
  const api = factory(L, S);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.statements = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, S) {
  'use strict';
  const set = (s) => new Set(s.split(',').map(x => x.trim()));
  const HARD = new Set(['.', ';', '!', '?', '—', '–']);
  const PAST = set('made, got, had, scored, shot, carded, took, finished, ended, holed, sank, was, went, did, said, told, left, put, kept, lost, won, played, started, walked, needed, forgot, came, saw, ran, gave, beat, set, fell, found, putted, chipped, pitched, has, is, gets, makes, hits, birdies, bogeys, pars');
  const BASE = set('make, hit, get, take, birdie, bogey, par, eagle, chip, putt, pitch, sink, hole, miss, drive, shank, score, card, two putt, three putt, knock, splash');
  const PLAYED = set('made, got, had, scored, shot, carded, took, finished, ended, left, put, needed, played, has, gets, makes, hits, putted, chipped, pitched, birdies, bogeys, pars, beat, won, found, said, told');
  const ADVERB = set('just, also, then, even, still, finally, actually, somehow, only, never, almost, nearly, really, all, both, already, probably, always, usually, once, now');
  const I_WORDS = set("i, i've, ive, i'd, i'm, im");
  const THEY = set("he, she, they, he's, she's, they're, he'd, she'd, they'd, they've, everyone, somebody, someone, nobody, everybody else");
  const THEM = set('him, her, them');
  const YOU = set("you, you've, u, y'all");
  const WE = set("we, we've, we're, everybody");
  const PEOPLE = new Set([...L.OTHER, ...L.PERSON_NOUNS].filter(w => !THEY.has(w) && !THEM.has(w) && !['his', 'her', 'hers', 'their'].includes(w)));
  const POSS = set('his, her, hers, their');
  const DET = set('my, our, the, his, her, their, a, an, that, this, some, one, another, your, those, these');
  const NOW = set('today, now, this time, this round, tonight, currently');
  const JOIN = set('and, then, but, so, plus, while, and then, though, although');
  const NOT_SUBJECT = set('with, against, beat, past, behind, near, by, like, unlike, than, and, watching, thanks, passed, over, at, from, of');

  /** @param {any[]} T tokens @param {(w:string)=>boolean} known @returns {{subjects:Object<number,string>, moods:any[], othersNamed:boolean}} */
  function cut(T, known) {
    const at = (i) => (i >= 0 && i < T.length && !T[i].p ? T[i] : null), w = (i) => (at(i) ? T[i].t : '');
    const verb = (t) => PAST.has(t) || L.RESULT_VERBS[t] != null || L.ACE.has(t) && t !== 'ace' || S.SWING.has(t) || S.HOLED.has(t) && t !== 'tap' && t !== 'gimme' || S.MISSED.has(t) || (/ed$/.test(t) && t.length > 4 && !['need'].includes(t));
    /** Verbs that play golf, or that hand out a score. Waving, waiting and standing do not. */
    const plays = (t) => L.RESULT_VERBS[t] != null || L.ACE.has(t) || S.SWING.has(t) || S.HOLED.has(t) || S.MISSED.has(t) || BASE.has(t) || PLAYED.has(t);
    const WHERE = set('over there, over here, back there, there, here, in front, ahead, behind us, next to us');
    const next = (i) => { let j = i + 1; if (PEOPLE.has(w(i))) while (WHERE.has(w(j))) j++; while (at(j) && (ADVERB.has(w(j)) || /^[a-z]{3,}ly$/.test(w(j)))) j++; return j; };
    const isFact = (i) => { const k = T[i]; return !k.p && (k.role != null && !['streak', 'unexplained', 'time', 'history', 'quantity', 'modifier', 'idiom'].includes(k.role) || L.RESULT_NOUNS[k.t] != null || L.RESULT_VERBS[k.t] != null || L.NAMED_CLUBS[k.t] != null || L.PUTT_WORDS.has(k.t) || L.CHIP_WORDS.has(k.t) || L.PENALTY_WORDS.has(k.t) || L.ACE.has(k.t)); };
    // A name can be any word golf does not know, except one that is built like an adverb or a finished action
    // ("absolutely", "settled", "escaped"), unless it is one of the few names built that way.
    const NAME_LIKE = /^(beverly|kimberly|emily|ashly|mo\w*med|mu\w*med|ah\w*ed|jared|\w*fred|\w*alfred)$/;
    const unknown = (i) => { const k = at(i); return !!k && !(k.t.length >= 6 && /(ly|ed)$/.test(k.t) && !NAME_LIKE.test(k.t)) && /^[a-z]+$/.test(k.t) && k.t.length > 1 && !k.role && !known(k.t); };

    /** The subject whose verb phrase starts here: { actor, from } or null. */
    function subject(i) {
      const t = w(i); if (!t) return null;
      const v = next(i), does = !!at(v) && (verb(w(v)) || at(v).num != null && verb(w(v + 1)) || ['will', 'would', 'could', 'can', 'may', 'might', 'should', "didn't", 'who'].includes(w(v)));
      const pair = () => w(i - 1) === 'and' && (PEOPLE.has(w(i - 2)) || THEY.has(w(i - 2)) || unknown(i - 2));
      if (I_WORDS.has(t)) return { actor: pair() ? 'group' : 'self', from: i };
      if (THEY.has(t)) return { actor: 'other', from: i };
      if (THEM.has(t) && at(i + 1) && (BASE.has(w(i + 1)) || (PAST.has(w(i + 1)) && w(i + 1) !== 'putted'))) return { actor: 'other', from: i };
      if (YOU.has(t) && !['can', 'could', 'would', 'will', 'did', 'do', 'let', 'told', 'tell'].includes(w(i - 1)) && (does && !['can', 'could', 'would', 'will', 'should', 'may', 'might'].includes(w(v)) || t !== 'you' && t !== 'u')) return { actor: 'other', from: i };
      if (WE.has(t)) return { actor: 'group', from: i };
      // "put Dave down for a five"
      if ((PEOPLE.has(t) || THEM.has(t) || unknown(i)) && ['put', 'mark', 'give', 'gave', 'have', 'had'].includes(w(DET.has(w(i - 1)) ? i - 2 : i - 1)) && ['down', 'down for', 'for', 'a', 'an'].includes(w(i + 1))) return { actor: 'other', from: i };
      // "Mike with a birdie", "nice par Mike", "good birdie buddy"
      if (unknown(i) && (!at(i - 1) || JOIN.has(w(i - 1))) && ['with', 'for'].includes(w(i + 1)) && at(i + 2) && (T.slice(i + 2, i + 5).some(x => L.RESULT_NOUNS[x.t] != null))) return { actor: 'other', from: i };
      if (PEOPLE.has(t) && !(t === 'guys' && !DET.has(w(i - 1))) && !(t === 'dude' && !DET.has(w(i - 1))) && !(t === 'man' && !DET.has(w(i - 1)) && !DET.has(w(i - 2))) && (does || BASE.has(w(v)) && L.RESULT_NOUNS[w(v)] == null)) return { actor: w(i + 1) === 'and' ? 'group' : 'other', from: DET.has(w(i - 1)) ? i - 1 : DET.has(w(i - 2)) ? i - 2 : i };
      if (unknown(i) && does && w(v + 1) === 'my' && !(i > 0 && /^[A-Z]/.test(T[i].raw))) return null; // "absolutely nuked my driver": the golfer's own
      if (unknown(i) && does && !['will', 'would', 'could', 'can', 'may', 'might', 'should', 'who'].includes(w(v))) {
        // "Wind is howling", "the cart went": a thing can be or go. Only a person makes, hits or scores.
        const thing = /^(is|was|went|has|came|ran|fell|left|landed|rolled|started|set|kept|needed)$/.test(w(v)) || /ed$/.test(w(v)) && L.RESULT_VERBS[w(v)] == null && !S.SWING.has(w(v)) && !L.PUTT_WORDS.has(w(v)) && !L.CHIP_WORDS.has(w(v)) && !PAST.has(w(v));
        if (thing && !(i > 0 && /^[A-Z]/.test(T[i].raw) && !T[i - 1].p)) return null;
        if (DET.has(w(i - 1))) return { actor: 'other', from: i - 1 };
        if (!w(i - 1) || JOIN.has(w(i - 1)) || L.INTERJECTIONS.has(w(i - 1)) || L.EMBED.has(w(i - 1)) || verb(w(i - 1)) || NOW.has(w(i - 1)) || /^[A-Z]/.test(T[i].raw)) return { actor: 'other', from: i };
      }
      return null;
    }

    // ---- cut
    let id = 0, seen = false, start = 0, supposed = false; const from = [0], owner = (i) => w(i) === 'me' || THEM.has(w(i)) || PEOPLE.has(w(i)) || unknown(i) || DET.has(w(i)) && (PEOPLE.has(w(i + 1)));
    const begin = (i) => { if (i > start) { start = i; from.push(i); id++; } seen = false; };
    for (let i = 0; i < T.length; i++) {
      if (T[i].p) { if (HARD.has(T[i].t)) { supposed = false; if (at(i + 1)) begin(i + 1); } continue; }
      const t = w(i);
      if (t === 'but' && i > start) { begin(i); continue; }
      if (['if', 'unless', 'whenever', 'wish'].includes(t)) supposed = true;
      if (JOIN.has(t) && !['then', 'and then'].includes(t)) supposed = false;
      // "bogey for me, par for Dave": each result has its own owner.
      if (seen && L.RESULT_NOUNS[t] != null && w(i + 1) === 'for' && owner(i + 2) && T.slice(start, i).some(x => L.RESULT_NOUNS[x.t] != null)) { let b = i; while (b > start && ['a', 'an'].includes(w(b - 1))) b--; begin(b); seen = true; continue; }
      const s = supposed ? null : subject(i);
      if (s && seen) {
        let b = s.from; const before = w(b - 1), deep = L.EMBED.has(before) || (ADVERB.has(before) && L.EMBED.has(w(b - 2))) || before === 'and' && s.actor === 'group';
        if (!deep || JOIN.has(before)) {
          while (b - 1 > start && at(b - 1) && NOW.has(w(b - 1))) b--;
          const lead = b - 1 > start && at(b - 1) && isPeriod(b - 1) ? phraseStart(b - 1) : b;
          if (lead < b && lead > start && (T[lead - 1].p || JOIN.has(w(lead - 1)))) b = lead;
          while (b - 1 > start && JOIN.has(w(b - 1))) b--;
          begin(b); seen = verb(t);
          continue;
        }
      }
      if (verb(t) || isFact(i)) seen = true;
      // "took a practice swing then hit driver": what follows the rehearsal is its own statement.
      if (JOIN.has(t) && seen && T.slice(start, i).some((x, k) => L.PRACTICE.has(x.t) && ['swing', 'swings', 'stroke', 'strokes', 'putt', 'one'].includes(w(start + k + 1))) && T.slice(i + 1, i + 4).some(x => !x.p && verb(x.t))) { begin(i); T[i].fresh = true; }
    }
    from.forEach((a, k) => { for (let i = a; i < (from[k + 1] ?? T.length); i++) T[i].stmt = k; });

    // ---- times of day and life: is token i part of a phrase that points outside this round?
    function isPeriod(i) {
      const t = w(i); if (!t) return false;
      if (L.OFF_ROUND.has(t)) return true;
      if (t === 'once' && verb(w(i + 1)) || t === 'remember' && ['when', 'that', 'the'].includes(w(i + 1))) return true;
      if (t === 'time' && w(i - 1) === 'one' && w(i - 2) !== 'this') return true;
      if (t === 'ago' && !['shot', 'shots', 'hole', 'holes', 'minute', 'minutes', 'second', 'seconds', 'moment'].includes(w(i - 1))) return true;
      if (!L.PERIOD.has(t)) return false;
      const p = w(i - 1), pp = w(i - 2), last = ['last', 'previous', 'other', 'every', 'most', 'past'].includes(p);
      if (/day$/.test(t) && t.length > 4 || /^(january|february|april|june|july|august|september|october|november|december|christmas|thanksgiving|easter)$/.test(t)) return p !== 'this' && p !== 'good' && p !== 'happy';
      if (['time', 'times', 'round', 'game', 'day', 'days', 'night', 'morning', 'afternoon', 'evening'].includes(t)) return last || p === 'that' && t !== 'time';
      if (last || p === 'that' && pp !== 'at') return true;
      if (['college', 'school'].includes(t)) return ['in', 'at', 'high', 'during'].includes(p);
      if (['kid', 'teenager'].includes(t)) return p === 'a' && ['as', 'was'].includes(pp);
      if (['tournament', 'league', 'match', 'championship', 'trip', 'visit', 'vacation', 'childhood', 'summer', 'winter', 'spring', 'autumn', 'season'].includes(t)) return p !== 'this' && ['in', 'at', 'on', 'during', 'my', 'our', 'the', 'a', 'over'].includes(p) && (['in', 'at', 'on', 'during', 'over'].includes(p) || ['in', 'at', 'on', 'during', 'over', 'from'].includes(pp));
      return false;
    }
    function phraseStart(i) { let b = i; while (b - 1 >= 0 && at(b - 1) && /^(last|previous|other|the|that|on|in|at|during|my|our|a|every|two|three|few|couple|years?|months?|weeks?|days?|\d+)$/.test(w(b - 1))) b--; return b; }

    // ---- who and when, per statement
    const subjects = {}, moods = []; let actor = null, mood = null;
    for (let k = 0; k < from.length && T.length; k++) {
      const a = from[k], b = from[k + 1] ?? T.length, hard = k > 0 && T[a - 1] && T[a - 1].p && HARD.has(T[a - 1].t);
      let first = b; for (let i = a; i < b; i++) if (isFact(i) && !(L.CHIP_WORDS.has(w(i)) && /s$/.test(w(i)))) { first = i; break; }
      let own = null, idle = false;
      for (let i = a; i < Math.min(first + 1, b); i++) { const s = subject(i); if (s && !(own && PEOPLE.has(w(i)) && NOT_SUBJECT.has(w(s.from - 1)))) { own = s.actor; const v = w(next(i)); idle = own !== 'self' && !I_WORDS.has(w(i)) && verb(v) && !plays(v) && !(v === 'went' && isFact(next(i) + 1)); } } // "went driver" is a swing
      let acted = false;
      if (!own) for (let i = a; i < Math.min(first + 1, b) && !own; i++) {
        const t = w(i); if (!t) continue;
        if (verb(t) && i < first) acted = true;
        const isPerson = (PEOPLE.has(t) && (DET.has(w(i - 1)) || !['man', 'dude', 'guys', 'boy', 'couple', 'pro', 'kid', 'group', 'team'].includes(t))) || POSS.has(t) || t === 'your' || (/['’]s$/.test(t) && unknownPoss(t));
        if (isPerson && !acted && !NOT_SUBJECT.has(w(i - 1)) && !(DET.has(w(i - 1)) && NOT_SUBJECT.has(w(i - 2)))) own = 'other';
        else if (['our', 'us', 'ours'].includes(t) || t === 'team') own = 'group';
        else if (['me', 'my', 'mine', 'myself'].includes(t) && !PEOPLE.has(w(i + 1))) own = 'self';
      }
      if (!own && first < b) for (let i = a; i < first; i++) if (unknown(i) && at(i - 1) == null && i + 1 < T.length && T[i + 1].p && T[i + 1].t === ':') own = 'other';
      // "Nice par Mike": a name straight after the result, with nobody said to have made it.
      if (first < b && own !== 'self') { const last = b - 1 - (at(b - 1) ? 0 : 1), r = w(last - 1); if (last > first && (L.RESULT_NOUNS[r] != null || L.RESULT_VERBS[r] != null) && (unknown(last) || PEOPLE.has(w(last)) && /^(nice|good|great|sweet|awesome)$/.test(w(a)))) own = 'other'; }
      // "a par for Dave", "birdie by my wife": whoever the result is given to owns it.
      if (first < b) for (let i = first; i < b; i++) {
        const t = w(i), p = w(i - 1), pp = w(i - 2);
        const person = PEOPLE.has(t) && t !== 'group' && t !== 'team' || THEM.has(t) && !at(i + 1) || THEM.has(t) && !DETNOUN(i) || unknown(i) && !DET.has(p);
        if (person && (['for', 'by', 'to'].includes(p) || (['my', 'the', 'our'].includes(p) && ['for', 'by', 'to'].includes(pp))) && T.slice(a, i).some(x => x.t && (L.RESULT_NOUNS[x.t] != null || L.RESULT_VERBS[x.t] != null || x.role === 'strokes')) && !(unknown(i) && p !== 'for' && p !== 'by')) own = 'other';
      }
      const fresh = T[a].fresh || (JOIN.has(w(a)) && NOW.has(w(a + 1))) || NOW.has(w(a));
      // "The marshal waved at us": somebody else, but not playing. The strokes told after it are still the golfer's.
      if (idle) own = first < b ? null : own;
      if (own && !idle) actor = own; else if (actor == null && !own) own = 'implicit';
      subjects[k] = own || actor || 'implicit';

      let m = null;
      for (let i = a; i < b && !m; i++) {
        const t = w(i); if (!t) continue; const q = { stmt: k, at: i };
        if (isPeriod(i)) { let j = i; while (j > a && at(j - 1) && !L.COMPARE.has(w(j - 1)) && i - j < 4) j--; if (!(j > a && L.COMPARE.has(w(j - 1)) && !(w(j - 1) === 'as' && ['kid', 'teenager'].includes(t)))) m = { ...q, kind: 'other_round' }; }
        else if (t === 'can' ? BASE.has(w(next(i))) : L.HYPOTHETICAL.has(t)) m = { ...q, kind: 'hypothetical' };
        else if (['time', 'when', 'day', 'year'].includes(t) && ['i', 'we'].includes(w(i + 1)) && /^(played|was|were|came|last)$/.test(w(i + 2)) && w(i - 1) !== 'this') m = { ...q, kind: 'other_round' };
        else if (L.PRACTICE.has(t) || ['range', 'sim'].includes(t) && ['on', 'at', 'in'].includes(w(i - 2))) m = { ...q, kind: 'practice' };
      }
      if (m && m.kind === 'other_round' && T.slice(a, b).some(x => NOW.has(x.t)) && !L.OFF_ROUND.has(w(m.at))) m = null;
      if (!m && mood && !hard && !fresh && !T.slice(a, b).some(x => NOW.has(x.t)) && !ownSubject(a, b)) m = { ...mood, stmt: k };
      if (m) moods.push(m);
      mood = m;
    }
    function ownSubject(a, b) { for (let i = a; i < b; i++) if (subject(i)) return true; return false; }
    function DETNOUN(i) { return w(i) === 'her' && at(i + 1) && !JOIN.has(w(i + 1)); }
    function unknownPoss(t) { return !["that's", "one's", "ball's", "it's", "what's", "there's", "here's", "let's", "he's", "she's", "today's", "who's", "where's", "how's"].includes(t.replace('’', "'")); }
    const othersNamed = T.some((x, i) => !x.p && (PEOPLE.has(x.t) && x.t !== 'man' && x.t !== 'dude' && x.t !== 'guys' && x.t !== 'couple' || THEY.has(x.t) || THEM.has(x.t) || POSS.has(x.t) || /['’]s$/.test(x.t) && unknownPoss(x.t)) || !!(at(i) && subject(i) && subject(i).actor === 'other'));
    return { subjects, moods, othersNamed };
  }

  return Object.freeze({ cut });
});
