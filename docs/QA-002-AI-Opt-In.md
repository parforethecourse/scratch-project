# Handoff 002 · A1 and combined review

Review `qa/002-ai-opt-in` in parforethecourse/scratch-project. Implementation `6d556f9b96268784974f6329c1cc7e7a87a8075a` builds on scoring handoff `8304fb22a7bef5f0d9495f21df0e77302c338d5c`. The final commit adds this document. See [the scoring handoff](QA-002-Routing.md). Keep the live baseline at `5f2d7de`.

## A1

New browser accounts start with AI, direct audio and Live mic off. Only a boolean true under that member's key restores a setting. The old shared preference is ignored. Account and assistant controls share the same save path. Disabling AI clears both capture preferences and stops capture. The web caddy request wrapper checks the account and preference before and after session renewal and before accepting a response.

Existing per-member true values are preserved. Older saves may reflect previous defaults. The app cannot prove historical consent. This preference is browser-local. It does not enforce server-side consent, cancel requests already sent, guarantee zero spend, or disable browser speech services. No billing settings, quota changes, dependencies or production configuration changes were made.

## Independent acceptance

1. Compare the scoring branch against e8360ef and this branch against the scoring branch. Review the six phrases and altered assertions in the scoring handoff.
2. Use two synthetic users in one browser. Seed an old global true. Verify a new account starts off, local scoring works, and disabled requests never reach a function. Try malformed storage, reload and account switching.
3. Enable AI, check persistence, start mocked Live, then turn AI off via Account. Verify capture and preview stop, stale results cannot affect another member, and re-enabling AI alone leaves audio and Live off. Check token and preview paths separately from text interpretation.
4. Use an isolated checkout with Node 24, npm ci --ignore-scripts --no-audit --no-fund and npm run verify. Set CHROMIUM_PATH if using Chromium. Only write disposable test output. Do not commit, push, deploy or contact hosted services. Return one report with separate scoring and A1 verdicts, reproducible evidence, gaps and a release recommendation.

## Local evidence

All 198 Node, 25 database, 2 allowance, 15 expiry, 50 pipeline, 26 Live and 12 account checks passed. The account suite now runs in verify. The original nine regression tests also passed separately. The independent observation script ran using a Chromium launcher override and logged eight observations with no page errors. Those observations are not eight additional assertions.

Physical microphone, actual Gemini, hosted database behavior and billing remain unverified. Keep release on hold for independent review. Branch protection, CSP, versioned Auth settings, global usage and storage caps, permission tests and history scanning remain separate work.
