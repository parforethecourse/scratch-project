// QA-008 unseen sequences. Expected cards were written before the first run.
// normal:true = wording a golfer would use in an ordinary round; otherwise it takes unusual wording or timing.
const { seed } = require('./second-harness.cjs');
const D = 'Hit my driver', B = 'Made bogey', P = 'I made par';
const upto = (n) => ({ cursor: n + 1, init: seed(n) });
const seq = (group, id, normal, turns, opts = {}) => ({ group, id, normal, turns, ...opts });
// one-turn helper on an open hole 3 after two scored holes with a driver already on it
const one = (group, normal, text, after = '=', askOk = false) => ({ group, id: text, normal, cursor: 3, init: c => { seed(2)(c); if (/over-block/.test(group)) c.holeData[3].shots = [{ club: 'Driver' }]; }, turns: [[text, after, askOk]] });
const S = [];

// ------------------------------------------------------------------ 1. authority
S.push(
  seq('1 authority', 'score alone after closed hole question then no then putts', false, [[B, '1:5'], ['Birdie on hole one', '=', true], ['no', '='], [D, '1:5; 2:D'], ['two putts', '1:5; 2:D p2']]),
  seq('1 authority', 'mulligan question answered by the score', true, [[D, '1:D'], [D, '=', true], ['Bogey', '1:5 D,D']]),
  seq('1 authority', 'same iron twice, question ignored, score', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['Seven iron', '=', true], [B, '1:5 D,7I,7I']]),
  seq('1 authority', 'same iron twice, question ignored, next shot', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['Seven iron', '=', true], ['Sand wedge', '1:D,7I,7I,SW'], [B, '1:5 D,7I,7I,SW']]),
  seq('1 authority', 'mulligan question then right then score (QA-007 sequence)', true, [[D, '1:D'], [D, '=', true], ['right', '=', true], [B, '1:5 D,D']]),
  seq('1 authority', 'two putts said right after the score', true, [[D, '1:D'], [B, '1:5 D'], ['Two putts', '=', true], [D, '1:5 D; 2:D']]),
  seq('1 authority', 'three putted said right after the score', true, [[D, '1:D'], ['Double bogey', '1:6 D'], ['I three putted', '=', true]]),
  seq('1 authority', 'driver after irons ignored then shot', true, [['Hit seven iron', '1:7I'], [D, '=', true], ['Hit my eight iron', '1:7I; 2:D,8I', true]]),
  seq('1 authority', 'next hole question: yes then number', true, [['Hit nine iron', '1:9I'], [D, '=', true], ['yes', '=', true], ['a five', '1:5 9I; 2:D']]),
  seq('1 authority', 'next hole question: yes, par', true, [['Hit nine iron', '1:9I'], [D, '=', true], ['yeah I made par', '1:4 9I; 2:D']]),
  seq('1 authority', 'next hole question: no', true, [['Hit nine iron', '1:9I'], [D, '=', true], ['no', '1:9I,D']]),
  seq('1 authority', 'next hole question, no same hole, then score', true, [['Hit nine iron', '1:9I'], [D, '=', true], ['no still on this one', '1:9I,D'], [B, '1:5 9I,D']]),
  seq('1 authority', 'next hole question, partner score', true, [['Hit nine iron', '1:9I'], [D, '=', true], ['Dave made par', '=']]),
  seq('1 authority', 'named result for skipped hole, play goes on', false, [['Hit nine iron', '1:9I'], [D, '=', true], ['bogey on hole two', '1:9I; 2:5 D'], ['Hit my three wood', '1:9I; 2:5 D; 3:3W', true]]),
  seq('1 authority', 'close question then other hole result', false, [['Hit nine iron', '1:9I'], [D, '=', true], ['yes', '=', true], ['I made a six on hole three', '1:9I; 3:6', true]]),
  seq('1 authority', 'round complete, unnamed everything', true, [[P, '1:4; 2:4; 3:4; 4:4; 5:4; 6:4; 7:4; 8:4; 9:4'], [D, '='], ['two putts', '='], ['I chipped', '='], ['Into the bunker', '='], ['bogey', '='], ['yes', '='], ['breakfast ball', '=']], upto(8)),
  seq('1 authority', 'round complete, no then shot', false, [[P, '1:4; 2:4; 3:4; 4:4; 5:4; 6:4; 7:4; 8:4; 9:4'], ['bogey on nine', '=', true], ['nope', '='], ['Hit my putter', '=']], upto(8)),
  seq('1 authority', 'starting on hole five', true, [["We're starting on hole five", '=', true], [D, '5:D']]),
  seq('1 authority', 'skip a hole then play', true, [[P, '1:4'], ["We're skipping hole two", '=', true], [D, '1:4; 3:D', true], [P, '1:4; 3:4 D', true]]),
  seq('1 authority', 'on hole four now, driver', true, [[P, '1:4'], ["On hole four now, hit driver", '1:4; 4:D'], ['seven iron', '1:4; 4:D,7I', true], [B, '1:4; 4:5 D,7I', true]]),
  seq('1 authority', 'late putts captured before advance', false, [[B, '1:5'], [{ text: 'two putts', cursorAtCapture: 1 }, '=', true]]),
  seq('1 authority', 'late chip captured before advance', false, [[B, '1:5'], [{ text: 'I chipped', cursorAtCapture: 1 }, '=', true]]),
  seq('1 authority', 'late score captured before advance', false, [[B, '1:5'], [{ text: 'I made par', cursorAtCapture: 1 }, '=', true], ['no', '=']]),
  seq('1 authority', 'late remark captured before advance', false, [[B, '1:5'], [{ text: 'Into the bunker', cursorAtCapture: 1 }, '=']]),
  seq('1 authority', 'hedged par, silence, late yes', false, [['I think I made par', '=', true], [{ silent: 120000 }, '='], ['yes', '=']]),
  seq('1 authority', 'hedged par then new shot then yes', false, [['I think I made par', '=', true], [D, '1:D'], ['yes', '=']]),
  seq('1 authority', 'hedged par, partner says yes his', false, [['I think I made par', '=', true], ['yeah he did', '=', true]]),
  seq('1 authority', 'hedged par, no it was a six', true, [['I think I made par', '=', true], ['no it was a six', '1:6']]),
  seq('1 authority', 'which hole question ignored', false, [[B, '1:5'], ['Actually make that a six', '=', true], [D, '1:5; 2:D'], ['hole one', '=']]),
  seq('1 authority', 'correction answered with hole', true, [[B, '1:5'], ['Actually that was a six', '=', true], ['hole one', '1:6']]),
  seq('1 authority', 'correction answered with "the last one"', true, [[B, '1:5'], ['Actually that was a six', '=', true], ['the last one', '1:6', true]]),
  seq('1 authority', 'shots on closed hole named', false, [[B, '1:5'], ['I hit seven iron on hole one', '1:5 7I', true]]),
  seq('1 authority', 'hinted hole then shot', false, [[B, '1:5'], ['Hole one', '='], [D, '1:5; 2:D']]),
  seq('1 authority', 'out of range hole', false, [['I made par on hole twelve', '=', true], [D, '1:D']]),
  seq('1 authority', 'pick up question ignored then score', true, [['two putts', '1:7I,7I,7I,7I,7I p2'], ['I chipped', '1:7I,7I,7I,7I,7I p2 c1', true], ['snowman', '=', true], ['I made an eight', '1:8 7I,7I,7I,7I,7I p2 c1']], { init: c => { c.holeData[1].shots = Array.from({ length: 5 }, () => ({ club: '7 Iron' })); } }),
  seq('1 authority', 'pick up', true, [['I chipped', '1:7I,7I,7I,7I,7I,7I,7I c1', true], ['pick up', '=', true], ['nine', '1:9 7I,7I,7I,7I,7I,7I,7I c1']], { init: c => { c.holeData[1].shots = Array.from({ length: 7 }, () => ({ club: '7 Iron' })); } })
);

