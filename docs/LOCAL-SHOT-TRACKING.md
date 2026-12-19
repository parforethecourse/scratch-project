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

If a club is still selected, confirm the swing or undo the selection before recording a chip, putts or a penalty. A changed remaining yardage can confirm a previously selected club if you omitted the separate swing report. An explicit swing after selecting a club counts once. A new location alone never adds another stroke without a selection. Say “my drive went 250” to correct a drive or “undo that” to reverse the latest saved entry. Use Finish with the displayed count to confirm a tally. Known score statements still work independently of partial shot logs.

## How the records work

- The built-in vocabulary and phrase rules live in `web/shot-tracking.js`, `web/score-language.js` and `web/conversation-engine.js`. My Bag saves personal club nicknames under `shotAliases` in the signed-in player's existing account payload. Enter “big stick” for Driver and say “I hit my big stick”.
- The round queue ignores provider score proposals. Unrecognized entries stay in the journal for clarification. The separate optional Live conversation sends audio to Google for caddie interaction. Its transcripts still go through local scoring. The existing photo and analysis features are separate from logging.
- The running tally uses recorded swings, chips, putts and penalty strokes. A numbered putt or chip count replaces the category total. Unnumbered individual strokes increment it. A penalty interrupts distance inference. A drop alone needs clarification.
- Reported totals, GPS distances and yardage differences are distinct. My Bag shows median on-course yards and sample size by source. These do not populate measured full-swing carry statistics. Yardage subtraction assumes a roughly straight line, and printed tee yardage may target a different point from today's flag. Say “dogleg” to turn subtraction off for this hole and clear its subtraction estimates. There is no automatic detection of bends.
- Opt in through Shot tracking & GPS. Keep the phone at the ball. Fixes must be under ten seconds old with a reported accuracy radius of five meters or better. These are filters, not accuracy guarantees. GPS totals below 30 yards or above 600 yards are discarded. Coordinates are held only in memory while tracking. Leaving Voice Log or stopping GPS clears them. A pending shot can still use a reported yardage after reload. Use measured carry data and a rangefinder for hazards.
- No schema changes or new service keys. The existing account save and revision checks persist the per-hole state. Rollback to the previous code leaves the stored data in place. The previous UI will not display the new fields.

## Review on December 18, 2026

The round and practice screens now keep separate session identities. If a round is open, switch to Practice and say “Start a range session” before entering counts. Starting practice keeps the round available in history. Switching modes cancels dictation. An unfinished recording found on reload stays in the journal for review. Repeat it to log a result.

The review added checks for repeated club selection, a stated tee yardage followed by a swing, explicit final scores, corrections, duplicate recaps, practice undo, late microphone events and location denial. Older tests now expect local scoring even when AI is on. Failure and retry tests use a summary request. Read-only comparisons ignore the activity clock while checking the saved golf data. Time and expiry have their own tests.

### Local verification

| Check | Passed | Scope |
| --- | ---: | --- |
| Unit and endpoint tests | 148 | Includes scoring, yardages, summaries, undo and mocked provider endpoints |
| Browser checks | 218 | 16 scripts with synthetic accounts, mobile and desktop layouts, voice, permission errors, GPS, practice, imports, account switching and recovery |
| Database checks | 43 | Includes migration steps, account isolation, access controls, revision conflicts, allowance and expiry |
| Total | 409 | Local checks and setup steps across 21 runs |

The review used Node 24, headless Chromium 138 through Playwright, and disposable PGlite databases. The browser used simulated device input and mocked services. The database suite captured the expiry schedule and ran its SQL locally. The actual background scheduler, live providers and production account sync were outside this run.

To repeat with Chrome installed, install the development dependencies and run these commands from the repository root in a clean working copy. The browser scripts generate local reports and screenshots. Keep them out of the release commit.

```sh
set -e
mkdir -p docs/previews work
node scripts/prepare-functions.cjs
npm test
node tests/database.cjs
node tests/ai-allowance.test.cjs
node --test tests/shot-accounts.test.cjs
node tests/round-expiry-database.cjs
for suite in tests/*browser.cjs
do
  node "$suite"
done
```

### Remaining release checks

- Obtain approval before publishing any build, including a staging preview. On an approved HTTPS test build, use a test account and a real iPhone. Try allowing and denying microphone access, tapping Stop, changing modes, reloading, resuming and retrieving the score on a second device. Repeat the 400-yard example above without GPS.
- Check the optional caddie and summary against live services only with approval for that use. Confirm that the score is unchanged after a failed request.
- GPS defaults to off. An outdoor check can use two known positions away from a course. Later compare a straight hole and a dogleg against independently measured ball positions. Until then, treat GPS as experimental. Neither a total that includes roll nor a remaining-yardage difference establishes carry over a hazard.
- The source rollback point is `backup/pre-local-scoring-2026-12-18` at `efb3752`. It contains code only. This change requires no database migration. If a rollback is approved, publish the previously verified website revision and retain the account data. Confirm sign-in and that existing rounds reopen. Obtain separate approval and verify a recoverable data backup before any database restoration.
