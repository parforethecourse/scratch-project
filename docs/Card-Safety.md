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

---

# Results, 2026-12-23

**Still blocked for testers and live scoring.** The card-safety gaps QA-010 found are closed and hold in random testing. New wording is still far from good enough: on 40 new holes told three ways, the rules alone got 29 of 120 fully right. A small model that runs on the device helped clearly in the offline test, and never saved anything. Ben has since decided to stay with the script.

| Verdict | What |
|---|---|
| **Approved** | Codex review of this branch. Ben's own diagnostic phone test, once he says to publish it. |
| **Blocked** | Tester rounds and live scoring. |
| **Deferred** | See the end. |

## Against the targets

| # | Target | Result |
|---|---|---|
| 1 | QA-010 probes | **Met.** All are stored-card tests in `card-safety.test.cjs` |
| 2 | Direct reducer probes, permission table | **Met.** Five of five refused. Seven kinds of change against nine permissions |
| 3 | Everything that changes is spoken | **Met.** 2,000 random sessions in the suite, 12,000 longer ones run once |
| 4 | Nothing waits on a closed hole, one place per stroke, exact Undo | **Met.** Same sessions |
| 5 | No strokes dropped without a word | **Met** for words the engine understands. It cannot know about words it did not hear as strokes |
| 6 | Nothing else moves | **Met.** 690 engine and 204 app tests. Ben's log 0 of 15. Changes listed below |
| 7 | QA-010's 42 holes again | M13, M17, M30 and T42 no longer save a wrong stroke or close early. My scorer finds 6 of 126 tellings with a wrong stroke, 8 before. All 6 come from misheard words (T7, M7, T14, M14, T31, T40). M14 is newly on the list: the phantom driver used to stay waiting and is now counted when the golfer talks on. Fully right stays 72 by my scorer, which is looser on details than Codex's 65 |

## What the golfer will notice

* A read-back or receipt says what changes: "a second Driver", "instead of 4", "holding 5 Wood".
* The same club with the same distance, told twice as two separate memos, now asks "mulligan?" instead of being ignored.
* "Taking a mulligan" can be called off with "no" or "I changed my mind", and undone.
* Strokes that disagree with the score stay on the hole, uncounted, until the score is settled. "No" drops the score and says what is kept.
* If a score closes a hole while shots are waiting, the app places them when only one reading adds up. Otherwise it asks "Was 5 Wood on hole 1 or hole 2?"
* After Undo, an open question is asked again.

## Changed expectations

| Where | Before → now | Why |
|---|---|---|
| QA-009 U15, three review phrases | nothing stored → strokes shown as waiting, not counted | QA-010: held strokes existed only in memory |
| QA-008 A19 | driver saved on hole 2 → asks which hole | QA-010 |
| Two read-backs of a scored hole | "3 on hole 3?" → "3 on hole 3 instead of 4?" | The change is the message |
| Permission tests | answers now carry a card version | Reducer rule |

## Model test

**Set-up.** 40 new holes and 30 lines of ordinary talk, committed before any prompt existed in `tests/voice-engine/model/`. The instructions were worked out on QA-010's holes, committed, then each model was run once. I wrote the holes, so this is not independent evidence. They are messier than earlier sets.

**How it was used.** One reading per hole, at its end, and only when the strokes on the card do not add up to the score. A program throws the reading out unless its quotes, clubs and distances are in the golfer's words and it adds up. What is left would be **read back for a yes**, never saved.

Strokes and score right, out of 80 (40 recaps, 40 shot by shot):

| | Recaps (40) | Shot by shot (40) | Total | Wrong readings read back | Download | Memory | Seconds a hole |
|---|---:|---:|---:|---:|---:|---:|---:|
| Rules alone | 14 | 18 | **32** | | 0 | | 0 |
| Rules + Qwen3 0.6B | 19 | 26 | **45** | 3 | 0.40 GB | 1.6 GB | 6.5 |
| Rules + Qwen3.5 0.8B | 20 | 27 | **47** | 0 | 0.53 GB | 1.7 GB | 5.8 |
| Rules + Qwen3.5 2B | 22 | 35 | **57** | 0 | 1.28 GB | 3.3 GB | 10.8 |

Memory is the whole test program, model included. The rules alone saved wrong strokes on 9 of the 80 and no wrong score on hole 1, but one wrong score on hole 2 (first item under Known open).

"Right with the model" needs one extra yes on each hole the model repaired. The rules' wrong-but-adds-up holes (R9, T3, T9) are not caught by this check.

**Talk.** The model alone invents strokes from talk ("Mike two putted for par"). It must not listen to every memo. Reading only a finished hole that does not add up avoids most of that, but chatter inside such a hole was not tested.

**On a phone.** Not tried. Speeds above are on a 4-core server.

* A recent study reports that an iPhone Safari tab gets [under 500 MB](https://arxiv.org/html/2605.20706), and that phones ran only models up to 0.40 GB, writing 4 to 17 tokens a second. So the 0.4 GB model is the only one here that may fit the web app. The other two probably need a real iPhone app.
* One hole needs about 140 tokens, so roughly 8 to 35 seconds on a phone at that speed.
* WebKit has an [open bug](https://bugs.webkit.org/show_bug.cgi?id=311598) with this kind of work on iOS.
* The download is once, and free. Safari [may delete it](https://webkit.org/?p=14403) if the site goes unused or the phone is short of space.

**What this says.** The rules hear parts of a hole well. The model is better at the whole. Neither is good enough alone. **Ben's decision, 2026-12-23: stay with the script.** No model goes into the app and there is no phone test of one.

## Known open

* ~~"Two putts for the bogey" and then "five for me" also saves a 5 on hole 2 (T3).~~ Fixed, see below. The sandbox (6338ace) still has it.
* **New.** "Nice putt" alone counts as a putt.
* QA-010's wording misses, by instruction not worked on.
* QA-008 round C: scores after an unanswered "which hole?" can drift.
* A stroke missing from a scored hole is not mentioned.
* **Deferred:** real phone and AirPods, personal bag names, editing a middle shot of a finished hole, server-side rules.

## For Codex

`node --test tests/voice-engine/*.test.cjs`, `node tests/voice-engine/qa010/run.cjs -v`. Model runs need `node-llama-cpp` (not a dependency here) and a GGUF file: `ev.mjs` runs one, `score.cjs` scores it. Raw outputs are in `tests/voice-engine/model/runs/`. Most useful: attack the permission table and the waiting strokes, and run the model on holes you wrote.

---

# A score told twice, 2026-12-23

**Cause.** After a score, any new score went to the next hole. Nothing checked whether that hole could have been played.

**Rule, for any wording.** The app asks "Which hole was the 5 on? Hole 1 or hole 2?" when all of these hold:

* the score equals the one saved less than two minutes ago on the hole just finished
* nothing has been hit on the new hole, and it was not named
* the words do not say it is another one ("par again", "another par", "next hole")
* the strokes told with it could belong to the finished hole. A second full hole with other clubs saves as usual

"Hole one" keeps the score and adds any new details. A whole hole told after only its putts now joins them instead of counting them twice.

**Tests.** `repeated-score.test.cjs`: 20 ways to say a 3, 4 or 5, paired with every way to say the same score, 15 single cases, and a normal nine-hole round of pars with no questions. Suite 710 of 710, app 204 of 204, Ben's log 0 of 15 questions.

**Cost.** Entering several equal scores in a row within two minutes, without naming holes, now asks each time. Four labelled phrases with that timing moved from saved to asked. The labels still hold once the hole is named.

**Not covered.** A *different* score right after the first ("par", then "bogey") still goes to the next hole.
