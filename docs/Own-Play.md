# After QA-014: only what a golfer says about their own round

2026-12-24 · branch `claude/own-play`, from `claude/save-it` @ 9510dc3 · answers [QA-014](QA-014.md) · **not published, not reviewed yet**. The sandbox runs 9510dc3 without these changes.

**Scope, decided by Ben on 2026-12-24:** the app logs one person's own stats and records only when tapped, so nobody says "don't ever save it" or "driver 224 for Chip" to it. Those lines are backlog, not blockers.

**Main finding:** on a golfer's own play, the "save it" rule prevented no wrong save in any set here, and forgetting it costs a question on 8% to 32% of memos. A setting that saves a clear report whatever is said beside it asked on 0% to 8%. The default is still Ben's rule. Changing it is his choice.

## Built

- **A bare "yes" or "no" settles what is held**, and the app says what it did. "Don't save it" is a no.
- **A move that did not happen is answered.** "Next hole": *Still on hole 1. Say your score to finish it, or "skip this hole".*
- **"Play from hole two" and "I am on hole two" now move play.** Strokes left behind on the old hole are named.
- **A person in a remark no longer takes over the golfer's shots.** After "the marshal waved at us", every later stroke in the memo was dropped without a word. A verb that is not golf no longer changes who is playing. This was the one silent loss the new wording found.
- **"Save it" is not an order after a nearby refusal or a reported order** ("don't ever save it", "he told me to save it"). It cost no extra question on normal talk, so it stayed.
- **`remarks: 'wait' | 'save'`**, a setting on `createEngine`. `wait` is the default.  Changed 2026-12-24: the default is now `unclear`, see Phone-Log-2026-12-24.md.

## The rule against the setting

Own play only, no line about other players. "Right" means fully right with no question.

| Set | Rule, "save it" forgotten: right / questions | Setting `save`: right / questions | Wrong saves, both |
|---|---:|---:|---:|
| QA-014, Codex's 45 tellings | 80% / 7.9% | 100% / 0% | 0 |
| QA-013, Codex's 120 | 38% / 23.0% | 93% / 1.3% | 0 |
| `fresh`, 120 | 18% / 32.2% | 93% / 2.0% | 0 |
| `fresh2`, 60 | 65% / 13.9% | 100% / 0% | 0 |
| `fresh3`, 45, first run | 27% / 23.7% | 71% / 7.9% | 0 (3 before a card correction) |
| `fresh3`, after the fix above | 33% / 25.4% | 87% / 5.3% | 0 |

- **`fresh3` was frozen before the build and run once.** Its bunker hole had a wrong expected card (a splash out is a shot, not a chip). That made 3 of the first-run misses, counted as wrong saves by the script.
- All other sets had been seen before, so `fresh3` is the only blind figure. 71% misses the 80% mark set for new wording.
- With "save it" said, `fresh3` was 58% right with 13.2% questions on its first run: most misses are recaps with "save it" in the middle.
- **Ben's log of 2026-12-23**, as spoken: the rule asks 3 times in 20 memos and finishes 2 of 5 holes, with nobody answering. The setting asks once and gets all 5 scores.
- **The setting is not safe with lines about other people.** Of the invented trick lines from QA-013's round it would save many wrong. That is the trade.

## Backlog

Run once, not worked on further: 23 of 32 "save it" lines and 7 of 20 player-name lines behave as labelled under the rule. Player names that are golf words (Chip, Green, Woods) still count.

QA-014's three standalone questions ("driver, nine iron, two putts" asks for the total) are unchanged.

## Status

- **Approved to move forward:** Codex review of this branch, on own-play wording.
- **Blocked:** other testers and live scoring, until Ben's sandbox log is in.
- **Deferred:** the backlog above, and whether to switch the default to `save`.

948 engine tests and 204 app tests pass.

```
node tests/voice-engine/qa014/own-play.cjs -v fresh3
node tests/voice-engine/qa014/lines.cjs wait
```
