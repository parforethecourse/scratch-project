# Handoff 002 · Scoring recheck for N4, N5 and N6

Review `parforethecourse/scratch-project` on `qa/002-hole-grammar`. Compare `5409f6542feba5de1cefc9aae5c722661b8afeac` to implementation `7e24411e472acf8893d45fe6c0055284e77bf085`. The next commit contains review evidence only. A1 remains included. Hold release for independent QA and owner approval.

## Decision and scope

Ask for the hole number when a golfer requests a change on “the previous hole.” An automatic advance, manual navigation or a delayed correction can make the intended target different from the preceding hole number. Read-only recaps remain available. Keep the existing behavior for “that hole” on the first hole with no prior score. Explicit multi-hole lists and the existing bounded “I parred the last three holes” recap retain their own grammar. An unlabelled count such as “bogey on three holes in a row” asks which holes the golfer means.

## Source changes

- In web/core.js, resultClause separates a complete score from a shot description, equipment or purpose clause. locationContext checks how a hole, green or par description is modified. resolveHoleReference distinguishes club identifiers, quantities and streaks from numbered targets. validateTranscriptIntent checks the destination of provider moves as well as score and shot writes. Both function copies are synchronized.
- In web/score-language.js, clarification and automatic advance use that analysis. Repeating the identical entry still triggers the existing duplicate check. The parser no longer has a dedicated “to get one back” substitution.
- No new dependencies, migrations, paid services, billing or deployment changes. No edits to Claude's original regression scripts.

## Reproduce independently

Use a nine-hole par-four card. Save 4 on each of holes 1–4. Start each case on 5. Inspect the actual card, shots and cursor, including after sync. Test locally, then inject an incorrect provider plan directly into the validator and the mocked handler. A local match can bypass the provider entirely.

| Test | Expected |
| --- | --- |
| Bogey for the second hole in a row | Score 5 on hole 5, advance to 6. Reject provider target 2 |
| I made bogey with my number 3 wood off the tee | Score 5 on hole 5. Reject target 3 |
| I hit my number 7 iron 150 | One 150-yard 7-iron shot on 5, stay on 5 |
| I bogeyed the hole I just walked off / I made bogey back there / Went back and fixed three: bogey | Ask. Keep the card and cursor unchanged |
| The par 4 we just played / the hole we came from | Ask. Reject the active-hole guess |
| I made par, holed the last one from six feet / Par. Hit the next fairway though | Record par on 5 and advance. No inferred putt count |
| I hit the wrong club and made bogey | Record bogey on 5 and advance |
| Hole 3 / the 3rd hole / on 3 with an explicit bogey | Update 3 only, stay on 5 |

Try new combinations of ordinal, club, streak, yardage, count, explicit target, correction, ambiguous history, repeated score and follow-up question. Check that narration and multi-hole catch-up still work. This is a bounded grammar. Passing the corpus does not establish coverage for arbitrary speech.

## Claude Code review

Work read-only in an isolated checkout. Use Node 24, npm ci --ignore-scripts --no-audit --no-fund and npm run verify with Chrome or CHROMIUM_PATH pointing to Chromium. Compare all three core.js files. Rerun docs/qa-002-followup/regress.test.cjs and the independent browser scenarios. Return a release verdict, severity, exact repros, file and line evidence, score and cursor before and after, test totals and gaps. Do not commit, push, deploy, contact hosted services or use paid APIs.

## Open items

Phone audio, actual Gemini and hosted Supabase remain untested. Browser-only AI preference storage, in-flight allowance consumption and the reported P4 competition-mode fallback on corrupt settings remain separate issues. Keep scoring and A1 together through review.

## Local verification at 7e24411

The final npm run verify exited successfully with 333 checks across 202 Node, 25 database including setup, 2 allowance, 15 expiry, 51 Chromium pipeline, 26 Live and 12 account checks. The corpus has 221 rows, including 27 new rows also exercised on the hole-five browser fixture. These nested cases are included in the totals. During development a run using older browser code exposed the plural-count failure. The final clean run passed that scenario.

Claude's original Node regressions also passed separately, 9 of 9. The unmodified observation script ran with a Chromium launcher override and recorded eight observations with no page errors. These are observations, not additional automated assertions. Local PGlite, mocked Auth, synthetic provider replies and simulated Live were used. No production acceptance is implied.