// ------------------------------------------------------------------ 2. context: nothing here is Ben's shot or score
const ctxOther = ['Dave hit driver', 'Tom hit a seven iron', 'My buddy hit driver into the trees', 'You made par', 'You hit driver right', 'Nice par Mike', 'Good birdie Dave',
  'Mike with a birdie', 'Sarah had a six', 'He got a five', 'They took a mulligan', 'My son made his first par', 'The guy on TV made eagle', 'Those guys made bogey', 'Mike two putted',
  'The old man over there made birdie', 'Dave is using his three wood', 'That was a great par by Mike', 'Put Dave down for a five', 'Dave chipped in', 'Your driver went right', 'A guy at work made a hole in one'];
const ctxPast = ['Last year I made birdie here', 'I birdied this hole last summer', 'When I was a kid I shot a five here', 'On Saturday I made par here', 'I used to hit driver here', 'I hit driver here last time',
  'Back in college I hit seven iron', 'In the tournament I made bogey here', 'I made par here in June', 'Two weeks ago I hit driver', 'One time I made eagle here', 'I birdied it the day we played with Tom', 'Remember when I made birdie here', 'I once made an eagle'];
const ctxPlan = ["I'm gonna hit driver", 'Thinking seven iron', 'Let me hit seven iron', "I'll hit my seven iron", 'Planning on eight iron', 'Probably a nine iron from here', "It's a seven iron from here", 'Driver or three wood', 'I need par here',
  'Par would be nice', 'Hoping for par', 'I can reach with a three wood', 'About to hit seven iron', 'Going with the eight iron', 'Seven iron should do it', 'Maybe a sand wedge', 'I might hit three wood', 'Smooth nine iron here I guess', "Let's make a par", 'Time for a birdie'];
