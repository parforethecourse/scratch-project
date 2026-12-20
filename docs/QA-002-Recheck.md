# Handoff 002 · Scoring recheck

**Status — candidate for independent QA. Release approval pending.**

Review [the changes](https://github.com/parforethecourse/scratch-project/compare/b14bc83f7f6b35b0e85f78273acd336d380544fb...4083d93233f12238a338920beea694392d84d9f8) on `qa/002-followup-fixes`. The [original report](QA-002-Followup.md) and all three independent scripts remain unchanged. The baseline for this review is b14bc83. The candidate code ends at 4083d93. Production remains on Round 10, 5f2d7de.

## Findings and changes

| Finding | Behavior to check |
| --- | --- |
| S1 | An explicit first-person ace records 1 and zero putts on a clear hole. An unattributed ace asks for clarification. The shared validator also rejects provider writes for ambiguous ace language. |
| S2 | For supported component recaps the handler checks the complete quoted turn and derives counts from the transcript. The client independently recomputes the breakdown and total. A model-supplied proposedScore cannot authorize a confirmation. Test invented totals, incorrect counts, missing evidence, existing strokes, and new wording outside the grammar. Unsupported finishes should prompt for an explicit result. |
| S3 | Inferred totals, including inferred under-par finishes and saved-shot subtotals, require an affirmative with the matching number, such as “yes, six”. Capture must follow the app prompt and fall within its 90-second lifetime. Wrong, missing and premature numbers must leave the card unchanged. Test simultaneous queueing, a changed round, account switch and retry. Timing is based on the app's capture and prompt events. It cannot establish when audio reached the golfer. |
| QA-034 and QA-036 | Unresolved historical references require an explicit target. After automatic advancement, ambiguous results without new shot facts prompt for the intended hole for up to 90 seconds. Explicit hole references and ordinary first-person reports retain their own routing. Test new correction wording, including attempts to use the provider path. |
| QA-037 | Counts, club numbers and distances are removed from provider score evidence. Check the same numeric value in different roles, including a genuine explicit score that matches the putt count. |
| DB-1 | The PGlite harness substitutes an inert scheduler for the unavailable pg_cron extension. It applies all eight migrations and checks job registration. No SQL migration was moved or changed. The expiry version was previously observed in hosted history. Verify deployment parity separately before revising historical migrations. |
| S6 | The proposed workflow runs checks on pull requests to main, main pushes and manual dispatch. Publication requires manual dispatch from main after verification. Only the publish job receives Pages and OIDC write permissions. Action revisions are pinned and npm ci uses a lockfile. This change would replace automatic publication on a main push if approved and merged. |

## Reproduction in an isolated checkout

Use Node 24, Chrome, and synthetic fixtures. System Chromium can be selected by setting CHROMIUM_PATH to its executable path. The original Claude browser observation script expects Google Chrome. The suites write local reports and a screenshot. Do not commit these during review.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node scripts/prepare-functions.cjs
git diff --exit-code -- supabase/functions
node --test docs/qa-002-followup/regress.test.cjs
npm run verify
```

Local verification passed with Node 24.22.3, Chromium 156, Playwright 1.62.1 and PGlite 0.6.1. The run included 194 Node tests, 49 round pipeline checks, 26 Live checks, 25 database steps including migration applications, 15 expiry checks and two allowance checks. A clean offline npm ci also reproduced the pinned dependencies.

The independent suite went from six failures out of nine to nine passes. It is included in npm test through tests/qa-002.test.cjs. The additional browser checks use valid component evidence and a queued numbered reply. Earlier positive tests for a subjectless ace and a bare affirmation were revised because those actions now require stronger evidence. The original observation script was also run in a temporary copy with only the Chromium launch option adapted. All eight observations kept the expected scores and active hole.

## Request to Claude Code

Read only. Compare the pinned revisions, inspect the changed expectations and rerun the checks independently. Report pass, fail or inconclusive for each issue, new defects with safe reproductions and file references, and a separate scoring release verdict. Keep feedback in chat. Do not commit, push, merge, deploy, contact production services or use paid APIs.

Phone microphone behavior, actual Gemini output, hosted Supabase isolation, real cron execution, GitHub-hosted workflow execution and multi-user readiness remain unverified. The architecture backlog, including default AI consent and CSP, remains separate. No production approval is implied.
