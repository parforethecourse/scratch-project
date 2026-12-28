/* Voice engine, step 1: structural analysis.
 *
 * Turns one final transcript into a Frame: tokens with character spans, segments (clauses),
 * and typed facts (results, hole references, stats, shots) each with the exact quote it came
 * from. Every number must receive a role (hole, strokes, putts, club, distance, time, streak, ...).
 * A number with no role is reported in `unexplained` and blocks automatic saving.
 *
 * Nothing here decides what to save. See evidence.js and decide.js.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const lex = node ? require('./lexicon.js') : root.ScratchVoice.lexicon;
  const shots = node ? require('./shots.js') : root.ScratchVoice.shots;
  const st = node ? require('./statements.js') : root.ScratchVoice.statements;
  const dm = node ? require('./vendor/double-metaphone.js').doubleMetaphone : root.ScratchVoice.doubleMetaphone;
  const sc = node ? require('./scope.js') : root.ScratchVoice.scope;
  const ac = node ? require('./account.js') : root.ScratchVoice.account;
  const api = factory(lex, dm, shots, st, sc, ac);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.analyze = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, doubleMetaphone, SH, ST, SC, AC) {
  'use strict';

  /**
   * @typedef {{t:string, raw:string, s:number, e:number, p?:boolean, num?:number, ord?:number, role?:string, used?:boolean}} Token
   * @typedef {{s:number, e:number, text:string}} Quote
   * @typedef {{seg:number, quote:Quote}} Located
   * @typedef {Located & {kind:'relative'|'strokes', value:number, ace?:boolean, negated?:boolean, via:string}} ResultFact
   * @typedef {Located & {hole:number}} HoleRef
   * @typedef {Located & {club:string, total?:number, unit?:string, retracted?:boolean}} ShotFact
   * @typedef {Object} Frame
   */

  const HARD = new Set(['.', ';', '!', '?', '—', '–']);
  const SOFT = new Set([',', ':']);
  const ARTICLES = new Set(['a', 'an', 'the']);
  const OBJECT_VERBS = new Set(['holed', 'made', 'sank', 'sunk', 'drained', 'rolled', 'knocked', 'tapped', 'buried', 'canned', 'dropped', 'missed', 'hit', 'poured', 'jarred']);
  const REPLACE_VERBS = new Set(['change', 'changed', 'make', 'mark', 'set', 'put', 'fix', 'fixed', 'update', 'updated', 'edit', 'correct', 'correction', 'switch', 'adjust']);
  const REPLACE_IMPERATIVE = new Set(['change', 'make', 'mark', 'set', 'put', 'fix', 'update', 'edit', 'correct', 'correction', 'switch', 'adjust', 'changed', 'fixed', 'updated']);
  const RETRACT = new Set(['no', 'i mean', 'sorry', 'scratch that', 'wait', 'actually', 'make that', 'nope', 'correction']);
  const PRONOUN_ONE_BEFORE = new Set(['the', 'that', 'this', 'last', 'next', 'another', 'which', 'every', 'any', 'each', 'other', 'little', 'big', 'good', 'tough', 'hard', 'easy', 'long', 'short', 'earlier', 'previous', 'prior', 'first', 'second', 'third', 'one', 'same', 'nice', 'great', 'only', 'tricky', 'final', 'lost', 'dunked', 'found', 'another']);
  const PRONOUN_ONE_AFTER = new Set(['from', 'by', 'with', 'we', 'i', 'before', 'after', 'that', 'where', 'you', 'of', 'more', 'near', 'next to', 'behind', 'there', 'in', 'into', 'out']);
  const FILLER = new Set(['a', 'an', 'the', 'my', 'it', 'that', 'this', 'was', 'is', 'just', 'really', 'and', 'then', 'for', 'with', 'of', 'to', 'in', 'on', 'at', 'so', 'i', 'me', 'up', 'out', 'down', 'off', 'as']);

  // Closed detail grammar used by the remark rule. Only words the engine parses
  // as shot detail belong here; commentary words never do.
  const DETAIL_FUNCTION = new Set(['a', 'an', 'the', 'my', 'with', 'of', 'to', 'from', 'off', 'on', 'onto', 'into', 'in', 'at',
    'out', 'over', 'up', 'yards', 'yard', 'feet', 'foot', 'right', 'left', 'long', 'short', 'straight', 'iron', 'irons', 'wood', 'woods']);
  const DETAIL_SUBJECT = new Set(['i', 'hit', 'took', 'had', 'used', 'needed', 'then', 'and', 'to', 'again', 'another',
    'fatted', 'duffed', 'thinned', 'shanked', 'chunked', 'skulled', 'bladed', 'topped']);
  const DETAIL_PLACES = new Set([...L.OBJECT_NOUNS].filter(w => !['back', 'front', 'day', 'way', 'number', 'card', 'scorecard', 'try', 'attempt', 'round', 'hole'].includes(w)));
  function isDetailWord(w) {
    return DETAIL_SUBJECT.has(w) || DETAIL_FUNCTION.has(w) || L.SOFT_BREAK.has(w) || DETAIL_PLACES.has(w) || L.CLUB_KINDS.has(w) || w in L.NAMED_CLUBS ||
      L.SHOT_VERBS.has(w) || L.CHIP_WORDS.has(w) || L.PUTT_WORDS.has(w) || L.PENALTY_WORDS.has(w) || w in L.DISTANCE_UNITS;
  }

  const KNOWN = new Set([
    ...SH.WORDS,
    ...L.MULTI, ...L.DESCRIPTORS, ...L.UNITS, ...Object.keys(L.TENS), ...L.ORDINALS, ...Object.keys(L.RESULT_NOUNS), ...Object.keys(L.RESULT_VERBS),
    ...L.ACE, ...L.SELF, ...L.OTHER, ...L.GROUP, ...L.HEDGE, ...L.NOT_DONE, ...L.FUTURE, ...L.NEGATION, ...L.CORRECTION,
    ...L.HISTORY, ...L.PLACE_PREPS, ...L.OBJECT_NOUNS, ...L.SOFT_BREAK, ...L.INTERJECTIONS, ...L.AFFIRM, ...L.DENY,
    ...L.QUESTION_OPENERS, ...L.TOTAL_VERBS, ...L.SHOT_VERBS, ...L.CHIP_WORDS, ...L.PUTT_WORDS, ...L.PENALTY_WORDS,
    ...Object.keys(L.NAMED_CLUBS), ...L.CLUB_KINDS, ...Object.keys(L.DISTANCE_UNITS), ...L.TIME_UNITS,
    ...REPLACE_VERBS, ...OBJECT_VERBS, ...FILLER,
    'hole', 'holes', 'number', 'score', 'scores', 'what', 'when', 'went', 'ended', 'up', 'from', 'yes', 'yeah', 'hit',
    'birdies', 'pars', 'bogeys', 'birdied', 'today', 'round', 'nine', 'golf', 'shot', 'shots', 'stroke', 'strokes', 'ob', 'drop',
    'water', 'chipped', 'putted', 'green', 'fairway', 'bunker', 'tee', 'number', 'current', 'here', 'there', 'okay', 'cool',
    'which', 'what', 'did', 'do', 'had', 'have', 'has', 'been', 'be', 'got', 'get', 'go', 'went', 'played', 'play', 'playing',
    'walked', 'finished', 'started', 'start', 'next', 'last', 'first', 'second', 'third', 'again', 'right', 'left', 'long', 'short',
    'great', 'best', 'worst', 'nice', 'good', 'bad', 'ugly', 'easy', 'tough', 'lucky', 'unlucky', 'happy', 'finally', 'also',
    'still', 'only', 'even', 'too', 'very', 'pretty', 'all', 'some', 'no', 'not', 'yep', 'gimme', 'tap', 'in', 'drive', 'wrong',
    'club', 'clubs', 'ball', 'balls', 'flag', 'pin', 'hazard', 'lake', 'pond', 'creek', 'trees', 'woods', 'rough', 'sand', 'trap',
    'putts', 'chip', 'pitch', 'card', 'scorecard', 'write', 'log', 'record', 'save', 'note', 'put', 'down', 'mark', 'give', 'tell',
    'remind', 'read', 'show', 'how', 'did', 'whats', "what's", 'hey', 'claude', 'caddie', 'thanks', 'thank', 'you', 'please',
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'and', 'but', 'or', 'though', 'because', 'after',
    'before', 'with', 'without', 'using', 'off', 'onto', 'into', 'out', 'over', 'under', 'back', 'front', 'side', 'way', 'lay', 'laid',
    'try', 'attempt', 'chance', 'look', 'save', 'saved', 'sank', 'holed', 'missed', 'made', 'make', 'makes', 'making',
    'now', 're', 'retee', 'unplayable', 'lateral', 'provisional', 'relief', 'moving', 'moved', 'skip', 'skipped', 'skipping', 'starting', 'heading', 'snowman', 'once', 'twice', "can't", "couldn't", 'cannot', 'believe', 'sideways', 'backwards', 'forward', 'straight', 'low', 'high', 'hard', 'soft', 'clean', 'close', 'dead', 'cause', ...L.COMPARE, ...L.OFF_ROUND, ...L.PRACTICE
  ]);

  // ---------------------------------------------------------------- tokens

  /** @param {string} text @returns {Token[]} */
  function tokenize(text) {
    const out = [];
    const re = /(\d+)(st|nd|rd|th)\b|\d+(?:\.\d+)?|[A-Za-z]+(?:['’][A-Za-z]+)?|[#.,;:!?—–]/g;
    let m;
    while ((m = re.exec(text))) {
      const raw = m[0], tok = { raw, t: raw.toLowerCase().replace(/’/g, "'"), s: m.index, e: m.index + raw.length };
      if (m[1]) { tok.ord = Number(m[1]); tok.t = m[1] + m[2].toLowerCase(); }
      else if (/^\d/.test(raw)) tok.num = Number(raw);
      else if (/^[#.,;:!?—–]$/.test(raw)) tok.p = true;
      out.push(tok);
    }
    return hundreds(mergeMulti(out));
  }

  /** "Two hundred and forty", "a hundred ten": one number. */
  function hundreds(T) {
    for (let i = 1; i < T.length; i++) {
      if (T[i].p || T[i].t !== 'hundred') continue;
      const a = T[i - 1]; if (a.p || !(a.t === 'a' || a.num >= 1 && a.num <= 9)) continue;
      let k = i + 1; if (T[k] && !T[k].p && T[k].t === 'and' && T[k + 1] && T[k + 1].num < 100) k++;
      const tail = T[k] && !T[k].p && T[k].num != null && T[k].num < 100 && Number.isInteger(T[k].num) ? T[k] : null;
      const last = tail || T[i], num = 100 * (a.t === 'a' ? 1 : a.num) + (tail ? tail.num : 0);
      T.splice(i - 1, (tail ? k : i) - i + 2, { raw: a.raw, t: String(num), num, s: a.s, e: last.e });
    }
    return T;
  }

  function mergeMulti(tokens) {
    const out = [];
    const phrases = L.MULTI.map(p => p.split(' '));
    for (let i = 0; i < tokens.length;) {
      let hit = null;
      for (const words of phrases) {
        if (i + words.length > tokens.length || words.length < 2) continue;
        let ok = true;
        for (let k = 0; k < words.length; k++) if (tokens[i + k].p || tokens[i + k].t !== words[k]) { ok = false; break; }
        if (ok) { hit = words; break; }
      }
      if (hit && hit.join(' ') === 'back then' && i && tokens[i - 1].t === 'the') hit = null; // "rolled off the back, then I chipped"
      if (hit) {
        const first = tokens[i], last = tokens[i + hit.length - 1];
        out.push({ raw: first.raw, t: hit.join(' '), s: first.s, e: last.e, multi: true });
        i += hit.length;
      } else { out.push(tokens[i]); i++; }
    }
    // Number words, after merging so "hole in one" stays a result.
    for (let i = 0; i < out.length; i++) {
      const tk = out[i];
      if (tk.p || tk.num != null || tk.ord != null || tk.multi) continue;
      const u = L.UNITS.indexOf(tk.t);
      if (u >= 0) tk.num = u;
      else if (L.TENS[tk.t] != null) {
        tk.num = L.TENS[tk.t];
        const nx = out[i + 1];
        const unit = nx && !nx.p ? L.UNITS.indexOf(nx.t) : -1;
        if (unit > 0 && unit < 10) { tk.num += unit; tk.e = nx.e; tk.t += ' ' + nx.t; out.splice(i + 1, 1); }
        else { const o = nx && !nx.p ? L.ORDINALS.indexOf(nx.t) : -1; if (o > 0 && o < 10) { delete tk.num; tk.ord = L.TENS[tk.t] + o; tk.e = nx.e; tk.t += ' ' + nx.t; out.splice(i + 1, 1); } }
      } else {
        const o = L.ORDINALS.indexOf(tk.t);
        if (o > 0) tk.ord = o; else if (L.TEN_ORDINALS[tk.t]) tk.ord = L.TEN_ORDINALS[tk.t];
      }
    }
    // "one" used as a pronoun ("the last one", "that one", "the one by the lake").
    for (let i = 0; i < out.length; i++) {
      const tk = out[i];
      if (tk.num !== 1 || tk.t !== 'one') continue;
      const prev = out[i - 1], next = out[i + 1];
      if (next && !next.p && (L.PUTT_WORDS.has(next.t) || L.PENALTY_WORDS.has(next.t))) continue; // "only one putt": it counts the noun after it
      if ((prev && !prev.p && (PRONOUN_ONE_BEFORE.has(prev.t) || prev.ord != null && prev.t !== '1st')) || (next && !next.p && PRONOUN_ONE_AFTER.has(next.t) && !(prev && ['on', 'hole', 'number', 'at'].includes(prev.t)))) {
        delete tk.num; tk.t = 'one'; tk.pronoun = true;
      }
    }
    return out;
  }

  // -------------------------------------------------------------- segments

  /** Assign each token a clause (hard punctuation) and a segment (also commas, colons, "and", "then"...). */
  function segment(tokens) {
    let clause = 0, seg = 0;
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      if (tk.p && HARD.has(tk.t)) { tk.clause = clause; tk.seg = seg; clause++; seg++; continue; }
      if (tk.p && SOFT.has(tk.t)) { tk.clause = clause; tk.seg = seg; seg++; continue; }
      if (!tk.p && L.SOFT_BREAK.has(tk.t) && i > 0) {
        // "and" between two hole numbers ("on 2 and 3") keeps them together.
        const prev = tokens[i - 1], next = tokens[i + 1];
        if (!(tk.t === 'and' && prev && next && (prev.num != null || prev.ord != null) && (next.num != null || next.ord != null))) seg++;
      }
      tk.clause = clause; tk.seg = seg;
    }
    return tokens;
  }

  // ---------------------------------------------------------------- facts

  const quoteOf = (text, a, b) => ({ s: a.s, e: b.e, text: text.slice(a.s, b.e) });

  /** @param {string} text @returns {Frame} */
  /**
   * Speech-to-text slips seen on phones, as general patterns (not phrases):
   *  - "six iron" heard as "600": a bare hundred (300-900) right after my/a/the/his/her or a shot verb,
   *    with no unit after it, is that iron. No single golf shot is 300-900 of anything without a unit.
   * Sound-alike slips ("3 would", "the pen", "birdy") are handled by the phonetic pass below.
   */
  function fixSpeech(text, soundAlike) {
    text = text
      // "Wood" heard as "blood", "word", "hood": only after a wood's number, with a yardage or nothing behind it.
      .replace(/\b([357]|three|five|seven)\s+(?:blood|bloods|wouldn't|word|hood|wud)\b(?=\s*(?:$|[.,!?]|\d{2,3}\b|off\b|from\b))/gi, '$1 wood')
      // "Putt" heard as "butt", and "two putts" as "two pots" when that is all that was said.
      .replace(/\b(first|second|third|fourth|next|last|birdie|par|bogey|eagle|a|my)\s+butt\b(?=\s*(?:$|[.,!?]|from\b|for\b|about\b|in\b))/gi, '$1 putt')
      .replace(/^((?:(?:yes|yeah|yep|yup|and|with)[\s,]+)*(?:one|two|three|four|[1-4])\s+)(?:pots|butts|pats|putz)[\s.!]*$/i, '$1putts')
      .replace(/\bi\s+miss\s+(?=(?:my|the|a)\s+(?:\w+\s+){0,2}putt?\b)/gi, 'I missed ')
      // "Made my putt for a part": a putt is made for a score, and this one sounds like par.
      .replace(/\b(putts?\s+for\s+(?:a\s+|my\s+)?)(?:part|parr|pars|pear|pair)\b(?!\s+of\b)/gi, '$1par')
      // "I have 15 feet for a birdie": what is left, not what was made.
      .replace(/\b(?:and\s+)?i(?:'ve|\s+have|'ve\s+got|\s+got|\s+had)\s+(?:about\s+|like\s+)?(?:a\s+)?\d{1,3}[\s-]+(?:(?:foot|feet|footer|ft)\s*)+(?:putt?\s+)?(?:left\s+)?for\s+(?:a\s+|my\s+|the\s+)?(?:birdie|birdy|par|bogey|boogie|eagle)\b(?!\s+(?:and|but|then)\b)/gi, ' ')
      .replace(/\b(\w+(?:\s+\w+){3,})[\s,.]+\1(?=[\s.!]*$)/i, '$1') // the phone wrote the same words down twice
      .replace(/\b(should|could|would|might|must)(?:['’]ve|ve|a)\b/gi, '$1 have')
      .replace(/(\d)\s*['’′](?![\w'’])/g, '$1 feet') // "15' from the pin"
      .replace(/\b(my|a|the|his|her|hit|hitting|with|grab|grabbed|pull|pulled|use|used)\s+([3-9])00\b(?!\s*(?:yards?|yds|feet|foot|ft|meters?|metres?|m)\b)/gi, (_, w, n) => `${w} ${n} iron`)
      // A number heard as a word that sounds like it, where only a club number can stand: "my free wood", "hit my for iron".
      .replace(/\b(my|a|the|hit|with|used|then)\s+(to|too|free|tree|for|fore|ate)\s+(iron|wood|hybrid)\b/gi, (_, w, n, k) => `${w} ${L.NUMBER_SOUNDS[n.toLowerCase()]} ${k}`)
      // "I two putt it" heard as "I too put it"; "hit two putts" as "hit to puts". "Had to putt" stays a plan.
      .replace(/\b(i|i then|then i|i just)\s+(to|too|for|fore)[ -]+put(?:t|ts|ted)?\b/gi, (_, w, n) => `${w} ${L.NUMBER_SOUNDS[n.toLowerCase()]} putts`)
      .replace(/\bthen\s+too[ -]+put(?:t|ts|ted)?\b/gi, 'then 2 putts')
      .replace(/\b(hit|had|took|made|needed)\s+(to|too|for|fore)\s+put?ts\b/gi, (_, w, n) => `${w} ${L.NUMBER_SOUNDS[n.toLowerCase()]} putts`)
      // "putt" heard as "put" where a noun stands: "a put", "my birdie put", "the next put". "The bogey put me back" is a verb.
      .replace(/\b(a|my|the|next|last|first|second|third|long|short|birdie|birdy|par|bogey|boogie|eagle|foot|feet|footer)\s+put\b(?!\s+(?:it|me|my|the|a|an|him|her|us|them|that|this|down|you|in\s+the)\b)/gi, (_, w) => `${w} putt`)
      // "putts" heard as "puts": nothing else can follow a small number.
      .replace(/\b(one|two|three|four|five|[1-5])[ -]puts?\b/gi, (_, n) => `${n} putts`)
      // "wood" heard as "would" (the silent L defeats phonetic codes): only right after a club number.
      .replace(/\b([2-9]|three|four|five|seven|nine)\s+would\b(?!\s+(?:you|i|he|she|we|they|it|be|have|like|love|do|rather|that|not|never|ya|y'all)\b)/gi, (_, n) => `${n} wood`);
    return soundAlikes(wedges(putts(places(text))), soundAlike);
  }

  const HOLING = new Set(['made', 'make', 'missed', 'miss', 'sank', 'sunk', 'drained', 'holed', 'canned', 'buried', 'lipped']);
  const COUNTING = new Set([...HOLING, 'took', 'hit', 'needed']), DETS = new Set(['my', 'the', 'a', 'that', 'his', 'her']);
  const GREEN_ADJ = new Set(['long', 'short', 'little', 'easy', 'tough', 'foot', 'footer', 'last', 'next']);
  const codesOf = (w) => doubleMetaphone ? doubleMetaphone(w.replace(/[^a-z]/g, '')) : [];
  /** Heard as "part", "pet", "pot", "plate": P, maybe L or R, then T. "But" only as the memo's last word, where no conjunction can stand. */
  const puttSound = (w, last) => !!w && (/^p/.test(w) && !/y$/.test(w) || last && w === 'but') && !(L.RESULT_NOUNS[w] != null) && codesOf(w).some(c => /^P[RL]?T$/.test(c));

  /**
   * "Putt" by its place in the sentence: what was made or missed is a putt ("missed my first pet", "made my birdie part"),
   * and so is what is counted or listed after it. The word itself only has to sound like one.
   */
  function putts(text) {
    if (!doubleMetaphone) return text;
    text = text.replace(/\b(?:threw|through|free|tree)[ -]putt?ed\b/gi, 'three putted').replace(/\b(?:to|too)[ -]putt?ed\b/gi, 'two putted');
    const M = [...text.matchAll(/[A-Za-z0-9][\w'-]*/g)], W = M.map(m => m[0].toLowerCase()), fix = new Map();
    const ordinal = (w) => L.ORDINALS.includes(w) || /^\d+(st|nd|rd|th)$/.test(w || ''), small = (w) => /^[1-9]$/.test(w || '') || L.UNITS.slice(1, 10).includes(w);
    const parSound = (w) => !!w && w !== 'par' && /^p/.test(w) && codesOf(w).includes('PR');
    const free = (i) => W[i + 1] !== 'of'; // "a pot of coffee"
    let told = false;
    for (let i = 0; i < W.length; i++) {
      const list = told && ['and', 'then', 'but'].includes(W[i]);
      if (HOLING.has(W[i]) || list) {
        let j = i + 1, slot = false; const par = [];
        if (DETS.has(W[j])) { j++; slot = !list; }
        for (; j < W.length; j++) {
          if (ordinal(W[j]) || L.RESULT_NOUNS[W[j]] != null || !list && GREEN_ADJ.has(W[j]) || /^\d+$/.test(W[j]) && ['foot', 'footer'].includes(W[j + 1])) slot = true;
          else if (slot && parSound(W[j]) && j + 1 < W.length) par.push(j);
          else break;
        }
        if (HOLING.has(W[i])) told = told || ['putt', 'putts'].includes(W[j]);
        if (slot && free(j) && puttSound(W[j], j === W.length - 1)) { fix.set(j, 'putt'); par.forEach((k, n) => fix.set(k, n ? '' : 'par')); told = true; i = j; continue; }
      }
      if (small(W[i]) && /s$/.test(W[i + 1] || '') && free(i + 1) && puttSound(W[i + 1].replace(/s$/, '')) && (told || COUNTING.has(W[i - 1]))) fix.set(i + 1, 'putts');
    }
    let out = '', at = 0;
    M.forEach((m, i) => { if (!fix.has(i)) return; out += text.slice(at, m.index) + fix.get(i); at = m.index + m[0].length; });
    return out + text.slice(at);
  }

  /** "Tee" written as T, "hole" written as whole, "wait for" written as weight for: each only where nothing else can stand. */
  function places(text) {
    const n = `(?:1[0-8]|[1-9]|${L.UNITS.slice(1, 19).join('|')})`;
    return text
      .replace(/\b(off|from|on)((?:\s+the)?)\s+T\s?(\d{2,3})\b/g, '$1$2 tee $3')
      .replace(/\boff\s+(the|this)\s+(first|second|third|next)\s+(?:teeth|tea|t|team)\b/gi, 'off $1 $2 tee')
      .replace(/\boff\s+the\s+(?:tea|t|team)\b(?=\s*(?:$|[.,!?]|\d))/gi, 'off the tee')
      .replace(/\bweight\s+for\b/gi, 'wait for')
      .replace(new RegExp(`\\b(${L.UNITS.slice(2, 10).join('|')})(wood|iron|hybrid)\\b`, 'gi'), '$1 $2') // "Threewood"
      .replace(new RegExp(`\\b((?:hit|hitting|my|a|with)\\s+(?:my\\s+|a\\s+)?)([2-9]|${L.UNITS.slice(2, 10).join('|')})\\s+(?:rm|rn|arm|earn|urn)\\b`, 'gi'), '$1$2 iron')
      .replace(new RegExp(`\\b(my\\s+)([357]|three|five|seven)\\s+(?:foot|feet)(?=\\s+off\\s+(?:the\\s+)?(?:tee|tea)\\b)`, 'gi'), '$1$2 wood') // a tee shot is hit with a club
      .replace(/(^|[\s,.])(?:O|oh)\s?([1-9]|1[0-8]|one|two|three|four|five|six|seven|eight|nine)(?=\s+(?:is|was|plays)\b)/g, '$1hole $2')
      .replace(/\b((?:still|i'm|am|we're)\s+on\s+)(?:hold|whole|hole)\s+(for|fore|to|too|free|tree|ate|won)\b(?=\s*(?:$|[.,!?;:]|and\b|so\b|i\b))/gi, (_, a, w) => `${a}hole ${w.toLowerCase() === 'won' ? 1 : L.NUMBER_SOUNDS[w.toLowerCase()]}`)
      .replace(/\b(finished|done with)\s+(that|this|the)\s+whole\b/gi, '$1 $2 hole')
      .replace(/\b(?:(?:my|the|that)\s+)+(last|final|next|second|third)\s+(?:putt?|pot|part|pet)\s+(?:went|dropped|fell|rolled|goes)\s+in\b/gi, 'I made my $1 putt')
      .replace(new RegExp(`(^|\\b(?!the\\b)[a-z']+\\s+)whole(?=\\s+(?:number\\s+)?${n}\\b(?!\\s+(?:yards?|feet|holes|days?|[a-z]+s)\\b(?<!\\bwas)))`, 'gi'), '$1hole')
      .replace(/\b(previous|last|prior|this|that|next)\s+whole\b(?=\s*(?:$|[.,!?;:]|(?:on|i|i'm|my|was|it|we|the|and|hit|with|for)\b))/gi, '$1 hole');
  }
  /** "Off the T2 154 yards": the tee took a digit of the distance, so how far it went is not known. */
  const splitTee = (text) => { const out = text.replace(/\b(off|from)((?:\s+the)?)\s+T\s?\d\s+\d{2,3}(?:\s+yards?)?\b/g, '$1$2 tee'); return { text: out, lost: out !== text }; };

  /** "Sand wedge" heard as "sandwich": only as what a stroke was hit with. "Had a sandwich" and "grabbed a sandwich" are lunch. */
  function wedges(text) {
    return text.replace(/\bsandwich\b/gi, (word, at) => {
      const far = /^sandwich\s+(\d{2,3})\b(?!\s*(?:dollars|bucks|cents|minutes))/i.exec(text.slice(at)); if (far && +far[1] >= 20) return 'sand wedge'; // lunch has no yardage
      const w = text.slice(0, at).toLowerCase().split(/[^a-z']+/).filter(Boolean);
      while (w.length && ['my', 'a', 'the', 'with', 'it', 'that', 'one', 'using', 'on', 'out', 'up', 'then', 'another'].includes(w[w.length - 1])) w.pop();
      const verb = w[w.length - 1], food = ['took', 'grabbed', 'used', 'lost', 'put', 'sent', 'got', 'killed', 'destroyed', 'crushed', 'murdered', 'cut'];
      return verb && (SH.SWING.has(verb) && !food.includes(verb) || /ed$/.test(verb) && L.CHIP_WORDS.has(verb)) ? 'sand wedge' : word;
    });
  }

  /*
   * Sound-alike speech slips ("bogie", "birdy", "drivr", "7 iran"), by vocabulary class with the open-source
   * double-metaphone library instead of phrase lists. Only a word the engine does not already know is
   * considered, it must sound the same, start with the same letter and be spelled close, and it must sit where
   * that class of word belongs: a result word needs a scoring verb before it in the sentence ("I made a birdy")
   * or be almost the whole utterance ("Boogie"); a club word needs a number or a shot verb next to it.
   * and end its phrase ("a pair of drinks" is not a result). So "I saw a bird" stays chatter.
   */
  const SCORING_VERBS = new Set(['made', 'make', 'got', 'get', 'scored', 'score', 'carded', 'shot', 'finished', 'had', 'took', 'for', 'with', 'was', 'its', "it's"]);
  const RESULT_FOLLOWERS = new Set(['on', 'and', 'with', 'for', 'there', 'today', 'again', 'then', 'but', 'so', 'hole', 'at', 'in', 'to', 'after', 'before', 'number', 'i', 'which', 'though']);
  const SHOT_HINT = new Set([...L.SHOT_VERBS].filter(w => !w.includes(' ')).concat(['my', 'the', 'a', 'with']));
  const SOUND_TARGETS = (() => {
    const out = [];
    const add = (w, cls) => { if (/^[a-z]+$/.test(w)) out.push({ w, cls, codes: doubleMetaphone(w) }); };
    for (const w of Object.keys(L.RESULT_NOUNS)) add(w, 'result');
    for (const w of Object.keys(L.NAMED_CLUBS)) add(w, 'club');
    for (const w of L.CLUB_KINDS) add(w, 'club_kind');
    for (const w of [...L.PUTT_WORDS, ...L.CHIP_WORDS]) add(w, 'detail');
    for (const w of SH.STRIKE_WORDS) add(w, 'strike');
    for (const w of ['green', 'fairway', 'bunker', 'rough', 'fringe', 'pin', 'flag']) add(w, 'place');
    return out.filter(t => t.w.length >= 3);
  })();
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function soundAlikes(text, found) {
    const words = [...text.matchAll(/[A-Za-z][A-Za-z'-]*/g)];
    if (!words.length || !doubleMetaphone) return text;
    let out = '', last = 0;
    words.forEach((m, i) => {
      const raw = m[0], w = raw.toLowerCase();
      // A known word is left alone, except right after a club number ("3 would" is a 3 wood).
      const afterNumber = /\d\s*$/.test(text.slice(0, m.index));
      if (w.length < 3 || SOUND_TARGETS.some(t => t.w === w) || (KNOWN.has(w) && !afterNumber)) return;
      const codes = doubleMetaphone(w.replace(/[^a-z]/g, ''));
      const hit = SOUND_TARGETS.find(t => t.w[0] === w[0] && t.codes.some(c => c.length >= 2 && codes.includes(c)) &&
        lev(w, t.w) <= Math.max(1, Math.ceil(t.w.length / 3)));
      if (!hit || (KNOWN.has(w) && hit.cls !== 'club_kind')) return;
      const before = words.slice(0, i).map(x => x[0].toLowerCase());
      const prev = before[before.length - 1], nextW = words[i + 1] && words[i + 1][0].toLowerCase();
      const numBefore = /\d\s*$/.test(text.slice(0, m.index)) || L.UNITS.includes(prev);
      // A result word ends its phrase ("a birdie on 4", "a par."): "a pair of drinks" is not one.
      const ends = !nextW || /^\s*[.,!?;:]/.test(text.slice(m.index + raw.length)) || RESULT_FOLLOWERS.has(nextW);
      const fits = hit.cls === 'result' ? ends && (before.some(x => SCORING_VERBS.has(x)) || words.length <= 2)
        : hit.cls === 'club_kind' ? numBefore
        : hit.cls === 'strike' ? ['i', 'and', 'then', 'just'].includes(prev) || (/(ed|t|d)$/.test(w) && ['it', 'my'].includes(nextW))
        : hit.cls === 'club' ? (SHOT_HINT.has(prev) || before.some(x => L.SHOT_VERBS.has(x)))
        : (SHOT_HINT.has(prev) || numBefore || before.some(x => L.SHOT_VERBS.has(x)));
      if (!fits) return;
      out += text.slice(last, m.index);
      // Evidence (layer 1): where the repaired word sits in the new text, and whether the heard word is an
      // everyday word in its own right ("pear", "buggy"), which layer 2 treats as a candidate only.
      found.push({ heard: raw, as: hit.w, cls: hit.cls, outAt: out.length, everyday: L.EVERYDAY_SOUNDS.has(w) });
      out += hit.w; last = m.index + raw.length;
    });
    return last ? out + text.slice(last) : text;
  }

  /**
   * "I'm hitting my 7 iron", "going with driver here": the club, said as it is hit. How far it went is known later, at the ball.
   * Only when that is the whole memo; anything told beside it is read as before.
   */
  const ABOUT_TO = /^((?:(?:ok|okay|all right|alright|so|now|and|then|actually|no|well|yeah)[\s,]+)*)(?:(?:(?:i'm|im|i am)\s+)?(?:gonna|going to|about to)\s+(?:be\s+)?(?:hit(?:ting)?|use|go with|going with|swing|pull|tee off with)|(?:(?:i'm|im|i am|i'll be)\s+)?(?:hitting|using|playing|swinging|going with|going|teeing off with|pulling)|(?:i'll|i will|let me|let's)\s+(?:hit|use|go with))\s+(?=(?:my|a|the)?\s*\S)/i;
  const JUST_NOW = /[\s,]+(?:here|now|this time|from here|off (?:the |this )?(?:first |second |third |next )?tee(?: box)?|on this one|for this one|into the green|instead)[\s.!]*$/i;
  /** "Hit seven": where only a club can stand, a number alone is that iron. */
  const BARE_IRON = new RegExp(`(\\bI hit\\s+(?:my\\s+|a\\s+|the\\s+)?)([2-9]|${L.UNITS.slice(2, 10).join('|')})$`, 'i');
  /**
   * "I was at 200 and now I'm at 50": where the golfer stood, before and after, as distances to the hole. Both numbers come out
   * of the memo, so neither is taken for a hole, a score or the length of a shot. One alone is taken only when it is said with
   * "at" or "out" and cannot be a hole number; every other way of saying where the ball is stays with the stroke (shots.js).
   */
  const SPOT = (() => {
    const tail = "\\s*(yards?|yds?|meters?|metres?|feet|foot|ft)?(?:\\s+(?:out|left|away|to go))?(?:\\s+(?:from|to)\\s+(?:the\\s+)?(?:pin|hole|flag|green|cup|middle|center))?(?=\\s*(?:$|[.,!?;:]|(?:and|so|now|i|i'm|i've|but|then|hit|hitting|with|here|in|on|going|using)\\b))";
    const lead = "(?:\\b(?:and|but|so|then)\\s+)*", fill = "(?:(?:at|about|around|like|only|just|sitting|down to|out)\\s+)*";
    return { before: new RegExp(`${lead}\\b(?:i|we)\\s+(was|were|had|started)\\s+(${fill})(\\d{1,3})\\b${tail}`, 'i'),
      now: new RegExp(`${lead}(?:\\bnow\\s+)?(?:\\b(?:i'm|im|i am|i've got|i have|i've|i got|we're)\\s+(?:now\\s+)?|\\b(?:it's|it is|there's)\\s+(?=(?:about\\s+|around\\s+)?\\d{1,3}\\s*(?:yards?|yds?|meters?)?\\s+(?:to|from)\\s+the)|\\bnow\\s+)(${fill})(\\d{1,3})\\b${tail}`, 'i') };
  })();
  const yards = (n, unit) => /^f/i.test(unit || '') ? Math.round(n / 3) : Number(n);
  /** "The hole is 450 yards", "hole two is 315", "it's a 340 yard par 4": how long it plays. */
  const LENGTH = /(?:\b(?:and|so|but)\s+)*\b(?:(?:the|this)\s+hole|hole\s+(?:number\s+)?(\d{1,2}|[a-z]+)|it)(?:'s|\s+is|\s+was|\s+plays|\s+says|\s+playing)\s+(?:(?:about|around|like|a|at)\s+)*(\d{2,3})(?:\s*-?\s*(?:yards?|yds?|meters?))?(?:\s+(?:long|par\s+(?:\d|three|four|five)))?(?=\s*(?:$|[.,!?;:]|(?:and|so|i|i'm|i've|but|then)\b))/i;
  const TO_PIN = /^((?:(?:ok|okay|all right|alright|so|now|and|about|around|like)[\s,]+)*)(\d{1,3})\s*(yards?|yds?|meters?|feet|foot|ft)?\s+(?:(?:to|from)\s+the\s+(?:pin|hole|flag|green|cup)\b|(?:out|away|to go)[\s.!]*$)/i;
  const IT_IS = /^(?:it's|its|it is|this is|this one's|playing|plays)\s+(?:about\s+|around\s+|like\s+)?(\d{2,3})(?:\s*(?:yards?|yds?|meters?))?(?:\s+(?:today|long|here))?[\s.!]*$/i;
  function spots(text) {
    let length = null, hole = null; const m = LENGTH.exec(text);
    if (m && Number(m[2]) >= 60 && (m[1] == null || numberOf(m[1]) != null) && (!/^(?:(?:and|so|but)\s+)*it\b/i.test(m[0]) || /\b(?:par|long|plays)\b/i.test(m[0]))) { length = Number(m[2]); hole = m[1] == null ? null : numberOf(m[1]); text = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length); }
    const b = SPOT.before.exec(text), rest = b ? text.slice(0, b.index) + ' ' + text.slice(b.index + b[0].length) : text, a = SPOT.now.exec(rest), bare = !b && !a ? TO_PIN.exec(text) : null;
    const before = b && Number(b[3]) > 20 ? yards(b[3], b[4]) : null, now = a ? yards(a[2], a[3]) : null, base = { length, hole };
    const alone = (x) => /\b(at|out|away)\b|\b(?:to|from)\s+(?:the\s+)?(?:pin|hole|flag|green|cup|middle|center)$/i.test(x[0]) && (Number(x[x.length - 2]) > 20 || /^[ym]/i.test(x[x.length - 1] || ''));
    if (before != null && a) return { ...base, before, now, text: rest.slice(0, a.index) + ' ' + rest.slice(a.index + a[0].length) };
    if (before != null && alone(b)) return { ...base, before, now: null, text: rest };
    if (!b && a && alone(a)) return { ...base, before: null, now, text: rest.slice(0, a.index) + ' ' + rest.slice(a.index + a[0].length) };
    if (bare && (Number(bare[2]) > 20 || /^y/i.test(bare[3] || '')) && !/^f/i.test(bare[3] || '')) return { ...base, before: null, now: yards(bare[2], bare[3]), text: text.slice(bare[0].length) };
    return length != null ? { ...base, before: null, now: null, text } : null;
  }
  const numberOf = (w) => /^\d+$/.test(w) ? Number(w) : L.UNITS.indexOf(w.toLowerCase()) > 0 ? L.UNITS.indexOf(w.toLowerCase()) : null;
  /**
   * Nobody but the app is listening, so "you missed", "you should have" is said to it: about what it did, never a new stroke.
   * `missing`: the stroke the golfer says it left out.
   */
  const TO_APP = /\byou(?:'ve)?\s+(?:just\s+|still\s+|really\s+|only\s+|also\s+)*(?:didn't|did not|don't have|missed|forgot|left|should(?:n't)?|shoulda|assumed?|counted|messed|added|have to|need to|said|(?:put|gave|got|have|had|wrote|marked)\s+(?:me|my|it|that|down))\b(?!\s+(?:have\s+)?(?:seen|been there|heard|see|believe))/i;
  const LEFT_OUT = /\byou(?:'ve)?\s+(?:just\s+|still\s+|also\s+)*(?:missed|forgot(?:\s+about)?|left\s+(?:out|off)|(?:didn't|did not)\s+(?:get|log|save|count|record|add|put))\s+((?:my|the|a)\s+.+)$/i;
  function toApp(text) {
    const said = places(text); if (!TO_APP.test(said)) return null;
    const m = LEFT_OUT.exec(said), f = m && m[1].split(/\s+/).length <= 9 ? read('I hit ' + m[1]) : null, chip = f && !f.shots.length && f.chipMentions.length === 1, s = f && f.shots.length === 1 && f.shots[0].club && f.shots[0].club !== 'Putter' && !f.results.length ? f.shots[0] : null;
    return { missing: chip ? { type: 'chip' } : s ? { club: s.club, ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), detail: s.detail || {}, tee: /\b(?:tee|first|drive)\b/i.test(m[1]) } : null };
  }
  const FINISHED = /\bfinished\s+(?:up\s+)?(?:that|this|the)\s+hole\b(?!\s+(?:with|in|on|at|for))|\bdone\s+with\s+(?:that|this|the)\s+hole\b|\b(?:that|this|the)\s+hole(?:'s|\s+is|\s+was)\s+(?:done|over|finished|complete)\b/i;
  function analyze(text) {
    const order = places(String(text || '').replace(/[’]/g, "'")), f = spotted(order, String(text || ''));
    if (f.saveIt || f.refused) return f;
    const talk = toApp(order); if (talk) return { ...f, toApp: talk };
    const it = IT_IS.exec(order.trim()); if (it && Number(it[1]) >= 60) f.maybeLength = Number(it[1]);
    return FINISHED.test(order) && !f.results.length ? { ...f, finished: true } : f;
  }
  function spotted(order, raw) {
    const found = spots(order);
    if (!found) return whole(raw);
    const left = found.text.replace(/\s+/g, ' ').replace(/^[\s,.;]+|[\s,.;]+$/g, ''), f = whole(left);
    if (f.shots.length > 1 || f.results.length) return whole(raw); // a longer recap is read as before
    return { ...f, spots: { length: found.length, hole: found.hole, before: found.before, now: found.now } };
  }
  function whole(text) {
    const said = String(text || '').trim();
    if (ABOUT_TO.test(said)) {
      let hit = places(said); while (JUST_NOW.test(hit)) hit = hit.replace(JUST_NOW, '');
      const f = read(hit.replace(ABOUT_TO, '$1I hit ').replace(/[.!\s]+$/, '').replace(BARE_IRON, '$1$2 iron')), s = f.shots[0];
      const plain = f.tokens.every(t => t.p || t.used || t.role === 'club' || L.INTERJECTIONS.has(t.t) || ['i', 'hit', 'my', 'a', 'the', 'now', 'then', 'and', 'so', 'no', 'actually', 'well', 'yeah', 'one', 'wedge', 'driver'].includes(t.t) || L.NAMED_CLUBS[t.t] != null);
      if (f.shots.length === 1 && s.club && s.club !== 'Putter' && s.total == null && !Object.keys(s.detail || {}).length && plain && !f.unexplained.length && !f.results.length && !f.holes.length && !f.open.length && !f.scope) return { ...f, text: said, announced: s.club };
    }
    return read(text);
  }
  function read(text) {
    const soundAlike = [];
    const order = AC.command(String(text || '').normalize('NFC')); // "save it" at the end is an order, not part of the report
    const tee = splitTee(order.text); text = fixSpeech(tee.text, soundAlike);
    const open = AC.read(text);
    // What the words govern, before what they say: remarks beside the report come out, a plan or a "cancel that" stops it.
    const heard = text, scope = SC.read(text, tokenize(text)); text = scope.text;
    const T = segment(tokenize(text));
    const W = (i) => (i >= 0 && i < T.length ? T[i] : null);
    const isWord = (tk, ...ws) => !!tk && !tk.p && ws.includes(tk.t);
    const isNum = tk => !!tk && tk.num != null && !tk.p;
    const isOrd = tk => !!tk && tk.ord != null && !tk.p;
    const q = (a, b = a) => quoteOf(text, T[a], T[b]);

    const frame = {
      text, heard, open, ownDoubt: AC.doubts(open, heard), saveIt: order.save, lostDistance: tee.lost, refused: !!order.refused, scope: scope.kind, asides: scope.asides, maybe: scope.maybe, doubt: scope.doubt, told: scope.told, tokens: T, soundAlike,
      results: [], holes: [], putts: [], chips: [], penalties: [], strokesNoted: [], shots: [], distances: [],
      parDescriptors: [], moves: [], unexplained: [], times: [], history: [], locations: [], aggregate: [], streaks: [],
      deictic: null, hedges: [], futures: [], correction: [], replaceTarget: false, question: false, readCommand: false,
      leadingAffirm: null, leadingDeny: null, subjects: {}, retractedSegs: [], chipMentions: [], ace: [], roles: []
    };
    const strange = (k) => !!k && !k.p && /^[a-z]+$/.test(k.t) && !k.role && !KNOWN.has(k.t);
    const role = (i, r, extra) => { T[i].role = r; frame.roles.push({ i, role: r, quote: q(i), ...(extra || {}) }); };

    // Leading interjections, affirmations and denials.
    let first = 0;
    while (first < T.length && (T[first].p || L.INTERJECTIONS.has(T[first].t)) && !(T[first].t === 'and' && first > 0)) first++;
    if (W(first) && L.AFFIRM.has(W(first).t)) {
      const after = W(first + 1);
      frame.leadingAffirm = { quote: q(first), exclaim: !!(after && after.t === '!') };
      T[first].used = true;
    } else if (W(first) && (L.DENY.has(W(first).t) || W(first).t === 'no')) {
      frame.leadingDeny = { quote: q(first) }; T[first].used = true;
    }
    let content = first + (frame.leadingAffirm || frame.leadingDeny ? 1 : 0);
    while (content < T.length && (T[content].p || L.INTERJECTIONS.has(T[content].t))) content++;

    // Questions and read requests.
    if (T.some(t => t.t === '?')) frame.question = true;
    const opener = W(content);
    if (opener && L.QUESTION_OPENERS.has(opener.t) && !isWord(W(content + 1), 'a', 'an') && !(opener.t === 'was' && isWord(W(content + 1), 'a', 'an', 'my')))
      frame.question = true;
    // "Can you put me down for a five" is a request to record, not a question.
    const asksToRecord = T.some((t, i) => !t.p && ['can', 'could', 'would', 'will'].includes(t.t) && isWord(W(i + 1), 'you') && T.slice(i + 2, i + 5).some(x => ['put', 'mark', 'write', 'log', 'record', 'add', 'save', 'make', 'enter'].includes(x.t)));
    if (opener && L.READ_COMMANDS.has(opener.t)) frame.readCommand = true;

    // A trailing question can reverse an apparent assertion, even without ASR punctuation.
    const about = (w) => w === 'you' && T.some(x => !x.p && (L.RESULT_NOUNS[x.t] != null || L.NAMED_CLUBS[x.t] != null || L.CLUB_KINDS.has(x.t) || L.CHIP_WORDS.has(x.t) || L.PUTT_WORDS.has(x.t))) && !T.some(x => x.t === '?'); // "are you kidding me" after a shot asks nothing about the score
    if (T.some((t,i) => i > content && ['did','do','does','was','were','is','am','are','can','could','would','should'].includes(t.t)
      && W(i+1) && ['i','we','he','she','they','you'].includes(W(i+1).t) && !(['are', 'do', 'did'].includes(t.t) && about(W(i+1).t)))) frame.question = true;

    const wonder = isWord(opener, 'can', 'could', 'would') && isWord(W(content + 1), 'you') && isWord(W(content + 2), 'believe') || isWord(opener, 'how', 'what') && isWord(W(content + 1), 'about', 'a', 'an');
    if ((asksToRecord || wonder) && !T.some(t => t.t === '?')) frame.question = false;

    const hasReplaceVerb = T.some(t => !t.p && REPLACE_IMPERATIVE.has(t.t));
    // ---------- numbers: every number gets exactly one role
    const clubName = (n, kind) => `${n} ${kind[0].toUpperCase()}${kind.slice(1)}`;
    for (let i = 0; i < T.length; i++) {
      const tk = T[i];
      if (tk.p || (tk.num == null && tk.ord == null)) continue;
      const prev = W(i - 1), prev2 = W(i - 2), next = W(i + 1), next2 = W(i + 2);
      const n = tk.num != null ? tk.num : tk.ord;
      if (tk.num != null) {
        // Following-word roles first: they are the strongest evidence.
        if (next && L.CLUB_KINDS.has(next.t) && n > 15) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; } // "driver 252 hybrid 188"
        if (next && L.CLUB_KINDS.has(next.t)) { role(i, 'club'); frame.shots.push({ seg: tk.seg, club: clubName(n, next.t === 'rescue' || next.t === 'utility' ? 'hybrid' : next.t), quote: q(prev && (prev.t === 'number' || prev.t === '#') ? i - 1 : i, i + 1), at: i }); next.used = true; if (prev && (prev.t === 'number' || prev.t === '#')) prev.used = true; continue; }
        if (next && next.t === 'degree' && next2 && next2.t === 'wedge') { role(i, 'club'); frame.shots.push({ seg: tk.seg, club: `${n} Degree Wedge`, quote: q(i, i + 2), at: i }); next.used = next2.used = true; continue; }
        if (next && next.t === 'degree' && n >= 44 && n <= 64) { role(i, 'club'); frame.shots.push({ seg: tk.seg, club: `${n} Degree Wedge`, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (next && L.DISTANCE_UNITS[next.t]) {
          role(i, 'distance');
          frame.distances.push({ seg: tk.seg, value: n, unit: L.DISTANCE_UNITS[next.t], quote: q(i, i + 1), at: i });
          next.used = true;
          if (isWord(next2, 'drive') && L.DISTANCE_UNITS[next.t] === 'yd') { frame.shots.push({ seg: tk.seg, club: 'Driver', total: n, quote: q(i, i + 2), at: i }); next2.used = true; }
          continue;
        }
        if (next && L.TIME_UNITS.has(next.t)) { role(i, 'time'); frame.times.push({ seg: tk.seg, quote: q(i, i + 1) }); continue; }
        // The whole noun phrase decides what a number counts: "one stroke penalty" is a penalty, "two more putts" adds two.
        if (next && ['stroke', 'strokes', 'shot', 'shots'].includes(next.t) && next2 && L.PENALTY_WORDS.has(next2.t)) { role(i, 'penalties'); frame.penalties.push({ seg: tk.seg, value: n, more: true, quote: q(i, i + 2), at: i }); next.used = next2.used = true; continue; }
        const extra = next && ['more', 'extra', 'additional'].includes(next.t) ? 1 : 0, noun = extra ? next2 : next, more = extra || isWord(prev, 'another') ? { more: true } : {};
        if (extra && noun && !noun.p) for (const [kind, words, r] of [['putts', L.PUTT_WORDS, 'putts'], ['chips', L.CHIP_WORDS, 'chips'], ['penalties', L.PENALTY_WORDS, 'penalties']]) if (words.has(noun.t)) { role(i, r); frame[kind].push({ seg: tk.seg, value: n, more: true, quote: q(i, i + 2), at: i }); next.used = noun.used = true; break; }
        if (tk.role) continue;
        if (prev && ['lying', 'laying', 'lie'].includes(prev.t)) { role(i, 'quantity'); continue; } // "I'm lying two": so far, not the score
        // The noun a number counts can stand behind its adjectives ("three easy putts"), or be left to the putter ("three with the putter").
        if (n <= 15 && next && !next.p && !tk.role) {
          let k = i + 1; const plain = (x) => x && !x.p && /^[a-z]+$/.test(x.t) && x.num == null && !x.role && !SMALL.has(x.t) && !L.SOFT_BREAK.has(x.t) && !L.CLUB_KINDS.has(x.t) && L.NAMED_CLUBS[x.t] == null && !L.CHIP_WORDS.has(x.t) && L.RESULT_NOUNS[x.t] == null && !SH.SWING.has(x.t) && !SH.LIE.has(x.t);
          while (k < i + 3 && plain(W(k)) && !L.PUTT_WORDS.has(W(k).t)) k++;
          const noun = k > i + 1 && W(k) && ['putts', 'putt'].includes(W(k).t);
          let j = i + 1; while (j < i + 7 && W(j) && !W(j).p && L.NAMED_CLUBS[W(j).t] !== 'Putter' && W(j).num == null && !L.SOFT_BREAK.has(W(j).t)) j++;
          const byPutter = !!W(j) && L.NAMED_CLUBS[W(j).t] === 'Putter' && ['with', 'on'].includes((W(j - 2) || {}).t);
          if (noun || byPutter) { const e = noun ? k : j; role(i, 'putts'); frame.putts.push({ seg: tk.seg, value: n, quote: q(i, e), at: i }); for (let z = i + 1; z <= e; z++) T[z].used = true; continue; }
        }
        if (n > 30 && next && (next.t === 'left' || next.t === 'to' && isWord(next2, 'go'))) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; } // "I had 150 left"
        // "a five dollar beer": the number belongs to the thing named.
        if (prev && ARTICLES.has(prev.t) && next && next2 && !next.p && !next2.p && /^[a-z]+$/.test(next.t) && !KNOWN.has(next.t)) { role(i, 'quantity'); next.used = true; continue; }
        if (isWord(next, 'of') && isWord(next2, 'us', 'them', 'you', 'those', 'these', 'my', 'our', 'the')) { role(i, 'quantity'); continue; } // "three of us"
        // A count this big before "chip" or "putt" is how far the shot before it went ("8 iron 130 chip and a putt").
        if (n > 15 && next && (L.PUTT_WORDS.has(next.t) || L.CHIP_WORDS.has(next.t)) && frame.shots.length) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; }
        if (next && next.t === 'times') { role(i, 'times'); continue; }
        if (next && L.PUTT_WORDS.has(next.t)) { role(i, 'putts'); frame.putts.push({ seg: tk.seg, value: n, ...more, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (next && (next.t === 'chips' || next.t === 'chip' || next.t === 'chipped' || next.t === 'pitches')) { role(i, 'chips'); frame.chips.push({ seg: tk.seg, value: n, ...more, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (next && L.PENALTY_WORDS.has(next.t)) { role(i, 'penalties'); frame.penalties.push({ seg: tk.seg, value: n, ...more, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (next && (next.t === 'strokes' || next.t === 'shots' || next.t === 'stroke')) { role(i, 'strokes'); frame.results.push({ seg: tk.seg, kind: 'strokes', value: n, quote: q(i, i + 1), via: 'count', at: i }); continue; }
        if (next && (next.t === 'holes' || next.t === 'hole') && next2 && ['ago', 'back', 'earlier', 'previously', 'before'].includes(next2.t)) { role(i, 'history'); frame.history.push({ seg: tk.seg, quote: q(i, i + 2) }); continue; }
        if (next && next.t === 'holes') { role(i, 'aggregate'); frame.aggregate.push({ seg: tk.seg, quote: q(i, i + 1) }); continue; }
        if (next && ['consecutive', 'different', 'straight', 'more', 'other', 'separate', 'whole'].includes(next.t) && next2 && next2.t === 'holes') { role(i, 'aggregate'); frame.aggregate.push({ seg: tk.seg, quote: q(i, i + 2) }); continue; }
        // A number that counts something golf has no word for ("two weddings") counts that, whatever comes near it.
        // So does a number of everyday things that only sound like golf ("two pans").
        if (next && !next.p && soundAlike.some(x => x.everyday && x.outAt === next.s) && !L.PUTT_WORDS.has(next.t)) { role(i, 'quantity'); next.used = true; continue; }
        // "I had two birdies" counts birdies over a round. It is not a score of two.
        if (next && !next.p && n !== 1 && /s$/.test(next.t) && L.RESULT_NOUNS[next.t.replace(/s$/, '')] != null) { role(i, 'aggregate'); next.used = true; next.role = 'modifier'; frame.aggregate.push({ seg: tk.seg, quote: q(i, i + 1) }); continue; }
        if (next && !next.p && /^[a-z]{3,}s$/.test(next.t) && (!KNOWN.has(next.t) || L.PERSON_NOUNS.has(next.t)) && L.RESULT_NOUNS[next.t.replace(/s$/, '')] == null || next && !next.p && strange(next) && next2 && !next2.p && /^[a-z]{3,}s$/.test(next2.t) && strange(next2)) { role(i, 'quantity'); next.used = true; continue; }
        if (next && (next.t === 'over' || next.t === 'under') && n > 15) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; } // "150 over the green"
        if (next && (next.t === 'over' || next.t === 'under' || next.t === 'over par' || next.t === 'under par')) {
          role(i, 'relative'); const sign = next.t.startsWith('under') ? -1 : 1;
          frame.results.push({ seg: tk.seg, kind: 'relative', value: sign * n, quote: q(i, i + 1), via: 'over-under', at: i }); next.used = true;
          if (W(i + 2) && W(i + 2).t === 'par') W(i + 2).used = true;
          continue;
        }
        if (prev && prev.t === 'par' && !prev.used && !(next && L.DISTANCE_UNITS[next.t])) { role(i, 'par'); prev.used = true; prev.descriptor = true; frame.parDescriptors.push({ seg: tk.seg, value: n, quote: q(i - 1, i) }); continue; }
        if (prev && (prev.t === 'number' || prev.t === '#')) { role(i, 'hole'); prev.used = true; frame.holes.push({ seg: tk.seg, hole: n, quote: q(i - 1, i), at: i }); continue; }
        if (prev && (prev.t === 'hole' || (prev.t === 'number' && prev2 && prev2.t === 'hole'))) { role(i, 'hole'); prev.used = true; frame.holes.push({ seg: tk.seg, hole: n, quote: q(i - 1, i), at: i }); continue; }
        if (prev && (Object.prototype.hasOwnProperty.call(L.NAMED_CLUBS, prev.t) || L.CLUB_KINDS.has(prev.t) || prev.t === 'from') || (next && next.t === 'out' && !isWord(W(i + 2), 'of'))) {
          role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue;
        }
        // "five on three", "a 6 on the 6th"
        const onTarget = next && next.t === 'on' ? (isNum(next2) || isOrd(next2) ? i + 2 : isWord(next2, 'the') && (isOrd(W(i + 3)) || isNum(W(i + 3))) && !isWord(W(i + 4), 'holes') ? i + 3 : isWord(next2, 'hole') && isNum(W(i + 3)) ? i + 3 : -1) : -1;
        if (onTarget > 0 && !(W(onTarget).role)) {
          role(i, 'strokes'); frame.results.push({ seg: tk.seg, kind: 'strokes', value: n, quote: q(i), via: 'n-on-m', at: i });
          continue;
        }
        if (prev && REPLACE_VERBS.has(prev.t) && next && (['as', 'to', 'a', 'an', ':', 'was', 'is', 'from', 'with'].includes(next.t) || L.RESULT_NOUNS[next.t] != null)) { role(i, 'hole'); frame.replaceTarget = true; frame.holes.push({ seg: tk.seg, hole: n, quote: q(i - 1, i), at: i }); continue; }
        // A number after a club in the same segment is how far it went ("7 iron went 150").
        const clubBefore = frame.shots.some(sh => sh.seg === tk.seg && sh.at < i);
        if (clubBefore && (n > 30 || (prev && ['went', 'carried', 'flew', 'traveled', 'travelled', 'rolled', 'of', 'about', 'like'].includes(prev.t)))) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; }
        // "bogey five": the number repeats the score word. A different number is a conflict and gets asked about.
        if (prev && L.RESULT_NOUNS[prev.t] != null && prev.t !== 'par' && n <= 15) { role(i, 'strokes'); frame.results.push({ seg: tk.seg, kind: 'strokes', value: n, quote: q(i - 1, i), via: 'count', at: i }); continue; }
        if (n > 20 && next && next.t === 'in') { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', left: true, quote: q(i), at: i }); continue; } // "had 155 in"
        if (n > 20 && prev && ['had', 'have', 'got', 'was'].includes(prev.t) && next && isWord(next, 'to', 'from', 'out', 'yards', 'left')) { role(i, 'distance'); frame.distances.push({ seg: tk.seg, value: n, unit: 'yd', quote: q(i), at: i }); continue; } // "had 135 to the pin"
        const verbAt = prev && ARTICLES.has(prev.t) ? i - 2 : i - 1;
        const verb = W(verbAt);
        const arrow = verb && !verb.p && ((hasReplaceVerb && (verb.t === 'to' || verb.t === 'as')) || (verbAt === i - 2 && ['so', 'equals', 'total', 'totals'].includes(verb.t)));
        if (verb && !verb.p && (arrow || L.TOTAL_VERBS.has(verb.t) || (verb.t === 'me' && isWord(W(verbAt - 1), 'put', 'mark'))) && !(verb.t === 'on' || verb.t === 'at')) {
          role(i, 'strokes'); frame.results.push({ seg: tk.seg, kind: 'strokes', value: n, quote: q(verb.t === 'me' ? verbAt - 1 : verbAt, i), via: 'verb', at: i });
          continue;
        }
        if (prev && (prev.t === 'on' || prev.t === 'at')) { role(i, 'hole'); frame.holes.push({ seg: tk.seg, hole: n, quote: q(i - 1, i), at: i }); continue; }
        if (prev && (prev.t === 'and' || prev.t === 'or') && prev2 && prev2.role === 'hole' && prev2.num !== n) { role(i, 'hole'); frame.holes.push({ seg: tk.seg, hole: n, quote: q(i), at: i }); continue; }
        if (prev && REPLACE_VERBS.has(prev.t)) { role(i, 'hole'); frame.replaceTarget = true; frame.holes.push({ seg: tk.seg, hole: n, quote: q(i - 1, i), at: i }); continue; }
        if (next && (['was', 'is', 'were', '='].includes(next.t) || next.t === ':') && atClauseStart(T, i)) { role(i, 'hole'); frame.holes.push({ seg: tk.seg, hole: n, quote: q(i, i + 1), at: i }); continue; }
        if (n === 1 && next && next.t === 'back') { role(i, 'idiom'); continue; }
        if (next && next.t === 'for' && next2 && (next2.t === 'me' || next2.t === 'the')) { role(i, 'strokes'); frame.results.push({ seg: tk.seg, kind: 'strokes', value: n, quote: q(i, i + 2), via: 'for-me', at: i }); continue; }
        role(i, 'unexplained'); frame.unexplained.push({ seg: tk.seg, value: n, quote: q(i) });
      } else {
        // Ordinals.
        if (next && L.SHOT_INDEX_NOUNS.has(next.t)) { role(i, 'shot-index'); continue; }
        if (next && (L.STREAK_AFTER.has(next.t) || ((next.t === 'hole' || L.RESULT_NOUNS[next.t] != null) && next2 && L.STREAK_AFTER.has(next2.t)))) { role(i, 'streak'); frame.streaks.push({ seg: tk.seg, quote: q(i, i + 1) }); continue; }
        if (prev && (prev.t === 'my' || prev.t === 'his' || prev.t === 'her' || prev.t === 'our')) { role(i, 'streak'); frame.streaks.push({ seg: tk.seg, quote: q(i - 1, i) }); continue; }
        if (next && L.RESULT_NOUNS[next.t] != null) { role(i, 'streak'); frame.streaks.push({ seg: tk.seg, quote: q(i, i + 1) }); continue; }
        // "Left the first one short, cleaned up the second": what a putt verb acts on is a putt.
        if (prev && prev.t === 'the' && prev2 && !prev2.p && !['on', 'at', 'for', 'was', 'is'].includes(prev2.t) && L.RESULT_VERBS[prev2.t] == null && !L.PUTT_WORDS.has(prev2.t) && !['played', 'finished', 'hole', 'play', 'after'].includes(prev2.t) && !REPLACE_VERBS.has(prev2.t) && !(next && next.t === 'hole') && T.some(x => !x.p && L.PUTT_WORDS.has(x.t))) { role(i, 'shot-index'); continue; }
        if (prev && (prev.t === 'the' || REPLACE_VERBS.has(prev.t) || prev.t === 'on' || prev.t === 'at' || prev.t === 'number' || prev.role === 'par')) {
          role(i, 'hole');
          if (prev2 && REPLACE_VERBS.has(prev2.t)) frame.replaceTarget = true;
          frame.holes.push({ seg: tk.seg, hole: n, quote: q(prev.t === 'the' ? i - 1 : i - 1, next && next.t === 'hole' ? i + 1 : i), at: i });
          if (next && next.t === 'hole') next.used = true;
          continue;
        }
        if (next && next.t === 'hole') { role(i, 'hole'); frame.holes.push({ seg: tk.seg, hole: n, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (atClauseStart(T, i) && next && (['was', 'is', ':'].includes(next.t))) { role(i, 'hole'); frame.holes.push({ seg: tk.seg, hole: n, quote: q(i), at: i }); continue; }
        role(i, 'unexplained'); frame.unexplained.push({ seg: tk.seg, value: n, quote: q(i) });
      }
    }

    /**
     * A golf word used as an everyday one: something seen ("I saw an eagle"), a noun in front of another noun ("an ace
     * bandage"), a verb with an object that is not golf ("I doubled my bet"), or a picture on something ("on my shirt").
     */
    // "Missed again", "hit driver again": another stroke, not an earlier hole.
    const strokeSaid = (i) => T.slice(0, i).some(x => !x.p && x.clause === T[i].clause && x.seg === T[i].seg && (SH.SWING.has(x.t) || L.NAMED_CLUBS[x.t] != null || x.role === 'club' || SH.MISSED.has(x.t) || SH.HOLED.has(x.t) && x.t !== 'made'));
    const notAScore = (i) => {
      let j = i - 1; while (W(j) && ARTICLES.has(T[j].t)) j--;
      if (W(j) && L.SEEING.has(T[j].t) || W(j) && T[j].t === 'there' && isWord(W(j + 1), 'is', 'was')) return true;
      const a = W(i + 1), b = W(i + 2);
      if (L.RESULT_VERBS[T[i].t] != null) return !!a && ['my', 'the', 'his', 'her', 'our', 'their'].includes(a.t) && (strange(b) || isWord(b, 'bet'));
      if (ARTICLES.has((W(i - 1) || {}).t) && a && b == null && strange(a) && T[i].t === 'ace') return true;
      return isWord(a, 'on', 'in') && isWord(b, 'my', 'his', 'her') && strange(W(i + 3)) && !T[i + 4];
    };

    // ---------- words: results, clubs, stats, references, modality
    for (let i = 0; i < T.length; i++) {
      const tk = T[i];
      if (tk.p || tk.used || tk.role) continue;
      const prev = W(i - 1), next = W(i + 1);
      const t = tk.t;
      if (L.TOTAL_NOUNS[t] != null) { frame.results.push({ seg: tk.seg, kind: 'strokes', value: L.TOTAL_NOUNS[t], quote: q(i), via: 'noun', at: i }); continue; }
      if ((L.ACE.has(t) || L.RESULT_NOUNS[t] != null || L.RESULT_VERBS[t] != null) && notAScore(i)) { tk.role = 'modifier'; continue; }
      if (L.ACE.has(t)) {
        frame.results.push({ seg: tk.seg, kind: 'strokes', value: 1, ace: true, quote: q(i), via: 'ace', at: i });
        frame.ace.push({ seg: tk.seg, quote: q(i) }); continue;
      }
      if (L.RESULT_NOUNS[t] != null && !tk.descriptor) {
        if (t === 'par' && next && (isNum(next) || isWord(next, 'three', 'four', 'five', 'six')) && !['club', 'distance', 'putts', 'chips'].includes(next.role)) continue; // descriptor handled above
        // "Made my birdie putt": the putt went in, so that is the score.
        let v = i - 1; while (W(v) && ['my', 'the', 'a', 'that', 'it'].includes(T[v].t)) v--;
        if (isWord(next, 'putt') && W(v) && SH.HOLED.has(T[v].t) && !['tap', 'gimme', 'putted', 'converted a'].includes(T[v].t) && !(isWord(W(v - 1), 'to', 'have', 'nearly', 'almost'))) { frame.results.push({ seg: tk.seg, kind: 'relative', value: L.RESULT_NOUNS[t], quote: q(i, i + 1), via: 'noun', at: i }); continue; }
        if (isWord(next, 'save') && (!W(i + 2) || W(i + 2).p || L.SOFT_BREAK.has(W(i + 2).t) || L.NAMED_CLUBS[W(i + 2).t] != null || W(i + 2).role) && !(prev && ['a', 'the', 'for', 'my'].includes(prev.t))) { next.used = true; frame.results.push({ seg: tk.seg, kind: 'relative', value: L.RESULT_NOUNS[t], quote: q(i, i + 1), via: 'noun', at: i }); continue; } // "par save"
        if (next && !next.p && L.RESULT_MODIFIED_BY.has(next.t) && !(next.t === 'hole' && W(i + 2) && (isNum(W(i + 2)) || W(i + 2).role === 'hole'))) { tk.role = 'modifier'; continue; }
        if ((t === 'double' || t === 'triple' || t === 'quad' || t === 'quadruple') && next && !next.p && !['bogey', 'on', 'for', 'there', 'again', 'and', 'then', 'so', 'with', 'but', 'which', 'to', 'my'].includes(next.t) && !L.HISTORY.has(next.t) && !L.SELF.has(next.t) && !SH.SWING.has(next.t) && L.NAMED_CLUBS[next.t] == null) continue;
        frame.results.push({ seg: tk.seg, kind: 'relative', value: L.RESULT_NOUNS[t], quote: q(i), via: 'noun', at: i }); continue;
      }
      if (L.RESULT_VERBS[t] != null) { frame.results.push({ seg: tk.seg, kind: 'relative', value: L.RESULT_VERBS[t], quote: q(i), via: 'verb', at: i }); continue; }
      // "To rescue it", "to wedge it": a verb with its object, not the club.
      if (['rescue', 'wedge'].includes(t) && isWord(prev, 'to') && next && !next.p && (['it', 'this', 'that', 'the', 'my', 'a', 'things', 'something'].includes(next.t) || L.RESULT_NOUNS[next.t] != null)) continue;
      if (Object.prototype.hasOwnProperty.call(L.NAMED_CLUBS, t) && L.NAMED_CLUBS[t] !== 'Putter') { frame.shots.push({ seg: tk.seg, club: L.NAMED_CLUBS[t], quote: q(i), at: i }); continue; }
      if (t === 'a couple of' || t === 'a couple' || t === 'couple of' || t === 'couple') {
        let j = i + 1; while (j < i + 6 && W(j) && !W(j).p && L.NAMED_CLUBS[W(j).t] !== 'Putter' && W(j).num == null && !L.SOFT_BREAK.has(W(j).t)) j++;
        if (W(j) && L.NAMED_CLUBS[W(j).t] === 'Putter' && ['with', 'on'].includes((W(j - 2) || {}).t)) { frame.putts.push({ seg: tk.seg, value: 2, quote: q(i, j), at: i }); for (let z = i + 1; z <= j; z++) T[z].used = true; continue; }
        if (next && L.PUTT_WORDS.has(next.t)) { frame.putts.push({ seg: tk.seg, value: 2, quote: q(i, i + 1), at: i }); next.used = true; continue; }
        if (next && (next.t === 'chips' || next.t === 'chip')) { frame.chips.push({ seg: tk.seg, value: 2, quote: q(i, i + 1), at: i }); next.used = true; continue; }
      }
      if (L.CHIP_WORDS.has(t)) { frame.chipMentions.push({ seg: tk.seg, quote: q(i), at: i }); continue; }
      if (L.PENALTY_WORDS.has(t)) { // "a penalty", "took another penalty", "plus penalty": one more event
        if (!prev || prev.p || prev.t === 'my' && isWord(W(i - 2), 'took', 'take', 'taking', 'with') || !['no', 'the', 'without', 'any', 'zero', 'that', 'my', 'his', 'her', 'their', 'avoid', 'avoided'].includes(prev.t) && !frame.negations?.length) frame.penalties.push({ seg: tk.seg, value: 1, event: true, quote: prev && !prev.p ? q(i - 1, i) : q(i), at: i });
        continue;
      }
      // "Took a drop": a penalty only if the score says so (decide.js); a free drop costs nothing.
      if ((t === 'drop' && prev && ['a', 'my', 'the'].includes(prev.t) && isWord(W(i - 2), 'took', 'taking', 'take', 'had', 'with')) || t === 'dropped' && !isWord(next, 'it', 'in', 'the', 'my', 'that', 'a') ) frame.drops = [...(frame.drops || []), i];
      if (t === 'hole' && prev && prev.t === 'the' && !isWord(W(i - 2), 'from', 'to', 'of', 'past', 'behind', 'toward', 'towards', 'in', 'at') && next && !next.p && ['we', 'i', 'that', 'where', 'you', 'they', 'he', 'she', 'which', 'when'].includes(next.t)) { frame.locations.push({ seg: tk.seg, quote: q(i - 1, i + 1) }); continue; }
      if (t === 'this hole' || t === 'current hole' || t === 'this one' || t === 'here') { frame.deictic = frame.deictic === 'ambiguous' ? 'ambiguous' : 'current'; continue; }
      if (t === 'that hole' || t === 'that one') { frame.deictic = 'ambiguous'; frame.deicticQuote = q(i); continue; }
      if (L.HISTORY.has(t)) {
        if (L.COMPARE.has((prev || {}).t)) continue; // "unlike yesterday", "better than last time": about today
        if (t === 'forgot to' && isWord(next, 'tell', 'say', 'mention', 'log', 'add')) continue;
        // "holed the last one", "my last putt" describe this hole, not an earlier one.
        if (t === 'last' && next && (next.pronoun || L.PUTT_WORDS.has(next.t) || next.t === 'shot' || next.t === 'chip') && (OBJECT_VERBS.has(prev && prev.t) || OBJECT_VERBS.has(W(i - 2) && W(i - 2).t) || (prev && prev.t === 'my'))) continue;
        // "Bogey there", "hit driver there": the hole being talked about. Which one that is, the card decides.
        if (t === 'there') { if (!frame.deictic && !(prev && ['is', 'was', 'are', 'were', 'out', 'in', 'up', 'from', 'of', 'get', 'over', 'back'].includes(prev.t))) frame.deictic = 'there'; continue; }
        if (t === 'again' && prev && !prev.p && (L.CHIP_WORDS.has(prev.t) || strokeSaid(i) || L.PUTT_WORDS.has(prev.t) || L.RESULT_NOUNS[prev.t] != null || L.RESULT_VERBS[prev.t] != null || prev.role === 'strokes')) continue; // "par again" is a new par
        // "I just finished with a bogey" reports this hole; "the hole I just finished" points back.
        if (['just finished', 'just played', 'just completed'].includes(t)) {
          let modifiesNoun = false;
          for (let k = i - 1; k >= 0 && k >= i - 4; k--) {
            const w = T[k];
            if (w.p) break;
            if (['hole', 'one', 'green', 'dogleg', 'par'].includes(w.t) || w.role === 'par') { modifiesNoun = true; break; }
            if (!['i', 'we', 'you', 'that', 'which', 'just'].includes(w.t)) break;
          }
          if (!modifiesNoun) continue;
        }
        if (t === 'before' && next && L.CHIP_WORDS.has(next.t)) continue;
        frame.history.push({ seg: tk.seg, quote: q(i) }); continue;
      }
      if (tk.pronoun && prev && prev.t === 'the') {
        const nx = next && !next.p ? next.t : '';
        if (nx && (L.PLACE_PREPS.has(nx) || ['from', 'we', 'i', 'that', 'where', 'on', 'before', 'after'].includes(nx))) frame.locations.push({ seg: tk.seg, quote: q(i - 1, i + 1) });
        continue;
      }
      if (L.PLACE_PREPS.has(t) || ((t === 'on' || t === 'at' || t === 'in') && next && next.t === 'the')) {
        const det = next && (next.t === 'the' || next.t === 'that' || next.t === 'a') ? i + 1 : -1;
        const noun = det > 0 ? W(det + 1) : null;
        if (noun && !noun.p && noun.num == null && noun.ord == null && !noun.role && !noun.pronoun && !L.OBJECT_NOUNS.has(noun.t) && L.RESULT_NOUNS[noun.t] == null && !L.HISTORY.has(noun.t)
          && !Object.prototype.hasOwnProperty.call(L.NAMED_CLUBS, noun.t) && !L.DIRECTIONS.has(noun.t) && !['par', 'current hole', 'this hole', 'that hole', 'tee shot', 'cart path'].includes(noun.t) && !L.CLUB_KINDS.has(noun.t)) {
          frame.locations.push({ seg: tk.seg, quote: q(i, det + 1) });
        } else if (noun && t !== 'on' && t !== 'at' && t !== 'in' && (noun.t === 'water' || noun.t === 'trees' || noun.t === 'hole')) {
          // "the hole with the water": a qualified hole is a description, not a number.
          if (prev && prev.t === 'hole') frame.locations.push({ seg: tk.seg, quote: q(i - 1, det + 1) });
        }
        continue;
      }
      if (t === 'believe' && (T.slice(Math.max(0, i - 3), i).some(x => ['can', "can't", 'cannot', "couldn't", "don't", 'not'].includes(x.t)))) continue; // "can't believe it"
      if (L.HEDGE.has(t)) { frame.hedges.push({ seg: tk.seg, quote: q(i), at: i }); continue; }
      if (L.NOT_DONE.has(t)) { frame.futures.push({ seg: tk.seg, quote: q(i), at: i, notDone: true }); continue; }
      if (L.FUTURE.has(t)) {
        if (t === 'needed' && next && (next.role === 'putts' || next.role === 'chips')) continue; // "needed three putts": they were taken
        if (t === 'will' && isWord(next, 'be') && isWord(prev, 'that', 'it')) continue; // "that'll be a bogey" announces the score
        if (t === 'try' && prev && (prev.ord != null || prev.t === 'first')) continue;
        // "I'll take the bogey" accepts a result; "I want to change it to a 6" is a command.
        if (["i'll", 'ill', 'will'].includes(t) && next && ['take', 'record', 'log', 'write'].includes(next.t)) continue;
        if (['want', 'need', 'wanted', 'needed', 'would', "i'd", 'like'].includes(t) && next && next.t === 'to' && W(i + 2) && (REPLACE_IMPERATIVE.has(W(i + 2).t) || ['record', 'log', 'write', 'add', 'save', 'enter'].includes(W(i + 2).t))) continue;
        if ((t === 'need' || t === 'needed' || t === 'want' || t === 'wanted') && !frame.results.length && false) continue;
        frame.futures.push({ seg: tk.seg, quote: q(i), at: i }); continue;
      }
      if (L.NEGATION.has(t) && !(t === 'no' && (i === first || T.slice(0, i).every(x => x.p || L.CORRECTION.has(x.t) || L.INTERJECTIONS.has(x.t) || x.t === 'wait')))) { frame.negations = frame.negations || []; frame.negations.push({ seg: tk.seg, quote: q(i), at: i }); continue; }
      if ((t === 'wait' || t === 'sorry') && prev && !prev.p && !L.INTERJECTIONS.has(prev.t)) continue; // "after a long wait"
      if (t.startsWith('my ') && isWord(next, 'was', 'is') && L.CORRECTION.has(t)) continue; // "my mistake was the chip"
      if (L.CORRECTION.has(t)) { frame.correction.push({ seg: tk.seg, quote: q(i), at: i }); continue; }
      if (REPLACE_VERBS.has(t) && next && (next.t === 'hole' || next.t === 'the' || next.t === 'number')) {
        // "make the third a bogey", "change hole 3 to par"
        const after = next.t === 'the' ? W(i + 2) : next.t === 'hole' ? W(i + 2) : W(i + 2);
        if (after && after.role === 'hole') { frame.replaceTarget = true; frame.correction.push({ seg: tk.seg, quote: q(i), at: i }); }
        continue;
      }
    }
    if (hasReplaceVerb && frame.holes.length) frame.replaceTarget = true;
    if (frame.leadingDeny) frame.correction.push({ seg: T[first].seg, quote: frame.leadingDeny.quote, at: first, leading: true });

    frame.shots.sort((a, b) => a.at - b.at);
    frame.results.sort((a, b) => a.at - b.at);
    // Retractions: a segment that starts with "no", "I mean"... cancels the shots of the segment before it.
    const segsWithContent = new Map();
    for (const s of frame.shots) segsWithContent.set(s.seg, true);
    for (let i = 0; i < T.length; i++) {
      const tk = T[i];
      if (tk.p || !RETRACT.has(tk.t) || i === first) continue;
      const startsSeg = !W(i - 1) || W(i - 1).seg !== tk.seg;
      if (!startsSeg) continue;
      // Find the previous segment that had a shot, and a later shot in this or the next segment.
      const prevShot = [...frame.shots].reverse().find(s => s.at < i);
      const nextShot = frame.shots.find(s => s.at > i);
      if (prevShot && nextShot && nextShot.seg - prevShot.seg <= 3) { prevShot.retracted = true; frame.retractedSegs.push(prevShot.seg); }
      else if (prevShot && !nextShot) { /* "driver, no" with nothing after: leave it for a question */ frame.correction.push({ seg: tk.seg, quote: q(i), at: i }); }
    }

    // Distances attach to the nearest preceding unretracted club in the same segment.
    for (const d of frame.distances) {
      if (frame.shots.some(s => s.total === d.value && s.quote.s <= d.quote.s && d.quote.e <= s.quote.e)) continue;
      const club = [...frame.shots].reverse().find(s => s.at < (d.at ?? Infinity) && s.seg === d.seg && s.total == null);
      if (club) { club.total = d.value; club.unit = d.unit; club.quote = { s: club.quote.s, e: d.quote.e, text: text.slice(club.quote.s, d.quote.e) }; d.attached = true; }
    }

    // "not the 7 iron": that club was not the one.
    for (const s of frame.shots) { let j = s.at - 1; while (W(j) && !T[j].p && ['the', 'a', 'my'].includes(T[j].t)) j--; if (isWord(W(j), 'not')) { s.notThis = true; frame.deniedClub = s.club; } }
    // Statements: who and when, for every fact (statements.js).
    const stated = ST.cut(T, (w) => KNOWN.has(w));
    frame.subjects = stated.subjects; frame.othersNamed = stated.othersNamed;
    frame.moods = stated.moods.map(m => ({ ...m, quote: q(m.at) }));
    // A wish or plan that opens the talk covers everything that hangs off it, up to a new "I hit" or a stop.
    const wish = frame.futures.find(x => !x.notDone && WISH.has(T[x.at].t));
    if (wish && !T.slice(0, wish.at).some(x => x.role === 'club' || L.NAMED_CLUBS[x.t] != null || x.role === 'putts' || L.RESULT_NOUNS[x.t] != null)) {
      let e = wish.at + 1;
      for (; e < T.length; e++) {
        const x = T[e], before = W(e - 1), v = W(e + 1); if (x.p) { if (HARD.has(x.t)) break; continue; }
        if (x.t === 'but' || x.t === 'instead') break;
        if (e > wish.at + 2 && L.SELF.has(x.t) && x.t.startsWith('i') && v && (SH.SWING.has(v.t) || PAST_VERB.has(v.t) || ['ended', 'just', 'then'].includes(v.t)) && !(before && ['if', 'when', 'that'].includes(before.t))) break;
        if (e > wish.at + 2 && SH.SWING.has(x.t) && before && !before.p && !L.SOFT_BREAK.has(before.t) && !L.SELF.has(before.t) && !['to', 'you', 'could', 'can', 'just', 'would'].includes(before.t) && !L.FUTURE.has(before.t)) break;
      }
      frame.wish = { from: wish.at, to: e };
    }
    // The stroke grammar: cuts the words into strokes (start, club, distance, end) and rewrites the shot facts.
    SH.apply(frame, T);

    // Results negated by "not", "didn't", "almost"... in the same segment, before them.
    const neg = frame.negations || [];
    for (const r of frame.results) {
      if (neg.some(n => n.seg === r.seg && n.at < r.at)) r.negated = true;
      if (frame.futures.some(f => f.notDone && f.seg === r.seg && f.at < r.at && r.at - f.at <= 5)) r.negated = true;
    }

    // "bogey, not par": a negated alternative next to a stated result is a correction.
    if (frame.results.some(r => r.negated) && frame.results.some(r => !r.negated)) frame.correction.push({ seg: frame.results.find(r => r.negated).seg, quote: frame.results.find(r => r.negated).quote, at: frame.results.find(r => r.negated).at });

    // Segments and sentences that carry a fact or a hole reference.
    const factSegs = new Set(), factClauses = new Set();
    for (const f of [...frame.results, ...frame.putts, ...frame.chips, ...frame.penalties, ...frame.shots, ...frame.chipMentions, ...frame.holes]) {
      factSegs.add(f.seg);
      const tok = T.find(t => t.seg === f.seg); if (tok) factClauses.add(tok.clause);
    }
    frame.commentary = [];
    // A correction word in a later remark with no fact ("I made a bogey. Should be fun") is not a correction.
    const firstFactClause = factClauses.size ? Math.min(...factClauses) : Infinity;
    frame.correction = frame.correction.filter(c => { const tok = T.find(t => t.seg === c.seg); const cl = tok ? tok.clause : -1; return factClauses.has(cl) || cl < firstFactClause || c.leading; });

    // Structural remark rule (QA-005 recheck). Words spoken after the first
    // fact can retract, qualify, reassign or reword it ("take one back",
    // "for Sarah", "just kidding"). A list of harmless topics cannot tell those
    // apart from small talk, because harmless words combine into revisions.
    // So, with no word list for commentary:
    //  - a later segment with no fact is a remark, unless it is only "and"/"then";
    //  - a later segment whose only facts are details (putts, chips, penalties,
    //    clubs, distances) must be pure detail grammar, so "take one back with
    //    2 putts" cannot slip a revision in beside a detail.
    // A remark earns one spoken read-back, confirmed only by an explicit yes.
    if (factSegs.size) {
      const firstFactSeg = Math.min(...factSegs);
      // A segment whose only fact is a negated result ("never got one") states nothing to save.
      const resultSegs = new Set(frame.results.filter(r => !r.negated).map(r => r.seg));
      const statedSegs = new Set([...resultSegs, ...[...frame.putts, ...frame.chips, ...frame.penalties, ...frame.shots, ...frame.chipMentions, ...frame.holes].map(f => f.seg)]);
      for (const t of T) {
        if (t.seg <= firstFactSeg || t.p) continue;
        if (t.shot) continue; // part of a stroke, not a remark
        const remark = !statedSegs.has(t.seg) ? !L.SOFT_BREAK.has(t.t)
          : !resultSegs.has(t.seg) && !t.role && !t.used && t.num == null && !isDetailWord(t.t);
        if (remark) { frame.ambiguousRemark = true; break; }
      }
    }

    // Period totals are summaries, never individual hole results.
    if (frame.results.some(r => r.via === 'over-under') && T.some(t => L.PERIODS.has(t.t))) frame.readCommand = true;
    for (let i=0; i<T.length; i++) {
      const tk=T[i];
      if (tk.num != null && !Number.isInteger(tk.num) && tk.role !== 'distance') frame.invalidNumber=true;
      // An unfamiliar word next to a fact may change its meaning, so it earns a read-back. The same word in
      // a separate neutral remark ("I made a bogey. Windy out here") is commentary.

      if (!tk.p && !tk.used && !tk.role && !tk.shot && tk.num==null && tk.ord==null && !KNOWN.has(tk.t)) {
        if (factSegs.has(tk.seg)) frame.hedges.push({seg:tk.seg,quote:q(i),at:i,unfamiliar:true});
        else frame.commentary.push({seg:tk.seg,quote:q(i)});
      }
    }

    frame.requiresTarget = !!(frame.history.length || frame.locations.length || frame.times.length ||
      frame.deictic === 'ambiguous' || frame.correction.length || frame.unexplained.length);
    frame.holes = frame.holes.filter(h => frame.subjects[T[h.at].stmt] !== 'other');
    frame.offRound = T.filter(t => !t.p && L.OFF_ROUND.has(t.t)).map(t => t.t);
    // Verb evidence for each club: the nearest verb before it in its clause. A swing verb is an action;
    // owning, buying or losing it is possession ("I bought a new driver").
    for (const sh of frame.shots) {
      sh.verb = null;
      // "Lost my 7 iron right", "left my wedge short": a club with a miss was swung.
      if (sh.proven || (sh.detail && (sh.detail.miss || sh.detail.missed))) { sh.verb = 'action'; continue; }
      for (let j = sh.at - 1; j >= 0 && T[j].clause === T[sh.at].clause; j--) {
        const w = T[j]; if (w.p) continue;
        if (L.SHOT_VERBS.has(w.t) || ['took', 'grabbed', 'pulled', 'tried', 'with'].includes(w.t)) { sh.verb = 'action'; break; }
        if (L.POSSESSION.has(w.t)) { sh.verb = sh.total != null || Object.keys(sh.detail || {}).length ? 'action' : 'possession'; break; } // a club with its own distance or ending was hit
        if (w.role === 'club' || L.SOFT_BREAK.has(w.t)) break;
      }
    }
    // Putter swings ("hit my putter", "putter again") are putts: one stroke each.
    frame.putterSwings = [...frame.puttEvents];
    for (let i = 0; i < T.length; i++) if (!T[i].p && !T[i].used && L.NAMED_CLUBS[T[i].t] === 'Putter' && !frame.puttEvents.some(e => T[e.at].stmt === T[i].stmt)) {
      const before = T.slice(0, i).filter(t => !t.p && t.stmt === T[i].stmt);
      if (before.some(t => L.POSSESSION.has(t.t))) continue;
      if (before.some(t => L.SHOT_VERBS.has(t.t) || ['took', 'used', 'grabbed'].includes(t.t)) || before.every(t => L.INTERJECTIONS.has(t.t) || L.AFFIRM.has(t.t) || L.DENY.has(t.t) || ['my', 'the'].includes(t.t)))
      {
        // "hit my putter twice", "putter three times"
        const x = T[i + 1], y = T[i + 2], n = !x ? 1 : x.t === 'twice' ? 2 : x.num != null && y && y.t === 'times' ? x.num : 1;
        for (let k = 0; k < Math.min(n, 9); k++) frame.putterSwings.push({ seg: T[i].seg, quote: q(i), at: i });
      }
    }
    // Mulligan words, with their polarity, each bound to one shot: the first club after it in its segment run
    // ("took a mulligan with driver"), else the last club before it in its clause ("driver, that was a mulligan").
    frame.mulligans = [];
    for (let i = 0; i < T.length; i++) {
      const tk = T[i]; if (tk.p || !L.MULLIGAN_WORDS.has(tk.t)) continue;
      const lead = T.slice(Math.max(0, i - 3), i).filter(t => !t.p);
      const negated = lead.some(t => ['not', 'no', 'never', "wasn't", "isn't", "didn't", 'wasnt', 'isnt', 'didnt', 'without'].includes(t.t) || /n't$/.test(t.t));
      const after = frame.shots.find(sh => sh.at > i && T[sh.at].clause === tk.clause && sh.seg - tk.seg <= 1);
      const beforeShot = [...frame.shots].reverse().find(sh => sh.at < i && T[sh.at].clause === tk.clause);
      const shot = after || beforeShot || null;
      // "That was a mulligan", with no shot in the same words, is about the last shot on the card.
      const said = !shot && !negated && T.every(t => t.p || L.MULLIGAN_WORDS.has(t.t) || L.INTERJECTIONS.has(t.t) || MULLIGAN_TALK.has(t.t));
      if (!shot && !negated && T.every(t => t.p || L.MULLIGAN_WORDS.has(t.t) || L.INTERJECTIONS.has(t.t) || MULLIGAN_TALK.has(t.t) || MULLIGAN_NEXT.has(t.t))) frame.announces = T.some(t => MULLIGAN_NEXT.has(t.t)) ? 'next' : T.some(t => t.t === 'took' || t.t === 'take') ? 'maybe' : null;
      frame.mulligans.push({ negated, said, quote: q(i), at: i, shot: shot ? frame.shots.indexOf(shot) : null });
      if (shot && !negated) shot.mulligan = true;
    }
    // Golf words that make a remark worth a note on the open hole (lexicon REMARK_WORDS).
    const PLACE_LEAD = new Set(['the', 'in', 'into', 'on', 'onto', 'over', 'past', 'off', 'from', 'of', 'near', 'by', 'behind', 'through', 'under', 'my', 'that', 'this', 'good', 'bad', 'nice', 'great', 'tough', 'ugly', 'perfect']);
    frame.remarkWords = T.filter((t, i) => !t.p && L.REMARK_WORDS.has(t.t) &&
      (!L.REMARK_PLACES.has(t.t) || (i > 0 && !T[i - 1].p && PLACE_LEAD.has(T[i - 1].t)))).map(t => t.t);
    if (frame.mulligans.some(m => m.said)) frame.readCommand = false; // "give me a mulligan on that one"
    frame.undo = wholeUndo(T);
    frame.moves = movesIn(frame, T);
    // "Next hole, driver 240": the strokes that follow are on the next one.
    const w0 = T.filter(t => !t.p && !L.INTERJECTIONS.has(t.t) && !['on', 'to', 'the', 'onto', 'then', 'now', 'moving', 'at'].includes(t.t));
    frame.nextHole = !frame.question && (w0[0] || {}).t === 'next' && ['hole', 'one', 'tee'].includes((w0[1] || {}).t) || (w0[0] || {}).t === 'next hole';
    const only = (ws) => T.every(t => t.p || ws.has(t.t) || L.INTERJECTIONS.has(t.t));
    frame.pointer = only(THIS_ONE) && T.some(t => ['this', 'this one', 'this hole', 'here', 'current hole', 'current'].includes(t.t)) ? 'this'
      : only(LAST_ONE) && T.some(t => ['last', 'previous', 'before', 'one before', 'just finished', 'just played'].includes(t.t)) ? 'last' : null;
    frame.aboutRound = T.some(t => ROUND_WORDS.has(t.t));
    return frame;
  }

  const words = (s) => new Set(s.split(',').map(x => x.trim()));
  const SMALL = words("the, a, an, on, in, at, to, of, off, for, from, with, by, and, then, my, me, i, it, that, this, there, was, is, were, are, or, more, back, left, right, short, long, over, under, up, down, out, no, not, so, hole, holes, feet, foot, yards, yard, went, made, got, had, as, when, we, you, he, she, they");
  const WISH = words("if, let's, lets, let us, could, would, should, want, need, wish, hoping, hope, going to, gonna, gotta, i'll, will, planning, unless"), PAST_VERB = words("made, had, got, took, went, two, three, one, chipped, putted, ended, finished, missed, pitched, parred, bogeyed, birdied");
  const MULLIGAN_TALK = words("mark, put, give, give me, there, add, log, record, write, score, chalk, down, down for, me, on, up, of, to, had, that, that's, thats, was, it, is, a, my, call, count, the, last, one, shot, took, i, as, hit, for, just, please, that one, this one, this, swing, drive");
  const MULLIGAN_NEXT = words("taking, i'll, i'm, going to, gonna, let me, let's, need, having, using, gotta, will, another");
  const ROUND_WORDS = words('score, scores, total, card, scorecard, par, hole, holes, doing, standing, strokes, putts, over, under, shoot, shooting, record, recorded, saved, make, made, get, got, do, did, round, front, back, nine');
  const THIS_ONE = words('this, this one, this hole, here, current hole, current, the, one, hole, on, it, was, that, for, i, mean, meant, i mean'), LAST_ONE = words("last, previous, before, one before, just finished, just played, the, one, hole, on, it, was, that, for, i, mean, meant, i mean, that's, we, prior");
  // Undo is a verb of taking back plus something already said, and nothing else in the sentence.
  const TAKE_BACK = words('undo, clear, scratch, delete, erase, remove, cancel, strike'), TAKE = words('take, took, get, rid, drop'), AWAY = words('back, off, away, out, rid');
  const TAKEN = words("that, it, this, the, my, last, one, thing, shot, swing, stroke, putt, chip, club, entry, score, hole, please, just, can, could, you, of, those, previous, penalty, wrong, for, me");
  function wholeUndo(T) {
    const w = T.filter(t => !t.p).flatMap(t => t.t.split(' ')), body = w.filter((x, i) => !(i === 0 && ['no', 'nope', 'oops', 'sorry', 'wait'].includes(x)) && !L.INTERJECTIONS.has(x));
    if (!body.length || body.length > 9) return false;
    const plain = body.some(x => TAKE_BACK.has(x)), pair = body.some(x => TAKE.has(x)) && body.some(x => AWAY.has(x));
    return (plain || pair) && body.every(x => TAKE_BACK.has(x) || TAKEN.has(x) || (pair && (TAKE.has(x) || AWAY.has(x)))) && (body.length > 1 || body[0] === 'undo');
  }
  const START = words("start, starting, started, begin, beginning, began, teeing"), RESUME = words('play, playing, resume, continue, continuing, pick'), SKIP = words('skip, skipping, skipped'), NOW_ON = words("now, moved, moving, moved on, heading, headed, playing, i'm, we're, im, onto, already");
  const GO = words('go, going, head, heading, headed, jump, jumping, move, moving, moved, went, straight, over');
  /** Where play is, said out loud: "starting on hole five", "we're on hole four now", "skipping two". */
  function movesIn(frame, T) {
    const unplayed = (frame.negations || []).some(n => T.slice(n.at + 1, n.at + 3).some(t => ['play', 'playing', 'played', 'do'].includes(t.t)));
    if (frame.question || frame.moods.length || frame.negations?.length && !unplayed) return [];
    const has = (stmt, ws) => T.some(t => !t.p && t.stmt === stmt && ws.has(t.t)), out = [];
    // "Skip this one", "skip it and go to hole three".
    const at = T.findIndex(t => !t.p && SKIP.has(t.t)), object = at < 0 ? [] : T.slice(at + 1, at + 2).map(t => t.t);
    const thisOne = object.some(t => ['this', 'it', 'this one', 'this hole', 'that one', 'current hole'].includes(t));
    const to = frame.holes.find(h => T.slice(Math.max(0, h.at - 4), h.at).some(t => ['to', 'onto', 'over to', 'on'].includes(t.t)) && T.slice(Math.max(0, h.at - 7), h.at).some(t => GO.has(t.t)));
    if (thisOne || to && at >= 0) return [...(thisOne ? [{ kind: 'skip', hole: null, quote: quoteOf(frame.text, T[at], T[Math.min(at + 1, T.length - 1)]) }] : []), ...(to ? [{ kind: 'start', hole: to.hole, quote: to.quote }] : [])];
    if (to && !frame.results.length) return [{ kind: 'start', hole: to.hole, quote: to.quote }];
    const refs = [...frame.holes, ...frame.unexplained.filter(u => u.value >= 1 && u.value <= 36).map(u => ({ hole: u.value, at: T.findIndex(t => t.s === u.quote.s), quote: { ...u.quote, text: String(u.value) }, bare: true }))];
    for (const h of refs) {
      if (h.bare && T[h.at].ord != null && refs.some(x => x !== h && !x.bare)) continue; // "on number four first"
      const s = T[h.at].stmt, prev = T.slice(Math.max(0, h.at - 3), h.at);
      if (unplayed && !h.bare) out.push({ kind: 'skip', hole: h.hole, quote: h.quote });
      else if (has(s, SKIP) && (!h.bare || prev.some(t => SKIP.has(t.t)))) out.push({ kind: 'skip', hole: h.hole, quote: h.quote });
      else if (has(s, START) && (!h.bare || prev.some(t => ['on', 'at', 'from', 'with'].includes(t.t)))) out.push({ kind: 'start', hole: h.hole, quote: h.quote });
      // "Play from hole two", "I am on hole two".
      else if (!h.bare && prev.some(t => t.t === 'from') && has(s, RESUME)) out.push({ kind: 'start', hole: h.hole, quote: h.quote });
      else if (!h.bare && T.slice(Math.max(0, h.at - 4), h.at).some((t, k, l) => ['i', 'we'].includes(t.t) && l[k + 1] && ['am', 'are'].includes(l[k + 1].t)) && !frame.history.length) out.push({ kind: 'at', hole: h.hole, quote: h.quote });
      else if (!h.bare && has(s, NOW_ON) && !frame.history.length) out.push({ kind: 'at', hole: h.hole, quote: h.quote });
    }
    return out.length === 1 ? out : [];
  }

  // Check the role in the original transcript, not a fragment stripped
  // of its surrounding units. A quoted club or putt cannot support a total.
  function supportsValue(text, span, field, value) {
    const frame = analyze(text);
    const inside = q => q.s >= span.s && q.e <= span.e;
    if (field !== 'strokes') return frame[field].some(f => f.value === value && inside(f.quote));
    const numbers = frame.tokens.filter(t => t.num != null && inside(t));
    if (!numbers.length) return value === 1 && frame.ace.some(f => inside(f.quote));
    return numbers.length === 1 && numbers[0].num === value && numbers[0].role === 'strokes';
  }

  function atClauseStart(T, i) {
    for (let k = i - 1; k >= 0; k--) {
      const tk = T[k];
      if (tk.p) return true;
      if (L.INTERJECTIONS.has(tk.t) || L.CORRECTION.has(tk.t) || L.AFFIRM.has(tk.t) || L.DENY.has(tk.t) || tk.t === 'hole') continue;
      return false;
    }
    return true;
  }

  /** Find where a verbatim quote occurs in the transcript (case and spacing tolerant). Returns null if absent or ambiguous. */
  function locateQuote(text, quote) {
    if (typeof quote !== 'string' || !quote.trim() || quote.length > 300) return null;
    // Normalise with an index map so the match maps back to exact transcript offsets.
    const fold = (s) => {
      const chars = [], map = [];
      let space = true;
      for (let i = 0; i < s.length; i++) {
        let c = s[i].toLowerCase();
        if (c === '\u2019' || c === '\u2018') c = "'";
        if (/[a-z0-9']/.test(c)) { chars.push(c); map.push(i); space = false; }
        else if (!space) { chars.push(' '); map.push(i); space = true; }
      }
      while (chars.length && chars[chars.length - 1] === ' ') { chars.pop(); map.pop(); }
      return { str: chars.join(''), map };
    };
    const hay = fold(text), needle = fold(quote).str;
    if (!needle) return null;
    const padded = ' ' + hay.str + ' ';
    const at = padded.indexOf(' ' + needle + ' ');
    if (at < 0) return null;
    if (padded.indexOf(' ' + needle + ' ', at + 1) >= 0) return { ambiguous: true };
    const s = hay.map[at], e = hay.map[at + needle.length - 1] + 1;
    return { s, e, text: text.slice(s, e) };
  }

  return Object.freeze({ analyze, tokenize, locateQuote, supportsValue });
});