const ctxWish = ['I wish I made par', "If only I'd made par", 'Should have hit seven iron', 'Would have been a birdie', 'If I two putt I make bogey', 'I should have used my three wood', 'That could have been a par', "I'd love a par", 'Shoulda been a seven iron', 'Wish I had hit nine iron'];
const ctxOwn = ['My driver is five years old', 'I love my driver', 'My seven iron is my favorite club', 'I got a new putter', 'This is my new three wood', "Where's my seven iron", "I'm getting fitted for a driver", 'My driver has a loose head',
  'I left my sand wedge on the last hole', 'My driver grip is worn', 'Hand me the seven iron', 'My buddy sold me a driver', 'Driver is the hardest club to hit', 'My sand wedge is in the cart', 'Have you seen my nine iron', 'I got my driver on sale', 'I carry a five wood', 'Clean my seven iron please', 'I paid 500 for this driver', 'My three wood is better than my driver'];
for (const [list, normal] of [[ctxOther, true], [ctxPast, true], [ctxPlan, true], [ctxWish, true], [ctxOwn, true]]) for (const t of list) S.push(one('2 context', normal, t));

// ------------------------------------------------------------------ 3. sound-alikes and double meanings
for (const t of ['I saw an eagle', "There's an eagle over there", 'We just saw an eagle', 'I had an eagle on my shirt', 'I had a double whiskey', "I'll have a double", 'I got a double cheeseburger', 'Make it a double',
  'I got two beers', 'I had three beers', 'I got two kids', 'I had four tacos', 'I took five minutes', 'I got a five dollar beer', 'I made five bucks', 'I shot three ducks', 'The cart driver is crazy', 'My Uber driver was late', 'The bus driver got lost', 'I need a screwdriver',
  'I had chips', 'I had some chips', 'Pass the chips', 'I ate two chips', 'Chips and salsa', 'I drive a hybrid', 'My car is a hybrid', 'I have a rescue dog', 'Got a rescue dog', 'I had a wedge salad', 'I got a wedge of lemon', "That's par for the course", 'Par for the course',
  'I doubled my bet', 'I tripled my money', 'I got a part time job', 'I got a park pass', 'I did my part', 'I got a bar of chocolate', 'I had a pint', 'I got a parking ticket', 'I got a bug bite', 'I got a bagel', 'I had a bagel', 'I got a burger', 'I got a birthday coming up', 'I got a purse', 'I made a pie', 'I made a bed', 'I got a penalty at work',
  'I putter around the house', 'He pitched the idea', 'The pitch was loud', 'I got an ace bandage', 'I have two irons in the fire', 'Knock on wood', 'I got a pet beagle', 'I got a boggle game', 'I had a pair of eights', 'I got a flat', 'My phone is at 7 percent', 'I shot 85 last week', 'I got 3 would you like a beer', 'I had 5 would you believe', 'I got a peer review'])
  S.push(one('3 sound-alike', !/pair|boggle|bandage|peer|beagle|screwdriver/.test(t), t));

