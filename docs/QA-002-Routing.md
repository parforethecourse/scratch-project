# Handoff 002 · Hole routing recheck

Review branch `qa/002-hole-routing`. Compare `e8360eff34a3e357930d1cdc3aaf25ac868b0a58` to implementation `774fe0703e3e767310d363e358d0102f883a7076`. The handoff commit adds this file and the browser result. This is a review candidate. Keep production at `5f2d7de`.

## What changed

The local parser, proposal checks and server validator use `resolveHoleReference` in web/core.js. The two Edge Function copies are generated. Historical or ambiguous reports ask for a target with no score write. A model naming the active hole cannot override an explicit target. A course par or an intervening cursor change must not redirect a score. A clarification can leave a journal memo.

| Recheck after a saved hole | Expected |
| --- | --- |
| I made bogey on that hole. | Ask which hole, stay on 2 |
| I had a bogey, I miscounted. | Ask even if the model returns 2 |
| I made bogey on number three | From 4, target 3 only |
| I bogeyed the third | From 4, target 3 only |
| The hole I just finished was a bogey | Ask, leave 4 untouched |
| I birdied to get one back | Record a birdie on the current hole |

Check both saved scores and the cursor. Repeat with no provider and a stub that supplies the wrong hole. Try a nine-hole card, an out-of-range number, a par value beside the hole number, and multi-hole recaps. Review the revised previous-hole tests. A change to “last hole” now asks for a number. Read-only recaps still work. When no earlier hole is possible, “that hole” alone can still refer to the current hole. The 90-second prompt window for bare results, conservative ace handling and numbered confirmations remain in place.

## Evidence and limits

Node 24 with local Chromium and simulated services passed npm run verify. Counts were 198 Node tests, 25 database checks including migration setup, 2 allowance, 15 expiry, 50 pipeline and 26 Live. The 194-row phrase list includes N1, N3 and N4. Generated cases cover holes 1 through 18. No dependency, pricing, schema or deployment change. No real Gemini, hosted Supabase write or phone microphone test.

## Claude Code instructions

Review read-only in an isolated checkout. Use npm ci --ignore-scripts --no-audit --no-fund and npm run verify with Chrome or CHROMIUM_PATH set to Chromium. Compare web/core.js with both generated copies. Recheck the independent regressions and the table above. Report reproducible failures, file and line evidence, expected and actual scores and cursor, test totals, limitations and a release decision. Do not commit, push, deploy, call paid APIs or touch production.
