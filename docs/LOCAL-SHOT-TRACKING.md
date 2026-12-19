# Local shot tracking

## Try a straight hole

Set up a test round with a 400-yard hole in the reviewed tee card. Open Voice Log and use one entry per turn. The main mic uses browser dictation. Keyboard dictation or typed text works with the same rules. Browser speech recognition may require a network connection.

| Say | Expected result |
| --- | --- |
| I'm going to hit my driver | Driver selected, zero strokes |
| I hit my driver | One stroke, distance pending |
| 187 to the flag, going to hit my five iron | Estimated drive of 213 yards, 5 Iron selected |
| I hit my five iron | Two strokes |
| 20 yards left | Estimated 5 Iron of 167 yards |
| I chipped on | Three strokes |
| Two putts | Five strokes, awaiting a final score |
| I finished with a bogey | Five on a par four, advance once |

A changed remaining yardage can confirm a previously selected club if you omitted the separate swing report. An explicit swing after selecting a club counts once. A new location alone never adds another stroke without a selection. Say “my drive went 250” to correct a drive or “undo that” to reverse the latest saved entry. Use Finish with the displayed count to confirm a tally. Known score statements still work independently of partial shot logs.

## How the records work

- The built-in vocabulary and phrase rules live in `web/shot-tracking.js`, `web/score-language.js` and `web/conversation-engine.js`. My Bag saves personal club nicknames under `shotAliases` in the signed-in player's existing account payload. Enter “big stick” for Driver and say “I hit my big stick”.
- The round queue ignores provider score proposals. Unrecognized entries stay in the journal for clarification. The separate optional Live conversation sends audio to Google for caddie interaction. Its transcripts still go through local scoring. The existing photo and analysis features are separate from logging.
- The running tally uses recorded swings, chips, putts and penalty strokes. A numbered putt or chip count replaces the category total. Unnumbered individual strokes increment it. A penalty interrupts distance inference. A drop alone needs clarification.
- Reported totals, GPS distances and yardage differences are distinct. My Bag shows median on-course yards and sample size by source. These do not populate measured full-swing carry statistics. Yardage subtraction assumes a roughly straight line, and printed tee yardage may target a different point from today's flag. Say “dogleg” to turn subtraction off for this hole and clear its subtraction estimates. There is no automatic detection of bends.
- Opt in through Shot tracking & GPS. Keep the phone at the ball. Fixes must be under ten seconds old with a reported accuracy radius of five meters or better. These are filters, not accuracy guarantees. GPS totals below 30 yards or above 600 yards are discarded. Coordinates are held only in memory while tracking. Leaving Voice Log or stopping GPS clears them. A pending shot can still use a reported yardage after reload. Use measured carry data and a rangefinder for hazards.
- No schema changes or new service keys. The existing account save and revision checks persist the per-hole state. Rollback to the previous code leaves the stored data in place. The previous UI will not display the new fields.

## Before release

Run `npm test`, `node --test tests/shot-accounts.test.cjs`, `npm run test:round-pipeline`, `npm run test:round-identity`, `npm run test:round-lifecycle` and `npm run test:round-expiry` after installing development dependencies. Browser tests use Chrome and synthetic accounts. The account isolation test runs against disposable local PostgreSQL.

On an HTTPS staging copy, verify microphone permission, Stop, a browser reload, a weak GPS fix, denied location permission and a known laser-measured distance on an iPhone. Use a test account. Compare one straight hole and one dogleg. Confirm that an unknown phrase leaves the score unchanged. Keep the production branch unchanged until review is complete.