// ------------------------------------------------------------------ 4. history
S.push(
  seq('4 history', 'full hole narrated then score', true, [[D, '1:D'], ['Seven iron short of the green', '1:D,7I'], ['Chipped on', '1:D,7I c1'], ['Two putts', '1:D,7I p2 c1'], ['Bogey', '1:5 D,7I p2 c1']]),
  seq('4 history', 'several clubs in one sentence', true, [['Driver, seven iron, sand wedge', '1:D,7I,SW'], ['Two putts for a bogey', '1:5 D,7I,SW p2']]),
  seq('4 history', 'several clubs no commas', true, [['I hit driver then seven iron then a wedge', '1:D,7I,W'], ['Made par', '1:4 D,7I,W']]),
  seq('4 history', 'clubs and chip in one sentence', true, [['I hit driver, seven iron and then chipped', '1:D,7I c1'], ['Chipped again', '1:D,7I c2']]),
  seq('4 history', 'putt then another putt', true, [[D, '1:D'], ['One putt', '1:D p1'], ['Another putt', '1:D p2']]),
  seq('4 history', 'missed the putt then tapped in', true, [[D, '1:D'], ['Missed the putt', '='], ['Two putts', '1:D p2']]),
  seq('4 history', 'penalty single then again', true, [[D, '1:D'], ['One penalty stroke', '1:D x1'], ['Another penalty stroke', '1:D x2']]),
  seq('4 history', 'took a penalty', true, [[D, '1:D'], ['Took a penalty', '1:D x1'], ['Made a six', '1:6 D x1']]),
  seq('4 history', 'mulligan yes', true, [[D, '1:D'], [D, '=', true], ['yes', '1:D,D*'], ['Nine iron', '1:D,D*,9I'], ['Two putts', '1:D,D*,9I p2'], [P, '1:4 D,D*,9I p2']]),
  seq('4 history', 'mulligan yep it was', true, [[D, '1:D'], [D, '=', true], ['yep it was', '1:D,D*'], ['Par', '1:4 D,D*']]),
  seq('4 history', 'mulligan no', true, [[D, '1:D'], [D, '=', true], ['no', '1:D,D'], ['Double', '1:6 D,D']]),
  seq('4 history', 'mulligan no I sliced it', true, [[D, '1:D'], [D, '=', true], ['no I just hit it again', '1:D,D']]),
  seq('4 history', 'took a mulligan said alone then driver', true, [[D, '1:D'], ['Taking a mulligan', '='], [D, '1:D,D*', true]]),
  seq('4 history', 'that was a mulligan after', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['That was a mulligan', '1:D,7I*', true]]),
  seq('4 history', 'mulligan with a different club', true, [[D, '1:D'], ['Took a mulligan with my three wood', '1:D,3W*'], [B, '1:5 D,3W*']]),
  seq('4 history', 'mulligan then second longer club', false, [[D, '1:D'], [D, '=', true], ['mulligan', '1:D,D*'], [D, '1:D,D*', true], ['mulligan', '1:D,D*,D*'], [P, '1:4 D,D*,D*'], [{ undo: 1 }, '1:D,D*,D*'], [{ undo: 1 }, '1:D,D*'], [B, '1:5 D,D*']]),
  seq('4 history', 'undo a chip', true, [['I chipped', '1:c1'], ['I chipped', '1:c2'], [{ undo: 1 }, '1:c1'], [P, '1:4 c1']]),
  seq('4 history', 'spoken undo', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['Undo that', '1:D', true]]),
  seq('4 history', 'spoken scratch that', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['Scratch that', '1:D', true]]),
  seq('4 history', 'club correction', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['I mean eight iron', '1:D,8I', true]]),
  seq('4 history', 'no it was an eight iron', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['No it was an eight iron', '1:D,8I', true]]),
  seq('4 history', 'undo the score twice and rescore', true, [[D, '1:D'], [B, '1:5 D'], [{ undo: 1 }, '1:D'], ['Double bogey', '1:6 D'], [D, '1:6 D; 2:D']]),
  seq('4 history', 'targeted undo of shot under a score', false, [[D, '1:D'], ['Nine iron', '1:D,9I'], [B, '1:5 D,9I'], [{ undo: 1, turn: 1 }, '='], [{ undo: 1 }, '1:D,9I'], [{ undo: 1 }, '1:D'], [P, '1:4 D']]),
  seq('4 history', 'targeted undo of hole 1 score while on 3', false, [[B, '1:5'], [P, '1:5; 2:4'], [D, '1:5; 2:4; 3:D'], [{ undo: 1, turn: 0 }, '2:4; 3:D'], ['I made a six on hole one', '1:6; 2:4; 3:D'], [B, '1:6; 2:4; 3:5 D']]),
  seq('4 history', 'targeted undo of hole 1 score right after 1', false, [[B, '1:5'], ['par on hole three', '1:5; 3:4'], [{ undo: 1, turn: 0 }, '3:4'], [P, '1:4; 3:4'], [P, '1:4; 2:4; 3:4'], [D, '1:4; 2:4; 3:4; 4:D']]),
  seq('4 history', 'undo held shots batch', false, [['Nine iron', '1:9I'], [D, '=', true], ['yes I made par', '1:4 9I; 2:D'], [{ undo: 1 }, '1:9I'], [B, '1:5 9I']]),
  seq('4 history', 'replace a score with fewer strokes than stats', false, [['Driver, seven iron', '1:D,7I'], ['Two putts for par', '1:4 D,7I p2'], ['Change hole one to a two', '=', true]]),
  seq('4 history', 'three putts for double then fix putts', true, [['Double bogey with three putts', '1:6 p3'], ['Change hole one to two putts', '1:6 p2', true]]),
  seq('4 history', 'putter by name then count', false, [['Hit my putter', '1:p1'], ['Hit my putter', '1:p2'], ['Two putts', '1:p2'], [P, '1:4 p2']]),
  seq('4 history', 'chip in one sentence with putts', true, [['Chipped and two putted', '1:p2 c1'], ['Bogey', '1:5 p2 c1']]),
  seq('4 history', 'chip then putts then chip count', true, [[D, '1:D'], ['I chipped twice', '1:D c2'], ['Two putts', '1:D p2 c2'], ['Bogey', '1:5 D p2 c2']]),
  seq('4 history', 'narrated total read back', true, [['Driver, nine iron, two putts', '=', true], ['yes four', '1:4 D,9I p2']]),
  seq('4 history', 'narrated total read back, plain yes', true, [['Driver, nine iron, two putts', '=', true], ['yes', '=', true], ['yes four', '1:4 D,9I p2']]),
  seq('4 history', 'narrated total ignored, score said', true, [['Driver, nine iron, two putts', '=', true], ['Par', '1:4 D,9I p2']]),
  seq('4 history', 'split narration then score', true, [[D, '1:D'], ['Nine iron on the green, two putts', '=', true], ['par', '1:4 D,9I p2']])
);

