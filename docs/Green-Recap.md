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
5. If the yes or no is never answered and the next shot is told, the count is saved and play moves on. When a shot looks left out, the hole stays open with no score, the new shot goes on the next hole, and it says so. "Hole 1 was a 4" fills it in later.
6. "Par" or "bogey" said out of habit right after is about the hole just played, after a yes, a correction or a reload too. A different score is read back first. For a hole with only a score, say "par on hole 2".
7. One "undo" (or the Undo button) takes back the score and the recap it came from. A shot added after a "no" stays.
8. If a distance in feet was said and cannot be placed, the putts are not saved and it says which one.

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
- A gap of 26 to 50 yards at par or worse saves the score and says how many yards were told, so a forgotten chip can be heard. Under par it asks.
- "No" to the count is kept in memory only. After a reload, a missing shot has to be told with its hole.
- Silent saving (Ben, 2026-12-27) is not built.

## Tests changed on purpose

- `overnight/misheard.txt` line 163: 9 iron 40 became 9 iron 60, because 9 iron 40 is now asked about.
- `demo-page.test.cjs`: hole 18 is scored 4 from its strokes, so "bogey" is asked about and the test taps Yes.

## Codex QA of 7a9ad57, and what changed

| Finding | Now |
| --- | --- |
| Missed 20-footer saved as made | Both putts, 20 missed and 3 made. The unplaced-distance check stops the rest of that kind. |
| Two holes merged after two missed questions | A new shot is never written before the putts unless Ben said "no" first |
| Habit score on an unplayed hole after yes, correction or reload | The hole just played is read from the saved card, not from memory |
| Undo after reload or confirmation left the putts | Same: read from the saved card |
| Undo removed the recovered wedge | The wedge stays |
| Distances lost in three wordings | All three saved |
| "driver 260", two putts scored 3 | Asked, because it is under par and 40 yards short |

`tests/voice-engine/codex-qa-1228.test.cjs` holds every sequence, hole 18 with reloads, and 300 made-up three-hole stretches.

Left as it was: "I made a bogey. drive my the water lie" (older, no wrong score shown). A hole with a score of 5 and "two putts" said counts as a
missed green even with a stroke missing, because 5 minus 2 already settles it: 13 of 18 in the fixture.
