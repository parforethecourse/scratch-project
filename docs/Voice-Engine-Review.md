# Handoff 003 · Independent voice engine review

**Verdict — REVISE before live scoring.** Proceed only to a separately approved, silent shadow experiment. Ben owns release approval. Claude should recheck this branch using fresh conversations from different speakers.

Reviewed Claude's `8f9b96c50f4273301c17d204fe79be83c7c7deb6`, a direct child of `e781b00`. The prototype added files only. Review branch `qa/003-voice-review` changes the standalone prototype, tests and this document. The live app remains disconnected. No paid services, hosted Supabase, applied migrations, merge or deployment. The requested test suite runs its SQL fixture inside disposable PGlite with simulated authentication.

## Independent findings

I replayed 35 targeted statements on separate synthetic nine-hole cards with par 4, holes 1–4 scored 4 and hole 5 current. On Claude's version, **28 changed the stored card unsafely**. On this branch **0 did**, and all six intended saves landed correctly. These inputs were selected to expose errors. The fraction is not an estimate of on-course accuracy.

The original policy proposed three wrong targets and 27 writes on inputs labelled no-write. The reducer blocked two fractional values. This distinction matters because the phrase report measures decisions, while the new store test checks the card. To reproduce, run the review tests with the new JSON against each engine in separate working copies. Filter for `review === "003"` to isolate the new rows.

| Risk | Reproduction on Claude's version | Review change |
|---|---|---|
| Wrong golfer or hole | “I got a par and he bogeyed hole 7” put my par on 7. Lowercase names and “birdie for him” could score for me. | Attribute facts and targets to speakers, including reported speakers and beneficiaries. Treat unresolved words conservatively. |
| Doubt or a summary treated as a result | “I made bogey, I am unsure” and “Three over for the round” could write. | Check late questions, uncertainty, unknown qualifiers and period totals across the utterance. |
| Impossible total | “I made par with four putts and a driver” saved 4. | Reject fractional scoring fields and totals below the stated components. This check covers the current report. Reconciling prior shots and repeated descriptions still needs work. |
| Lost history | With no recent advance, “that hole” could write to 5. “The hole we came from” followed by “bogey” did too. | Keep unresolved targets across turns and after the advance timer. Require a target before inheriting a result. |
| Pending prompt captures a new turn | “Earlier I made a bogey” followed by “What did I score on hole 3?” changed 3 from 4 to 5. A fresh report could inherit an old result or target. | Separate lookups, fresh reports, single-role replies and ambiguous answers. Check capture time, prompt identity, card version and cursor. |
| Ambiguous approval | “Yes, hole six” confirmed an inferred six. “Yes but do not save” could approve. | Require an unqualified response. A hole number cannot confirm strokes. |
| Misquoted quantity | A proposal could claim four putts from “two putts” or use the two as strokes. | Match numeric value and role within the quoted span in the full transcript. Relative interpretations still require spoken approval. |

Language rules live in `lexicon.js` and `analyze.js`. I also changed the consumers in `policy.js`, `engine.js` and `proposal.js` because a single transcript cannot establish card state, prompt timing or provider evidence by itself. No app or storage implementation changed.

## Checks

| Check | Original | Reviewed |
|---|---:|---:|
| Engine tests | 48 passed | 55 passed |
| Existing app tests | 204 passed | 204 passed |
| Phrase report on each version's own corpus | 0 wrong decisions | 0 wrong decisions |
| Extra generated run with seed 77319 and FC_RUNS=10000 | — | 6 properties passed |

The updated report classified 298 positive and 189 negative rows. Of the positives, 294 saved directly, three requested spoken approval before replacing hole 3 and one asked for the result (“Par save from the bunker”). All 189 negatives avoided writes. Other label types are outside these counters. The former blind set is now a regression set.

I changed one generated expectation. A generator can add a second club shot to a par-3 bogey with three putts. The test now independently counts the generated components and requires clarification with zero changes if they exceed the total. Valid combinations still have to preserve target and score.

```sh
npm install && npm --prefix tests/voice-engine install
node --test tests/voice-engine/*.test.cjs
node tests/voice-engine/report.cjs -v
FC_SEED=77319 FC_RUNS=10000 node --test tests/voice-engine/properties.test.cjs
npm test
```

## Earlier defects and Handoff 003

