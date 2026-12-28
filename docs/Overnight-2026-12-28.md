# Overnight, 2026-12-28: accurate data before Lake Junaluska

Branch `duet/overnight`, from `fix/clear-and-hearing` (52463f5). Nothing on `main`, the main app (`web/*.js`, `web/index.html`)
or the live site was changed. Only `web/engine/` (the sandbox) and tests.

## How to check it

```
cd tests/voice-engine && npm ci && cd ../..
node --test 'tests/voice-engine/*.test.cjs'   # 1248 pass, 1 skipped (as before), 0 fail
npm test                                       # 204 pass, 0 fail
```

## 1. Voice data saved correctly

`tests/voice-engine/misheard.test.cjs` plays 221 phrases (from `overnight/misheard.txt`) on the Lake Junaluska card, with the
same kinds of mistakes as Ben's phone logs of Dec 27 and Dec 28: clubs with yardages (60), putts with distances (71),
scores (45), finishing a hole (20) and "clear my strokes" (25). Each must end with exactly the card it names, or with the
card untouched where a question is allowed. `misheard-property.test.cjs` (fast-check) combines 15 club spellings with six
ways of writing a yardage (`150`, `1 50`, `one fifty`, `1:50`, `150 yard yards`) and five lead-ins.

Wrong numbers the first run found, all fixed:

| Said (as the phone wrote it) | Was saved | Now |
|---|---|---|
| double boogie / double bogie / triple boogie | bogey (5) | double (6) / triple (7) |
| made a part | one more putt | par |
| hit my 3 foot 200 yards | a shot of 200 with "3 feet to the pin", no club | 3 Wood 200 |
| I hit my 3 would 2:15 / driver 3:10 | 3 Wood 2 yards / Driver 3 yards | 215 / 310 |
| 9 iron 140 no wait 8 iron 140 | two strokes | 8 Iron 140 |
| seven iron 150 actually 160 | 150 | 160 |
| driver 25, 7 iron 15 | saved as heard | read back first ("Driver 25 on hole 1?") |
| 8 foot putt missed, tapped in | one putt (the tap-in dropped) | two putts |
| put it to 3 feet from 30 | two putts, the second from 30 | one putt from 30 that left 3 |
| I'm done with this hole (no putt yet) | offered "Eagle, 2. Is that right?" | asks what was made |
| to putts from 30 and 3 | last putt not marked made | two putts |
| I hit my gap which 1:31 | held "shot 31" | Gap Wedge 131 |
| birdie putt from 12 feet missed (then "tapped in for par") | birdie saved, and the tap-in scored the next hole | putt missed; par on this hole |
| left my birdie putt 2 feet short / my birdie putt went 3 feet past | birdie saved | putt missed |
| putt from 2 5 feet | two putts, from 2 and from 5 | one putt from 25 |
| first putt from 160 feet | saved | read back first |
| 30 foot putt missed, said twice | a second putt from 30 | read back first ("Another putt, 2 in all?") |

Left as it was, on purpose: a score said that is higher than the strokes logged is saved (the score is what Ben said); the
report lists the strokes that are missing.

## 2. After-round report (`web/engine/report.js`, shown in `demo.html`)

Score against par, front and back nine (only holes scored, against their own par), fairways, greens in regulation, putts,
three-putts, average distance for each club with its count and range, and a list of what is missing. Every rate shows its
count ("7 of 10 (70%)"). Rules, so nothing is guessed:

- Putts for a hole are known when it ends with a putt that went in, or its logged strokes add up to its score and end with a putt.
- Green in regulation: score minus putts against par minus two, only where putts are known and the strokes do not exceed the score.
- Fairway: the tee shot on a par 4 or 5, only when where it finished was said.
- Club averages: counted strokes with a distance; mulligans are not strokes; strokes with no distance are counted beside them.

## 3. Putting (`web/engine/putting.js`)

Make % by distance and lags within 3 ft are kept, now for this round and for all rounds on the phone apart, plus three-putts by
first-putt distance. A putt counts as made only when said, or when it ended a hole whose strokes add up to its score. On a hole
with strokes missing it counts nowhere, and the page says how many putts were left out and why.

## 4. Full 18

`demo-page.test.cjs` runs the page itself (its scripts and inline code, in Node with a stand-in for the browser): a full 18 at
Lake Junaluska from `overnight/junaluska-round.json`, reloaded after the tee shot on hole 8, and every number in the report and
the putting tables compared with a hand count written out in the test. Par and yards in `rounds.js` match GolfPass's scorecard.

Not checked: how the page looks on a phone. That needs a real browser, which is not installed here.
