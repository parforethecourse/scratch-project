# Voice engine (branch `claude/voice-engine`)

A new, separate scoring engine for hands-free voice logging. It replaces phrase-list matching with
structural parsing: every sentence is broken into parts (who, which hole, what result, shot details),
the parts are paired, and only then does one policy decide to save, read back, or ask.

**Status (updated):** reviewed by Codex (`docs/Voice-Engine-Review.md`) and followed up by Claude
(`docs/Voice-Engine-Followup.md`, current numbers and approved/blocked/deferred list). Built and tested on its own. **Not wired into the app.** No existing app file was changed,
nothing was deployed, and no model or paid service is called. Built by Claude from Handoff 003 at `e781b00`
and the REVISE review. Codex should review it before any integration.

## Why

The current code recognises sentences by matching patterns (`score-language.js`, `core.js`
`validateTranscriptIntent`). Each new way of speaking needs a new pattern, and a model reply can fill the
gaps with the current hole. That is why QA-002 kept finding the same class of bug (N1 to N8): a word
the patterns did not know let the current hole be written.

This engine works the other way round:

1. **Every number must earn a role** (hole, strokes, putts, chips, penalties, club, distance, time,
   streak, shot index, par of the hole). A number with no role blocks automatic saving.
2. **A hole is only ever** a number or ordinal tagged as a hole, the current hole when nothing points
   elsewhere, or a hole the golfer names when asked. Never a model.
3. **Anything that points elsewhere without a number** (earlier, there, the one by the lake, the hole we
   just finished, "that one" right after moving on, a correction with no hole) means "ask which hole".
4. **Other people's results are never saved.** Unclear people ("we", an unknown name) get a read-back.
5. **Unfamiliar wording costs one spoken confirmation, not a bug fix.** "Bogey, 5 on hole 5?" then "yes".

Adding vocabulary means adding a word to a class in `lexicon.js` (for example a new history word), which
then works in every sentence shape. There are no sentence patterns to extend.

## Pipeline

```text
capture (speech, typed, Live, manual, undo)       one entry point: engine.handle()
   |  owner, round, prompt id, start time
analyze.js   tokens -> multi-word terms -> number roles -> word roles -> clauses -> speakers
   |  Frame: facts, each with the exact words it came from
policy.js    read | commit | pending_par | confirm | ask_target | ask_result
   |                         \__ only for "ask_result" with AI on: proposal.js (model proposes, app verifies quotes) -> confirm
reducer.js   preconditions (owner, round, before-image, batch ID), apply all or nothing, invariants, undo data
   |
store.js     one on-device key per owner, written once per turn, cross-tab lock
   |
speech.js    "Bogey, 5 on hole 5. Saved. Now on hole 6."  (only after the write succeeded)
```

## Files (all new)

| File | What it does |
| --- | --- |
| `web/engine/lexicon.js` | Word classes only: results, clubs, units, speakers, hedges, intent, negation, corrections, history words, places |
| `web/engine/analyze.js` | Structural analysis. Produces a Frame. Also `locateQuote()` to find a model's quote in the transcript |
| `web/engine/policy.js` | The only place facts become a change. Pairing for several holes, arithmetic, occupancy, single advance |
| `web/engine/reducer.js` | Pure reducer over a per-round card: batches, before-images, replay, ID reuse, Undo, invariants, account reconcile |
| `web/engine/store.js` | `memoryStore` (tests, failure injection) and `browserStore` (localStorage, one key, `navigator.locks`) |
| `web/engine/proposal.js` | Model prompt and strict decoder. No hole field exists; quotes must be verbatim and unique |
| `web/engine/engine.js` | Orchestrator: one turn at a time, spoken confirmations bound to the prompt, manual edits, Undo |
| `web/engine/speech.js` | Every spoken sentence that mentions a score names the hole and the total |
| `web/engine/shadow.js` | Silent shadow mode: read-only app-state adapter, pure decision, disagreement categories |
| `web/engine/demo.html` | Developer sandbox (type or speak, hear the reply). Not linked from the app; own storage key |
| `docs/voice-engine/score-batch-rpc.sql` | Proposed Supabase function: per-round log with owner, unique batch ID, expected version, closed-round checks. **Not a migration** |
| `tests/voice-engine/*` | Tests, corpora, the question-rate report, and a local `package.json` for fast-check |

Plain JavaScript with JSDoc types, no build step. Each file works as a browser script
(`window.ScratchVoice.*`) and as a Node module.

## What the golfer hears

| Golfer says | Engine | Says |
| --- | --- | --- |
| "I made a bogey" | commit 5 on the current hole, advance once | "Bogey, 5 on hole 5. Saved. Now on hole 6." |
| "Change three to a bogey" | commit hole 3 (replacement word present) | "Bogey, 5 on hole 3. Saved." |
| "I made birdie on three" (3 already has a 4) | read back | "Birdie, 3 on hole 3?" then "yes" saves |
| "Earlier I made a bogey" | ask which hole | "Which hole was the bogey on?" then "three" saves |
| "I think I made par" | read back | "Par, 4 on hole 5?" |
| "I hit my driver, no, my three wood, then a six iron, chipped and three putted" | count 6 (driver retracted), read back | "6 on hole 5 ... Say yes and the number to save." "Yes, six" saves |
| "My partner made a hole in one" | nothing | (silent) |
| "I made par and my partner made birdie" | commit only the golfer's par | "Par, 4 on hole 5. Saved..." |
| "A square on the card for this hole" | ask what they made; with AI on, a quoted proposal becomes "Bogey, 5 on hole 5?" | |

