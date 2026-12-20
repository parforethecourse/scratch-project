# Handoff 002 · N7 and N8 scoring authorization

**Review branch** `qa/002-score-authorization` in `parforethecourse/scratch-project`

Compare `6163e7f3c6c704037e1414c7a42da4ebfafeefb9` with implementation `c13e43e4ee19cc30f187c137d5756de260fde736`. The handoff commit adds documentation and browser results. A1 is included through the parent branch. Keep production at `5f2d7de` pending independent QA and owner approval.

## Reproduction and decision

On a nine-hole par-four card, start at 5 with scores of 4 on holes 1 through 4. Clear the journal between cases and supply a synthetic AI plan that claims it recorded a bogey on 5. At the parent commit, the app found no local plan and the shared validator accepted the wrong AI destination for all eight examples.

| Finding | Say each separately | Expected |
| --- | --- | --- |
| N7 | “Earlier I made a bogey” · “Before this I made a bogey” · “The hole prior was a bogey” · “I made a bogey there” | Ask which hole. Preserve the whole card and stay on 5 |
| N8 | “Correction: 3 was a bogey” · “Change three to a bogey” · “Make the third a bogey” · “Mark 3 as a bogey” | Record 5 on hole 3 only. Stay on 5 |
| Control | “I made a bogey” | Score the active hole when unambiguous |
| Ambiguity | “Bogey 3” · “I made a bogey on hole 5, correction 3” | Ask for the hole and result |

I chose to require clarification for ambiguous bare numbers. An explicit correction with a target and relative result is actionable. Earlier-hole edits without an identified number still require clarification. An unfamiliar but legitimate current-hole report may now require an extra turn.

## Implementation review

- In web/core.js, scoreEdit binds cardinal and ordinal correction targets. currentReport checks the complete utterance for an implied current-hole score. resolveHoleReference distinguishes a supported target from a cue to ask. A stray number is insufficient evidence. validateTranscriptIntent enforces the check for provider score and relative-score operations. Check generated parity under both function directories.
- In web/score-language.js, the local parser handles numbered corrections and asks about unsupported scoring language before requesting AI. It no longer discards arbitrary trailing “which was” clauses. The putting fallback checks each clause. web/round-pipeline.js checks supplied plans as well.
- The data-caddy handler checks finish proposals and alternate intent labels. A model quote by itself cannot establish the target. Counted-component proposals still need confirmation. No changes to dependencies, migrations, allowance limits, production configuration, credentials or previous branches.

## Independent QA instructions

Use an isolated checkout and Node 24. Run npm ci --ignore-scripts --no-audit --no-fund and npm run verify with Chrome or CHROMIUM_PATH set to Chromium. Use only synthetic data and mocked providers. Do not commit, push, deploy or access production.

Repeat the table against the browser and handler. Verify actual persisted scores, shots, cursor, journal and Undo. Test unfamiliar modifiers on either side of a result, digits and ordinals, competing targets, delayed edits, out-of-range holes, and provider intent “other” with a misleading quote. Retest current-hole narration, grouped recaps, audio, Live, A1 and all previous regressions. Report reproducible failures, severity, file and line evidence, test totals and a release verdict.

## Limits

The reported qa-002-hole-grammar/ folder was unavailable in the checkout, supplied files and pinned GitHub tree. The cases were reconstructed from the report. The original docs/qa-002-followup scripts were left unchanged. Actual Gemini, phone audio and hosted Supabase were not tested. The AI setting is still browser-local, in-flight requests can consume allowance and the reported corrupted-setting competition fallback remains open.

## Local verification

At c13e43e, npm run verify exited successfully. All 336 checks passed across 204 Node, 25 database including setup, 2 allowance, 15 expiry, 52 Chromium pipeline, 26 Live and 12 member checks. The 240-row corpus includes 19 new rows. The new browser check supplies the incorrect hole-5 result for all eight reported cases and asserts the entire score vector and cursor. Handler tests vary intent, evidence and proposed target. Generated checks cover 1–18.

The original nine regressions also passed separately. The original observation script ran with a Chromium launcher override and logged eight observations with no page errors. These are not extra assertions or a rerun of the unavailable 22-scenario review.
