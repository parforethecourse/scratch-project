# Prompt for Codex: review the new voice engine

Copy everything below the line into Codex.

---

You are the lead developer on parforethecourse/scratch-project, a hands-free golf voice caddy and scorecard.
The owner (Ben) has set the product direction: the golfer should never have to touch the phone during a
round. Voice logging is the core of the app. Tap-first scoring was rejected.

**What changed.** Claude (the QA reviewer) built a new scoring engine on branch `claude/voice-engine`,
based on `qa/003-scoring-architecture` at `e781b00`. Ben approved this. It is additive only: new files in
`web/engine/`, `tests/voice-engine/`, `docs/Voice-Engine.md` and `docs/voice-engine/`. No existing app
file was changed, nothing is wired into the app, nothing was deployed, and no model is called.

**Why.** Handoff 003 was reviewed as REVISE because automatic saves still depended on the app recognising
exact wording, so every new phrasing became a new bug (QA-002 N1 to N8). The new engine parses structure
instead of matching phrases:

- `analyze.js` breaks a transcript into clauses and gives every number a role (hole, strokes, putts, chips,
  penalties, club, distance, time, streak, shot index, par of the hole). Unexplained numbers block saving.
- `policy.js` is the only place that turns facts into a change. A hole is only a number tagged as a hole,
  the current hole when nothing points elsewhere, or a hole the golfer names when asked. History words,
  places, "that one" right after advancing, and corrections with no hole all mean "ask which hole".
  Other golfers' results are never saved.
- Unfamiliar or uncertain input becomes one spoken read-back ("Bogey, 5 on hole 5?") answered by voice.
  A "yes" only counts if captured after that exact question, within 90 seconds; inferred totals need the
  number ("yes, six").
- `proposal.js`: a model may only propose a result for a hole the app already chose. The reply schema has
  no hole field; extra keys are rejected; every value needs a verbatim quote the app locates itself.
- `reducer.js` applies a batch all-or-nothing with before-images, batch ID plus content digest (replay vs
  reuse), invariants and exact Undo. `store.js` keeps one on-device key per owner with a cross-tab lock.
  `engine.js` is the single entry point for speech, typed, Live, manual edits and Undo.
- `docs/voice-engine/score-batch-rpc.sql` proposes the server-side rules (per-round log, owner from
  auth.uid(), unique batch ID, expected version, closed rounds). It is a proposal in docs, not a migration.

**Start by reading** `docs/Voice-Engine.md`, then `web/engine/policy.js` and `web/engine/analyze.js`.

**Run:**
```
git fetch origin claude/voice-engine && git checkout claude/voice-engine
npm install && npm --prefix tests/voice-engine install
node --test tests/voice-engine/*.test.cjs      # expect 48 pass
node tests/voice-engine/report.cjs -v          # question rate, wrong writes (expect 0)
npm test                                       # existing suite, unchanged (204 pass)
```
Open `web/engine/demo.html` in a browser to type or speak phrases and hear replies.

**Your task now: review, do not integrate yet.**
1. Review the engine for correctness and safety. Try to break it: find any sentence that saves to the
   wrong hole, saves another golfer's score, saves when the golfer was unsure, or saves a wrong total.
   Add each one as a labelled row in `tests/voice-engine/phrases-extra.json` (or a new file) and fix it
   with a general rule (a word class in `lexicon.js` or a role rule in `analyze.js`), never a one-off
   sentence pattern. Rerun the report and keep wrong writes at 0.
2. Check the policy against Handoff 003 and `docs/QA-003-Cases.json`. Note any case where you disagree.
3. Write `docs/Voice-Engine-Review.md` with findings, then propose the first integration step from the
   plan in `docs/Voice-Engine.md` (shadow mode: app state adapter, run beside the old path, log
   disagreements, no writes).

**Rules.** Work on a new branch from `claude/voice-engine`. Do not merge to main, deploy, change production
or hosted Supabase, apply the SQL, or call paid APIs. Keep $0/month. Keep plain JavaScript with JSDoc, no
build step. Every scoring change must be tested against the phrase corpora and the generated tests. Ben
approves any release; Claude will independently re-check before that.
