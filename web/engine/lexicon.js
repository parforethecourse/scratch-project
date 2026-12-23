/* Voice engine vocabulary. Word classes only: no sentence patterns live here.
 * Adding a word to a class generalises to every sentence shape that uses the class.
 * Plain JavaScript, no build step. Works in the browser (globalThis.ScratchVoice.lexicon)
 * and in Node (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.ScratchVoice = root.ScratchVoice || {}; root.ScratchVoice.lexicon = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** Cardinal number words. Tens combine with units ("twenty three"). */
  const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const ORDINALS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
    'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
  const TEN_ORDINALS = { twentieth: 20, thirtieth: 30 };

  /** Results relative to par. Multi-word entries are merged into one token before tagging. */
  const RESULT_NOUNS = {
    'condor': -4, 'albatross': -3, 'double eagle': -3, 'eagle': -2, 'birdie': -1, 'par': 0, 'even par': 0,
    'bogey': 1, 'bogie': 1, 'boogie': 1, 'double bogey': 2, 'double': 2, 'triple bogey': 3, 'triple': 3,
    'quadruple bogey': 4, 'quad bogey': 4, 'quadruple': 4, 'quad': 4, 'quintuple bogey': 5
  };
  const RESULT_VERBS = {
    'parred': 0, 'pared': 0, 'birdied': -1, 'birdie d': -1, 'eagled': -2, 'bogeyed': 1, 'bogied': 1,
    'double bogeyed': 2, 'doubled': 2, 'double bogied': 2, 'tripled': 3, 'triple bogeyed': 3, 'quadrupled': 4
  };
  /** Names for a number of strokes. */
  const TOTAL_NOUNS = { snowman: 8 };
  /** Whole-hole aces. Strokes 1. */
  const ACE = ['hole in one', 'hole in 1', 'ace', 'aced', 'holed my tee shot', 'holed the tee shot', 'tee shot went in', 'holed out from the tee'];

  /** Words that turn a following result into "not a result" ("birdie putt", "par save attempt"). */
  const RESULT_MODIFIED_BY = ['for the course', 'putt', 'putts', 'chance', 'look', 'try', 'attempt', 'opportunity', 'save', 'run', 'streak', 'hole', 'holes', 'train', 'count', 'total'];

  const CLUB_KINDS = ['iron', 'wood', 'hybrid', 'rescue', 'utility'];
  const NAMED_CLUBS = {
    'driver': 'Driver', 'mini driver': 'Mini Driver', 'putter': 'Putter', 'flat stick': 'Putter', 'flatstick': 'Putter',
    'pitching wedge': 'Pitching Wedge', 'gap wedge': 'Gap Wedge', 'approach wedge': 'Approach Wedge',
    'sand wedge': 'Sand Wedge', 'lob wedge': 'Lob Wedge', 'wedge': 'Wedge', 'pw': 'Pitching Wedge', 'sw': 'Sand Wedge',
    'lw': 'Lob Wedge', 'gw': 'Gap Wedge', 'hybrid': 'Hybrid', 'rescue': 'Hybrid', 'utility': 'Hybrid'
  };
  const DISTANCE_UNITS = { yard: 'yd', yards: 'yd', yd: 'yd', yds: 'yd', feet: 'ft', foot: 'ft', ft: 'ft', footer: 'ft', footers: 'ft', meters: 'm', metres: 'm', meter: 'm', m: 'm', inches: 'in', inch: 'in' };
  const TIME_UNITS = ['pm', 'am', "o'clock", 'oclock', 'minutes', 'minute', 'mins', 'hours', 'hour', 'seconds'];

  /** Subjects. A clause whose subject is another person never writes the golfer's card. */
  const SELF = ['i', "i'm", 'im', "i've", 'ive', "i'd", 'me', 'myself', 'mine'];
  const OTHER = ['he', 'she', 'they', 'his', 'her', 'hers', 'him', 'them', 'their', "he's", "she's", "they're",
    'partner', "partner's", 'partners', 'buddy', "buddy's", 'friend', "friend's", 'wife', "wife's", 'husband', "husband's",
    'dad', "dad's", 'father', 'mom', "mom's", 'mother', 'brother', "brother's", 'sister', "sister's", 'son', "son's",
    'daughter', "daughter's", 'opponent', "opponent's", 'everyone', 'somebody', 'someone', 'nobody', 'caddie', 'caddy', 'guy', 'guys', 'kid', 'boss'];
  const GROUP = ['we', "we've", 'us', 'our', 'ours', "we're", 'team', 'everybody'];

  /** Modality. Any of these on a scoring clause removes automatic write authority. */
  const HEDGE = ['may', 'doubt', 'uncertain', 'unclear', 'or', 'allegedly', 'think', 'thought', 'probably', 'maybe', 'might', 'perhaps', 'believe', 'guess', 'likely', 'possibly',
    'suppose', 'pretty sure', 'not sure', 'unsure', 'reckon', 'apparently', 'seems', 'kinda', 'kind of', 'sort of', 'bet'];
  const NOT_DONE = ['almost', 'nearly', 'just missed', 'barely missed', 'missed', 'lipped', 'lipped out', 'burned', 'burnt', 'horseshoed'];
  const FUTURE = ['will', "let's", 'lets', 'gotta', 'let us', "i'll", 'ill', 'going to', 'gonna', 'hoping', 'hope', 'hoped', 'tried', 'try', 'trying',
    'want', 'wanted', 'need', 'needs', 'needed', 'would', "i'd", 'could', 'should', 'if', 'unless', 'wish',
    'aiming', 'planning', 'expect', 'expecting', 'shooting for', 'playing for', 'putting for', 'chipping for', 'lining up',
    'going for', 'go for', 'time for', 'trying for', 'looking for', 'looking at', 'chance at', 'chance for', 'shot at', 'to win', 'to make'];
  const NEGATION = ['not', "didn't", 'didnt', 'did not', "wasn't", 'wasnt', 'was not', 'never', "don't", 'dont', "doesn't", "isn't", 'no', "couldn't", "won't", "haven't"];

  /** Cues that the golfer is changing something already recorded. */
  const CORRECTION = ['actually', 'correction', 'correct that', 'change', 'changed', 'fix', 'fixed', 'meant', 'i mean',
    'wait', 'scratch that', 'strike that', 'my bad', 'my mistake', 'instead', 'should be', 'update', 'updated', 'make that', 'make it', 'miscounted',
    'oops', 'sorry', 'replace', 'edit', 'redo', 'set'];

  /** References to earlier play. They never resolve a hole on their own. */
  const HISTORY = ['earlier', 'before', 'previous', 'previously', 'prior', 'last', 'ago', 'back there', 'over there', 'there',
    'came from', 'walked off', 'just finished', 'just played', 'just completed', 'went back', 'again', 'the turn', 'forgot',
    'forgot to', 'meant to', 'second to last', 'yesterday', 'last week', 'last time', 'other day', 'front nine', 'back nine',
    'already', 'behind us', 'where we just were', 'we were on', 'we were just on', 'one before'];

  /** Location prepositions. "<prep> the <unknown noun>" names a place, which is not a hole number. */
  const PLACE_PREPS = ['by', 'near', 'beside', 'behind', 'past', 'next to', 'across', 'around', 'along', 'with', 'over'];

  /** Golf nouns that may follow "on/at/in the" without naming another hole. */
  const OBJECT_NOUNS = ['green', 'fairway', 'tee', 'fringe', 'apron', 'rough', 'bunker', 'sand', 'trap', 'water', 'hazard',
    'trees', 'woods', 'cart path', 'flag', 'pin', 'cup', 'hole', 'card', 'scorecard', 'try', 'attempt', 'drive', 'putt',
    'chip', 'shot', 'swing', 'ball', 'number', 'way', 'day', 'round', 'front', 'back'];

  /**
   * Golf talk that is worth keeping as a note on the open hole (design brief: unnamed remarks go to the open hole
   * silently). Where the ball went, how it was struck, conditions a caddy would note. Any one of these words makes
   * a remark with no score fact a note; talk without one is chatter and is dropped. Notes never change strokes.
   * Place nouns (REMARK_PLACES) count only after "the" or a preposition ("in the water", not "grab me a water").
   */
  const REMARK_WORDS = ['green', 'fairway', 'fringe', 'apron', 'rough', 'bunker', 'sand', 'trap', 'water', 'hazard', 'trees',
    'woods', 'cart path', 'flag', 'pin', 'cup', 'ob', 'bounds', 'lost', 'drop', 'lie', 'slice', 'sliced', 'hook', 'hooked',
    'shank', 'shanked', 'pured', 'flushed', 'striped', 'chunked', 'fat', 'thin', 'thinned', 'topped', 'skulled', 'duffed',
    'chili', 'lipped', 'lipped out', 'lip', 'horseshoed', 'short', 'long', 'pulled', 'pushed', 'fade', 'faded', 'draw', 'drew', 'wind',
    'windy', 'downwind', 'into the wind', 'uphill', 'downhill', 'sidehill', 'divot', 'plugged', 'buried', 'fried egg',
    'putt', 'chip', 'drive', 'approach', 'layup', 'laid up', 'dogleg', 'carry', 'carried', 'yardage', 'yards'];
  const REMARK_PLACES = ['green', 'fairway', 'fringe', 'apron', 'rough', 'bunker', 'sand', 'trap', 'water', 'hazard', 'trees',
    'woods', 'cart path', 'flag', 'pin', 'cup', 'lie', 'drop', 'carry', 'drive', 'approach', 'putt', 'chip'];
  /**
   * Talk about other rounds or habits, not this shot ("yesterday I birdied it", "I always bogey this hole").
   * Never a report for the open hole: dropped silently in quiet mode.
   */
  const OFF_ROUND = ['that round', 'previous round', 'other round', 'another round', 'that day', 'back then', 'yesterday', 'last week', 'last time', 'other day', 'last year', 'last month', 'last round', 'always',
    'usually', 'normally', 'typically', 'generally', 'often', 'every time', 'most times', 'sometimes'];
  /**
   * QA-007 evidence classes (layer 1). Each only describes what was said; layer 2 decides what it means.
   * POSSESSION: owning, buying or losing a club is not a swing ("I bought a new driver").
   * PERSON_NOUNS: a person or group named by a noun after a determiner ("the group ahead", "my team") is not the golfer.
   * HYPOTHETICAL: imagined or wished-for play ("imagine I made par").
   * EVERYDAY_SOUNDS: real words that sound like golf words ("pear", "buggy", "bird"): a sound match on one of these
   *   is a candidate only, and needs independent golf context.
   * MULLIGAN_WORDS: a replay of one shot.
   */
  const POSSESSION = ['bought', 'buy', 'buying', 'lost', 'lose', 'losing', 'own', 'owns', 'borrow', 'borrowed', 'sold', 'sell',
    'broke', 'broken', 'ordered', 'order', 'fitted', 'regripped', 'replaced', 'found', 'forgot', 'left', 'packed',
    'have', 'has', 'need', 'needs', 'want', 'wants', 'carry', 'use', 'play', 'prefer', 'love', 'hate', 'like'];
  const PERSON_NOUNS = ['man', 'men', 'woman', 'women', 'guy', 'guys', 'lady', 'ladies', 'kid', 'kids', 'boy', 'girl', 'group',
    'team', 'foursome', 'twosome', 'threesome', 'players', 'player', 'golfer', 'golfers', 'pro', 'caddie', 'caddy', 'marshal',
    'couple', 'fellow', 'dude', 'gentleman', 'gentlemen', 'opponent', 'opponents', 'teammate', 'teammates', 'everyone', 'somebody', 'someone'];
  const DETERMINERS = ['the', 'that', 'this', 'a', 'an', 'my', 'our', 'his', 'her', 'their', 'another', 'some', 'one', 'those', 'these', 'other'];
  const HYPOTHETICAL = ['imagine', 'imagined', 'pretend', 'suppose', 'supposed', 'dream', 'dreamed', 'dreamt', 'dreaming', 'can', 'what if'];
  /**
   * When and how, for evidence.js. PERIOD: a day, season, event or time of life; with "last", "that", "in", "on" or "ago"
   * it places a statement outside this round. NOW words never do. COMPARE: "unlike yesterday" talks about today.
   * PRACTICE: a swing that was not a stroke. EMBED: after these, "I made par" is part of the thought, not a new report.
   */
  const PERIOD = ['years', 'year', 'months', 'month', 'weeks', 'week', 'weekend', 'morning', 'afternoon', 'evening', 'night', 'summer', 'winter', 'spring', 'autumn', 'season',
    'trip', 'visit', 'vacation', 'tournament', 'league', 'match', 'championship', 'round', 'game', 'college', 'school', 'kid', 'teenager', 'childhood', 'day', 'days', 'time', 'decade',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'christmas', 'thanksgiving', 'easter'];
  const SEEING = ['saw', 'see', 'seen', 'seeing', 'watch', 'watched', 'spotted', "there's"];
  const COMPARE = ['unlike', 'than', 'like', 'as'];
  const PRACTICE = ['practice', 'practise', 'practicing', 'practising', 'rehearsal', 'warmup', 'warm up', 'warming up', 'simulator', 'driving range'];
  const EMBED = ['wish', 'wished', 'think', 'thought', 'guess', 'believe', 'hope', 'hoping', 'hoped', 'know', 'knew', 'say', 'said', 'mean', 'i mean', 'bet', 'remember', 'imagine', 'imagined', 'pretend', 'suppose',
    'if', 'when', 'whenever', 'that', 'because', 'since', 'where', 'which', 'who', 'time', 'times', 'day', 'year', 'hole', 'one', 'as', 'than', 'before', 'after', 'until', 'unless', 'only', 'maybe', 'probably', 'sure', 'pretty sure', 'not sure', 'what', 'how', 'like', 'forgot', 'say'];
  // Generated: every common word of the open word list wordlist-english (MIT, from SCOWL, sizes 10-20) that the sound match
  // in analyze.js turns into a golf word. To refresh it: node tests/voice-engine/everyday-sounds.cjs
  const EVERYDAY_SOUNDS = ('aaron baggy beagle bert bird birds bog boggy bogus boogie buggies buggy buttered cat chap chaps cheap chop chops comprised contour crashed ' +
    'cute dare dig dire diver dog draw drover dry fair fairy firing fitted flashed flip flipped floppy freeway frying grain groan grown iran ' +
    'jacket joked naked nicked noted padding pain pair pan pat patch patched patches paths pear pears pen per pet petty pit pity poet poets pore ' +
    'pot potter potters pouch pudding pun pushes puts quit rested scaled scrolled skilled sneaked stepped stopped stripped tuned typed wage ' +
    'wedgie wedgies').split(' ');
  const MULLIGAN_WORDS = ['mulligan', 'mulligans', 'mully', 'breakfast ball', 'do over', 'do-over', 'redo', 'freebie', 'free one', 'free shot', 'reload'];
  /** Sides of a target ("on the left", "short side"): a direction, not a place that names another hole. */
  const DIRECTIONS = ['face', 'left', 'right', 'middle', 'center', 'centre', 'side', 'edge', 'lip', 'collar', 'top', 'bottom', 'far side', 'short side', 'long side'];

  /** Clause boundaries. */
  const SOFT_BREAK = ['and', 'then', 'but', 'so', 'plus', 'after that', 'and then', 'which', 'though', 'although', 'while'];
  const INTERJECTIONS = ['hey', 'hey claude', 'claude', 'ok', 'okay', 'so', 'oh', 'well', 'alright', 'all right', 'um', 'uh',
    'hmm', 'wow', 'whoa', 'yay', 'woo', 'woohoo', 'nice', 'ugh', 'man', 'dude', 'boom', 'finally', 'great', 'awesome',
    'good', 'oof', 'damn', 'dang', 'darn', 'phew', 'sweet', 'hooray', 'cool', 'and'];
  const AFFIRM = ['yes', 'yeah', 'yep', 'yup', 'yea', 'ya', 'correct', 'right', "that's right", 'thats right', 'confirmed',
    'confirm', 'affirmative', 'sure', 'exactly', 'uh huh', 'save it', 'log it', 'record it', 'sounds good', "that's it", 'mhm'];
  const DENY = ['no', 'nope', 'nah', 'wrong', 'cancel', 'not right', "that's wrong", 'thats wrong', 'never mind', 'nevermind', 'incorrect', 'negative', "don't save", 'scratch that'];
  const QUESTION_OPENERS = ['what', "what's", 'whats', 'how', 'did', 'do', 'does', 'was', 'were', 'is', 'are', 'can', 'which',
    'where', 'when', 'who', 'why', 'have', 'has', 'should', 'could', 'would'];
  const READ_COMMANDS = ['give me', 'tell me', 'remind me', 'read me', 'read back', 'read out', 'show me', 'say my', 'repeat my'];

  /** Verbs that report a stroke total ("made 5", "carded a 6"). */
  const TOTAL_VERBS = ['made', 'make', 'got', 'get', 'scored', 'score', 'shot', 'carded', 'card', 'had', 'took', 'finished',
    'finished with', 'ended', 'ended with', 'ended up with', 'end up with', 'wrote', 'writing', 'down', 'put', 'was', 'is', 'its', "it's",
    "that's", 'thats', 'with', 'for', 'down for', 'record', 'log', 'went', 'mark', 'write'];
  /** Verbs/markers for shots and narration. */
  const SHOT_VERBS = ['hit', 'hitting', 'teed off', 'tee off', 'used', 'smoked', 'striped', 'flushed', 'pured', 'topped',
    'chunked', 'skulled', 'bladed', 'sliced', 'hooked', 'pulled', 'pushed', 'punched', 'laid up', 'layed up', 'laid', 'went'];
  const CHIP_WORDS = ['chip', 'chipped', 'chips', 'pitch', 'pitched', 'pitches', 'flop', 'flopped', 'bump and run'];
  const PUTT_WORDS = ['putt', 'putts', 'putted', 'putting', 'jacked', 'stabbed', 'wiggled'];
  const PENALTY_WORDS = ['penalty', 'penalties', 'penalty stroke', 'penalty strokes'];
  const STREAK_AFTER = ['in a row', 'straight', 'consecutive', 'time', 'times', 'of the day', 'today', 'ever', 'this round',
    'of the round', 'of my life', 'career', 'running', 'this year', 'this season'];
  const SHOT_INDEX_NOUNS = ['shot', 'shots', 'ball', 'balls', 'try', 'tries', 'attempt', 'swing', 'drive', 'putt', 'chip', 'stroke', 'go', 'time', 'tee shot', 'approach', 'mulligan'];
  const IDIOMS = ['get one back', 'got one back', 'gets one back', 'getting one back', 'one back', 'a shot back', 'shot back',
    'one more', 'one of those', 'one of these', 'in one', 'no one', 'one thing', 'for one', 'number one', 'one day', 'one shot',
    'one stroke back', 'two back', 'back to back', 'all square', 'up and down', 'up-and-down'];

  /** Small numbers as phones write them when they hear another word: only read as numbers right before a club or a putt. */
  const NUMBER_SOUNDS = { to: 2, too: 2, free: 3, tree: 3, for: 4, fore: 4, ate: 8 };

  /** Multi-word lexemes merged into single tokens (longest first). */
  const MULTI = [
    ...CORRECTION.filter(x => x.includes(' ')),
    'hole in one', 'hole in 1', 'holed my tee shot', 'holed the tee shot', 'tee shot went in', 'holed out from the tee',
    'double eagle', 'double bogey', 'double bogeyed', 'double bogied', 'triple bogey', 'triple bogeyed', 'quadruple bogey',
    'quad bogey', 'quintuple bogey', 'even par',
    'mini driver', 'flat stick', 'pitching wedge', 'gap wedge', 'approach wedge', 'sand wedge', 'lob wedge',
    'pretty sure', 'not sure', 'kind of', 'sort of', 'going to', 'going for', 'go for', 'time for', 'trying for', 'looking for', 'looking at', 'chance at', 'chance for', 'shot at', 'to win', 'to make', 'shooting for', 'playing for', 'putting for', 'chipping for', 'lining up',
    'just missed', 'barely missed', 'lipped out', 'breakfast ball', 'do over', 'free one', 'free shot', 'what if', 'that round', 'previous round', 'other round', 'another round', 'that day', 'back then', 'every time', 'most times', 'last year', 'last month', 'last round', 'did not', 'was not',
    'correct that', 'i mean', 'scratch that', 'strike that', 'my bad', 'should be', 'make that', 'make it',
    'back there', 'over there', 'came from', 'walked off', 'just finished', 'just played', 'just completed', 'went back',
    'the turn', 'forgot to', 'meant to', 'second to last', 'last week', 'last time', 'other day', 'front nine', 'back nine',
    'behind us', 'where we just were', 'we were just on', 'we were on', 'one before',
    'for the course', 'warm up', 'warming up', 'driving range', 'next to', 'cart path', 'tee shot', 'bump and run', 'teed off', 'tee off', 'laid up', 'layed up',
    'in a row', 'of the day', 'this round', 'of the round', 'of my life', 'this year', 'this season',
    'get one back', 'got one back', 'gets one back', 'getting one back', 'a shot back', 'shot back', 'one stroke back',
    'one of those', 'one of these', 'back to back', 'all square', 'up and down',
    'finished with', 'ended with', 'ended up with', 'end up with', 'down for',
    'penalty stroke', 'penalty strokes', 'hey claude', 'all right', 'after that', 'and then',
    "that's right", 'thats right', 'uh huh', 'save it', 'log it', 'record it', 'sounds good', "that's it",
    'not right', "that's wrong", 'thats wrong', 'never mind', "don't save",
    'give me', 'tell me', 'remind me', 'read me', 'read back', 'read out', 'show me', 'say my', 'repeat my',
    'a couple of', 'a couple', 'couple of', 'out of bounds', 'current hole', 'this hole', 'this one', 'that hole', 'that one',
    'under par', 'over par',
    // stroke grammar (shots.js): strikes and lies said as two or more words
    'went with', 'popped up', 'snap hooked', 'duck hooked', 'turned over', 'laid the sod', 'chili dipped', 'hit behind',
    'short grass', 'first cut', 'second cut', 'primary cut', 'tall grass', 'long grass', 'thick stuff', 'sand trap', 'pot bunker',
    'dance floor', 'putting surface', 'frog hair', 'penalty area', 'to save', 'ended up', 'finished up'
  ];

  // Familiar descriptive vocabulary can accompany a fact. Unassigned words
  // outside the domain require review even when speech recognition drops case.
  const DESCRIPTORS = ['fatted','duffed','thinned','shanked','another','slow','group','ahead','time','straight','found','mistake','scrambled','take','lost','baby','today','including','went','carried','flew','rolled','tap','swing','also','wait','really','later','tap-in','course'];
  const PERIODS = ['round','day','week','season','tournament','today','this round','front nine','back nine'];
  const lowerSet = a => new Set(a.map(x => x.toLowerCase()));
  return Object.freeze({
    NUMBER_SOUNDS, TOTAL_NOUNS, SEEING: lowerSet(SEEING), UNITS, TENS, ORDINALS, TEN_ORDINALS, RESULT_NOUNS, RESULT_VERBS, ACE: lowerSet(ACE), RESULT_MODIFIED_BY: lowerSet(RESULT_MODIFIED_BY),
    CLUB_KINDS: lowerSet(CLUB_KINDS), NAMED_CLUBS, DISTANCE_UNITS, TIME_UNITS: lowerSet(TIME_UNITS),
    DESCRIPTORS: lowerSet(DESCRIPTORS), PERIODS: lowerSet(PERIODS),
    SELF: lowerSet(SELF), OTHER: lowerSet(OTHER), GROUP: lowerSet(GROUP), HEDGE: lowerSet(HEDGE), NOT_DONE: lowerSet(NOT_DONE),
    FUTURE: lowerSet(FUTURE), NEGATION: lowerSet(NEGATION), CORRECTION: lowerSet(CORRECTION), HISTORY: lowerSet(HISTORY),
    PLACE_PREPS: lowerSet(PLACE_PREPS), OBJECT_NOUNS: lowerSet(OBJECT_NOUNS), REMARK_WORDS: lowerSet(REMARK_WORDS), REMARK_PLACES: lowerSet(REMARK_PLACES), DIRECTIONS: lowerSet(DIRECTIONS), POSSESSION: lowerSet(POSSESSION), PERSON_NOUNS: lowerSet(PERSON_NOUNS), DETERMINERS: lowerSet(DETERMINERS), HYPOTHETICAL: lowerSet(HYPOTHETICAL), EVERYDAY_SOUNDS: lowerSet(EVERYDAY_SOUNDS), PERIOD: lowerSet(PERIOD), COMPARE: lowerSet(COMPARE), PRACTICE: lowerSet(PRACTICE), EMBED: lowerSet(EMBED), MULLIGAN_WORDS: lowerSet(MULLIGAN_WORDS), OFF_ROUND: lowerSet(OFF_ROUND), SOFT_BREAK: lowerSet(SOFT_BREAK),
    INTERJECTIONS: lowerSet(INTERJECTIONS), AFFIRM: lowerSet(AFFIRM), DENY: lowerSet(DENY), QUESTION_OPENERS: lowerSet(QUESTION_OPENERS),
    READ_COMMANDS: lowerSet(READ_COMMANDS), TOTAL_VERBS: lowerSet(TOTAL_VERBS), SHOT_VERBS: lowerSet(SHOT_VERBS),
    CHIP_WORDS: lowerSet(CHIP_WORDS), PUTT_WORDS: lowerSet(PUTT_WORDS), PENALTY_WORDS: lowerSet(PENALTY_WORDS),
    STREAK_AFTER: lowerSet(STREAK_AFTER), SHOT_INDEX_NOUNS: lowerSet(SHOT_INDEX_NOUNS), IDIOMS: lowerSet(IDIOMS),
    MULTI: [...new Set(MULTI.map(x => x.toLowerCase()))].sort((a, b) => b.split(' ').length - a.split(' ').length)
  });
});
