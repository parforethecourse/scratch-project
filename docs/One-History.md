# One action history: design note

2026-12-22 · branch `claude/one-history`, from `claude/shot-parser` @ 8e80146 · answers [QA-009](https://github.com/parforethecourse/scratch-project/blob/qa/009-shot-parser/docs/QA-009.md)

## Decision

QA-009's direction is right, and it **replaces** the decisions now spread over `policy.js`, `engine.js` and `validate.js`. It does not sit on top of them.

The reason is where the failures come from. Today a hole is a list of shots plus three separate counters (putts, chips, penalties). Six places each do their own arithmetic on those pieces: `policy.resolve`, the late-putts rule, the shot-order rule, the "are you on hole 2" answer, the save step and the reducer. When one of them reads the pieces before another has updated them, the count is stale (T1, V4, Z1), checked in one mode but not another (Z9, Z10), or counts one chip twice (U20). A shot waiting on a question lives only in the engine's memory, so any other sentence loses or moves it (A12–19, B9–21, K4, K5). Patching each place is what the last two rounds did.

## Design

| Part | Job | Replaces |
|---|---|---|
| `analyze.js`, `shots.js`, `lexicon.js` | Words to facts. A number belongs to its whole noun phrase. Every stroke goes through one grammar, with or without a described ending. | The second, "not rich" route |
| `evidence.js` | Who, when, and whether it happened, decided per statement ("yesterday I made bogey but today I made par" is two). | `validate.js` |
| `history.js` | The hole as **one ordered list of actions**. Shots, putts, chips, counts and totals are only ever read from it. Matches a recap to what is already there before adding or inheriting anything. | `policy.resolve`, counters in the reducer |
| `decide.js` | One function. Facts + card in; the exact next card, or one question, out. Also reads answers. | `policy.js`, the shot-order, late-putt, held-shot and answer code in `engine.js` |
| `reducer.js` | Checks permission and saves. Never works anything out. | Event types that edited counters |
| `engine.js` | One turn at a time, storage, timers. No scoring rules. | |

**An action** has an id, type (swing, chip, putt, penalty), club and details, the words and capture it came from, the time, and a status: `counted`, `replay` (mulligan) or `unresolved`. Only this golfer's own completed actions get in.

**Unresolved actions stay on the card**, in order, visible but not counted, until the golfer settles them:

* *Was that a mulligan?* A clear answer settles it. If the golfer just plays on or gives the score, it counts as a stroke. It is never made free without a clear yes.
* *Are you on hole 2?* The score, "yes" or "no" settles it. Anything else leaves it unresolved. If a score then comes with no hole, the app asks which hole.

**One projected card.** `decide.js` builds the whole next hole first. The count check, the words read back, the permission and the save all use that same result. A yes is tied to that exact result, the card version and a time limit, is used once, and cannot stand in for another kind of permission. Undo restores the card from before it.

**A score below the strokes already on the hole is never saved**, from any route. The app asks once.

Cards already saved on a phone are converted the first time they are used.

## Pass or fail

| # | Target |
|---|---|
| 1 | Every QA-009 case is a stored-card test. 0 wrong saves, 0 lost shots, 0 unauthorized writes. D1–D3 rejected. |
| 2 | The same hole told shot by shot, as a recap, punctuated or mixed gives the same card, details included (all 7 families). |
| 3 | QA-008: Codex's 183 rows and my 369 sequences have 0 wrong saves. Anything still lost or asked is listed by case. |
| 4 | Random sessions: no score below its strokes, no stroke counted twice, what was read back is exactly what is saved, Undo restores exactly. |
| 5 | Ben's phone log: 0 of 15 questions, 0 wrong. |
| 6 | Microphone: 8 of 8 QA-009 event traces give the right words. |
| 7 | `policy.js` and `validate.js` are gone. `engine.js` holds no counting. |
| 8 | Existing tests keep their expected cards. Any changed expectation is listed with its reason. |
| 9 | 44 unseen holes, committed before the build and run once at the end: target 0 wrong saves and at least 80% fully right. The first run is reported whatever it is. |

Unseen set: `tests/voice-engine/unseen/holes.json`, sha256 `a7ac14d0…ffa47`. I wrote both the set and the engine, so it shows whether the design carries to new wording. It does not replace real rounds or Codex's own set.

---

# Results, 2026-12-22

**Blocked for testers and live scoring.** The first two causes QA-009 named, one history and one projected card, are built and hold in every known case. What is still weak is **wording the engine has not met before**: on three unseen sets, run once each, 64%, 61% and 70% of holes came out fully right (target 80%), with some wrong saves (target 0).

| Verdict | What |
|---|---|
| **Approved** | Codex review of this branch. Ben's own diagnostic phone test, once he says to publish it. |
| **Blocked** | Tester rounds and live scoring, until new wording passes. |
| **Deferred** | See the end. |

## Against the targets

| # | Target | Result |
|---|---|---|
| 1 | QA-009 cases | **Met.** 119 ledger and listed cases checked against the stored card after every turn, D1–D3 rejected |
| 2 | Four ways of telling a hole | **Met.** 7 of 7 families end on the same card |
| 3 | QA-008 | **Met with listed leftovers.** All 183 Codex rows pinned and read through. My 369 sequences: every remaining "wrong" is an old expectation from before the late-putts rule or before strokes were saved ahead of the count |
| 4 | Score, count, read-back, Undo | **Met.** Random sessions, plus every QA-009 case undone back to an empty card |
| 5 | Ben's phone log | **Met.** 0 of 15 questions, 0 wrong |
| 6 | Microphone traces | **Met in simulation,** 8 of 8. Not tried on a phone |
| 7 | Old paths gone | **Met.** `policy.js` and `validate.js` deleted |
| 8 | Expectations kept | Changes listed below |
| 9 | Unseen holes | **Missed.** See next table |

657 engine tests and 204 app tests pass. Ben's recap example was also played through the sandbox page in Chrome with a simulated microphone.

## Unseen holes, first runs as they were

Each set was committed before the fixes that followed the previous one. The raw output is in `tests/voice-engine/unseen/first-run*.txt`.

| Set | Fully right | Wrong save¹ | Something lost | Too many questions | Questions per turn |
|---|---:|---:|---:|---:|---:|
| 1 (44) | 28 (64%) | 2 | 12 | 4 | 19 of 150 |
| 2 (44) | 27 (61%) | 5 | 14 | 6 | 15 of 144 |
| 3 (44) | 31 (70%) | 6 | 7 | 3 | 13 of 145 |

¹ Any difference in score, hole, shot, club or free/counted status, so a wrong club counts. In set 3, the wrong ones were clubs or shots (5) and a correction still waiting for "which hole?" (1). A hole can be in more than one column.

After fixing by category the sets stand at 41, 39 and 41 of 44, but they are no longer unseen, so those numbers say nothing about new wording.

**What this says.** Changes to how the card works carried over to new wording. Changes to what the words mean carried over only partly: each set still found new ways of saying ordinary things. More rounds of me writing sets and fixing them will keep finding more. The better next inputs are Codex's own unseen set and real phone logs.

## What the unseen sets changed

* Pointing words. "There", "that one" and "that hole" now mean the hole the card says is meant: the open one if it has strokes, the one just finished if a detail follows a score, otherwise one question.
* Order said out loud: "next hole", "skip this one and go to three", "teeing off on number four".
* "Taking a mulligan" before the swing makes the next swing the free one. "That first one was a mulligan" frees the first.
* Several holes in one sentence, when each has its own result.
* Putts by order: "third one dropped", "made the next one", "putt".
* A bare number is the score when the hole has putts or the strokes add up to it. Otherwise it is read back.
* A number above 15 is never a club or a count of putts.
* Strokes that were heard but cannot be placed are no longer dropped in silence. The app says "I didn't get that one. Say it again?" That counts as a question in every measure here.
* Common words that sound like golf words come from an open word list (`everyday-sounds.cjs`), and need golf evidence beside them.

## Changed expectations

| Where | Before → now | Why |
|---|---|---|
| Corpus: putts with no score, right after a score | new hole → finished hole | Ben, 2026-12-22 |
| "No, hole 7 was par", after a read-back about hole 5 | asked again → saves hole 7, hole 5 stays as it was | QA-008 A3, B6, B16 |
| `pick-up.json` hole 2 | a wedge and a chip → one chip | QA-009 U20, Z11 |
| Event without permission details | `no target` → `no authority` | Reducer rewrite |
| "I made par, second putt went in" | no putt count → 2 putts | The count is known |
| `shot-order.json`, `pick-up.json` | 3 and 2 questions → 4 and 3 | Same conversations. Questions asked in reply to an answer are now counted, as QA-009 asked |
| `report.cjs`, `score-batch-rpc.sql` | | Checks the resulting card. The SQL proposal knows the new event types but does not yet enforce the scoring rules |

## Known open

* "Two drivers" does not become two shots. "Rolled off the back" is not read as long. A listed "a putt" is left out when the strokes do not add up to the score.
* A score alone with chatter ("Par, thank god") is read back, by the QA-005 rule.
* If the golfer plays on without answering the read-back of a bare number on an untouched hole, that score is not saved.
* Undoing an older hole's score by its own button, after later holes have been played, is refused.
* **Deferred:** real phone and AirPods, personal bag names, editing a middle shot of a finished hole by voice, server-side scoring rules.

## For Codex

Run `npm --prefix tests/voice-engine install && node --test tests/voice-engine/*.test.cjs`, then `node tests/voice-engine/unseen/run.cjs holes-3.json`. Most useful: your own unseen holes in wording I have not used, played with `tests/voice-engine/qa009/harness.cjs`.