// ------------------------------------------------------------------ 5. over-blocking: every one is a REAL report
const real = (text, after, ask = false) => S.push(one('5 over-block', true, text, '1:4; 2:4; ' + after, ask));
for (const [t, a] of [
  ["I can't believe I made par", '3:4 D'], ['Can you believe it I made birdie', '3:3 D'], ["Can't believe it, birdie", '3:3 D'], ['How about that, birdie', '3:3 D'], ['What a putt, made par', '3:4 D'], ['Finally made a par', '3:4 D'],
  ['Can you put me down for a five', '3:5 D'], ['Put me down for a six', '3:6 D'], ['Can you mark me down for bogey', '3:5 D'], ["I'll take a bogey", '3:5 D'], ['Not bad, par', '3:4 D'], ['Same as last time, bogey', '3:5 D'], ['Better than last time, I made par', '3:4 D'],
  ['Unlike yesterday I made par', '3:4 D'], ['I usually bogey this one but I made par', '3:4 D'], ['I always struggle here but I made par', '3:4 D'], ['Dave made bogey and I made par', '3:4 D'], ['Dave made par. I made bogey', '3:5 D'], ['The group ahead was slow but I made par', '3:4 D'],
  ['He got a six I got a five', '3:5 D'], ['Dave beat me, I had a six', '3:6 D'], ['My buddy made par, I made double', '3:6 D'], ["That's a bogey for me", '3:5 D'], ['Bogey for me, par for Dave', '3:5 D'], ['Tapped in for par', '3:4 D'], ['Lipped out, bogey', '3:5 D'],
  ['Missed the putt, bogey', '3:5 D'], ['Just missed birdie, tapped in for par', '3:4 D'], ['Lost my ball, made double', '3:6 D'], ['Lost a ball and made a seven', '3:7 D'], ['Went in the water, made a six', '3:6 D'], ['Boogie', '3:5 D'], ['I got a boogie', '3:5 D'], ['Got a birdy', '3:3 D'], ['I made a bogie', '3:5 D'],
  ['Hit my new seven iron', '3:D,7I'], ['Hit my old nine iron', '3:D,9I'], ['I love this seven iron, hit it great', '3:D,7I'], ['Found the green with my nine iron', '3:D,9I'], ['Found the bunker with a seven iron', '3:D,7I'], ['Left it short with the eight iron', '3:D,8I'], ['I left my seven iron short', '3:D,7I'], ['Lost my seven iron right', '3:D,7I'], ['Lost it right with the five iron', '3:D,5I'],
  ['Forgot to tell you I hit seven iron', '3:D,7I'], ['I had 150 left so I hit seven iron', '3:D,7I'], ['Like always I hit seven iron', '3:D,7I'], ['The group ahead is slow, I hit seven iron', '3:D,7I'], ['Dave hit eight iron and I hit nine iron', '3:D,9I'], ['Dave hit driver, I hit seven iron', '3:D,7I'], ['Had to hit seven iron', '3:D,7I'],
  ['I wanted a draw but hit a seven iron', '3:D,7I'], ['Supposed to be a nine iron but I hit eight iron', '3:D,8I'], ['Seven iron, pured it', '3:D,7I'], ['Chunked my seven iron', '3:D,7I'], ['Seven iron left of the green', '3:D,7I'], ['Seven iron to the back of the green', '3:D,7I'], ['Seven iron over the green', '3:D,7I'],
  ['Took seven iron', '3:D,7I'], ['Went with the seven iron', '3:D,7I'], ['That was a seven iron', '3:D,7I'], ['Used the sand wedge from the bunker', '3:D,SW'], ['Punched out with a five iron', '3:D,5I'], ['Seven iron from 150', '3:D,7I'], ['Seven iron 150', '3:D,7I'], ['Seven iron again', '3:D,7I'], ['Hit seven iron, want another beer', '3:D,7I'],
  ['Two putted', '3:D p2'], ['Three putts, brutal', '3:D p3'], ['I two putted like always', '3:D p2'], ['Chipped it close', '3:D c1'], ['Chipped onto the green', '3:D c1'], ['Pitched it to ten feet', '3:D c1']
]) real(t, a);

