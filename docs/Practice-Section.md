# Practice section

2026-12-31, branch `duet/practice`, built on `claude/practice-sets` (= `claude/round-day-check` 9875bf0 plus the handoff notes).
Not merged, not on main, not on the sandbox. Ben's go is needed for any of that.

New page `web/engine/practice.html`, linked from the round sandbox (`demo.html`). No AI, no network, $0. It never sends words to the
round engine, so nothing said there can touch a hole or a score. It keeps its data on the phone:
`scratch.practice-sets.v1` (sets) and `scratch.practice-launch.v1` (launch monitor files).

## 1. Launch monitor upload (`web/engine/launch-insights.js`)
Started in `claude/launch-insights` a91c098 by the Scratch Project thread; moved next to the engine and finished here.
- Reads the SC4 Pro CSV as exported: skips the average row, `--` = not measured, `R`/`L` = right/left, units from the headers,
  more than one day per file.
- Per club: typical carry and total (median of the shots counted), best, worst, launch, smash.
- Likely misreads (numbers that contradict each other: total shorter than carry, ball speed too high for the club speed, the same
  shot twice, a carry far past the club's usual) are kept apart from mishits (normal swing, short carry; or a much slower swing).
- Notes on the monitor itself: launch direction stuck at one maximum (Ben's file: 43 of 99 at exactly 11.1°), nearly all shots
  one side (aim), missing launch angles. Side numbers are not used for advice while those notes stand.
- Areas to work on, each with what it means, one drill and when to ignore it.

## 2. Chip, putt and bunker sets by voice (`web/engine/practice.js`)
Works by roles, not phrases: count, made, missed, inside a distance, holed, on the green, up and down, out of the sand, distance,
club and shot style. Ladders ("10 each from 3, 6 and 9 feet, made 10, 8 and 5"), repeats ("3 sets of 10"), several sets in one memo,
number words, "about", "18, no, 17", footers and percents. After a set: "made 18" fills it in, "actually 17" changes it, "undo".
One short spoken question when the words disagree or something needed is missing (5 of 20 against 10 chips, made more than hit,
"18 or 19", putts or chips, feet or yards, each distance or in all, "1020 foot chips"). Someone else's numbers, plans and
questions are not saved. Record format: the app's `practiceSessions[].drills` record plus optional fields (see the file header).

## 3. One summary per practice day
Launch monitor shots and sets of that day together: went well, to work on (with "try this"), highs and lows, the club table,
misreads, mishits, monitor notes and the sets table. "Summary" or "that's it for today" reads a short version out.
Made putts are compared with PGA Tour make rates as published by golf.com (no season named). Lag, chip and bunker marks are the
app's own estimates (lag inside 3 ft: good 70%, work under 50%; chips inside 6 ft: good 50%, work under 34%; bunker out: good 80%,
work under 60%). A set type needs 10 results before it is judged.

## Tests
`tests/voice-engine/practice.test.cjs` (45 memos used while building, 28 written before the parser saw them, conversations),
`launch-insights.test.cjs` (a made-up SC4 Pro file from `practice/sc4-sample.cjs`), `practice-page.test.cjs` (the page in Node).
Ben's real export is not in the repo; it was only run locally.

## Not checked
Phone layout, the microphone and spoken questions on a real phone, other launch monitors' exports, and whether the estimate marks
suit Ben. The Practice Lab importer in the main app (`web/app.js`, `web/imports.js`) is unchanged.
