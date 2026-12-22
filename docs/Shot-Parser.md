# Shot by shot or whole-hole recap: one stroke grammar

Branch `claude/shot-parser`, on top of `claude/engine-boundaries` @ 6d9cccd. Not merged, not published.
Asked for by Ben on 2026-12-22: tell each shot as it happens, or recap the hole in one memo, and have every shot parsed.

## How it works

`web/engine/shots.js` cuts what was said into strokes. One stroke is a **start** (a completed swing: hit, crushed, fatted,
thinned, bladed, chunked, splashed out, missed, or just a club), an optional **club, distance and strike**, and an **end**
(a lie, a miss such as "short of the green", feet from the pin, or holed). It does not need punctuation, because phones
rarely send any. Words live in classes; there are no sentence patterns.

- **Same code for both ways of talking.** A recap is many strokes in one capture; a single shot is one.
- **A swing must have happened.** "Gonna hit", "should have hit", "didn't hit", another player's shot, and a club that is
  only mentioned are not strokes.
- **"The second from 3 feet"** is a putt when it follows putt talk, not hole 2.
- **An ending said later** ("it landed in the rough") fills in the last shot. It never adds a stroke.
- **The score is checked against the strokes.** Equal: saved with no question. More strokes than the score: one question.
  Fewer: saved, because golfers leave shots out.
- **Nothing is guessed.** Water and out of bounds are noted, never charged as a penalty. "Tapped in for bogey" does not
  set the number of putts unless the strokes add up. Fairway and green-in-regulation stay blank when not said.
- **Retelling** a hole whose shots were already logged replaces those shots instead of doubling them.
- **No score said:** strokes are saved at once and only the count is read back, so an ignored question loses nothing.

Also in this branch: putts, chips and penalties said right after a score go to the finished hole (Ben's decision,
2026-12-22); "undo that" and "make that a 6 iron" work by voice; `web/engine/listen.js` keeps the mic open through pauses
until Done is tapped.

Stored per shot: `club` (null when not said), `total`, `strike`, `lie`, `miss`, `side`, `pinFt`, `pinYd`, `fromYd`, `fromLie`,
`kind: 'sand'`, `holed`. Per hole: `puttLog [{from, made}]`, `chipLog`. New event: `DescribeLastShot` (open hole only).
The SQL proposal in `docs/voice-engine/` does not know these fields yet.

## Results

| Check | Result |
|---|---|
| Voice engine tests | 209 / 209 |
| Existing app tests | 204 / 204 |
| Holes written before the parser first ran on them (30) | 20 right on first run, 30 now |
| Second set, not tuned before its first run (22) | 14 right on first run, 0 wrong scores; all pass now, so neither set is blind any more |
| Generated start x club x distance x end | 21,000 sentences, all read as intended |
| Ben's phone log | 0 questions, 0 wrong saves |
| Ben's own recap, with and without punctuation | saved in one go, no question |
| Page in Chrome with a simulated microphone that stops mid-recap | one memo, saved correctly |

QA-008 second reviewer sequences (369), first-difference counts. Expectations there predate this work:

| Group | Wrong before | Wrong now | Lost before | Lost now | Extra questions before | now |
|---|---|---|---|---|---|---|
| 1 authority | 17 | 17 | 4 | 4 | 3 | 2 |
| 2 context | 27 | 6 | 0 | 0 | 18 | 17 |
| 3 sound-alike | 12 | 6 | 0 | 0 | 15 | 15 |
| 4 history | 7 | 6 | 13 | 6 | 1 | 1 |
| 5 over-block | 0 | 0 | 33 | 29 | 12 | 12 |
| 6 rounds | 0 | 2 | 2 | 1 | 3 | 3 |

Most of what "wrong" still counts in groups 1, 4 and 6 is either the late-putts decision and the new putt counts above, or an
earlier finding this branch does not touch.

Test expectations changed on purpose: a missed or lipped-out putt is now one putt (was a note); a clubless strike about the
green is a shot (was a note); strokes told before a counted total are kept while the total waits for a yes; a recap whose
strokes equal its score needs no read-back for the chatter around it.

## Approved, blocked, deferred (author's view; needs Codex review)

- **Ready for:** Codex review, and Ben's own phone test once he approves publishing the sandbox.
- **Still blocked:** tester rounds and live use. QA-008 findings outside shot reading remain, mainly "you made par", starting
  or skipping to another hole by voice, and a mulligan question answered with a score.
- **Deferred:** several holes in one memo (asks instead), changing one shot in the middle of a saved hole by voice, clubs
  from the golfer's own bag, real microphone and AirPods testing.
