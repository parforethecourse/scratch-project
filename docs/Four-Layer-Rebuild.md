# Four-layer rebuild (QA-007): results

Branch `claude/four-layer`, built from `claude/design-brief`. Ben approved the rebuild on 2026-12-21.
The design and its acceptance criteria are in `docs/Architecture-QA-007.md`.

- Nothing was published, merged or deployed.
- No database change and no paid call.
- No existing app file was changed (only `web/engine/`, `tests/voice-engine/` and `docs/`).

## Acceptance (criteria set before building)

| # | Criterion | Result |
|---|---|---|
| 1 | All 29 QA-007 stored-state cases pass with no todo, and the 3 controls still pass | **Pass**: 32/32 (`qa007.test.cjs`) |
| 2 | All engine and app tests pass; changed expectations listed | **Pass**: 146 engine tests (was 111), 204 app tests. See the changes below. |
| 3 | Corpora: 0 wrong saves and 0 forbidden writes; direct-save rates don't drop | **Pass**: parent 95.9%, QA probes 77.7%, second pass 86.2% (all unchanged); paraphrase sweep 85/88, 0 wrong |
| 4 | Ben's phone log: 0/15 questions and the same card; scripted conversations keep their question counts | **Pass**: 0/15, hole 1 = Driver 250, 6 Iron, bogey; shot order 3, pick-up 2, mulligans 2 |
| 5 | New property test on random multi-turn sessions | **Pass**: `sessions.test.cjs` (seeds 20261221, 5, 77319, 2026) |
| 6 | Authority table test | **Pass**: `authority.test.cjs`, 6 event kinds × 9 authorities × 4 hole states |
| 7 | Codex recheck with unseen sequences, then at least three real tester rounds | **Open**: needs Codex and testers |

## What each layer does now

| Layer | Where | What changed |
|---|---|---|
| 1. Fact extraction | `analyze.js`, `lexicon.js` | Each fact carries evidence (details below). Nothing is decided here. |
| 2. Context validation | **new** `validate.js` | Drops facts that are not a report of the golfer's own shot in this round. A capture left with nothing is silent. |
| 3. Write authorization | `reducer.js` (`authorize`) | Every event needs authority for its hole. Nothing is inherited by default. |
| 4. Event-derived history | `reducer.js` | Single strokes add up, and position is recomputed after every save and Undo (details below). |

**Layer 1 evidence on each fact:**

- **Mood:** another round, a past occasion, or imagined play / ability.
- **Actor:** a person or group named by a noun after a determiner, such as "the group ahead" or "my team".
- **Verb class:** a swing versus owning, buying or losing a club.
- **Sound match:** the heard word, its position, and whether it is an everyday word.
- **Mulligans:** polarity, and which one shot each mulligan belongs to.
- **Putter swings.**
- The "N would" repair is skipped when "would" is used as a verb.

**Layer 2 checks**, in `validate.js`:

- **Mood:** facts in a clause about another round or imagined play are dropped, clause by clause.
- **Ownership:** owning a club is not a swing.
- **Sound match:** a score heard only through an everyday word needs independent golf context. A word said on its own, such as "Boogie.", counts.
- **Stale capture:** speech captured on a hole that has since closed never becomes an unnamed shot.
- **Mulligan answers** use bound polarity.
- **Only an explicit yes** counts as yes.

**Layer 3 authorities**, in `reducer.authorize`:

- `open_hole`: the cursor hole only, never a closed hole, never after the round ends.
- `spoken_hole`: the quote must name the hole.
- `answer`: results and counts only on a closed hole.
- `confirmed`: an explicit yes from the closed set.
- `manual`: form input only.

A missing or wrong authority rejects the whole batch.

**Layer 4 history:**

- `AddStrokes` counts each chip and putter swing once.
- A mulligan belongs to one shot.
- `reposition()` recomputes cursor and completion after every batch and every Undo, so a targeted Undo reopens play correctly.
- The par+4 check counts chips.

## Behaviour Ben will notice

- "right", "sure" and "ok" no longer confirm anything. A read-back asks once more: "Please say yes or no."
- A plain "no" to a read-back ends it ("Okay, not saved."). There is no follow-up question.
- "I bought a new driver", "I can make par", "I made par that round", "The group ahead made par" and "I got a pear" are silent.
- "I made a bogey on hole two" while the app asks about hole 1 saves on hole 2. Hole 1 gets no guessed score.
- "I chipped" twice is two chips. "Hit my putter" is a putt.

## Changed test expectations

- `engine.test.cjs`: "no on its own cancels and asks for the result" became "cancels without another question". This is QA-007 01: a "no" ends the question and its authority.
- `corpus.test.cjs`: a single stroke said on its own is read as an addition to the hole's count. The labelled totals are unchanged.
- `hole-lifecycle`, `properties` and `engine` tests that build raw named events now carry an explicit `spoken_hole` authority. A named event without one is rejected by design.
- `qa007.test.cjs` 10c: "right" to the mulligan question now gets one re-ask, and the held shot is kept.

## Still not adopted

- "I made one putt" said twice stays one putt, because a repeated count is the same fact. Kept as genuine ambiguity.

## Status

- **Approved:** criteria 1–6 above.
- **Blocked:** live scoring, until Codex rechecks this branch and three real tester rounds pass the brief's gates. Publishing waits on Ben.
- **Deferred:** the AI six-action schema, bag-based clubs, the server RPC enforcing the same authority rules, and device behaviour.

## Rerun

```
npm install && npm --prefix tests/voice-engine install
node --test tests/voice-engine/*.test.cjs
node tests/voice-engine/report.cjs
SWEEP=1 node tests/voice-engine/paraphrases.test.cjs
```
