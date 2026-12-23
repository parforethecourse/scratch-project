# Chatty memos wait for "save it"

2026-12-23 · branch `claude/save-it`, from `claude/settled-saves` · follows [QA-013](QA-013.md) and [Save-Decision](Save-Decision.md) · **not published, not reviewed yet**

Ben chose this rule on 2026-12-23: plain golf talk saves by itself. A memo with anything else in it waits for "save it" or a yes.

**The pass mark is met on new wording when "save it" is said: 0 wrong saves, 92% fully right, 3.3% of memos asked a question.** Forgetting to say it costs a question on nearly every chatty hole, as Ben was told.

## What it does

| Said | Result |
|---|---|
| "driver 250 fairway, seven iron 150 green, two putts, par" | saved |
| "driver 250 fairway, what a day" | held: *Holding Driver 250 fairway on hole 1. Say "save it" to count it.* |
| the same, ending "save it", or "save it" as the next memo | saved |
| "par, Mike is doing great" | read back: *Par, 4 on hole 1?* "Yes" or "save it" saves it |
| held shots, then the score | the held shots are named in one read-back |
| held shots, and a score that is right without them | saved without them, and the app says what it left out |
| "driver", then "nice lie in the rough" | the shot is unchanged: *Kept as a note.* |

## How it works

- **`account.js` (new)** looks at every original word of a memo. It must be golf, a number or plain grammar. Anything else is an open word. It also hears a closing "save it", "save that" or "log it", but not "to save it", "don't save it" or "should I save it?".
- **`decide.js`** has one last gate that no reading of the words and no sum can pass. With open words and no "save it", a score is read back and strokes are held.
- **Held strokes** sit on the card outside the count. They cannot move play to another hole or merge into a later count.
- **"Rescue" and "wedge" as verbs** ("one putt to rescue it") are no longer clubs.

## First run on new wording

The sentences were frozen in 40ad9c6 before any engine change (one par corrected in fb5119f, also before any run) and run once, after commit 5ee8e5d. Claude wrote them, so Codex's own new sentences are the real check.

| | Pass mark | Result |
|---|---:|---:|
| Normal talk, wrong saves (60 tellings of 20 holes) | 0 | **0** |
| Normal talk, fully right with no question | 80% | **92%** (55) |
| Memos that got a question | under 10% | **3.3%** (5 of 151) |
| Trick lines saved wrong | 0 | **0 of 34** |
| Lines with no score, counted wrong | 0 | **0 of 10** |

The 5 misses are chatty tellings where "save it" was missing, or was not at the end. A yes put all 5 right. Most chatty holes in this set end with "save it", so it measures the rule as intended, not a golfer who forgets.

## What forgetting costs

Older sets, where nobody says "save it". About one memo in three has a remark in it. These sets are chattier than Ben's logs.

| 120 tellings each | Questions, as spoken | Questions, with "save it" | Fully right after a yes | Fully right with "save it" |
|---|---:|---:|---:|---:|
| `fresh` | 31.9% | 1.3% | 92% | 93% |
| QA-013 | 23.1% | 1.6% | 91% | 93% |
| QA-012 | 28.0% | 0% | 100% | 100% |

Wrong saves: 0 in every column. "Save it" was added by the script, only to memos about the golfer's own play.

**Ben's phone log of 2026-12-23** was recorded before this rule. Replayed as spoken it now asks 3 questions in 18 memos and finishes 2 of the 5 holes, because nobody is there to answer. "I think", "gonna" and the misheard "three velocity" cause the holds. With "save it" on those memos all 5 scores are right with 1 question. His first log is unchanged.

## Checks

- 935 engine tests and 204 app tests pass. The demo page loads and runs in Chrome with no errors.
- All trick lines from QA-012, QA-013 and the three earlier sets, exactly as spoken: 0 counted wrong.
- `save-it.test.cjs` covers the rule itself, plus the QA-013 lines.

### Expectations that changed

- **Tests of how a chatty memo is read** now add "save it" (`spoken.cjs`), because without it nothing is written. The expected cards did not change. Tests of what may be written without it are played as spoken.
- **Rows that must not write** (`phrases-extra.json`, review cases) are never given "save it".
- **Whole-hole trick rows marked `n`** are checked as spoken only. See the first open point.
- **Remark notes:** a place told beside other words is now a note, not a change to the last shot.

## Still open

1. **"Save it" is obeyed even after a denial.** "Two putts par, I'm only kidding, save it" saves. 7 such lines are known. The app says what it saved, and Undo takes it back.
2. **Misheard words count as other words.** "Three velocity" is held although it was meant as golf.
3. **The strict read-back takes "yes" or "save it", not "yeah"**, when a remark followed the score. That is the QA-005 rule, unchanged.

## Status

- **Approved to move forward:** Codex review of `claude/save-it`, with its own new sentences.
- **Blocked:** publishing, other testers and live scoring, until that review passes and Ben says go.
- **Deferred:** the joking-caddy tone, and hearing misheard clubs better.

```
node tests/voice-engine/qa013/run.cjs -v fresh2 fresh2-tricks fresh2-unscored
node tests/voice-engine/qa013/cost.cjs fresh holes qa012 fresh2
node --test tests/voice-engine/*.test.cjs
```