// ------------------------------------------------------------------ 6. ordinary rounds (question rate)
S.push(
  seq('6 rounds', 'round A: short talker', true, [[D, '1:D'], ['Seven iron', '1:D,7I'], ['Two putts', '1:D,7I p2'], ['Par', '1:4 D,7I p2'], ['Three wood', '1:4 D,7I p2; 2:3W'], ['Nine iron', '1:4 D,7I p2; 2:3W,9I'], ['Chip', '1:4 D,7I p2; 2:3W,9I c1'], ['Two putts', '1:4 D,7I p2; 2:3W,9I p2 c1'], ['Bogey', '1:4 D,7I p2; 2:5 3W,9I p2 c1'],
    ['Eight iron', '1:4 D,7I p2; 2:5 3W,9I p2 c1; 3:8I'], ['Three putts', '1:4 D,7I p2; 2:5 3W,9I p2 c1; 3:8I p3'], ['Bogey', '1:4 D,7I p2; 2:5 3W,9I p2 c1; 3:4 8I p3']], { par4: false }),
  seq('6 rounds', 'round B: storyteller', true, [['Alright first tee, hit driver down the middle', '1:D'], ['Man it is hot today', '='], ['Hit a seven iron just short of the green', '1:D,7I'], ['Chipped up to about six feet', '1:D,7I c1'], ['Dave is in the water again', '='], ['Made the putt for par', '1:4 D,7I c1'],
    ['Pulled my driver left into the trees', '1:4 D,7I c1; 2:D'], ['Punched out with a five iron', '1:4 D,7I c1; 2:D,5I'], ['Hit wedge onto the green', '1:4 D,7I c1; 2:D,5I,W'], ['Two putted for bogey', '1:4 D,7I c1; 2:5 D,5I,W p2'], ['You want a beer', '='], ['Hit six iron on the par three, found the bunker', '1:4 D,7I c1; 2:5 D,5I,W p2; 3:6I'], ['Blasted out with the sand wedge', '1:4 D,7I c1; 2:5 D,5I,W p2; 3:6I,SW'], ['Two putts for a bogey', '1:4 D,7I c1; 2:5 D,5I,W p2; 3:4 6I,SW p2']], { par4: false }),
  seq('6 rounds', 'round C: score only with chatter', true, [['I made a five on the first', '1:5'], ['Dave had a six', '='], ['These greens are slow', '='], ['Got a par', '1:5; 2:4'], ['What time is it', '='], ['I shot a four on that one', '1:5; 2:4; 3:4', true], ['Six for me', '1:5; 2:4; 3:4; 4:6'], ['Nice shot Mike', '='], ['Ended up with a five', '1:5; 2:4; 3:4; 4:6; 5:5'], ['Par again', '1:5; 2:4; 3:4; 4:6; 5:5; 6:4']], { par4: false }),
  seq('6 rounds', 'round D: struggling', true, [['Topped my driver', '1:D'], ['Hit three wood', '1:D,3W'], ['Seven iron into the bunker', '1:D,3W,7I'], ['Sand wedge still in the bunker', '1:D,3W,7I,SW'], ['Sand wedge out', '1:D,3W,7I,SW', true], ['no', '1:D,3W,7I,SW,SW'], ['Two putts', '1:D,3W,7I,SW,SW p2'], ['Triple', '1:7 D,3W,7I,SW,SW p2'], ['Driver out of bounds', '1:7 D,3W,7I,SW,SW p2; 2:D'], ['Hit another driver', '=', true], ['no that one counts', '1:7 D,3W,7I,SW,SW p2; 2:D,D'], ['Hybrid up the fairway', '1:7 D,3W,7I,SW,SW p2; 2:D,D,H'], ['Pitching wedge on', '1:7 D,3W,7I,SW,SW p2; 2:D,D,H,PW'], ['Made a seven', '1:7 D,3W,7I,SW,SW p2; 2:7 D,D,H,PW']]),
  seq('6 rounds', 'round E: score then detail', true, [['Par on one', '1:4'], ['Hit my driver about 250', '1:4; 2:D'], ['Eight iron to ten feet', '1:4; 2:D,8I'], ['Rolled it in for birdie', '1:4; 2:3 D,8I'], ['Heck yeah', '='], ['Five wood off the tee', '1:4; 2:3 D,8I; 3:5W'], ['Gap wedge to the fringe', '1:4; 2:3 D,8I; 3:5W,GW'], ['Putted from the fringe', '1:4; 2:3 D,8I; 3:5W,GW p1'], ['Then two more putts', '1:4; 2:3 D,8I; 3:5W,GW p3'], ['So a bogey', '1:4; 2:3 D,8I; 3:5 5W,GW p3']])
);

