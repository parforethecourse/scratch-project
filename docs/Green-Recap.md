# Green recap: tell the hole once, and the score is counted

Branch `claude/green-recap`, from `duet/overnight` at 825f719. Sandbox only (`web/engine/`). Not merged, not published.

## What Ben asked for (2026-12-28)

> My phone will be on my bag or cart. I go to the green, finish the hole, then go back and say what happened, like "2 putts, first
> from 20 feet then made a 3' to end the hole". It should track how many strokes and auto give me a score and not ask me to enter one.

Before this change that exact sentence saved nothing ("I didn't get that one"), and "first putt was 20 feet, then made it from 3"
saved **one putt made from 20 feet**.

## What it does now

1. The recap is read whole, in many wordings (`tests/voice-engine/green-recap.txt`).
2. When the ball is in, the strokes logged are the score. It is saved, said with every stroke in it, and play moves on:
   "Par, 4 on hole 1: Driver 240, Gap Wedge 60, 2 putts, missed from 20, made from 3. Saved. Now on hole 2."
3. A recap is never answered with "enter a score". It asks for a **yes or no** only when the count may be wrong:

| Reason | Example |
| --- | --- |
| Distances stop more than 50 yards short of the hole | driver 240 and two putts on a 300-yard hole |
| Nothing but putts was told | two putts, no shots |
| Two or more under par | driver 300, made a 12 footer |
| Water or out of bounds and no penalty | driver in the water, wedge, two putts |
| The last putt was not said to go in | first from 20, second from 3 |
| Same club twice, and "was that a mulligan?" went unanswered | lob wedge, lob wedge, two putts |

4. "No", then the missing shot ("gap wedge 60"): it goes before the putts and the hole is counted again.
5. If the yes or no is never answered and the next shot is told, the count is saved and play moves on. Not when a shot looks left out.
6. "Par" or "bogey" said out of habit right after is about the hole just played. A different score is read back first.
7. One "undo" takes back the score and the putts together.

`autoScore: true` turns this on. The sandbox page sets it. The engine default is off, so the older tests still check the older contract.

## Fixed from the QA of duet/overnight

| Said | Was | Now |
| --- | --- | --- |
| driver 250 fairway, no wind, 7 iron 150 | 7 Iron only | both shots |
| driver 250 no penalty, 7 iron 150 | 7 Iron and a penalty | both shots |
| driver 215 actually 85 | Driver 85 | asked |
| driver 240 make that 3 wood | 3 Wood, no distance | 3 Wood 240 |
| driver 240, then "it was 230" / "it went 230" | asked for a score | Driver 230 |
| driver 240, then "that was a 3 wood" | two strokes | 3 Wood 240 |
| lob wedge went 20 | score of 20 | Lob Wedge 20 |
| 180 with my driver, 150 yards with my 7 iron | no distance | with the distance |
| 7 iron 50, 5 iron 75, driver 75 | saved as heard | the shot counts, the distance is asked |
| double par | par | 8 on a par 4 |
| took two shots to get out of the bunker | eagle | asked |
| had a look at birdie | birdie | no score |
| report: strokes missing, only the last putt told | 1 putt, green missed | putts and green left out |
| report: 7 iron in the fairway, no tee shot told | fairway hit | left out |

## Known limits

- "I hit it in the water driver 220" is still two strokes, and "lost my ball driver, hit 3 wood 200" still drops the driver. Ben does not describe conditions, so these were left.
- A forgotten chip cannot be detected. The score is said with every stroke so it can be heard.
- When the hole looked short of a shot, the yes or no went unanswered, and the next tee shot is told, the app cannot know which hole that shot is on. It keeps the shot and asks. In this one case it may still ask "What did you finish with on hole 1?".
- Silent saving (Ben, 2026-12-27) is not built.

## Tests changed on purpose

- `overnight/misheard.txt` line 163: 9 iron 40 became 9 iron 60, because 9 iron 40 is now asked about.
- `demo-page.test.cjs`: hole 18 is scored 4 from its strokes, so "bogey" is asked about and the test taps Yes.