Confirmations are spoken, never taps. A "yes" counts only if it was captured after that exact question
(`promptId` and `startedAt`), within 90 seconds. For a total the engine counted itself, the "yes" must
include the number. "No" cancels and asks what they made; "No, it was a six" saves the six on the hole
that was read back. Any other new statement replaces the pending question.

## Test results (at the commit that added this file)

Run from the repo root after `npm install` (root, for PGlite) and `npm --prefix tests/voice-engine install`:

```text
node --test tests/voice-engine/*.test.cjs     # 48 tests, 0 failures
node tests/voice-engine/report.cjs -v         # question rate and wrong-write counts
npm test                                      # existing app suite, unchanged: 204 pass
```

| Corpus | Should save | Saved, no question | Read back | Asked | Wrong saves | Must not write | Wrong writes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Parent `tests/golf-phrases.json` (240) | 170 | 167 (98.2%) | 3 | 0 | 0 | 70 | 0 |
| QA-002 probes, N1 to N8, aces, mixed speakers (170) | 93 | 93 (100%) | 0 | 0 | 0 | 70 | 0 |
| Second pass, written after the engine (50) | 29 | 28 (96.6%) | 0 | 1 | 0 | 20 | 0 |

- The 3 parent read-backs are deliberate: "I made bogey on hole 3" when hole 3 already has a score is read
  back first, per QA-003 case H003-25. They are listed in `corpus.test.cjs` as divergences.
- **Honest first run of the second-pass set, before any fix:** 69.0% saved with no question, 1 wrong write
  ("I'm going for par here" saved par). Fixes were general rules (intent phrases such as "going for",
  intent scoped to its own sentence, names, "N for me", "lost one"), then the set became a regression set.
  It is **no longer blind**. A real blind set from golfers is still needed before cutover.
- All 28 QA-003 cases pass end to end through `engine.handle()`, including stale tab conflict, storage
  full, replay, ID reuse, wrong owner, closed round, account reconcile, Undo overlap and AI off.
- Generated tests (fast-check, seed 20261220, 3,000 runs each; also run with other seeds at 10,000):
  thousands of sentences built from speaker, verb, result, hole phrase, putts and extra detail must save
  the right total on the right hole; wrapping any of them in a hedge, question, other speaker, history
  word, place, stray number, time, "almost", "if" or "I hope" must never save; adding club or distance
  details never changes the hole or total; out-of-range holes always ask; random input never throws and
  never saves to a hole that was not said or current. A model-based reducer test checks invariants,
  replay and exact Undo over random edit sequences.
- The proposed SQL function runs in PGlite with stubbed auth: applied, replay, ID reuse, stale version,
  per-owner isolation, bad events, closed round, unauthenticated.
- The sandbox page loads and runs in headless Chrome with no console errors.

Nothing here was tested on a phone, with a real microphone, against hosted Supabase, or with Gemini.

## Known limits

- Spoken distances like "one fifty" or "a hundred and fifty" are not combined into 150 yet.
- "Par save from the bunker" asks, because "par save" is also how golfers describe an attempt.
- Another person's name is only recognised when speech-to-text capitalises it right before a verb
  ("Mike made birdie"); that gets a read-back. A lowercase name is treated as the golfer.
- Holes are 1 to 18 in the SQL proposal; the engine itself uses the card's length.
- The AI proposer is an injected function. It is not connected to `data-caddy`. Multi-user AI on Gemini's
  free tier is still an open owner decision (age, EEA/UK, training on prompts, shared quota).
- No GPS hole check yet. Every save reads the hole back aloud, which is the current defence against a
  wrong current hole.

## Integration plan (for Codex, after review)

Each step on its own branch, with the old path still available until parity is shown.

1. **Shadow mode.** Add an adapter that converts app state (`rounds[].holeData`, `active`) to an engine
   card, read-only. Run the engine next to the old path on typed input and log disagreements. No writes.
2. **Typed input**, then **device speech**, then **Live final transcripts** through `engine.handle()`.
3. **Manual edits** (round-controls and the older `app.js` editor) as `channel: 'manual'` captures with
   the before-image of the form.
4. Route the other writers through batches: par change rescoring pending holes, photo import
   (`imports.js`/`upgrades.js` `applyPlan`), course library, Watch inbox (reviewed input only).
5. Storage: move to the single owner key with `navigator.locks`, then the server function for the account
   copy. Keep the old data readable and exportable.
6. Remove the old wrappers only after independent QA.

## Owner decisions still open

1. AI for other golfers: paid, limited by age and region, or off.
2. A blind phrase set from real golfers (synthetic or with permission) for the cutover gate.
3. Whether every automatic save should always speak the hole (current behaviour) or only when it differs
   from what the app expected.