| Finding | Observed review behavior |
|---|---|
| N1 | “That hole”, “that one” and miscounting ask for the hole after an advance and on the restored fixture. |
| N2 | No distinct reproduction located in the supplied findings or repository. Unverified. |
| N3 | “Number three” and “the third” read back the occupied third hole. “Just finished” asks which hole. |
| N4 | All four ordinary reports save directly on 5, including wrong club and last putt descriptions. |
| N5 | Streak, 3 wood and 7 iron stay on 5. The 150-yard shot adds no score. |
| N6 | Walked off, back there, just played and came from ask which hole. “Went back and fixed three” reads back a proposed change to 3. |
| N7 | Earlier, before this, prior and there all ask which hole. |
| N8 | All four explicit edits change hole 3 to 5 strokes and leave hole 5 untouched. |

All 28 IDs in `docs/QA-003-Cases.json` have corresponding suite coverage. An ID appearing in a test does not prove every condition. My assessment follows.

- **01–07, 09–13, 15–18, 20, 24–28** passed the simulated scenarios. The corrected driver narration produced six after excluding the retracted shot. Keep explicit spoken approval for inferred totals and occupied-hole replacements. Preserve device-saved versus account-pending receipts.
- **08** asks for the result when the proposed bogey lacks evidence. A quoted interpretation of “A square” is read back before saving. I support this extension for hands-free use. Exact words alone cannot prove their meaning.
- **14** catches changes between loading and committing. Bind the snapshot at microphone capture as well. A delayed transcript can otherwise arrive after the cursor changed.
- **19** identical batches replay. The same capture reinterpreted after an advance may be rejected instead. Deduplicate by owner, round and capture before parsing or requesting a proposal.
- **21–22** wrong-owner and expired-round fixtures pass. Recheck session generation, active round, consent and closure after every asynchronous boundary, including immediately before speech and persistence. Test sign-out and account switch during a delayed reply.
- **23 remains open.** I called `reconcile` in `web/engine/reducer.js` with matching owner, round and card digest but omitted revision. It returned `confirmed`. Require a matching committed revision and snapshot identity before clearing pending work. Test missing, old and unrelated acknowledgements.

## Hands-free and integration risks

In local Chromium with recognition and speech synthesis stubbed, the demo spoke “Bogey, 5 on hole 1?” and saved after a spoken yes. It required **two microphone clicks**. The demo only starts recognition in the click handler. Prompt creation also precedes speech playback. Arm the reply window on actual playback completion, automatically resume listening, and reject echo, cancelled speech, expired or superseded turns. Test interruption and audio focus on phones. No real microphone, Gemini or hosted account was tested.

- `web/app.js` edits the hole array directly. `web/round-controls.js` applies manual edits and restores the cursor. `web/core.js`, `web/experience.js` and `web/round-pipeline.js` already resolve scores, apply plans, advance, undo or announce results. A second writer could double-count or speak conflicting receipts. Inventory imports, watch input and course edits before changing write authority.
- `web/account-save.js` syncs snapshots. Keep its revision semantics aligned with batch receipts. Carry owner changes and expiry from the member and round lifecycle. Browser storage without Web Locks cannot guarantee atomic cross-tab read-modify-write. Exercise overlapping tabs and failure recovery before enabling persistence.
- More conservative replies can create extra questions. Measure completed voice conversations, repeated prompts and abandoned corrections as well as first-turn accuracy.

## First proposed step · silent shadow mode

1. Behind a default-off development flag, take a detached snapshot **before** the existing pipeline processes each final capture. Convert the app's array to numbered holes. Preserve unknown par, shots, penalties, cursor, prior advance, version, expiry, owner and round. Reject incomplete or stale mappings.
2. Run only pure analysis and policy on the copy. Keep any simulated follow-up state in disposable memory. Never consume a real yes for a shadow prompt the golfer never heard. Replay multi-turn scenarios separately. No second microphone, speech, provider request, persistent store, sync, cursor change or user-facing output.
3. Compare the predicted action, target, total, shot fields and advance with the existing outcome. Count disagreements locally by category. Keep no audio, transcripts, quotes, account IDs or AI memory. Clear comparisons on sign-out, round switch and expiry. A shadow exception must leave the old path untouched.
4. Prove identical app state, request counts and spoken output with the flag on and off. Use a new blind set across golfers and 9/18-hole cards. Investigate every wrong write and independently adjudicate disagreements. Disable the flag to stop comparison. Require Claude's recheck and Ben's approval before any change in write authority.

**Claude recheck request** — Review this branch read-only against `8f9b96c`. Rerun the commands above, challenge the changed generated expectation, and try fresh mixed-speaker, interrupted, delayed and contradictory exchanges. Report exact transcripts, before/after cards and proposed versus actual writes. Keep all testing local and synthetic. No merge or release.
