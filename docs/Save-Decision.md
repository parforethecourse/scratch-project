# When may a score save itself? Offline comparison after QA-013

2026-12-23 · branch `claude/settled-saves`, from `claude/evidence-first` @ 5804908 · answers [QA-013](QA-013.md) · **no engine change, nothing published**

**No design meets all three gates on fresh wording, so none was built.** The choice between them is Ben's.

## Reproduced

2 wrong saves in normal talk (T7, T34), 11 of 48 trick lines, 7 of 16 unscored lines, 7 of 7 follow-up inserts. `node tests/voice-engine/qa013/run.cjs -v holes tricks unscored inserts`

## Why patching keeps failing

The engine looks for words that *spoil* a report and saves when it finds none. Any wording it has not met passes. Three rounds moved the edge and fresh wording always found the other side. On the fresh tricks written for this round, today's engine saves something wrong on **32 of 52**.

The rule has to be turned around: **every word of the memo, in its original form, must have a role before anything is counted.** A word without a role holds the write. With a score that means one read-back. Without a score the stroke stays pending, outside the count, and is asked about at most once, with the score.

What differs between designs is how a harmless remark earns a role.

| Design | A remark is cleared when |
|---|---|
| Today | no known warning word is in it |
| By meaning | every word is golf, grammar, or usually means a judgement, a feeling, the weather or the course (WordNet, VADER: free, offline, no phrase list) |
| Strict | never. Only golf words and plain grammar are accounted for |
| Only words outside the first and last fact | rejected in QA-013: 7 of 7 inserts save |
| Read back every score | not applicable: every score is asked |

## Pass mark, set before measuring

On fresh wording: 0 wrong saves in normal and in trick talk, at least 80% fully right, under 10% of turns asking in normal talk.

## Fresh wording, measured once

40 holes in three tellings (`fresh.txt`), 52 trick lines, 17 lines with no score. Frozen in commit f22c16a before any design was measured. The word rules were worked out on Codex's sets and the older ones only.

| | Wrong, normal (120) | Wrong, tricks (52) | Wrong, no score (17) | Turns asking, normal |
|---|---:|---:|---:|---:|
| Gate | 0 | 0 | 0 | under 10% |
| Today | 5 | 32 | 9 | 3.2% |
| By meaning | 3 | **5** | 0 | **12.6%** to 17.1% |
| Strict | 3 | **0** | 0 | **22.9%** to 32.9% |
| Read back every score | 3 before the read-back | 0 | not covered | about 39% |

- The lower figure asks only about scores. The higher one also asks at the score about every stroke that was held. A clean score in a memo of its own whose count fits would settle some of those, so the real figure is in between.
- **These are estimates on the saved first runs.** No answers or later turns were simulated. Accuracy (103 of 120 fully right) is today's engine; holding adds questions, not new readings.
- **The 3 left in normal talk are one hole.** "One putt to rescue it" stored a Hybrid, because "rescue" is also a club. Every word there is known, so no save rule catches it. It needs its own fix: a club needs its place in a stroke.
- **By meaning missed** "fingers crossed", "never happened", "not totally certain", "in my head", "not sure though". Idioms and denials are built from harmless words. That is a limit of the method, not five missing entries.
- One expected card (row 35) was wrong and was corrected after the run. The words were not changed.

| Codex's holes | Today | By meaning | Strict |
|---|---:|---:|---:|
| QA-013, wrong saves of 120 | 2 | 0 | 0 |
| QA-013, turns asking | 1.9% | 5.1% to 7.1% | 14.1% to 20.5% |
| QA-012, turns asking | 0% | 5.1% to 7.7% | 17.4% to 26.0% |

By meaning passes there, but it was worked out on those sets. The fresh figure is the honest one.

**Ben's own logs** (35 turns, 6 scores): both rules would hold **1 of 6** scores, and 5 (by meaning) or 6 (strict) of the stroke turns. Small sample, and it comes mostly from misheard words ("pots", "three velocity"), not from remarks.

`node tests/voice-engine/qa013/offline/policies.cjs fresh fresh-tricks fresh-unscored holes qa012 tricks inserts`

## Options

1. **Strict, with a spoken "save it".** A memo of plain golf saves as now. A memo with anything else in it is held and read back, unless the golfer ends it with "save it". The words that authorize a save then come from the golfer, not from a guess about the remark. Trick lines: 0 wrong. The question cost is the strict row when "save it" is never said, and falls towards today's as it is said. How often Ben would say it is unknown. *Recommended.*
2. **By meaning.** Fewer questions with no new habit, but it misses both gates and will keep missing idioms.
3. **Read back every score.** Simplest and most certain. One answer on every hole.

All three keep strokes with unsettled words pending, and all three need the "rescue" fix.

## Verdict

- **Approved to move forward:** the choice above, then one build on a new branch.
- **Blocked:** testers, live scoring and the sandbox.
- **Deferred:** detail misses found on the way ("greenside bunker ... soft sand", "second one was a tester", "ugly hole seven").
