# Bulk chip and putt logging: handoff notes

2026-12-31. **Design only. No parser, page change or test has been written.** Work stopped when Ben gave the practice section to Duet.
Branch `claude/practice-sets`, made from `claude/round-day-check` at 9875bf0. Main (7065a91) has the same `web/engine/` files plus
`airpods-test.html`. `claude/own-play` is older. Baseline here: 1411 engine tests pass.

## What Ben asked for
One memo describes a whole set: how many, from where, club, shot style, result. His words, which are examples and not the target:
- "Chipped 10 20' with sandwedge my approach was higher and soft not a mump and run. 5/20 were within 5 ft"
- "hit 20 putts from 5' made 18"

"10 20'" is 10 chips from 20 feet. "Mump and run" is bump and run. "5/20" does not match 10 chips, so that one needs one short question.
Each practice session also ends in one summary of good, bad and what to improve, together with the SC4 Pro shots.

## What the round engine does with these today (run on this branch)
| Said during a round | Result |
| --- | --- |
| "hit 20 putts from 5' made 18" | asks "What did you make on hole 1?" |
| Ben's chip example | **holds a shot and a chip on hole 1** |
| "chipped 10 from 20 feet with my sand wedge, 5 inside 5 feet" | "I didn't get that one" |
| "made 18 of 20 from 5 feet" | asks which hole the 18 was on |
| "I took 8 putts" | saves 8 putts on the hole (must keep working) |
| "start practice", "back to my round" | ignored |

So practice must be recognised before the words reach the round engine.

## Stored format, proposed by the launch monitor thread (`claude/launch-insights`) and accepted here
localStorage `scratch.practice-sets.v1` = `{version:1, sets:[...]}`. It is the app's existing drill record
(`practiceSessions[].drills` in `web/core.js`) plus optional fields. The summary page only reads it.
- `id`, `date` (local YYYY-MM-DD), `kind` "Putting" / "Chipping" / "Bunker", `attempts`, `success`, `distance`, `unit` "ft" / "yd",
  `radius` (feet), `club` ("SW"), `flight` "high" / "low", `note` (the raw words).
- Putts: `success` means holed when `radius` is null. Lag putts can have a radius. Chips and bunker: `success` is the count inside `radius`.
- Optional extras: `holed`, `onGreen`, `upDown`, `close:[{count,radius}]`, `distances:[...]` when one set covers several, `approx`, `at`.
- Anything not said is null, never guessed.

## Design choices, not built and not decided by Ben
- Practice mode, switched by voice or a button. In it nothing can touch a hole or score. In a round, a set of 7 or more with chips or
  putts named asks once whether it was practice.
- Give every number a role (attempts, made, missed, inside, distance, radius, club). A number with no role is read back, not dropped.
- Ask one short question for: a missing count, chips or putts unknown, 5 of 20 against 10, made more than hit, made plus missed not adding up.
- A missing result or distance is saved as not said. "Made 18" right after a set fills it in. "Actually 17" corrects it.

## Cases worth testing
- Several sets in one memo; ladders ("10 each from 3, 6 and 9 feet, made 10, 8 and 5"); a total followed by its parts.
- "20 putts from 5 and 10 feet": at each distance, or in all?
- Speech run together: "1020 foot chips"; "25 footers" may be 20 five-footers or putts from 25 feet.
- Misses instead of makes, all / none / half / percent, "18 or 19", "18, no, 17".
- "Not a bump and run" does not by itself mean high.
- Other people, plans, questions, minutes, break in inches, and club numbers must not become counts.