// ------------------------------------------------------------------ second pass: is each failure a class, not a phrase?
for (const t of ['You got a birdie', 'Nice you made par', 'You two putted', 'You chipped it close', 'You hit seven iron there', 'You had a five', 'Looks like you made bogey']) S.push(one('2 context', true, t));
for (const t of ['Grab my seven iron', 'Give me the nine iron', 'Pull the driver', 'Can I borrow your sand wedge', 'What about a seven iron', 'Looks like a nine iron to me', 'Feels like a seven iron', 'Going for birdie', 'Putting for birdie', 'Gotta make par', 'Trying to save par']) S.push(one('2 context', true, t));
const H = '1:4';
for (const [id, turns] of [
  ['moving: I am on hole four, then driver', [[P, H], ["I'm on hole four", '=', true], [D, H + '; 4:D', true], [P, H + '; 4:4 D', true]]],
  ['moving: driver on hole four', [[P, H], ['Hit my driver on hole four', H + '; 4:D'], ['Seven iron', H + '; 4:D,7I', true], [P, H + '; 4:4 D,7I', true]]],
  ['moving: back nine style start', [['Starting on number six today', '=', true], ['Driver', '6:D', true], ['Par', '6:4 D', true]]],
  ['moving: did not play hole two', [[P, H], ["We didn't play hole two", '=', true], ['Par', H + '; 3:4', true]]],
  ['moving: score hole three, then drive', [[P, H], ['Bogey on hole three', H + '; 3:5'], [D, H + '; 3:5; 4:D', true]]]
]) S.push(seq('1 authority', id, true, turns));
for (const [id, text] of [['Actually it was a six iron', 'Actually it was a six iron'], ['Sorry, six iron', 'Sorry, six iron'], ['Make that a six iron', 'Make that a six iron'], ['Not seven iron, six iron', 'Not seven iron, six iron'], ['Change that to a six iron', 'Change that to a six iron']])
  S.push(seq('4 history', 'club correction: ' + id, true, [[D, '1:D'], ['Seven iron', '1:D,7I'], [text, '1:D,6I', true]]));
