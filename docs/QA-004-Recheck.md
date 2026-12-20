# QA-004 recheck (Claude)

Rechecked Codex's `qa/004-commentary` @ `55604b6` against `10b035d`. Read-only checks first, then one
follow-up change on `claude/qa-004-recheck`. No app file changed, no deploy, no paid or hosted service.

## Verdict: approved for silent shadow testing, with one change. Live scoring stays blocked.

| Approved to move forward | Still blocked | Deferred (backlog) |
| --- | --- | --- |
| Codex's 17 remark guards: all 17 wrote to the card on `10b035d` and none do on `55604b6`. Rule is word classes (`REVISION`, `SCORE_SCOPE`, back-pointing pronouns), not phrases | Live scoring in the app (needs in-app shadow data, real golfer phrases, real microphone, Ben's OK) | Narrowing which remarks trigger a read-back (measure in shadow mode first) |
| Undo session check inside the store transaction, and the post-turn session check | Multi-user AI (owner decision) | Items already deferred in `Voice-Engine-Followup.md` |
| Next: in-app silent shadow hook behind a default-off flag | | |

## Reproduced

- 65/65 engine tests, 204/204 app tests, properties at seeds 5 and 77319 with 10,000 runs, 0 wrong saves,
  0 prohibited writes in the report.
- 17/17 of Codex's new rows wrote on `10b035d` (confirmed).

## Finding (P2 usability, not data integrity): the guard restarts the report instead of reading it back

On 25 ordinary remarks after "I made a bogey." ("That was tough", "It was windy", "Hit another bad drive",
"That is golf", "Stop slicing"...), 19 got "Nothing saved. Please repeat the hole and score." The pronoun
rule ("that/it was") and words like `another`, `wrong`, `stop`, `hold`, `add`, `practice` are common
chatter. Restarting makes the golfer repeat the whole report and does not say what was heard.

**Change (general, one line of policy):** a qualifying remark is now a read-back blocker. The golfer hears
"Bogey, 5 on hole 5?" — "no" cancels, "yes" saves. All 17 of Codex's unsafe cases still never write without
an explicit yes after the question. Same safety, one word instead of a full repeat.
Regression: `followup.test.cjs` (his → no → nothing saved; tough → yes → saved) and 5 labelled rows.

After the change: 66/66 engine tests, 204/204 app tests, 0 wrong saves, 0 prohibited writes.

## For shadow mode

Count `qualifying_remark` read-backs separately. If real speech shows them often, narrow the trigger with
evidence (for example a pronoun followed by an evaluative word) rather than adding words to a list.
