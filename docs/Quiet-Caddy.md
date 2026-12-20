# Quiet caddy: questions only for scores

Branch `claude/quiet-caddy` (from `claude/qa-005-recheck`). Not published.

## What Ben's phone test showed (iPhone Safari, 2026-12-20)

Question rate 67%. Root causes, not phrases:

1. **No score, still a question.** Narration ("I landed on the green"), noise ("OK so I") and chatter ("Jersey Mike's")
   were asked about ("What did you make on hole 1?", "Which hole was that on?").
2. **Questions trapped the conversation.** While a question was open, every next sentence was read as its answer,
   so "I'm gonna hit a three hybrid" got the same question again.
3. **Shot notes with a remark got a read-back** ("I hit my six iron and I'm a little short of the pin").
4. **Speech-to-text slips**: "600" for "six iron", "pen" for "pin".

## Acceptance target (set before the change)

Replaying whole conversations through the engine, with each spoken reply played before the next turn:
question rate under 10% on turns that were not answers; the right scores and clubs on the right holes; 0 wrong
saves on every labelled corpus; all property tests and app tests pass.

## The change

- **Silence is the default.** Talk with no score in it is ignored without speaking. A question with nothing about the
  round in it ("can you hear me") is ignored too.
- **Shots are logged quietly.** Clubs save on the current hole without a question, even with a remark or an
  approximate distance ("driver about 260 down the middle" logs Driver; numbers are only saved when cleanly parsed).
- **Only a score can ask, and a question lets go.** A reply that is not an answer drops the question and is heard
  fresh. A reply that starts with yes/no but is unclear, or a bare score while the app asks which hole, gets the
  question once more, then "Not saved."
- **A hole mentioned without a score is remembered quietly** ("Hole seven." ... "Birdie." saves hole 7; "the par 4
  we just played" ... "Bogey." asks which hole), so a later bare result never lands on the wrong hole.
- **Speech slips** fixed as patterns: "my 600" = 6 iron (300-900 after my/the/a or a shot verb, no unit),
  "3 would" = 3 wood, "the pen" = pin.

## Results

| Check | Before | After |
| --- | --- | --- |
| Ben's log replayed (15 turns) | 67% questions (his phone) | 0 questions, bogey on hole 1, Driver 250 + 6 Iron logged |
| Narrated 4-hole script (22 turns) | (new) | 0 questions, all 4 scores and 9 clubs right |
| Wrong saves / forbidden writes, all corpora | 0 / 0 | 0 / 0 |
| Silent instead of asking, on must-not-save rows | 21 of 249 | 44 of 249 |
| Engine tests | 72 | 74 (2 conversation replays) |
| Property tests (seeds 5, 77319, 31337 x 10,000) | pass | pass |
| App `npm test` | 204 | 204 |

The narrated script was written by Claude and tuned against (its first run missed two clubs), so it is a
regression set, not blind evidence. Ben's next phone log is the real test.

## Deferred

- A missed score is now silent. A gentle "no score yet for hole 1" when the golfer reports the next hole would
  catch it without a question; add only if testers miss scores.
- Saved-shot confirmations still speak ("Driver on hole 1. Saved."). Could become a short tone if it feels chatty.
- "I two-putted" heard as "I to put it" is not recovered yet.

## Shot order (Ben, 2026-12-20, branch `claude/shot-sequence`)

Every shot goes on the current hole. The app asks only when the order of clubs says a score was probably
skipped (`web/engine/sequence.js`):

- **A clearly longer full club** than the last shot on the hole: more than one club longer (about 10 yards of
  typical carry), and at least a 9 iron. 5 iron then 2 iron asks; iron then driver asks; lob wedge then sand wedge
  does not; 8 iron then 7 iron does not; driver twice (re-tee) does not.
- **A full club after putts** on the hole.
- **Par + 4 strokes** on a hole: one light check, worded differently each time ("I've got 8 on hole 1. Want me to
  keep counting, or should we call it?"). Asked once per hole.

The question is "Driver on hole 1 still?". Answers are understood in the golfer's own words:

- yes / same hole / keep counting / still on it: the shot is logged on this hole.
- no / next hole / I'm on hole 2: asks "What did you finish with on hole 1?", saves that, then logs the shot on hole 2.
- a score in the answer ("No, I'm on 2, finished 1 with a birdie"): saved on the open hole, then the shot on the next.
- "those last couple were on the next hole" (any count wording): that many shots move to the next hole in the same
  save as the score, so Undo reverses both.
- anything else: the question is dropped and nothing is saved on either hole.

Typical carries only compare clubs; nothing is saved from them. Tests: `sequence.test.cjs` (rules and many
wordings) and `conversations/shot-order.json`, `pick-up.json` (exact planned question counts).
