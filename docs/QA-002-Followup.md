# Handoff 002 follow-up QA report

Claude (independent QA), 2026-12-20. Reviewed commit `ba6500df20cb2e3e7803a63dc8e32958e340cfcb` on `qa/handoff-002-scoring-architecture`. Read only: no app code changed, nothing deployed, no production service contacted. Findings go to Codex through the owner.

## Verdicts

Scoring release stays **FAIL**. Four scoring defects now reproduce end to end in Chrome against the real web app (mocked auth, storage and provider); each writes a wrong score and advances the hole.

| Area | Verdict | Confidence | Basis |
| --- | --- | --- | --- |
| Scoring, source | FAIL | High | S1, S3 (P1) and QA-036, QA-034 residual (P2) confirmed by execution |
| Scoring, live service | INCONCLUSIVE | Low | No real Gemini, Supabase, phone or microphone used |
| Multi-user readiness | Not ready | Medium | A1, S6, A9 confirmed statically; RLS checks pass on PGlite, not a Supabase stack |
| Existing test suites | PASS with one exception | High | All listed suites pass; `tests/database.cjs` crashes at this commit |

The three `core.js` copies share blob `9100e28b…` before and after `prepare-functions.cjs`.

## Test runs

Environment: Node 22.23.5 (CI uses Node 24), Google Chrome via Playwright `channel:'chrome'`, Playwright 1.62.1 and PGlite 0.6.1 via `npm install --no-save --ignore-scripts`. No lockfile exists.

| Command | Result |
| --- | --- |
| `node scripts/prepare-functions.cjs` | OK, no diff |
| `npm test` (11 CI files) | 177 pass, 0 fail |
| `node tests/round-pipeline-browser.cjs` | 47 PASS |
| `node tests/live-browser.cjs` | 26 PASS |
| `node tests/golf-language.cjs` | 5 of 5 (188 rows × 3 `core.js` copies) |
| `node tests/ai-allowance.test.cjs` | 2 PASS |
| `node tests/round-expiry-database.cjs` | 6 PASS |
| `node tests/database.cjs` | **Crash**: `extension "pg_cron" is not available` applying `20261214022413_round_activity_expiry.sql` |
| `database.cjs` minus the expiry migration (`docs/qa-002-followup/db-noexpiry.cjs`) | 7 migrations applied, 16 RLS/ledger checks PASS |

Regression scripts in `docs/qa-002-followup/` (run from the repo root after `npm install` and `node scripts/prepare-functions.cjs`):

- `regress.test.cjs` — `node --test docs/qa-002-followup/regress.test.cjs`. Asserts the safe behaviour, so a failure means the defect reproduces. At `ba6500d`: 3 pass, 6 fail.
- `s-browser.cjs` — Chrome end-to-end observations (8), built on the `round-pipeline-browser.cjs` harness. Prints `OBSERVED` lines; writes no result files.
- `db-noexpiry.cjs` — `tests/database.cjs` with the expiry migration skipped and no result-file write.

## Findings

Starting state unless stated: active 18-hole round, synthetic card, hole 1 par 3, others par 4.

