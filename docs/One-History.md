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
