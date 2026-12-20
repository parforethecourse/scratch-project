# QA-005 recheck (Claude)

Reviewed: `qa/005-confirmations` @ `dafb4df` (Codex). Result branch: `claude/qa-005-recheck`.
Nothing deployed. No app file changed: every change is under `web/engine/`, `tests/voice-engine/` and `docs/`.

## Summary

| Area | Status |
| --- | --- |
| Confirmation hardening (explicit yes only, "no" cancels, yes only after playback) | **Approved** |
| Remark guard as a "harmless words" list (`COMMENT_TOPIC` + idioms) | **Blocked, replaced** with a structural rule on this branch |
| Sandbox page for Ben's phone/mic test | **Approved to deploy once Ben says go** |
| "yeah" / "yep" for remark read-backs, real golfer phrase set, AI, DB save path | **Deferred** (see below) |

## Why the remark guard was replaced, not patched

The remark class (a score followed by words that change it) has now gone through QA-004 and QA-005. Ben's rule: a
defect class that survives two dev+QA cycles means stop patching and change the structure.

QA-005 decided a trailing remark was safe when its words came from a list of harmless topics
(`weather`, `putt`, `take`, `back`, `drive`, ...). Harmless words combine into revisions. Fifteen new phrases built
only from listed words, on `dafb4df`:

| Phrase (after "I made a bogey.") | dafb4df | this branch |
| --- | --- | --- |
| Take one back | **saved bogey silently** | read back |
| Take back the putt | **saved silently** | read back |
| Take a putt back / Putt back / Take that putt | **saved silently** | read back |
| Water, take a drop / Take the water | **saved silently** | read back |
| What a drive, take the drive back | **saved silently** | read back |
| ...(15 total) | 11 saved silently | 0 saved silently |

Fused into a detail segment ("I made a bogey, take one back with 2 putts", "never mind, two putts",
"take back the putt with my 7 iron") they also saved silently on `dafb4df`. A longer list would only move the hole.

## The structural rule (`web/engine/analyze.js`)

After the first fact in a report:

1. A segment with no stated fact is a remark, unless it is only "and" / "then". A negated result ("never got one")
   is not a stated fact.
2. A segment whose only facts are details (putts, chips, penalties, clubs, distances) must be pure detail grammar:
   numbers the parser gave a role, clubs, shot verbs, putt/chip/penalty words, distance units, places on the course,
   direction words, and a closed set of articles and prepositions.
3. A remark gets one spoken read-back of the exact change. Only "yes" (or "yes, <number>" for an inferred total)
   saves; "no" cancels; anything else repeats the question with "Please say yes or no." first.

There is no commentary word list any more. `COMMENT_TOPIC`, `REVISION` and `SCORE_SCOPE` were removed. The detail
grammar is the engine's own parsing vocabulary, so a missing word costs one read-back, never a wrong save.

## Measurements (acceptance criteria set before the change)

Criteria: 0 wrong saves and 0 forbidden writes on every corpus and on the new bypass set; reports with no remark keep
their direct-save rate; a remark costs at most one read-back; all existing tests pass.

| Check | dafb4df | claude/qa-005-recheck |
| --- | --- | --- |
| Engine tests | 67/67 | 72/72 (5 new in `qa005-recheck.test.cjs`) |
| Property tests, seeds 5 / 77319 / 31337 / 42 / 99 × 10,000 | pass | pass (plus a new random-remark property) |
| Wrong saves / forbidden writes, all three corpora | 0 / 0 | 0 / 0 |
| Bypass phrases saved silently | 11 of 15 | 0 of 15 |
| Parent corpus (240 golfer phrases): direct saves | 98.2% | 95.9% (4 more one-yes read-backs, all with remarks) |
| QA-002 probes (remark-heavy by design) | 100% | 77.7% direct, 22.3% one read-back, 0 asked |
| Second pass set | 96.6% | 86.2% direct, 10.3% one read-back |
| Existing app `npm test` | 204 pass | 204 pass |

The cost is one "yes" when a golfer adds a remark after the score. Plain reports ("Bogey", "Par, two putts",
"Driver, 8 iron, two putts, par") still save directly.

## Confirmation changes from QA-005 (approved)

Codex's hardening is structural and correct: a remark read-back needs the prompt to have finished playing
(`armPrompt`), only an explicit yes saves, a leading "no" cancels, and the demo opens the reply window only after
playback succeeds. Verified end to end: "Yeah", "Right", "Sure", "no bogey" never save; "yes" and "yes." save;
inferred totals still need the number ("yes, six"). One addition: the repeated question now starts with
"Please say yes or no." so a golfer is not left repeating "yeah".

## Sandbox page (`web/engine/demo.html`)

Prepared for the phone test, not deployed:

- Status line: Listening / Speaking / Waiting / Microphone error.
- Microphone errors (permission denied, no mic) stop hands-free and say why, instead of retrying in a loop.
  Silence (`no-speech`) keeps listening.
- iPhone Safari: speech output is unlocked on the first tap.
- Layout fits a 390 px phone screen. Built-in "Phone test steps".
- Checked in headless Chrome with stubbed speech: score, remark + yes, remark + no, other golfer, permission denied.

How it would go live: the Pages workflow publishes the `web/` folder when `main` changes, so merging this branch
puts the page at `<site>/engine/demo.html`. The app does not load any engine file, and the page uses its own storage
key, so app rounds are not touched. This needs Ben's go.

## Deferred (P3 backlog)

- Accept "yeah" / "yep" for remark read-backs: deliberately not done, as asked; revisit after the phone test.
- Words like "second putt went in" or "punched out" read back because they are outside the detail grammar. Add
  detail words only from real phone-test transcripts.
- Real golfer phrase set (still open), multi-user AI decision, per-round DB save path, app wiring.

## For Codex

Review `claude/qa-005-recheck` against `dafb4df`. Please check: (1) the structural remark rule in `analyze.js`
cannot be bypassed by a later segment that holds a stated fact plus a revision (try results by other golfers,
negated results, hole references); (2) the detail grammar holds no word that can change a score; (3) the demo's
microphone error handling on Android Chrome and iPhone Safari. Do not add commentary word lists: a remark that is
not pure detail should be read back.
