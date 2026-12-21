# Design brief conformance (2026-12-21)

Branch `claude/design-brief` (built on `claude/mulligan`). This branch checks the engine against Ben's design brief,
section by section. Each gap was closed with a general rule, and each rule has a regression test. Every finding is
filed under one of the brief's categories: **vocabulary** (a missing word class), **speech slip**, **context rule**,
or **ambiguity** (genuine ambiguity).

## Acceptance (the brief's measures)

| Measure | Target | Ben's iPhone log (15 turns, the only real log so far) | Every other suite |
|---|---|---|---|
| Questions | < 1 in 10 turns | **0 / 15** | Scripted conversations ask only the planned questions (shot order 3, pick-up 2, mulligans 2) |
| Wrong saves | 0 | **0** | 0 across parent 240, QA probes 271, second pass 49, paraphrase sweep 88 |
| Chatter questions | 0 | **0** ("can you hear me", "Jersey Mike's", the complaint: all silent) | 0 in the paraphrase sweep |
| Tests | all pass | | 111 engine tests, 204 existing app tests; property seeds 5, 77319 and 2026 pass |

Only one real log exists. The real-log numbers become meaningful once testers send logs from the sandbox page.

## Section by section

| Brief section | Status | What changed / category |
|---|---|---|
| Facts not sentences | Approved | Each fact is found from a word class, not from fixed phrases. New classes: `REMARK_WORDS` and `REMARK_PLACES` (golf remarks), `DIRECTIONS` ("on the left" is a direction, not another hole), `OFF_ROUND` ("yesterday", "I always…"), and a bare "hybrid / rescue / utility" now counts as a club. *vocabulary* |
| Speech slips with an open-source phonetic library | Approved | Uses double-metaphone 2.0.1 (MIT, vendored in `web/engine/vendor/`). A word is replaced only when its slot fits: a score word must end its phrase after a scoring verb, a club kind must follow a number. Examples: "birdy", "pare", "drivr", "7 iran", "eagel". "a pair of drinks" and "Jersey Mike's" are left alone. The hand-written "pen" rule was removed. The "N would → N wood" rule stays because the silent L defeats sound codes. *speech slip* |
| Hole lifecycle (one open hole) | Approved (from the QA-006 recheck) | A score closes the hole and moves to the next one in the same save. A closed hole changes only when the golfer names it. |
| Unnamed remarks go to the open hole silently | **Approved, new** | Golf talk with no score ("right in the bunker", "pured it, bit short", "lipped out") is saved as a note on the open hole. There is no receipt and no question, and a note is never strokes. A club said with a remark keeps both in one save. Talk with no golf word is dropped. A remark about another golfer, another hole or an earlier time is never filed. *context rule* |
| Ask only on the listed triggers | Approved | The longer-club and tee-club-after-putts question now uses Ben's wording: "Are you on hole 2? What did you finish with on hole 1?" "Yes" means the next hole and "no" means the same hole. The after-putts question is asked only for a tee club (170+ yards). The same club twice (not putter) asks about a mulligan. Par+4 gets a varied joke, once per hole. *context rule* |
| Each question once; keep going if the golfer keeps talking | Approved | |
| Mulligans: own stat; gross and net per hole and per round | **Approved, new** | `reducer.holeTotals()`. The sandbox card shows Mulligans, Gross, Net and Notes rows plus the round line. |
| Safe failure | Approved | New silent drops: a named other golfer ("Dave got a birdie", "Mike just birdied it"), other rounds and habits. A note is not a scoring write (`policy.writesScore`). |
| Fix by category | Approved | Used in this report. |
| AI fixed actions (shot, score, correction, mulligan, remark, ignore) | **Deferred** | The current optional AI path proposes results only, with verbatim quotes and no hole field. Widening it to the six actions needs a schema and validator pass. It is not needed for the script-first engine. |
| Clubs from the golfer's bag | **Deferred** | The engine knows the standard clubs. Matching against the golfer's own bag needs the app's bag data, which is part of the app connection release. |
| Offline AI paraphrase sets as test data | Approved | `tests/voice-engine/paraphrases.json` holds 88 wordings, written as test data, never as rules. First run of batch 1: 60/68 right, 0 wrong saves. The 8 misses were fixed by class (hybrid, "face of the bunker", named golfer, other round/habit). Batch 2 was written after those fixes and never tuned against: 19/20 first run, 0 wrong. Its one miss (a name followed by an adverb) was fixed. |

## Genuine ambiguity kept on purpose (category 4)

| Wording | Behaviour | Why |
|---|---|---|
| "Easy par there" | one question | "there" can mean the hole just played (QA-002 N7) |
| "Five" | silent | a bare number may be a club, putts or a score; the golfer repeats |
| "We all made par" | one question | a group result includes the golfer only by implication |

## Also fixed

- The sandbox page did not load the new phonetic library, so analysis failed on the page. It now loads it, and a
  new test (`demo.test.cjs`) fails if `demo.html` ever misses a module an engine file requires.

## Blocked

Nothing in this round.

## How to rerun

```
npm install && npm --prefix tests/voice-engine install
node --test tests/voice-engine/*.test.cjs
node tests/voice-engine/report.cjs
SWEEP=1 node tests/voice-engine/paraphrases.test.cjs
```
