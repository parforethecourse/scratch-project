# QA-006 recheck: hole lifecycle (Claude)

Reviewed: Codex's QA-006 review of `claude/shot-sequence` @ `9ebeddc` (copy in the project files).
Result branch: `claude/hole-lifecycle`. Not published. No app file changed.

## Summary

| Area | Status |
| --- | --- |
| Root cause: shots could land on a hole that was already finished | **Approved and fixed**, as one general rule rather than patches |
| One guard in the reducer for every writer | **Approved and built** |
| Closing a hole and moving on as one save; one Undo reverses it | **Approved and built** |
| 12 of 14 reproductions | **Fixed**, each with a regression test |
| "Nine iron then driver should save the driver on hole 2 silently" | **Not adopted**: Ben asked for a question here |
| "A second drive starts a new hole" | **Deferred to Ben** |
| Remarks stored on the open hole, bag-based club order, re-tee words, persistent keep-counting | **Deferred** (P3) |

## What was wrong (confirmed)

All 14 reproductions ran as Codex described. The common cause: the engine took "current hole" to mean the
cursor, but nothing guaranteed the cursor hole was still unfinished, and nothing below the engine enforced it.
When the cursor could not advance (last hole, next hole already scored, unknown par, manual score) or was moved
back (Undo of an unrelated correction), the next shot appended to a finished hole.

## The fix (general, in the reducer)

- **Closed hole.** A hole is closed when it has a score or a result waiting for its par (or `closed: true`, for a
  future "picked up, no score"). This is derived from data already stored, so no migration is needed.
- **One guard for every writer.** Each hole event carries how its hole was chosen: `current` (unnamed) or
  `named` (the golfer named it, answered a question about it, or picked it in the form). Unnamed events are
  accepted only on the open cursor hole. Anything else rejects the whole batch (`closed_hole`, `not_current`,
  `round_complete`). The batch also fails if the open hole changed since the golfer spoke (stale tab).
- **Close and advance in the same save.** Navigation is no longer an event. When the cursor hole closes, the
  reducer moves to the next open hole in playing order, skipping scored holes. After the last hole the round is
  complete and takes no unnamed input ("That was the last hole. Name a hole to change a score."). Named edits still
  work after the round.
- **Held shots in the same save.** Closing a hole from a shot-order answer and logging the held or moved shots on
  the next hole is one batch, so one Undo restores both holes and the cursor.
- **Undo** moves the cursor back only when the undone batch moved it.
- **Shot order inside one sentence:** "nine iron and then my driver" saves the 9 iron and asks about the driver.
- **Par + 4:** the shot is saved first, then the light check. Putts and penalties count.
- **A hole mentioned in an earlier breath** is only a hint: a score for another hole is read back before saving.
- **A score for another named hole during a shot-order question** is heard as a fresh report, never redirected.

## Not adopted

- **Silent save of the driver on hole 2 after a nine iron.** Ben's rule (2026-12-20) is to ask "is this on the
  same hole?" when a clearly longer club follows. The engine keeps one question here.
- **Bag-position ranks instead of typical carry.** Carry gives the same order without needing the golfer's bag;
  revisit when the app knows the bag.

## Deferred (for Ben, or P3 backlog)

1. **Driver twice in a row**: re-tee on the same hole (current) or a new hole (Codex)? One question would cover both.
2. **Remarks** ("The greens are slow") stored privately on the open hole instead of ignored.
3. **"Keep counting"** remembered on the card instead of for the session only.
4. **Closing a hole without a score** ("I picked up") using `closed: true`, so play moves on with the total left
   unresolved.
5. **Account sync and the score-batch RPC proposal** must run the same guard on the server before the app
   connects. The SQL proposal still describes Navigate events and needs updating at that stage.

## Checks

| Check | Result |
| --- | --- |
| Codex's six reducer contract tests (closed state as `closed: true`) | 6/6 pass |
| Codex's 14 reproductions | 12 fixed; 2 by design (above) |
| Engine tests | 101 pass (18 new in `hole-lifecycle.test.cjs`, including a random-input property: unnamed input never lands off the open hole, play never sits on a closed hole) |
| Property tests, seeds 5 / 77319 / 31337 x 10,000 | pass |
| Wrong saves / forbidden writes, all corpora | 0 / 0 |
| Conversation replays | Ben's log 0 questions; narrated holes 0; shot-order and pick-up scripts exactly their planned questions |
| App `npm test` | 204 pass |

## Mulligans (Ben, 2026-12-21, branch `claude/mulligan`)

- The same club twice in a row asks whether the second was a mulligan (worded differently each time). Putter is
  left out. This also answers the driver-twice question.
- Answers in the golfer's words: "yes", "mulligan", "breakfast ball", "that one doesn't count" record a mulligan;
  "no", "it counts", "re-tee", "out of bounds", "lost ball" record a normal stroke. Explicit words win over yes/no.
- Said up front ("took a mulligan with the driver") it is recorded as a mulligan with no question.
- A mulligan is stored on the shot and is never a stroke. `totals(card)`: **net** = recorded scores, **gross** =
  net plus mulligans on scored holes (not the handicap net). The sandbox shows a Mulligans row and both totals.
- Tests: `sequence.test.cjs` (10 wordings, putter exclusion, totals) and `conversations/mulligans.json`.
