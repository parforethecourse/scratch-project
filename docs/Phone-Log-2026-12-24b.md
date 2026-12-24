# Ben's second phone log, 2026-12-24

Branch `claude/own-play`. Not published, not reviewed by Codex. The sandbox still runs `8312582`. Log: `tests/voice-engine/log1224/ben2.json` (26 captures, 4 holes).

## Was this a patch or a design problem?

Two of the defect classes had already come back after earlier rounds, so those parts were redesigned.

1. **Waiting strokes.** The question about them was kept apart from the strokes. Any other sentence dropped the question while the strokes stayed, so "Holding chip and 3 putts" was followed by "Nothing is waiting". Now the card decides: while strokes wait for a hole, a tapped memo ends with their question, and "save it", "still on hole 4", "I finished that hole" or a score settles them.
2. **Yardages.** Where the ball lay was a side note in memory. Now the hole's length and each distance to the pin are on the card, saved and undone with it. A stroke's yardage is where it started minus where it stopped, from spoken numbers only.

## The same log, before and after

| | Sandbox `8312582` | This branch |
|---|---|---|
| Tee shots, holes 1 and 2 | missing | Driver 275, 3 Wood 155 |
| Strokes that were not told | an extra putt (2), Driver and an unnamed shot (3) | none |
| Holds that need "save it" or an answer | 4 | 1 ("Just sure the green") |
| Questions | 3 | 1 (the count after "I finished that hole") |
| Silent turns | 0 | 0 |

The log was used to make the fixes, so this is not a blind result.

**Hole 4:** the 5 iron was never replaced. The card had 5 iron, 3 iron, chip and 3 putts, which is 6. The read-back left out the 5 iron because it was already saved. A score that settles waiting strokes now names every stroke. "Hole four was a par with two putts" corrects it, after a yes.

**Open, for Ben:** whether hole 2 was a 4 or a 5 (the strokes told come to 4, the score told was bogey) and whether hole 4 was a 5 or a 6. He confirmed the 3 wood on hole 2.

## Other causes fixed

| Cause | Fix |
|---|---|
| "I'm gonna hit driver" saved nothing | The club is held, out of the count, until its yardage, the next stroke or the score. A club about as long or longer, told next, replaces it and the app says so. |
| "Missed the tap in and then I made my putt" counted 3 | The tap-in is the putt that was missed. |
| "Hit my first putt" added a shot | The putt is what was hit. |
| A total was offered after a missed putt | Not while the last putt told was a miss. |
| Complaints to the app added a Driver | "You missed", "you should have" write nothing, except a stroke the golfer says was left out ("you missed my 3 wood off the tee"). The app says back what it has. |
| 5 iron then 3 iron asked "Are you on hole 5?" | "Much longer" is now three clubs or more. |
| "Skip this hole" was taken as "still on this hole" | It is followed. |
| Phone spellings: "first teeth", "O2 is 315", "three RM", "Threewood", "on hold for" | Read by their place in the sentence. |

## Measured

- `talk.txt`, 20 new conversations frozen before the change: 18 of 20 cards right on the first run, 20 of 20 now. Claude wrote both the lines and the change.
- Older own-play sets, "save it" never said: 0 wrong saves in 465 tellings, questions 2.6% to 8.8% of memos, unchanged.
- The first log of the day still gives the same card with 2 questions.
- 966 engine tests and 204 app tests pass. The Chrome demo shows no errors.
- Expectations changed on purpose: a club said right before the shot is held (it used to be ignored), and 7 iron then 5 iron no longer asks about the next hole (Codex's QA-008 case B14).

## Approved, blocked, deferred

- **Ready to consider for Ben's sandbox**, with his go.
- **Blocked:** testers and live scoring, until Codex reviews with its own wording.
- **Deferred:** GPS and course data, other players' names, caddy tone. "Just sure the green" (short of the green) is still not understood, so it asks for "save it".