| ID | Sev | Class | Where | Exact input → observed | Expected / fix |
| --- | --- | --- | --- | --- | --- |
| S1 | P1 | Confirmed (Chrome e2e) | `web/core.js` `aceResult` L87–94; `web/score-language.js` `parseStatement` L311–317 | On hole 1, "That was a hole in one!" and "It was an ace." each save score 1, putts 0, reply "Great shot! Hole 1: 1, hole in one", advance to hole 2. "That was an ace on hole 3" saves hole 3. The strict provider validator also accepts score 1 for this quote. | No write without a first-person subject; ask. Remove `that was \|it was` from the local grammar and from the ace acceptance in `validateTranscriptIntent`. |
| S3 | P1 (was P2) | Confirmed (Chrome e2e) | `score-language.js` `holeReply` L210–218; `round-pipeline.js` `runRoundQueue` | "Should I record 6 on hole 1?" then "yeah" saves 6. A "yeah" captured 4 ms after the first utterance, before the question existed, also confirmed it: the queue never compares the reply's capture time with the proposal time. | Accept only a reply captured after the question was delivered, and require the number ("yes, six"). |
| S2 | P2 (was P1) | Confirmed (handler with mocked Gemini, plus Chrome) | `supabase/functions/data-caddy/index.ts` `reviewFinish` L20–83; `round-pipeline.js` `reviewProviderReply` L44–56 | Transcript "Ugh, lots of putts on that one." has no numbers. A model reply of score 6 with evidence "lots of putts on that one" returns `proposedScore:6`. Alone it only proposes; with S3 it writes 6 (+3 to par) and advances. | Model returns stroke components only; the app computes the total and reads back the breakdown. |
| QA-036 | P2 | Confirmed (Chrome e2e) | `score-language.js` `clarifyFinish` L255 cue list | Hole 1 saved as par, auto-advanced. "Nah, double bogey." (provider returns hole 2) saves double bogey on hole 2 and advances to 3. "Strike that", "On second thought", "Let me rephrase", "Oh hang on" do the same at module level. "Actually, double bogey." correctly asks. | Generalised rule, not cue lists: during the post-advance window a bare result with no new shot facts is a possible correction; ask. Add these to the corpus. |
| QA-034 residual | P2 | Confirmed (Chrome e2e) | `core.js` `unresolvedHole` L126–128 | On hole 3 (holes 1–2 scored), local parser returns null for "Two holes back I got a bogey"; a provider plan for hole 3 passes the strict check; hole 3 saves 5 and advances to 4. "Back on the previous green I two putted for bogey" saves hole 3 without advancing. | Fail closed on any back-reference the grammar cannot resolve; drive it from corpus rows. |
| DB-1 (new) | P3 | Confirmed | `tests/database.cjs`; `supabase/migrations/20261214022413_round_activity_expiry.sql` | RLS suite crashes on `create extension pg_cron` (absent in PGlite), so no RLS check runs. The migration header says "PROPOSAL ONLY" but it sits in `migrations/`. | Stub cron in the harness; move proposal SQL out of `migrations/` so `db push` cannot apply it. |
| QA-037 | P4 | Static, mitigated | `validateTranscriptIntent` | 5 of 6 binding cases rejected (swapped clubs, swapped distances, reused number, club digit as putts, swapped relative result). "Two putts for par" with provider score 2 is accepted by the validator; the local parser and `reviewFinish` stop it first. | Bind putt counts to their role in the validator too. |
| S8 | — | Not reproduced | `correctedRecap` L284–292 | 5 phrasings starting with a real club (e.g. "Driver, no wind at all, 8 iron and two putted") all return null; no club dropped. | Keep as corpus negatives. |
| QA-034 (local) | — | Fixed locally | `unresolvedHole`, `previousTurn` | "the hole before", "the hole before last", "the one before" ask which hole. | — |

Confirmed statically: A1 (`enabled:saved.enabled!==false` in `web/member.js`); S6 (`pages.yml` runs only the 11 Node files, deploys on push to `main`, actions pinned to tags); no lockfile; no CSP. Secrets sweep of the working tree: only the Supabase project URL and `sb_publishable_` key in `web/member.js` (public by design). The 37 `innerHTML` sites use a shared `esc()`; a heuristic scan found no unescaped user or AI text (not exhaustive). P4: the `analysis` prompt concatenates `body.question` without JSON-quoting it.

## Corrections to the Handoff 002 report

- **S4 drops from P2 to P3 (static).** A missing `inputTranscription.finished` flag does not make every Live entry fail: `turnComplete` (`web/live-caddie.js` L129) also marks the input finished and calls `submitLiveTranscript`, so the app pipeline still processes the words. Only the model's tool call can get "not saved" after the 1.8 s wait. Not checked against the real service.
- **A9: `rls_auto_enable()` is not a defect.** `202612060005_live_hardening.sql` L4 guards the revoke with `to_regprocedure(...) is not null`. Other A9 items stand.
- **QA-038 closed for both functions.** `data-caddy` calls `validateTranscriptIntent(words,plan,body.context,true)` on the final plan; `watch-caddy` produces no write plans.
- **`docs/QA-001-Round-10.md` is Codex's Round 10 brief**, not a QA outcome; QA-034 to QA-041 statuses above come from this run.

## Limits of this run

- Every provider reply was a mock: these tests show what the app accepts, not what Gemini returns.
- No local Supabase stack (Docker daemon unavailable); RLS checks ran on PGlite with stubbed `auth` and `storage`. A per-role, per-operation matrix on a real local stack is still open.
- Live behaviour unverified: `finished` flag, `expireTime`, echo, phone audio, interruption.
- Git history not scanned for secrets (shallow clone).
- Not read in full: `web/app.js`, `web/upgrades.js`, `web/assistant.js` (covered only by the sweeps).
- A2–A8, A10–A12: no new tests; status unchanged from the static report.

## Recommended next task for Codex

Fix the confirmed scoring writes and lock them in CI before any architecture work.

1. **S1:** require a first-person subject for an ace in both the local grammar and the provider validator.
2. **S3 and S2:** accept a confirmation only if captured after the question was delivered and it names the number; have the model return stroke components, not a total.
3. **QA-036 and QA-034 residual:** after an automatic advance, a bare result or an unresolved back-reference asks which hole, whatever the wording; build from owner-supplied corpus rows, not new regex cues.
4. **CI:** add `round-pipeline-browser`, `live-browser`, `golf-language`, `ai-allowance` and a fixed `database.cjs` to `pages.yml`, run before deploy, pin actions to SHAs.
5. **Regression tests:** move `docs/qa-002-followup/regress.test.cjs` cases into `tests/` as permanent negative controls (they fail today, as they should).
