export const CLUBS = ['none','driver','2 wood','3 wood','4 wood','5 wood','7 wood','2 hybrid','3 hybrid','4 hybrid','5 hybrid','6 hybrid','2 iron','3 iron','4 iron','5 iron','6 iron','7 iron','8 iron','9 iron','pitching wedge','gap wedge','sand wedge','lob wedge','wedge','putter'];
export const SCHEMA = {type:'object', properties:{
  strokes:{type:'array', items:{type:'object', properties:{ words:{type:'string'}, kind:{enum:['swing','chip','putt','penalty','other']}, count:{enum:[1,2,3,4,5]}, club:{enum:CLUBS}, yards:{type:'integer'}}}},
  score_words:{type:'string'}, score:{enum:['none','ace','eagle','birdie','par','bogey','double bogey','triple bogey','1','2','3','4','5','6','7','8','9','10']}}};
export const PROMPT = `You turn a golfer's words into the strokes they just played, in order, as JSON.
Go through the text from start to end and add one entry for every stroke. Do not skip any. Most holes have a tee shot, one or two more swings, maybe chips, then putts.
- "words" is a short exact copy of the part of the text about that one stroke.
- kind: swing (any full shot, and shots out of sand), chip (chips and pitches), putt, penalty, other (anything that is not a stroke: the score, how far the ball is from the pin, talk).
- "two putts" is one entry with count 2. Never list the same putts twice.
- Where the ball finished ("found the green", "came up short", "in the rough") is part of that stroke, not another stroke.
- A penalty only when the words say penalty or drop. A bunker, trees or rough is not a penalty.
- yards is how far that stroke went, 0 if not said. Feet are not yards. club is "none" if not said.
- score is what they say they made on the hole ("made par", "got a five"). score_words is an exact copy of that part, "" if not said.
- Plans, questions, other people, other days and talk are not strokes.`;
const s = (words, kind, club = 'none', yards = 0, count = 1) => ({words, kind, count, club, yards});
const a = (strokes, score_words = '', score = 'none') => ({strokes, score_words, score});
export const SHOTS = [
 ['hit driver 245 down the left side and it stayed in the short grass then a 7 iron 150 pin high on the green lipped out the first and tapped in for par',
  a([s('hit driver 245 down the left side and it stayed in the short grass','swing','driver',245), s('a 7 iron 150 pin high on the green','swing','7 iron',150), s('lipped out the first and tapped in','putt','none',0,2), s('for par','other')],'for par','par')],
 ['Took a six there. Three wood 220 found the trees. Punched a five iron 90 yards back to safety. Pitching wedge 118 caught the front bunker. Blasted out with my sand wedge to eight feet. Two putts from there.',
  a([s('Took a six there','other'), s('Three wood 220 found the trees','swing','3 wood',220), s('Punched a five iron 90 yards back to safety','swing','5 iron',90), s('Pitching wedge 118 caught the front bunker','swing','pitching wedge',118), s('Blasted out with my sand wedge to eight feet','swing','sand wedge'), s('Two putts from there','putt','none',0,2)],'Took a six there','6')],
 ['my tee ball with the 5 wood went 205 in the lake one stroke penalty 6 iron 160 short of the green chipped it on one putt that was a five',
  a([s('my tee ball with the 5 wood went 205 in the lake','swing','5 wood',205), s('one stroke penalty','penalty'), s('6 iron 160 short of the green','swing','6 iron',160), s('chipped it on','chip'), s('one putt','putt'), s('that was a five','other')],'that was a five','5')],
 ['might hit three wood here, what did Tom make', a([])],
 ['eight iron 140 yards on the green 25 feet from the hole and I three putted', a([s('eight iron 140 yards on the green','swing','8 iron',140), s('25 feet from the hole','other'), s('I three putted','putt','none',0,3)])]];
export function wrap(file, sys, text) {
  const gem = /g3-/.test(file); let s;
  if (gem) { s = `<bos>`.slice(5) + `<start_of_turn>user\n${sys}\n\n${SHOTS[0][0]}<end_of_turn>\n<start_of_turn>model\n${JSON.stringify(SHOTS[0][1])}<end_of_turn>\n`; for (const [a,b] of SHOTS.slice(1)) s += `<start_of_turn>user\n${a}<end_of_turn>\n<start_of_turn>model\n${JSON.stringify(b)}<end_of_turn>\n`; return s + `<start_of_turn>user\n${text}<end_of_turn>\n<start_of_turn>model\n`; }
  s = `<|im_start|>system\n${sys}<|im_end|>\n`; for (const [a,b] of SHOTS) s += `<|im_start|>user\n${a}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n${JSON.stringify(b)}<|im_end|>\n`;
  return s + `<|im_start|>user\n${text}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`;
}
