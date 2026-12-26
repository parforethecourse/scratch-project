/* Voice engine, layer 1b: the stroke grammar.
 *
 * One stroke = START (a completed swing: "I hit", "crushed", "fatted", "splashed out", "missed", or just a club)
 *            + optional club, distance and how it was struck
 *            + END (where it finished: a lie, a miss, a distance from the pin, or the hole).
 * read() walks the tokens once and cuts them into strokes. The same code reads one shot ("fatted my 7 iron, short of
 * the green") and a whole-hole recap, with or without punctuation, because phones rarely send any.
 *
 * To teach it a word, add the word to a class below. There are no sentence patterns here.
 * It reports what was said; it never picks a hole, adds a penalty or works out a score.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./lexicon.js') : root.ScratchVoice.lexicon, node ? require('./sequence.js') : root.ScratchVoice.sequence);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.shots = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, SEQ) {
  'use strict';
  const classes = (o) => { const m = new Map(); for (const [k, ws] of Object.entries(o)) for (const w of ws.split(',')) m.set(w.trim(), k); return m; };
  const set = (s) => new Set(s.split(',').map(x => x.trim()));

  // ---- START: verbs that report a completed swing. The class is how it was struck ('' = nothing said).
  const SWING = classes({
    '': 'hit, played, swung, teed off, tee off, used, took, grabbed, laid up, layed up, knocked, put, lost, sent, advanced, punched, stuck, stiffed, stuffed, drove, wedged, went with, hacked, chopped, gouged, slashed, muscled, teed up',
    pure: 'crushed, smoked, striped, flushed, pured, nuked, bombed, ripped, nutted, piped, launched, smashed, blasted, roasted, killed, laced, drilled, hammered, destroyed, murdered, cranked, unloaded, compressed, crunched, pummeled',
    fat: 'fatted, chunked, duffed, chunk, dug, laid the sod, chili dipped, dubbed, flubbed, hit behind',
    thin: 'thinned, bladed, bladded, skulled, sculled, skanked',
    topped: 'topped', whiffed: 'whiffed', shanked: 'shanked, hoseled, hosel rocketed', skied: 'skied, popped up, ballooned',
    sliced: 'sliced', hooked: 'hooked, snap hooked, duck hooked', pulled: 'pulled, yanked, tugged', pushed: 'pushed, blocked', faded: 'faded, cut', drew: 'drew, turned over'
  });
  // Picking a club, then hitting it, is one stroke ("took my driver and hit it 230").
  const SELECT = set('used, took, grabbed, pulled, went with');
  const PLACED = set('stuck, stiffed, stuffed, put, knocked');
  const CLUB_VERB = { drove: 'Driver', wedged: 'Wedge' };
  // Strike words that describe the current stroke and never start one ("hit it fat", "a little thin").
  const STRIKE_ADJ = classes({ fat: 'fat, heavy, chunky', thin: 'thin, bladey', topped: 'top', pure: 'pure, flush, solid', skied: 'high on the face', sliced: 'slice', hooked: 'hook', faded: 'fade', drew: 'draw', shanked: 'shank' });
  const SAND_OUT = set('splashed, splash, blasted, exploded, dug, got, scooped, popped, came, chopped, hacked');
  const SHOT_NOUN = set('drive, tee shot, approach, layup, second shot, third shot');
  const SELECTS_BEFORE_NOUN = set('my, the, good, great, nice, bad, a, decent, solid, big, long, and, then, perfect, best');

  // ---- END: where the ball finished.
  const LIE = classes({
    fairway: 'fairway, fairways, short grass, middle, center, centre',
    rough: 'rough, first cut, second cut, primary cut, cabbage, hay, fescue, weeds, tall grass, long grass, thick stuff, heather',
    bunker: 'bunker, bunkers, sand, trap, sand trap, beach, pot bunker',
    green: 'green, dance floor, putting surface, greens',
    fringe: 'fringe, apron, collar, frog hair',
    water: 'water, pond, lake, creek, drink, hazard, river, stream, penalty area',
    trees: 'trees, woods, tree, bushes, bush, forest, pines',
    'cart path': 'cart path, path',
    ob: 'ob, out of bounds'
  });
  const TARGET = set('green, pin, flag, stick, hole, cup, fairway, flagstick');
  const MISS = classes({ short: 'short', long: 'long, over, past, beyond, through, behind', left: 'left', right: 'right' });
  const FROM = set('from, out of, off, outta');
  const PLACE_DET = set('the, a, an, my, that, this, some, another, other, different, next, same, second, one, first, his');
  const INTO = set('in, into, on, onto, to, found, hit, reached, just off, and, inside, was, is, it, up, down');

  // ---- putts
  const HOLED = set('made, sank, sunk, drained, holed, canned, buried, poured, jarred, dropped, converted, rolled, tapped, brushed, cleaned, knocked, nailed, tap, putted, gimme');
  const NEEDS_IN = set('rolled, tapped, brushed, knocked, poured, dropped, tap, putted, cleaned');
  const MISSED = set('missed, lipped out, lipped, burned, horseshoed, lagged, lag, just missed, barely missed');

  // ---- what stops a swing from being a completed swing: a closed class of English modals and negations.
  const NOT_COMPLETED = set("will, i'll, ill, going to, gonna, would, i'd, could, should, shoulda, woulda, coulda, might, may, can, can't, cannot, couldn't, let, let's, lets, don't, dont, didn't, didnt, did not, never, not, wish, wished, if, about, plan, planning, want, wanted, need, needed, think, thinking, hope, hoping, supposed, used, imagine, unless, gotta, ought, almost, nearly, were, maybe, wanna, probably");
  const DID_ANYWAY = set('had, managed, able, tried, trying, decided, chose, got, forced');

  // Words that may stand around a stroke without changing it.
  const GLUE = set("a, an, the, my, it, that, this, was, were, i, i'm, i've, me, just, about, around, like, maybe, really, very, pretty, little, bit, kinda, way, so, and, then, but, with, of, to, in, on, at, for, from, off, up, out, down, again, another, next, first, second, third, fourth, last, one, tee, shot, ball, went, landed, ended, ended up, finished, finished up, rolled, came, carried, flew, kicked, bounced, leaked, trickled, ran, stopped, sitting, settled, got, had, left, leaving, right, short, long, side, edge, front, back, middle, center, pin, flag, stick, high, hole, cup, away, inside, within, past, over, through, into, onto, good, great, nice, bad, decent, solid, beautiful, perfect, straight, dead, all, there, found, drive, approach, greenside, there's, some, ok, okay, well, alright, all right, oh, man, um, uh, still, only, almost, barely, also, ago, after that, and then, near, by, behind, beside, next to, wedge, chip, club, big, deep, far, corner, face, lip, line, lie, cut, plugged, buried, wide, true, today, putt, putts, footer, cleared, reached, both, each, one's, that's, it's, thats, its, ball's, where, which, hit, hitting, now, finally, somehow, actually, face, distance, total, number, try, swing, attempt, teed off, off the tee, deck, turf, ground, them, those, mine, stroke, strokes");

  const ADVERB = set('just, really, then, also, actually, probably, finally, even, still, maybe, almost, nearly, a, my');
  /**
   * Is the verb at i a swing that happened? "gonna hit", "should have hit", "to hit", "didn't hit" are not.
   * Reads back to the start of the verb's own phrase. `modals` collects the words that ruled it out.
   */
  function completed(T, i, modals) {
    const no = (j) => { if (modals) modals.add(j); return false; };
    for (let j = i - 1, n = 0; j >= 0 && n < 5; j--) {
      const w = T[j];
      if (w.p || ['and', 'then', 'and then', 'but', 'so'].includes(w.t) || w.num != null || w.role === 'club' || LIE.has(w.t)) break;
      if (n > 0 && SWING.has(w.t) || L.NAMED_CLUBS[w.t]) break;
      if (w.t === 'to') { if (n > 0 && !ADVERB.has(T[j + 1].t)) break; return T[j - 1] && DID_ANYWAY.has(T[j - 1].t) ? true : no(j); }
      if (NOT_COMPLETED.has(w.t)) return no(j);
      n++;
    }
    return true;
  }

  /**
   * @param {any[]} T tokens (segmented, with number roles) @param {any} frame facts found so far
   * @returns {{strokes:any[], endOnly:any|null, rejected:Set<any>, ordinals:Set<number>, numbers:Set<number>, words:Set<number>, attempts:Set<number>, who:string[]}}
   */
  function read(T, frame) {
    const at = (i) => (i >= 0 && i < T.length && !T[i].p ? T[i] : null);
    const w = (i) => (at(i) ? T[i].t : '');
    const clubAt = new Map(frame.shots.map(s => [s.at, s]));
    const distAt = new Map(frame.distances.map(d => [d.at, d]));
    const countAt = new Map();
    for (const [k, list] of [['putt', frame.putts], ['chip', frame.chips]]) for (const f of list) countAt.set(T.findIndex(t => t.s === f.quote.s), { k, f });
    const resultAt = new Map(frame.results.map(r => [r.at, r]));
    const strokes = [], rejected = new Set(), ordinals = new Set(), numbers = new Set(), words = new Set(), attempts = new Set(), who = [], modals = new Set();
    const actor = (i) => ({ other: 'other', unknown: 'other' })[frame.subjects[T[i].stmt]] || 'self';
    let cur = null, endOnly = null, lead = null, from = null, hypo = false, person = 'self', aim = null, bareHoled = null, bareMade = true;

    const open = (i, kind, o = {}) => {
      if (cur && cur.kind === 'orphan') { if (!strokes.length) lead = endOnly; endOnly = null; }
      cur = { kind, at: i, last: i, who: person, club: null, ...(from && kind !== 'putt' ? { fromLie: from } : {}), ...o };
      from = null; strokes.push(cur); return cur;
    };
    // An ending with no start belongs to the shot already on the card ("it landed in the rough").
    const target = (i) => cur || (cur = endOnly = { kind: 'orphan', at: i, last: i, who: person });
    const mark = (a, b = a) => { for (let k = a; k <= b; k++) if (at(k)) words.add(k); if (cur) cur.last = Math.max(cur.last, b); };
    const ended = (s) => !!s && (s.lie != null || s.miss != null || s.pinFt != null || s.holed);
    const skip = (i, ws) => { while (at(i) && ws.has(w(i))) i++; return i; };
    const OBJ = set('a, an, the, my, it, that, one, with, another, this, just, off, little, same');
    const clubAhead = (i) => { const j = skip(i + 1, OBJ); return clubAt.has(j) ? j : -1; };
    const prevIs = (i, ws) => { let j = i - 1; while (at(j) && ['a', 'the', 'my', 'an'].includes(w(j))) j--; return ws.has(w(j)); };
    const onGreen = () => { const p = strokes[strokes.length - 1]; return !!p && (p.kind === 'putt' || p.lie === 'green' || p.lie === 'fringe' || p.pinFt != null); };
    const puttTalk = () => onGreen() || countAt.size > 0 && [...countAt.values()].some(c => c.k === 'putt');
    /** Anything of its own (club, distance, ending) before the next start or break? */
    const ownFacts = (i) => {
      for (let j = i + 1; j < T.length && !T[j].p; j++) {
        if (j > i + 1 && (['and', 'then', 'and then', 'but'].includes(w(j)) || SWING.has(w(j)))) return false;
        if (clubAt.has(j) || distAt.has(j) || LIE.has(w(j)) || MISS.has(w(j)) || T[j].num != null || resultAt.has(j)) return true;
      }
      return false;
    };

    for (let i = 0; i < T.length; i++) {
      const tk = T[i];
      if (tk.p) { if (!',:'.includes(tk.t)) hypo = false; who[i] = person; continue; }
      const t = tk.t, prev = w(i - 1), next = w(i + 1);
      if (cur && actor(i) !== cur.who && actor(i) !== person) { cur = null; hypo = false; } // someone else's turn: nothing carries over
      person = who[i] = actor(i);

      // ---- a club
      if (clubAt.has(i)) {
        const s = clubAt.get(i), isDrive = w(i + 2) === 'drive' && tk.num != null;
        const end = tk.num == null ? i : isDrive || next === 'degree' && w(i + 2) === 'wedge' ? i + 2 : i + 1;
        if (hypo) { rejected.add(s); hypo = false; i = Math.max(i, end); continue; }
        const withClub = prevIs(i, set('with, using'));
        // "My drive with the driver", "drove the green with my 3 wood": the club of the stroke being told, not another one.
        if (withClub && cur && cur.kind === 'full' && cur.club && (cur.club.quote == null || cur.club.club === s.club) && person === cur.who && !T.slice(cur.last + 1, i).some(x => x.p || L.SOFT_BREAK.has(x.t) || L.MULLIGAN_WORDS.has(x.t))) { cur.club = s; if (isDrive) { cur.total = s.total; cur.unit = s.unit; } mark(i, Math.max(i, end)); i = Math.max(i, end); continue; }
        const verbless = cur && ['full', 'sand', 'chip'].includes(cur.kind) && !cur.club && (withClub || (cur.holed && cur.last >= i - 3) || (!ended(cur) && cur.total == null && (cur.kind !== 'chip' || cur.last >= i - 1 || prev === 'my')));
        // "Split the fairway with driver": the ending came first.
        const early = withClub && cur && cur.kind === 'orphan' && !strokes.length ? detail(cur) : null;
        if (verbless) cur.club = s; else open(i, 'full', { club: s, ...(early ? { ...early, verb: 'hit' } : {}) });
        if (early) lead = null;
        if (isDrive) { cur.total = s.total; cur.unit = s.unit; }
        mark(i, Math.max(i, end)); i = Math.max(i, end); continue;
      }
      // ---- "two putts", "one chip": a stated count
      if (countAt.has(i)) {
        const { k, f } = countAt.get(i);
        if (person === 'other') { rejected.add(f); cur = { kind: 'puttCount', at: i, last: i + 1, who: 'other', club: null }; strokes.push(cur); i++; continue; }
        // "missed a 6 foot putt" is a distance, handled below; here a real count.
        cur = { kind: k === 'putt' ? 'puttCount' : 'chipCount', at: i, last: i + 1, who: person, count: f.value, fact: f, club: null };
        strokes.push(cur); mark(i, i + 1); i++; continue;
      }
      // ---- distances
      const d = distAt.get(i) || (tk.role === 'unexplained' && tk.num != null ? { value: tk.num, unit: null } : null) ||
        (resultAt.has(i) && resultAt.get(i).via === 'verb' && tk.num > 30 && cur ? { value: tk.num, unit: null, notResult: true } : null) ||
        ((t === 'foot') && ['a', 'one'].includes(prev) ? { value: 1, unit: 'ft', bare: true } : null);
      if (tk.role === 'unexplained' && prev === 'in' && (['on', 'up', 'there'].includes(w(i - 2)) || LIE.get(w(i - 2)) === 'green')) { numbers.add(i); mark(i); continue; } // "on in two"
      if (d) {
        const unitTok = d.unit && !d.bare && L.DISTANCE_UNITS[next] ? 1 : 0, after = i + unitTok + 1;
        // "A 15 foot putt", "15 foot for a putt", "15 feet for birdie": how long the putt was.
        const purpose = w(after) === 'for' && (w(skip(after + 1, set('a, my, the'))) === 'putt' || resultAt.has(skip(after + 1, set('a, my, the')))) && ([prev, w(i - 2)].some(x => ['have', 'had', 'got'].includes(x)) ? !(cur && ['putt', 'puttCount'].includes(cur.kind)) : (!cur || cur.kind === 'orphan') && ['left', 'about', 'around', 'a', 'from'].includes(prev));
        const footer = /^foot(er|ers)?$/.test(next) && (w(after) === 'putt' || next !== 'foot') || d.unit === 'ft' && purpose;
        const putting = cur && cur.kind === 'putt' || footer || (cur && cur.kind === 'puttCount');
        const feet = d.unit === 'ft' || (putting && !(d.unit === 'yd' && unitTok));
        const inches = d.unit === 'in' ? d.value / 12 : null;
        if (tk.role === 'unexplained' && putting && !['from', 'about', 'around', 'to', 'like'].includes(prev) && !footer) continue;
        if (tk.role === 'unexplained' && !(cur && (putting || (d.value > 30 && d.value < 450)))) { continue; }
        // "Driver to 25": two twenty five, or 25 from the pin? Nobody can tell from the words, so it is not kept (decide.js says so).
        if (cur && cur.kind === 'full' && cur.club && cur.last === i - 2 && prev === 'to' && d.value < 100 && !feet && (d.unit !== 'in') && !MISS.has(w(after)) && !['away', 'from', 'out', 'of'].includes(w(after)) && (!unitTok || SEQ.carry(cur.club.club) >= 180)) { cur.unclear = true; numbers.add(i); mark(i - 1, after - 1); i = after - 1; continue; }
        if (d.unit == null || tk.role === 'unexplained') numbers.add(i);
        if (d.notResult) numbers.add(i);
        const v = inches != null ? Math.round(inches * 10) / 10 : d.value;
        const rel = MISS.get(w(after)), toward = w(after) === 'away' || (w(after) === 'from' && TARGET.has(w(skip(after + 1, set('the'))))) || (rel != null && TARGET.has(w(skip(after + 1, set('of, the')))));
        if (footer && !(cur && cur.kind === 'putt' && cur.fromFt == null && !cur.closed)) open(i, 'putt');
        const c = target(i);
        if (c.kind === 'putt' || c.kind === 'puttCount') {
          if (feet || inches != null) {
            if (c.fromFt == null && !(prev === 'to') && !(rel && c.made != null && c.fromSaid)) { c.fromFt = v; c.fromSaid = true; }
            else { c.leaveFt = v; if (c.made == null) c.made = false; }
          }
        } else if (feet || inches != null) { if (c.pinFt == null) c.pinFt = v; }
        else if (FROM.has(prev) || (['about', 'around'].includes(prev) && FROM.has(w(i - 2))) || w(after) === 'out' && !['of', 'to', 'into', 'onto', 'on'].includes(w(after + 1))) c.fromYd = v;
        else if (w(after) === 'left' && (c.total != null || c.kind === 'orphan' && d.value > 30 || ['had', 'have', 'got', 'leaving', 'about', 'only'].includes(prev))) { c.pinYd = v; mark(after); numbers.add(i); i = after; continue; } // "had 140 left"
        else if (rel && toward && !['away', 'from'].includes(w(after)) && c.total == null && !(prev === 'about' ? [w(i - 2)] : [prev]).some(x => ['finished', 'ended', 'ended up', 'landed', 'came'].includes(x))) {
          // "75 yards short of the green": how far it went, or how far it was from the green? Compare with the club.
          const usual = c.club ? SEQ.carry(c.club.club) : null, part = usual ? v / usual : null;
          if (part != null && part >= 0.5 || part == null && v >= 100) { c.total = v; c.unit = d.unit === 'm' ? 'm' : 'yd'; } else if (part != null && part < 0.35) c.pinYd = v; else c.aboutYd = v;
        }
        else if (prev === 'to' && ['out', 'up', 'all the way', 'way'].includes(w(i - 2)) && c.club && c.total == null && !toward && v >= 100) { c.total = v; c.unit = d.unit === 'm' ? 'm' : 'yd'; } // "ran out to 253"
        else if (toward || ['left', 'leaving', 'to'].includes(prev) && !(prev === 'left' && c.miss === 'left' && c.total == null)) c.pinYd = v;
        else if (c.total == null) { c.total = v; c.unit = d.unit === 'm' ? 'm' : 'yd'; }
        mark(i, after - 1); if (footer && w(after) === 'putt') mark(after); i = after - 1 + (footer && w(after) === 'putt' ? 1 : 0); continue;
      }
      // ---- a score word: "missed a 6 footer for par" is what the putt was for, not the score
      if (resultAt.has(i)) {
        const look = cur && cur.kind !== 'putt' && prev === 'for' && cur.pinFt != null && cur.last >= i - 2; // "wedge to 6 feet for birdie"
        const missedIt = MISSED.has(prev) || ['the', 'a', 'my', 'for'].includes(prev) && MISSED.has(w(i - 2)); // "just missed birdie"
        if (look || missedIt) attempts.add(i);
        if (cur && cur.kind === 'putt' && ['for', 'my', 'the', 'to save'].includes(prev) && !cur.made) { attempts.add(i); aim = cur; cur.aimed = true; cur.aims = [...(cur.aims || []), i]; }
        words.add(i); continue;
      }
      // ---- ordinals in putt talk: "missed the first", "made the second from 3 feet"
      if (tk.ord != null) {
        const opener = (!at(i - 1) || ['and', 'then', 'and then', 'but', 'so'].includes(prev)) && ['putt', 'one'].includes(next); // "second one from 2 feet"
        // "Third one dropped", "second putt missed too": a putt with its outcome.
        const fate = ['went', 'fell', 'dropped', 'rolled'].includes(w(i + 2)) && (w(i + 2) === 'dropped' && w(i + 3) !== 'in' || w(i + 3) === 'in') && !['the', 'a', 'my'].includes(w(i + 4)) ? true : MISSED.has(w(i + 2)) || ['slid', 'burned', 'came', 'just'].includes(w(i + 2)) && next === 'putt' ? false : null;
        if (opener && fate != null && person === 'self' && !hypo) {
          ordinals.add(i); if (!(cur && cur.kind === 'putt' && cur.index == null && cur.last >= i - 2)) open(i, 'putt'); cur.told = true; cur.index = tk.ord; cur.made = fate; mark(i, i + 2); i += 2; if (w(i + 1) === 'in') { mark(i + 1); i++; } continue;
        }
        const v = w(i - 2), lead = ['the', 'my'].includes(prev) || opener, overPutt = lead && (MISSED.has(v) || HOLED.has(v) && v !== 'putted');
        const tail = !at(i + 1) || ['from', 'putt', 'one', 'and', 'then', 'and then', 'but', 'for', 'about', 'was', 'in'].includes(next) || T[i + 1].num != null;
        // "the second from 3 feet": measured in feet, so it is a putt, whatever was said before it.
        let k = i + 1; while (['putt', 'one', 'from', 'about', 'was', 'around'].includes(w(k))) k++;
        const inFeet = k > i + 1 && distAt.has(k) && ['ft', 'in'].includes(distAt.get(k).unit) || next === 'putt';
        if (tail && lead && (inFeet && !['on', 'at'].includes(v) || cur && cur.kind === 'putt' && overPutt || puttTalk() && (overPutt || ['from', 'one', 'putt'].includes(next)) && !['on', 'at'].includes(v))) {
          ordinals.add(i); if (!(cur && cur.kind === 'putt' && cur.index == null && cur.last >= i - 2)) open(i, 'putt', MISSED.has(v) ? { made: false } : HOLED.has(v) ? { made: true } : {});
          cur.told = true; cur.index = tk.ord; mark(i); continue;
        }
        if (tk.role === 'shot-index') { mark(i); continue; }
        continue;
      }
      // ---- putts
      if (MISSED.has(t)) {
        const j = skip(i + 1, set('the, it, my, a, that, just')), n = w(j);
        const full = cur && ['full', 'sand', 'chip', 'orphan'].includes(cur.kind) && !ended(cur);
        if (t !== 'lagged' && t !== 'lag' && (n === 'green' || n === 'fairway' || (full && MISS.has(n)))) {
          if (cur && ['full', 'sand', 'chip'].includes(cur.kind) && ended(cur)) open(i, 'full', { verb: 'missed' });
          if (n === 'green') target(i).near = true;
          const c = target(i); c.missed = n === 'green' || n === 'fairway' ? n : c.missed; if (c.missed) c.lie = c.lie ?? null;
          c.miss = c.miss || (n in { green: 1, fairway: 1 } ? 'missed' : MISS.get(n)); mark(i, j); i = j; continue;
        }
        if (!completed(T, i)) continue;
        if (cur && cur.kind === 'putt' && cur.made == null) { cur.made = false; mark(i); } else { open(i, 'putt', { made: false }); mark(i); }
        continue;
      }
      if (HOLED.has(t)) {
        let j = skip(i + 1, set('the, it, my, a, an, that, them, both, next')), n = w(j); const direct = w(i + 1), nextOne = w(j - 1) === 'next' && n === 'one';
        if (n !== 'putt' && w(j + 1) === 'putt' && ['the', 'my'].includes(w(j - 1)) && T[j].role == null && !resultAt.has(j)) { j++; n = 'putt'; } // "made my only putt"
        if (resultAt.has(j) && w(j + 1) === 'putt') n = 'putt'; // "made my birdie putt" 
        if (n === 'in' && ['the', 'my', 'a', 'that'].includes(w(j + 1)) && (w(j + 2) === 'putt' || resultAt.has(j + 2) && w(j + 3) === 'putt')) { n = 'putt'; j += 2; } // "knocked in the putt"
        const inWord = n === 'in' && !['the', 'a', 'my'].includes(w(j + 1)) || direct === 'in' && !['the', 'a'].includes(w(i + 2)) || direct === 'up' && t === 'cleaned';
        const footer = T[j] && T[j].num != null && /^foot/.test(w(j + 1));
        const puttObj = footer || n === 'putt' || nextOne && (puttTalk() || w(j + 1) === 'from' && distAt.has(j + 2) && distAt.get(j + 2).unit === 'ft') || (direct === 'it' && (puttTalk() || ['from', 'for'].includes(w(i + 2)))) || direct === 'both' || (T[j] && T[j].ord != null && w(j - 1) === 'the' && ['', 'from', 'putt', 'one', 'and', 'then', 'for'].includes(w(j + 1)) && !L.RESULT_NOUNS[w(j + 1)]) || (direct === 'from' && puttTalk()) || t === 'gimme';
        const holedClub = clubAt.has(j) && ['holed', 'sank', 'canned', 'jarred'].includes(t);
        const strong = ['sank', 'drained', 'holed', 'canned', 'jarred'].includes(t);
        if (n === 'green' && t === 'made') { const c = target(i); c.lie = 'green'; mark(i, j); i = j; continue; }
        // "Missed the tap in": the same putt, not a miss and then a make.
        if (['tap', 'gimme'].includes(t) && ['the', 'a', 'my', 'that'].includes(prev) && cur && cur.kind === 'putt' && cur.made === false && cur.last >= i - 3) { mark(i, inWord && direct === 'in' ? i + 1 : i); if (direct === 'in') i++; continue; }
        const isPutt = t === 'putted' ? true : NEEDS_IN.has(t) ? (inWord || n === 'putt' || (puttObj && t === 'rolled' && footer)) : (puttObj || (strong && !holedClub));
        if (isPutt && completed(T, i) && !holedClub) {
          const holedOut = t !== 'putted' || inWord;
          const offGreen = cur && ['full', 'chip', 'sand'].includes(cur.kind) && !ended(cur) && t !== 'putted' && !['tapped', 'tap', 'brushed', 'gimme'].includes(t) && !footer && n !== 'putt';
          if (offGreen) { cur.holed = true; mark(i); }
          else if (cur && cur.kind === 'putt' && cur.made == null && !cur.closed) { if (holedOut) cur.made = true; mark(i); }
          else if (direct === 'both' && cur && cur.kind === 'putt') mark(i);
          else { open(i, 'putt', holedOut ? { made: true } : { told: true }); mark(i); }
          if (inWord) { mark(i, direct === 'in' || direct === 'up' ? i + 1 : j); i = direct === 'in' || direct === 'up' ? i + 1 : j; }
          continue;
        }
        if (holedClub && completed(T, i)) { open(i, 'full', { holed: true }); mark(i); continue; }
      }
      if (t === 'putt' && !hypo && T.every((x, k) => x.p || k === i || L.INTERJECTIONS.has(x.t) || ['another', 'and', 'then', 'a'].includes(x.t))) { open(i, 'putt', { told: true }); mark(i); continue; } // "Putt."
      if (t === 'putt' && !hypo && completed(T, i) && (T[i - 1] && T[i - 1].role === 'shot-index' || ['my', 'the', 'birdie', 'par', 'bogey', 'eagle', 'long', 'short', 'another', 'second', 'next'].includes(prev)) && person === 'self') {
        if (!(cur && cur.kind === 'putt' && cur.last >= i - 3)) open(i, 'putt'); if (T[i - 1].role === 'shot-index' || prev === 'another') cur.told = true; mark(i); continue;
      }
      // "Chip and a putt for par": the last item of what was done, not a putt to come.
      if (t === 'putt' && ['a', 'one'].includes(prev) && ['and', 'then', 'and then', 'plus'].includes(w(i - 2)) && cur && !hypo && person === 'self' && !T.slice(0, i).some(x => ['have', 'had', 'got', 'left', 'leaving', 'with'].includes(x.t))) { open(i, 'putt', { told: true, made: true }); mark(i - 1, i); continue; }
      // "It went in", "fell in": the putt being told, not a place.
      if (['went', 'fell', 'dropped', 'dribbled', 'trickled'].includes(t) && cur && cur.kind === 'putt' && cur.made == null && (next === 'in' && !['the', 'a', 'my'].includes(w(i + 2)) || t === 'dropped' && (!at(i + 1) || next === 'for'))) { cur.made = true; mark(i, next === 'in' ? i + 1 : i); if (next === 'in') i++; continue; }
      // On the green already, "left it 4 feet short" is a putt.
      if (t === 'left' && ['it', 'that', 'one'].includes(next) && cur && cur.kind === 'full' && (cur.lie === 'green' || cur.pinFt != null) && person === 'self' && T.slice(i + 2, i + 6).some((x, k) => distAt.has(i + 2 + k) && ['ft', 'in'].includes(distAt.get(i + 2 + k).unit) || ['short', 'long'].includes(x.t))) {
        open(i, 'putt', { made: false, told: true }); mark(i, i + 1); i++; while (at(i + 1) && !['short', 'long'].includes(w(i + 1)) && (distAt.has(i + 1) || T[i + 1].num != null || /^(foot|feet|inch|inches|about|a|to|away|just|well|way)$/.test(w(i + 1)))) { i++; mark(i); } continue;
      }
      // "twice", "three times": the stroke just said, that many times.
      if ((t === 'twice' || tk.role === 'times') && cur && ['chip', 'putt', 'sand'].includes(cur.kind) && cur.last >= i - 3) { cur.times = t === 'twice' ? 2 : tk.num; mark(i, t === 'twice' ? i : i + 1); if (t !== 'twice') i++; continue; }
      // ---- short game
      if (L.CHIP_WORDS.has(t) && !['pitches', 'chips'].includes(t)) {
        const noun = !/ed$/.test(t);
        if (noun && cur && (cur.kind === 'chip' && prevIs(i, set('with')) || prev === 'the' && ['after', 'before', 'following', 'from', 'off'].includes(w(i - 2)))) { mark(i); continue; } // the chip already told
        if (!completed(T, i, modals)) { hypo = true; rejected.add('chip:' + i); continue; }
        if (noun && cur && cur.kind === 'chip' && !ended(cur) && cur.last >= i - 3 && prev !== 'to') { mark(i); continue; }
        if (noun && next === 'shot') mark(i + 1);
        if (noun && cur && cur.kind === 'full' && cur.club && !ended(cur) && cur.total == null && cur.last >= i - 1) { cur.kind = 'chip'; mark(i); continue; } // "sand wedge chip"
        if (cur && cur.kind === 'full' && cur.verb && !cur.club && !ended(cur) && cur.last >= i - 3) { cur.kind = 'chip'; mark(i); }
        else open(i, 'chip');
        const o = skip(i + 1, set('it, that, one, right'));
        if (w(o) === 'in' && !['the', 'a', 'to', 'my'].includes(w(o + 1))) { cur.holed = true; mark(i, o); i = o; }
        mark(i); continue;
      }
      // Out of the sand: "splashed out", "got it out", "blasted out to 6 feet".
      if (SAND_OUT.has(t)) {
        const o = skip(i + 1, set('it, that, one, right, them')), out = w(o) === 'out' || w(o) === 'out of', inBunker = cur && cur.lie === 'bunker' || from === 'bunker' || !cur && t === 'splashed' && ['onto', 'on', 'to'].includes(next) && person === 'self';
        const ofLie = out && w(o + 1) === 'of' ? LIE.get(w(skip(o + 2, set('the, that, a, my')))) : null;
        if ((out || inBunker && /^splash|^expl/.test(t)) && ofLie !== 'ob' && (['splashed', 'splash', 'exploded'].includes(t) || inBunker || ofLie === 'bunker') && completed(T, i)) { open(i, 'sand', { fromLie: 'bunker' }); if (out) { mark(i, o); i = o; } else mark(i); continue; }
      }
      if (t === 'out' && cur && cur.lie === 'bunker' && next !== 'of' && !SWING.has(prev)) { open(i, 'sand', { fromLie: 'bunker' }); mark(i); continue; }
      // ---- a swing
      if (SWING.has(t)) {
        if (!completed(T, i, modals)) { hypo = true; continue; }
        const q = SWING.get(t), ahead = clubAhead(i), j = skip(i + 1, set('a, the, my, it, that, one, another')), n = w(j);
        if (t === 'hit' && ['trees', 'cart path'].includes(LIE.get(n))) { words.add(i); continue; } // "hit a tree" is what the ball did
        // "hit two putts", "hit a chip", "took a mulligan": the noun carries the meaning.
        if (countAt.has(j) || L.PENALTY_WORDS.has(n) || resultAt.has(j) || L.MULLIGAN_WORDS.has(n) || n === 'putt' || n === 'putter' || T[j] && T[j].ord != null && w(j + 1) === 'putt' || (SELECT.has(t) && ahead < 0) || (t === 'put' && !LIE.has(w(skip(i + 1, set('it, that, in, on, the, into, onto')))) ) || (['cut', 'lost'].includes(t) && !['it', 'that', 'one'].includes(next)) ||
            (CLUB_VERB[t] && !['it', 'the', 'one'].includes(next)) || T[j] && (T[j].role === 'strokes' && T[j].num <= 30)) { mark(i); continue; }
        const it = ['it', 'that', 'one', ''].includes(next), adj = STRIKE_ADJ.has(w(skip(i + 1, set('it, that, a, little, bit, really, so, kinda'))));
        const full = cur && ['full', 'sand', 'chip'].includes(cur.kind);
        if (full && ahead < 0 && cur.club && !ended(cur) && cur.total == null && (!cur.verb || SELECT.has(cur.verb)) && !cur.strike) { cur.verb = t; if (q) cur.strike = q; mark(i); continue; }
        if (full && ahead < 0 && !cur.strike && cur.club && (it || adj) && (q || adj) && !(ownFacts(i) && (ended(cur) || adj && ended(cur))) && prev !== 'then' && prev !== 'and then') { if (q) cur.strike = q; mark(i); continue; }
        const joined = T.slice(cur ? cur.last : i, i).some(x => ['and', 'then', 'and then'].includes(x.t));
        if (full && cur.verb && !cur.club && !cur.out && !ended(cur) && cur.total == null && (!joined || /^(teed|tee|went)|^(used|took|grabbed)$/.test(cur.verb))) { cur.verb = t; if (q) cur.strike = q; mark(i); continue; }
        // One event, one stroke. After "8 iron 133", a verb with no "I", no "and", no club and no break says what that ball did.
        if (full && ahead < 0 && cur.club && !ended(cur) && !joined && !it && !T.slice(cur.last + 1, i).some(x => x.p || L.SELF.has(x.t)) && cur.at < i && T[cur.at].stmt === tk.stmt) { if (q && !cur.strike && !LIE.has(n)) cur.strike = q; mark(i); continue; }
        // "Finally hit one", "hit it well", once the shot has been told: talk about that shot.
        if (full && ended(cur) && ahead < 0 && !joined && ['one', 'it', 'that'].includes(next) && !ownFacts(i + 1) && !L.SELF.has(prev) && !cur.out && !(q && it && T[i + 2] && !T[i + 2].p && L.SOFT_BREAK.has(w(i + 2)))) { mark(i, i + 1); continue; }
        // "Gap wedge 104 and stuck it on the green": a placing verb says where the shot just told ended up.
        if (full && ahead < 0 && cur.club && !ended(cur) && !cur.verb && cur.total != null && PLACED.has(t) && next === 'it' && !['then', 'and then'].includes(prev) && !L.SELF.has(prev)) { cur.verb = t; mark(i); continue; }
        const strikeOnly = SELECT.has(t) && q && !(MISS.has(w(ahead + 1)) || MISS.has(w(ahead + 2)) || it);
        open(i, 'full', { verb: t, ...(q && !strikeOnly ? { strike: q } : {}), ...(CLUB_VERB[t] ? { club: { club: CLUB_VERB[t], quote: null } } : {}), ...(['out', 'out of'].includes(w(skip(i + 1, set('it, that, one')))) ? { out: true, ...(q === 'pure' ? { strike: undefined } : {}) } : {}) }); mark(i); continue;
      }
      if (t === 'drive' && ['i', 'you', 'we', 'always', 'usually'].includes(prev)) { hypo = true; continue; } // "I drive a hybrid": a habit
      if (SHOT_NOUN.has(t) && (SELECTS_BEFORE_NOUN.has(prev) || prev === '') && completed(T, i)) {
        if (cur && cur.verb && !cur.club && !ended(cur)) { if (t === 'drive') cur.club = { club: 'Driver', quote: null }; cur.noun = true; mark(i); continue; }
        if (!(cur && cur.kind === 'full' && !ended(cur) && cur.last >= i - 3)) open(i, 'full', { noun: true, ...(t === 'drive' ? { club: { club: 'Driver', quote: null } } : {}) }); mark(i); continue;
      }
      // ---- strike adjectives, endings
      if (STRIKE_ADJ.has(t) && !LIE.has(next) && cur && ['full', 'chip', 'sand'].includes(cur.kind) && !cur.strike && !ended(cur)) { cur.strike = STRIKE_ADJ.get(t); mark(i); continue; }
      if (FROM.has(t) || (t === 'out' && next === 'of')) {
        const j = skip(i + (t === 'out' ? 2 : 1), set('the, a, that, my, left, right, front, greenside, fairway')), fairwayOnly = w(j - 1) === 'fairway' && !LIE.has(w(j));
        const lie = LIE.get(w(j)) || (fairwayOnly ? 'fairway' : null);
        if (lie && lie !== 'ob') {
          if (cur && ['full', 'chip', 'sand'].includes(cur.kind) && !ended(cur)) cur.fromLie = lie; else from = lie;
          const e = fairwayOnly ? j - 1 : j; mark(i, e); i = e; continue;
        }
      }
      if (MISS.has(t) && !(t === 'long' && ['a', 'the', 'my'].includes(prev) && ['one', 'putt', 'drive'].includes(next))) {
        const j = skip(i + 1, set('of, the, side, a')), n = w(j), side = MISS.get(t);
        const curved = cur && cur.kind === 'full' && cur.club && cur.total == null && ['pulled', 'hooked', 'pushed', 'sliced', 'faded', 'drew'].includes(cur.strike) && prev !== 'and'; // "pulled my 3 wood left 210"
        if (t === 'left' && (['it', 'me', 'myself', 'a', 'about'].includes(next) || (next === 'with' && T[i + 2] && T[i + 2].num != null && !clubAt.has(i + 2)) || (at(i + 1) && T[i + 1].num != null && !curved))) { mark(i); continue; } // "left it short", "left me 80"
        if (t === 'right' && ['at', 'down', 'next to', 'by', 'there', 'up', 'on', 'in', 'to', 'over', 'now'].includes(next)) { mark(i); continue; } // "right down the middle"
        const over = side === 'long' && t !== 'long';
        if (over && (!TARGET.has(n) || n === 'fairway')) { if (LIE.has(n)) { mark(i, j); i = j; } continue; }          // "over the water": carried it
        if (person === 'other') continue;
        const c = target(i);
        if (c.kind === 'putt') { if (side === 'short' || side === 'long') c.miss = side; if (c.made == null) c.made = false; mark(i); continue; }
        if (c.kind === 'puttCount' || c.kind === 'chipCount') continue;
        const ofLie = next === 'side' || next === 'edge';
        if (TARGET.has(n) && !ofLie) { c.miss = c.miss && c.miss !== 'missed' && c.miss !== side && !c.miss.includes(side) ? `${c.miss} ${side}` : side; if (n !== 'fairway') c.near = true; mark(i, j); i = j; continue; }
        if (ofLie || LIE.has(next)) { c.side = side; mark(i, ofLie ? i + 1 : i); continue; }      // "left side of the fairway", "right bunker"
        c.miss = c.miss && c.miss !== 'missed' && !c.miss.includes(side) ? `${c.miss} ${side}` : side; mark(i); continue;
      }
      if (LIE.has(t)) {
        const c0 = cur, lie = LIE.get(t), mid = ['middle', 'center', 'centre'].includes(t);
        const leftTok = w(i - 1), prep = INTO.has(leftTok) || PLACE_DET.has(leftTok) && (INTO.has(w(i - 2)) || PLACE_DET.has(w(i - 2)) && INTO.has(w(i - 3))) || /^(the|a|of)$/.test(leftTok) && ['of', 'found', 'side', 'edge', 'the'].includes(w(i - 2)) || prevIs(i, INTO) || mid && prevIs(i, set('down, up, right')) ||
          !c0 && next === 'with' && leftTok === 'the' && person === 'self' && i > 1 && w(i - 2) !== 'at' ||
          !!c0 && c0.kind === 'full' && !ended(c0) && !L.SOFT_BREAK.has(leftTok) && (INTO.has(w(i - 2)) || PLACE_DET.has(w(i - 2)) && INTO.has(w(i - 3))) && /^[a-z]+$/.test(leftTok) && !['not', 'never'].includes(leftTok) ||
          // In the words of a stroke, a place is where it finished unless it is what the ball came from or passed.
          !!c0 && c0.kind === 'full' && !ended(c0) && T[c0.at].stmt === tk.stmt && ['the', 'a'].includes(leftTok) && !['from', 'off', 'over', 'past', 'across', 'near', 'by', 'behind', 'next to', 'beside', 'toward', 'towards', 'out of', 'of', 'missed', 'around', 'under', 'short', 'at', 'cleared', 'carried'].includes(w(i - 2));
        const adjacent = c0 && c0.last >= i - 2;
        if (lie === 'fairway' && ['middle', 'center', 'centre'].includes(t) && next === 'of') { mark(i); continue; }
        // "Long, on the other side of the green", "over the back of the green": past it, not on it.
        if (lie === 'green' && c0 && c0.miss === 'long' && leftTok === 'the' && w(i - 2) === 'of' && (w(i - 3) === 'back' || w(i - 3) === 'side' && ['other', 'far', 'back', 'opposite'].includes(w(i - 4)))) { c0.near = true; mark(w(i - 3) === 'side' ? i - 4 : i - 3, i); continue; }
        if ((t === 'hazard' || t === 'water' || t === 'drink') && !prep && !adjacent) continue;
        if (next === 'shot') { mark(i, i + 1); i++; continue; }                                  // "the sand shot"
        if (lie === 'fairway' && LIE.has(next)) { mark(i); continue; }                            // "fairway bunker"
        if ((prep || adjacent || ['greenside', 'left', 'right', 'front', 'back', 'deep', 'fairway'].includes(leftTok)) && person !== 'other') {
          const c = target(i); if (['putt', 'puttCount', 'chipCount'].includes(c.kind)) continue;
          if (['middle', 'center', 'centre'].includes(t) && c.lie) { mark(i); continue; }
          c.lie = lie; mark(i); if (['of'].includes(w(i - 1))) mark(i - 1); continue;
        }
      }
      if (t === 'on' && cur && ['full', 'chip', 'sand'].includes(cur.kind) && !ended(cur) && (!at(i + 1) || ['and', 'then', 'and then', 'to', 'in', 'about', 'but'].includes(next) && w(i + 2) !== 'the' || T[i + 1].role === 'distance' || countAt.has(i + 1))) { cur.lie = 'green'; mark(i); continue; }
      if ((t === 'high') && ['pin', 'hole', 'flag'].includes(prev)) { target(i).pinHigh = true; mark(i - 1, i); continue; }
      // "Made it", "missed that one", "made the next one": the putt in front of the golfer. The card says if there is one.
      if ((HOLED.has(t) && t !== 'putted' || MISSED.has(t)) && !cur && person === 'self' && completed(T, i) && (next === 'it' || ['next', 'one', 'comebacker', 'next one', 'that one', 'this one', 'other', 'second', 'last'].includes(w(skip(i + 1, set('the, that, this, my')))))) { bareHoled = i; bareMade = HOLED.has(t); }
      if (GLUE.has(t)) words.add(i);
    }

    // Where a stroke started, when it was not said, is worked out from the hole's whole history (history.js), not here.
    for (const s of strokes) {
      if (s.kind === 'putt' && s.aims && s.made) for (const a of s.aims) attempts.delete(a);
      if (s.kind === 'full' && s.fromLie === 'bunker' && !s.club) s.kind = 'sand';
      // "Pitched out with a 7 iron, 40 yards to the fairway": getting back in play is a full stroke, not a chip.
      if (s.kind === 'chip' && s.club && s.lie === 'fairway') { s.kind = 'full'; s.verb = 'pitched'; }
    }

    // Evidence: a club with no swing verb is a stroke only as a clean fragment ("7 iron", "driver 230 fairway") or
    // when it has its own distance, strike or ending. "My 7 iron is my favourite club" is neither.
    for (const s of strokes) {
      const c = s.club && s.club.quote ? s.club : null;
      s.others = s.who === 'other';
      // "Crushed it", alone, says how the last shot went. It is not evidence of another one.
      if (strokes.length === 1 && s.kind === 'full' && !s.club && s.total == null && !s.out && (!s.strike || SELECT.has(s.verb)) && !Object.keys(detail(s)).length) s.unproven = true;
      // "I have a 10 footer for birdie" is a putt to come: a putt needs an outcome, a swing or its number.
      if (s.kind === 'putt' && s.made == null && !s.told) s.unproven = true;
      // "I made a bogey. Hit another bad drive": talk after the score, with nothing about where it went.
      if (s.noun && strokes.length === 1 && s.total == null && !ended(s) && !s.strike && frame.results.some(x => T[x.at].seg < T[s.at].seg)) s.unproven = true;
      if (!c || s.verb || s.kind !== 'full') continue;
      const seg = T[c.at].seg, clause = T.filter((x, k) => !x.p && x.seg === seg && !words.has(k) && !x.used && !x.role && !L.SOFT_BREAK.has(x.t) && !L.CORRECTION.has(x.t) && !L.AFFIRM.has(x.t) && !L.DENY.has(x.t) && !L.INTERJECTIONS.has(x.t) && !/^(just )?(not|made|scored|carded|shot|finished|ended|birdied|parred|bogeyed)( |$)/.test(x.t) && !L.MULLIGAN_WORDS.has(x.t) && !L.PENALTY_WORDS.has(x.t) && L.TOTAL_NOUNS[x.t] == null && !['that one', 'that hole', 'this one', 'this hole', 'there', 'got', 'on'].includes(x.t) && !resultAt.has(T.indexOf(x)));
      const copula = T.some((x, k) => !x.p && x.seg === seg && k > c.at && k <= c.at + 3 && ['is', 'has', 'needs', 'costs', "isn't"].includes(x.t));
      if (copula || (clause.length && !(s.total != null || s.lie || s.miss || s.pinFt != null || s.strike || s.holed))) s.unproven = true;
    }
    // An ending on its own must be nothing but an ending ("landed in the rough"), not other talk about a place.
    if (endOnly && T.some((x, k) => !x.p && !words.has(k) && !x.role && !L.INTERJECTIONS.has(x.t) && !L.AFFIRM.has(x.t))) endOnly.unproven = true;
    // "I was just short of the green, then I chipped": first where the last shot finished, then the new stroke.
    if (lead && T.some((x, k) => k < strokes[0].at && !x.p && !words.has(k) && !x.role && !L.INTERJECTIONS.has(x.t) && !L.SOFT_BREAK.has(x.t))) lead = null;
    return { strokes, endOnly, lead, rejected, ordinals, numbers, words, attempts, who, modals,
      bareHoled: bareHoled != null && !strokes.length && T.every((x, k) => x.p || k === bareHoled || GLUE.has(x.t) || L.INTERJECTIONS.has(x.t) || ['comebacker', 'next one', 'that one', 'this one', 'other', 'too'].includes(x.t)), bareMade };
  }

  const ended = (s) => s.lie != null || s.miss != null || s.pinFt != null || !!s.holed;
  /** The fields of a stroke that are kept on the card. */
  const KEEP = ['strike', 'lie', 'miss', 'side', 'pinFt', 'pinYd', 'aboutYd', 'fromYd', 'fromLie', 'holed'];
  function detail(s) {
    const o = {};
    for (const k of KEEP) if (s[k] != null && s[k] !== false) o[k] = s[k];
    if (o.miss === 'missed') { delete o.miss; if (s.missed) o.missed = s.missed; }
    if (s.kind === 'sand') o.kind = 'sand';
    return o;
  }
  function puttDetail(s) { return { ...(s.fromFt != null ? { from: s.fromFt } : {}), ...(s.made != null ? { made: s.made } : {}), ...(s.leaveFt != null ? { leave: s.leaveFt } : {}) }; }

  /** Rewrites the frame's shot, chip and putt facts from the strokes. Called by analyze.js. */
  function apply(frame, T) {
    const r = read(T, frame);
    const mine = r.strokes.filter(s => !s.others && !s.unproven);
    const drop = new Set();
    for (const s of r.strokes) if (s.unproven && s.club) drop.add(s.club);
    for (const x of r.rejected) if (typeof x !== 'string') drop.add(x);
    frame.results = frame.results.filter(x => !r.attempts.has(x.at));
    frame.unproven = [...drop].map(x => x.quote && x.quote.text);
    frame.bareHoled = r.bareHoled; frame.bareMade = r.bareMade;
    // "probably 265", "maybe 6 feet": an estimate of a distance is still that distance.
    frame.hedges = frame.hedges.filter(h => !(h.at != null && [1, 2].some(k => T[h.at + k] && (T[h.at + k].role === 'distance' || r.numbers.has(h.at + k)))));
    frame.strokesSeen = r.strokes.some(s => s.others);
    const q = (s) => (s.club && s.club.quote) || { s: T[s.at].s, e: T[s.last].e, text: frame.text.slice(T[s.at].s, T[s.last].e) };
    const seg = (s) => T[s.at].seg;
    const used = [];
    frame.shots = mine.filter(s => ['full', 'sand'].includes(s.kind)).map(s => ({ seg: seg(s), club: s.club ? s.club.club : null, quote: q(s), at: s.club && s.club.at != null ? s.club.at : s.at,
      ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...(s.club && s.club.retracted ? { retracted: true } : {}), ...(s.club && s.club.notThis ? { notThis: true } : {}), detail: detail(s), proven: !!s.verb || s.kind === 'sand',
      ...(s.unclear && s.total == null ? { unclear: true } : {}), out: !!s.out, pronoun: !!s.verb && !s.club && s.total == null, near: !!s.near || s.lie === 'green' || s.pinFt != null }));
    const count = (k) => mine.filter(s => s.kind === k);
    const each = (s, o) => Array.from({ length: Math.min(s.times || 1, 9) }, (_, k) => ({ seg: seg(s), quote: q(s), at: s.at, detail: k === (s.times || 1) - 1 ? o : {} }));
    frame.chips = count('chipCount').map(s => s.fact);
    frame.chipMentions = count('chip').flatMap(s => each(s, { ...(s.club ? { club: s.club.club } : {}), ...(s.total != null ? { total: s.total, unit: s.unit || 'yd' } : {}), ...detail(s) }));
    frame.putts = count('puttCount').map(s => s.fact);
    // "The second from 3 feet" belongs to a putt already counted, here or on the card. In a plain telling
    // ("missed the first, made the second") each one is simply the next putt.
    const counted = frame.putts.length > 0; let nth = 0; const plain = [];
    frame.indexedPutts = [];
    for (const s of count('putt')) {
      if (s.index != null && (counted || s.index > nth + 1)) frame.indexedPutts.push({ index: s.index, seg: seg(s), quote: q(s), at: s.at, ...puttDetail(s) });
      else { nth++; plain.push(s); }
    }
    for (const s of count('puttCount')) if (s.fromFt != null && s.count > 0) frame.indexedPutts.push({ index: 1, seg: seg(s), quote: q(s), at: s.at, from: s.fromFt });
    frame.puttEvents = plain.flatMap(s => each(s, puttDetail(s)));
    frame.endOnly = r.endOnly && !r.endOnly.unproven && r.endOnly.who !== 'other' && !r.strokes.length && !frame.results.length && Object.keys(detail(r.endOnly)).length ? { ...detail(r.endOnly), ...(r.endOnly.total != null ? { total: r.endOnly.total, unit: r.endOnly.unit } : {}) } : null;
    frame.leadEnd = r.lead && r.lead.who !== 'other' && r.strokes[0] && !r.strokes[0].others && r.lead.total == null && Object.keys(detail(r.lead)).length ? detail(r.lead) : null;
    // Score words: another player's, or what a putt was for, are not this golfer's score.
    frame.results = frame.results.filter(x => !r.attempts.has(x.at) && !r.numbers.has(x.at) ); // another player's stay, marked as theirs
    frame.holes = frame.holes.filter(h => !r.ordinals.has(h.at));
    frame.unexplained = frame.unexplained.filter(u => !(u.at != null && r.ordinals.has(u.at)) && ![...r.ordinals].some(i => T[i].s === u.quote.s));
    frame.unexplained = frame.unexplained.filter(u => !r.numbers.has(T.findIndex(t => t.s === u.quote.s)));
    for (const i of r.numbers) T[i].role = 'distance';
    for (const i of r.ordinals) T[i].role = 'shot-index';
    // Places and "there" describe the shots here, not another hole.
    const first = mine.length ? T[mine[0].at].s : Infinity;
    const told = mine.some(s => Object.keys(detail(s)).length || s.out);
    if (told && frame.shots.length) frame.locations = frame.locations.filter(l => l.quote.s < first || /^(hole|one|the hole|the one)\b/i.test(l.quote.text));
    if (told && frame.shots.length) frame.history = frame.history.filter(h => !/^(there|over there|again|already|before|behind us)$/i.test(h.quote.text) && !(/^last$/i.test(h.quote.text) && L.SHOT_INDEX_NOUNS.has((T.find(t => t.s > h.quote.s) || {}).t)));
    // Each stroke has its own evidence, so "should have hit driver" rules out that swing, not the ones around it.
    if (frame.shots.length) frame.futures = frame.futures.filter(f => !r.modals.has(f.at));
    frame.futures = frame.futures.filter(f => !(f.notDone && MISSED.has(T[f.at].t) && r.words.has(f.at)) && !(f.at != null && ['try', 'tried', 'chance at'].includes(T[f.at].t) && r.words.has(f.at)));
    // "Tried to be cute with a 7 iron and it found the bunker": the ball finished somewhere, so it was hit.
    frame.futures = frame.futures.filter(f => !(f.at != null && T[f.at].t === 'tried' && mine.some(s => s.kind === 'full' && s.club && s.at > f.at && ended(s) && T.slice(s.at, s.last).some(x => ['and', 'but'].includes(x.t)))));
    // Small words belong to a stroke only beside one: "on the front" after a score is a remark, not a shot.
    const spans = [...mine.filter(s => !['puttCount', 'chipCount'].includes(s.kind) || s.fromFt != null), ...(frame.endOnly ? [r.endOnly] : [])].map(s => [T[s.at].seg, T[s.last].seg]), lo = Math.min(...spans.map(x => x[0])), hi = Math.max(...spans.map(x => x[1]));
    for (const i of r.words) if (T[i].seg < lo || T[i].seg > hi || !spans.length) r.words.delete(i);
    for (const i of r.words) if (!L.CORRECTION.has(T[i].t) && !L.DENY.has(T[i].t)) T[i].shot = true;
    return frame;
  }

  return Object.freeze({ read, apply, detail, SWING, HOLED, MISSED, LIE, WORDS: [...SWING.keys(), ...LIE.keys(), ...SAND_OUT, ...MISSED, ...HOLED, 'greenside', 'landed', 'rolled', 'bounced', 'kicked', 'trickled', 'leaked'], STRIKE_WORDS: [...SWING.keys()].filter(k => !k.includes(' ') && SWING.get(k)) });
});