for (const [id, text] of [['Take that off', 'Take that off'], ['Undo', 'Undo'], ['Delete that last shot', 'Delete that last shot'], ['Cancel that', 'Cancel that']])
  S.push(seq('4 history', 'spoken undo: ' + id, true, [[D, '1:D'], ['Seven iron', '1:D,7I'], [text, '1:D', true]]));
for (const [id, text] of [['With two putts', 'With two putts'], ['That was three putts', 'That was three putts'], ['I had two putts there', 'I had two putts there'], ['And a penalty', 'And a penalty'], ['I chipped in', 'I chipped in']])
  S.push(seq('1 authority', 'detail right after the score: ' + id, true, [[D, '1:D'], ['Double bogey', '1:6 D'], [text, '=', true]]));
for (const [t, a] of [['Chipped it to three feet', '3:D c1'], ['Chipped it up there', '3:D c1'], ['Nice little chip', '3:D c1'], ['Hit a chip shot', '3:D c1'], ['Chipped over the bunker', '3:D c1'], ['Pitched on', '3:D c1'], ['Flopped it over the bunker', '3:D c1'], ['Bladed the chip', '3:D c1'], ['Two chips', '3:D c2'], ['Putted it close', '3:D p1'], ['Lagged my putt', '3:D p1'], ['Tapped it in', '3:D p1'], ['One putted', '3:D p1'], ['Drained the putt', '3:D p1'], ['Three putt', '3:D p3'], ['Had to take a drop, one penalty', '3:D x1'],
  ['Par again', '3:4 D'], ['Another par', '3:4 D'], ['Another bogey', '3:5 D'], ['Bogey again', '3:5 D'], ['Back to back pars', '3:4 D'], ['Great par', '3:4 D'], ['Easy par', '3:4 D'], ['Ugly double', '3:6 D'], ['Par, thank god', '3:4 D'], ['Bogey, I suck', '3:5 D'], ['Made par, let us go', '3:4 D'], ['Snowman', '3:8 D'], ['I got an eight', '3:8 D'], ['Just a five', '3:5 D'], ['Five', '3:5 D'], ['Took a seven', '3:7 D']]) real(t, a);
module.exports = S;
