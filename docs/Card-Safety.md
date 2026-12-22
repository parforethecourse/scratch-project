# Card safety, then an offline model test

2026-12-22 · branch `claude/card-safety`, from `claude/one-history` @ 6338ace · answers [QA-010](https://github.com/parforethecourse/scratch-project/blob/qa/010-one-history/docs/QA-010.md)

QA-010 found that the card itself can still be made wrong with words the engine understood perfectly. Those faults come before wording. This round fixes them by design. It does **not** fix the individual sentences QA-010 missed.

## Cause

One idea was only half built: the card is one list, but three things still keep their own version of it.

* **What is spoken** is built from the words heard, not from the change to the card. So a yes can cover a second driver nobody mentioned.
* **What is allowed** looks at added strokes. Removing one, freeing one or copying one passes.
* **What is being waited for** (a mulligan called early, strokes behind a question, which question is open) lives in the engine's memory. Undo, "no" and closing the hole do not see it.

## Design

1. **The change is the message.** The engine works out the next card first, compares it with the card now, and speaks that comparison. Read-backs, receipts and Undo all use it. A repeated stroke is called a repeat. Strokes held back are called held.
2. **Permission is about transitions.** Every stroke added, removed, altered, settled or moved between holes needs a permission that covers that kind of change. A question grants only the strokes and holes it asked about, for one version of the card. A stroke has one identity in the whole round.
3. **Whatever changes the next save is on the card.** An early mulligan call and strokes behind a score question become entries in the hole's list, so "no", Undo and a reload handle them like anything else. After an Undo the question is asked again if the card is waiting for its answer.
4. **A closed hole has nothing waiting.** The reducer refuses it, whichever way the score came in. The strokes are placed by the score when only one reading fits, otherwise the app asks.
5. **A score never proves a repeat.** When a retold hole reaches its score only by counting the same swing twice, it is read back as a second swing.
6. **Old cards are converted once,** when loaded. A hole that contradicts itself is set apart, so the rest of the round goes on.

## Pass or fail, set before building

| # | Target |
|---|---|
| 1 | Every probe in QA-010 that starts from words the engine understood (read-back, intent, Undo scope, repeat, held strokes, placement, old card, "on that hole") is a test on the stored card, and passes |
| 2 | The five direct reducer probes are refused with the card unchanged. A table covers every kind of transition against every kind of permission |
| 3 | Random sessions, at least 2,000: every read-back and receipt names every stroke added, removed, freed or held by the change, in the right number |
| 4 | Same sessions: no closed hole has anything waiting, no stroke is in two places, no score is below its strokes, Undo gives back the exact card and the question it was waiting on |
| 5 | The strokes a golfer told are never dropped without a word: in the same sessions each is on the card, held, or named in a question or a "not saved" |
| 6 | Nothing else moves: existing tests keep their cards (exceptions listed with reasons), Ben's log stays at 0 of 15 questions |
| 7 | QA-010's 42 holes, now seen, are run again and reported. No target, because no wording was worked on: the wrong saves that came from card handling (M13, M17, M30, T42) must be gone |

## Model test, offline only

Rules alone against rules plus a small model that runs on the phone, on a new set of holes frozen before any prompt is written. The model never saves. Reported: fully right, wrong saves, questions, invented facts, download size, memory and seconds per turn. **There is no pass mark that puts it in the engine.** That is Ben's choice.
