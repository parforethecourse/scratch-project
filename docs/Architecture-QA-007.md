# Architecture after QA-007: four layers

This responds to Codex's QA-007 (`qa/007-design-brief` @ 78f6d16). It was reviewed against Ben's design brief on
2026-12-21.

## Reproduction

All 24 QA-007 sequences were run on `claude/design-brief` @ 2b18fcf, and every failure group reproduces (01–11).
They are now stored-state tests in `tests/voice-engine/qa007.test.cjs`: 29 cases plus Codex's 3 positive controls.
Each case checks the stored card after the whole sequence, not one decision.

- Today, 29 cases are marked todo and the 3 controls pass.
- The rebuild's gate is an empty todo list.

One QA-007 row is not adopted. "I made one putt" said twice is a repeated count, not two putts, because a count
repeated is the same fact. That makes it genuine ambiguity, so it stays at 1 and is left out of the gate.

## Why patching stops here (two-cycle rule)

The QA-007 defects come from three mechanisms, and each has already survived two cycles.

1. **Authority is inherited, not shown.** A pending question passes `forcedHole` into the policy, so any later fact
   lands on the prompt's hole (01, 02, 03). In the reducer, every change that isn't `current` counts as `named` (QA-006
   and QA-007 03).
2. **The decision to save is made in the same place as the sentence is read.** The policy reads the words and grants
   the write in one step. So a sound match ("pear"), an ability ("can make par"), possession ("bought a driver") or a
   bare "right" becomes a save as soon as one word class misses (QA-004, QA-005, QA-007 05–09).
3. **Stats are snapshots, not strokes.** `SetStats` overwrites counts. A mulligan is a whole-utterance flag. Completion
   is stored rather than computed (QA-006, QA-007 04, 10, 11).

None of these can be fixed by adding words. Codex's four-layer split addresses exactly these three mechanisms, and it
fits the brief.

## The four layers

The public entry point stays the same: `createEngine().handle()`, the sandbox page, and the store. Only the inside is
rebuilt.

| Layer | Responsibility | Brief section it serves |
|---|---|---|
| **1. Fact extraction** (`analyze.js`, extended) | Turns words into candidate facts. Each fact carries its evidence: original and normalised span, whether it came from a sound match, actor (self / named person / group / third party), mood (done / hypothetical / ability / habit / other round), polarity, hole reference and its span, and verb class (golf action vs. possession). It never decides to save. | Facts not sentences; vocabulary classes; phonetic slips |
| **2. Context validation** (new `validate.js`, pure) | Takes the facts, a derived view of the card, the open question and the capture metadata. It returns intents: shot, stroke, score, replay, remark, correction, question or ignore. Each intent has a target hole and the source of that target. The capture is checked first (session, hole at capture, card version), before any shot-order check. An open question is context only, never authority: the answer is validated like any new speech, a named hole in it wins, and a "no" ends the question. Ask triggers (longer club, tee club after putts, same club, par+4) are computed here from the derived history. | Hole lifecycle; ask only on triggers; safe failure |
| **3. Write authorization** (in `reducer.js`) | Every event carries an authority record: `open_hole` (cursor only, card not complete), `spoken_hole` (a hole span found in this transcript), `confirmed` (prompt ID plus an explicit yes from a closed set: yes, yeah, yep, yup, correct, that's right, save it; not "right", "sure" or "ok"), or `manual`. The reducer rejects any event without valid authority. A score that comes only from a sound match is authorised only when it is the whole report ("Boogie"). After every batch and every Undo, cursor and completion are recomputed. | Confirmations need explicit yes; never guess hole/total |
| **4. Event-derived history** (`reducer.js` card model) | Each hole keeps ordered events: Swing{id, club, distance}, Chip, Putt, Penalty, Replay{of: shot id}, Remark, DeclaredScore, CountSummary{putts/chips}. Shots, putts, chips, mulligans, gross/net, the par+4 check, closed, cursor and complete are all computed from those events. Undo removes a batch's events, and the view is computed again. A mulligan points to one shot. Single strokes add up; a spoken count ("two putts") is a summary, and repeating it changes nothing. | Mulligans own stat; gross/net per hole and round; Undo |

What doesn't change:

- Questions stay as rare as they are now. Anything the validator cannot place is dropped silently, except the brief's
  one-question cases.
- Short receipts stay as the brief says ("save quietly + short receipt"). Codex flagged the spoken shot receipts.
  Making shot receipts fully silent is a one-line choice for Ben.

## Acceptance criteria (set before building)

1. **QA-007:** all 29 stored-state cases pass with the todo list empty, and the 3 controls still pass.
2. **Existing tests:** all 111 engine tests and 204 app tests pass. Any expectation that changes is listed with the
   reason.
3. **Corpora:** 0 wrong saves and 0 forbidden writes. Direct-save rates don't drop: parent 95.9%, QA probes 77.7%,
   second pass 86.2%, paraphrase sweep 85/88.
4. **Ben's phone log:** 0/15 questions, the same stored card, "Boogie" still saved. Scripted conversations keep their
   planned question counts.
5. **New property test:** random multi-turn sessions with shots, scores, named holes, yes/no, plain Undo and targeted
   Undo. These must always hold:
   - no event without authority;
   - no unnamed write to a closed hole or after completion;
   - stored cursor and completion equal a fresh computation from the events;
   - gross − net = replay count;
   - each stroke is counted once;
   - undoing any batch restores the exact earlier view.
6. **Authority table test:** the reducer rejects every event kind when it has no authority or the wrong authority.
7. **Before live scoring:** Codex rechecks with unseen sequences, and at least three real tester rounds from the
   sandbox meet the brief's gates (questions < 1 in 10, 0 wrong saves, 0 chatter questions).

## Plan

- Build on a new branch from `claude/design-brief`, in this order: layer 4 (card model + derived view), then layer 3
  (authority), then layer 2 (validator, moving the rules out of `policy.js` and `engine.js`), then layer 1 (fact
  evidence fields).
- Run the full gate after each layer.
- No publish, merge, database change or paid call.
- The server save path (score-batch RPC) later enforces the same authority rules from layer 3.

## Status

- **Approved:**
  - QA-007 acceptance numbers on Ben's log (0/15, 0, 0);
  - all 111 + 204 tests pass;
  - the 3 mulligan/Undo controls.
- **Blocked:**
  - live scoring, until all 29 QA-007 cases pass;
  - publishing the current branch.
- **Deferred:**
  - the AI six-action schema;
  - bag-based clubs;
  - hosted sync;
  - device behaviour (unchanged from the conformance report);
  - "I made one putt" twice (not adopted, see above).
