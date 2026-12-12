ROUND RELIABILITY DEPLOYMENT VERIFIED — December 11, 2026: Commit f8ec731041a07aab1b742f9c47482f909a1a3af2; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48917237420 succeeded. data-caddy v17, watch-caddy v11 and live-caddie v6 ACTIVE. Twelve changed hosted assets matched workspace SHA-256; all three unsigned backend POSTs returned 401. Hosted synthetic browser checks passed: 17 round-pipeline, 23 Live, 12 course-input and one exhausted-allowance manual-score scenario. Local verification passed 97 logic/backend and 160 browser checks. Real Supabase rollback tests confirmed persisted six-hole total 26, unchanged playing hole 10, reusable tee data, revision protection and owner isolation; no fixtures remained. These are not actual iPhone/Google acceptance tests. No cloud card/state existed to recover; phone-local data is preserved and reviewed cards can now sync automatically. See docs/ROUND-RELIABILITY.md for behavior and limits. No schema, billing, secret, model or quota changes.

FRIENDLIER INPUTS DEPLOYMENT VERIFIED — December 11, 2026: Commit b393f3783cd924a52110bf662dfddec643df46a5; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48824713634 succeeded. Seven hosted assets matched local SHA-256 hashes, including the unchanged course-dashboard.js. Eleven input browser scenarios, 23 quiet Live scenarios and one exhausted-allowance manual-score check passed against the hosted site with synthetic Auth/storage and mocked directory/image/audio responses. Real Google photo reading/recovery and iPhone camera accuracy are not claimed; the user must retry their card. Public name-search checks separately verified real HTTP 200/CORS for Charwood and Lake Junaluska. data-caddy v16 and watch-caddy v10 ACTIVE; unsigned POSTs returned 401. Live remains v5. Full local evidence is 85 logic/backend and 142 isolated browser checks. Dashboard feedback is recorded in USER-FEEDBACK.md with its redesign deferred. No actual customer data, billing, model, credentials or schema changed; free services and cap remain unchanged.

FRIENDLIER BAG / COURSE INPUTS — December 11, 2026: Dashboard simplification is recorded in docs/USER-FEEDBACK.md and is explicitly deferred. No Dashboard source/layout change. My Bag has standard club-slot choices (including mini driver, woods, irons, five wedge labels, hybrids and putter), preserves canonical/history names and existing custom slots, and folds optional specs away. Putters accept an unknown loft and use putting records, never a full-swing advice baseline. No existing measurements are renamed or deleted.

Course photo selection now starts reading automatically. One read extracts candidate tee rows; tee selection needs no second AI call. The detailed grid is folded away, numbers remain reviewable, and a course/tee/unit confirmation is required before saving. Additional sides fill missing values for matching tees/units while keeping reviewed values. Photos remain temporary. Failure retains the draft/photo with inline Retry/manual recovery; there is no initial Read button. Internal 502/503 retries use bounded exponential delay (up to three provider attempts within the same 20-second deadline and one application ledger claim). Limits/billing/model are unchanged; Google availability is not guaranteed.

Live diagnostics confirmed course_card 503 failures on December 11 at 16:00 and 16:01 UTC after the previous retry, not an invalid key or app-cap response. The free public OpenGolfAPI search returned HTTP 200 with browser CORS for Charwood Golf Club (West Columbia, SC) and Lake Junaluska Golf Course (Waynesville, NC). Name lookup is restored as debounced search, with saved courses matched locally. Only typed queries are sent, no GPS/credentials/photos/scores. No community yardages are silently imported; official printed cards remain separate. No directory signup/key is needed for these verified reads. Attribution is visible.

Verification: 85 deterministic/mocked-backend checks and 142 isolated browser checks pass, including 11 new input checks and the existing 23 Live/17 conversation checks. New mobile layouts inspected. Real iPhone camera/multi-tee OCR and current Google recovery remain unverified. Backend/frontend publication is recorded separately after deployment. No schema, billing, credentials or customer-record mutations. Shared application AI cap remains 30/account/UTC day; manual entry and course-name search use no Gemini allowance.

QUIET LOGGING DEPLOYMENT VERIFIED — December 11, 2026: Final frontend commit 5493dad86ca501be547a937841250d70f5ff9983; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48798261271 succeeded on retry. The first attempt passed all 76 tests but its deploy step temporarily could not find the just-uploaded Pages artifact; retrying the failed job resolved it without source or hosting changes. Six public assets matched workspace SHA-256 hashes. All 23 Live and 17 regular conversation browser scenarios passed against the hosted site with synthetic Auth/storage, mocked Google/socket responses and mocked playback. This is not real iPhone or Google speech acceptance. The Live timing case covers a tool preceding its independent user transcript and early turn completion. live-caddie v5 ACTIVE and rejected an unsigned POST with 401; data-caddy v15 and watch-caddy v9 remain unchanged. In total 76 deterministic/backend and 131 isolated browser checks pass. No actual user records, billing, credentials or allowance changes. Current shared cap remains 30 AI requests/account/UTC day. Physical phone tone/permissions/Live acceptance is pending.

QUIET VOICE LOGGING — December 11, 2026: Routine logs, corrections, hole changes, round completion and Undo now use a green check and a short local tone instead of spoken acknowledgements. The normal text/dictation/direct-audio paths speak for requested answers or missing-data clarification. Explicit Read aloud and voice auditions remain available. Uncertain statements remain memos; questions do not create shot statistics. Failures and memory-only saves are visible, silent and never receive a success tone. The tone requires an already-unlocked running audio context; physical iPhone audibility remains unverified.

Gemini Live adds a per-user-turn playback gate: generated text/audio waits for a validated tool decision, routine output is discarded, and only a requested question or a clarification opens playback. New input, cancellation, interruption, turn completion and account/session cleanup prevent stale speech from carrying over. Buffered output is bounded to 30 seconds/4,000 text characters. Tool replay does not resave or repeat the ding. Server instructions request silent logging too. No new model, billing, schema, stored-round migration, permanent credential or cap changes. Live sessions remain two minutes and the shared application allowance remains 30 AI requests/account/UTC day; quiet playback is not a quota-increase or unlimited-use claim.

Verification: 76 deterministic/mocked-backend tests and 131 isolated browser checks passed, including 23 Live and 17 conversation checks. Real iPhone microphone/Live turn-taking, volume and tone acceptance remain pending. Deployment and public-site verification are recorded separately after publication.

COURSE-CARD DEPLOYMENT VERIFIED — December 11, 2026: Commit 3395e4eb6c7270979eb607df07649e621e95c1a6; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48793674326 completed successfully. Seven deployed assets (index, core, caddie UI, styles and all three new course modules) matched local SHA-256 hashes. All ten course-card browser scenarios also passed against the hosted website using isolated synthetic Auth/storage and a mocked image result. A separate hosted-page check saved a manual score with an exhausted allowance and no AI requests. data-caddy v15 and watch-caddy v9 rejected unsigned POSTs with 401. No actual user records were read or changed. Real iPhone photo extraction/selected-tee accuracy and audio acceptance remain unverified. The 30-request cap is unchanged.

COURSE CARDS / COURSE PERFORMANCE — December 11, 2026: Personal Course Library now accepts manual printed tee values or an explicit, review-required photo extraction. Course selection automatically loads its preferred saved tee card; planned rounds pin their own card and do not enter played statistics. Starting copies pars and printed lengths, never scores. Updating a course does not rewrite round snapshots. Adding a matching first card after starting attaches it while preserving recorded scores. Cards/plans remain in the existing per-account device state and explicit revision-protected cloud backup, not a shared course database or automatic cloud sync.

Dashboard filters recorded rounds by course, 9/18 holes and tees, with on-course carry/total statistics separate from unassigned range measurements. Lowest-average highlights require three completed same-course/same-tee rounds; FIR/GIR highlights require 18 known opportunities across three rounds. Driver highlights use recorded total distance, labelled reported or measured. These raw comparisons are not difficulty-adjusted. Existing data, geometry and audited source are preserved. GPS/provider search controls are retired from the visible site; no geolocation starts. Live context distinguishes printed hole length from remaining target distance and uses user-reported distances. No paid GPS upgrade, trial/paywall, quota increase or 200-turn optimization is implemented.

Checks: 75 deterministic/mocked-backend tests and 123 isolated browser checks passed. Photo extraction and camera/microphone/voice behavior on a real iPhone remain acceptance items; mocked image results are not a live Google OCR claim. data-caddy v15 and watch-caddy v9 are ACTIVE; Live remains v4. The former adds authenticated printed-card extraction, the latter only synchronizes the shared validator. No schema, secrets, billing or customer-record mutation. The existing 30 shared AI requests/account/UTC day remains; manual cards, planning and statistics use no AI requests. A requested photo read uses one application request (bounded provider transient retry unchanged). Frontend publication verification is recorded separately after deployment.

Current December 7 stabilization: Experimental voices are paused; replies use the phone default. Failed AI entries are clearly Not processed and do not imply a saved score. Existing records are retained. See docs/LIVE-STATUS.md for current evidence; earlier natural-voice preview notes are historical.

Voice update December 7: Keep Gemini; exact contextual golf commands now have a fast validated path, short follow-ups remember the current hole and recent subject, and reply voices/timing are configurable under Round Caddie. Quick device voice is default; optional free-tier Gemini natural-voice preview may be slower and is not physically verified. No local model server or paid service is required.

December 7 assistant update: Round Caddie now requires course/tees/hole setup, identifies local versus AI understanding, offers connection/playback tests, and supports an explicit opt-in direct Gemini audio path. Audio/device acceptance is still pending. See docs/LIVE-STATUS.md for exact verification.

# The Scratch Project — V2 continuation

Live website: https://parforethecourse.github.io/scratch-project/. Database, authenticated Gemini voice interpretation and deployment have been verified. The member landing page adds private account access; see [current verification and remaining steps](docs/LIVE-STATUS.md).

Measure. Practice. Improve. • The Data Caddy

This continues the user-supplied **Scratch-Project-V2-Fresh.zip**, preserving its working forms, charts, colors, local storage and manual cloud backup. It is an enhancement of that supplied archive, not a claim that the earlier sandbox download was recovered byte-for-byte. Start with [the original-code audit](docs/AUDIT.md) and [current verification](docs/TESTING.md).

## Run locally

Use Node.js 24 or newer. From this project folder:

```
node scripts/serve.cjs
```

Open http://127.0.0.1:8080. No frontend packages, paid APIs or build steps are required for local features. The site starts empty. The synthetic CSV is for testing only. Use Settings → Export JSON before migrating existing records or moving between domains. A browser preview and GitHub Pages have different local storage; records do not transfer automatically.

## Conversational update — December 7, 2026

Round Caddie now combines tap-to-talk, automatic saving of clear commands, concise spoken replies and a journal with conditional Undo. Keyboard entry is optional. Dashboard contains history/progress, and Account holds competition mode (off unless explicitly saved on). Clear local commands work without Gemini; broader interpretation requires the existing private opt-in. Uncertain speech remains a memo. Device saves and manual cloud backups are distinct; Watch notes still require website application. Physical voice/GPS behavior requires device acceptance.

## Implemented in this continuation

- My Bag equipment setup: club/slot, brand, loft, optional model, shaft, grip and modifications, with edit/remove and retained historical shots.
- Round Caddie under Voice Log: one tap-to-talk entry point for on-course questions and reviewed logging. Automatic speech submission uses supported browser speech recognition; keyboard dictation remains available. Advice uses shared deterministic evidence checks on phone/map/Watch. Watch logs still need website inbox review and physical-device tests.
- Personalized carry comparisons require 20 measured full shots per club across 3 practice dates within 180 days, known equipment and acceptable carry variation. This starting rule does not guarantee prediction accuracy. Equipment edits reset advice eligibility while preserving history.

- Reviewable local voice drafts, contextual rounds/practice, structured target/carry/total shot fields and last-shot corrections.
- Known FIR/GIR opportunities include holes whose scores are not yet entered.
- Defensive nested backup validation, preservation of invalid original storage, and explicit account partitions.
- Existing weighted club averages plus individual measured-shot median, 20th-percentile carry and standard deviation.
- CSV column mapping, review before import, unit conversion, file/shot-identity duplicate checks and session assignment without adding measured shots to stated range volume.
- Scorecard photo attachment, optional private original upload and Gemini extraction/reconciliation UI.
- Course geometry import with provenance; mathematical GPS/green/hazard distances, target selection, carry comparison and distance-only competition mode.
- Server-side Gemini handler with verified user auth, constrained action plans, response validation, idempotency and a 30-request daily user cap.
- Retry-safe, revocable, expiring Watch token RPCs and a separate deterministic Watch caddie endpoint.
- Weekly repetition/round goals and active-session resume.

**Implemented does not mean live-verified.** See the testing report for the distinction. No real SC4 export, real watch, live Gemini request or deployed Supabase project was available during local testing. Watch logs currently enter an inbox for website review; they do not automatically apply structured changes to the cloud snapshot. Browser AI drafts must be reviewed before saving. Cloud synchronization remains explicit push/pull with revision checks.

## Live setup

See [DEPLOYMENT.md](docs/DEPLOYMENT.md). Do not run SQL against an unknown populated project. Inspect the existing schema, export existing data, apply additive migrations in order, and verify the actual API grants/RLS. The foundation migration retains V2 RPC signatures. New devices should use the retry-safe endpoint.

Gemini secrets belong in Supabase function secrets, never web files or Git. The server deliberately refuses AI until `GEMINI_FREE_TIER_CONFIRMED=true` and a currently verified free model is configured. No model is assumed permanently free. The AI opt-in describes free-tier data use. Missing quota or configuration falls back to local drafts, with no paid fallback.

Only `web/` is published by the Pages workflow. The full project includes backend source, migrations and tests. GitHub Pages cannot run the server functions. Keep the repository public only if intended; free Pages availability depends on the account/repository plan. No paid service was activated by preparing these files.

## Course data and devices

Course Library supports free OpenGolfAPI name lookup. Location permission is requested only when Use GPS is tapped. Ready-to-hit questions use a recent fix plus a reviewed green center; manual target distances also work. GPS status updates preserve unsent dictation. Charwood still lacks provider green coordinates; optional user-marked centers require an on-course check. Microphone permission errors are shown with keyboard-dictation fallback.

Charwood was found in OpenGolfAPI, but its returned record had no hole coordinates, green polygons or hazards and inconsistent tee totals. No such yardages are seeded as verified. [COURSE-DATA.md](docs/COURSE-DATA.md) explains the format, research and limits. No commercial map tiles are used.

Follow [APPLE-WATCH.md](docs/APPLE-WATCH.md) after backend deployment. Actual dictation, location, networking, authentication and speech require testing on the user's hardware. SC4 compatibility remains pending an actual Voice Caddie export. Synthetic test CSVs do not establish device compatibility.

## Verification

```
node scripts/prepare-functions.cjs
node --test tests/core.test.cjs tests/backend.test.mjs tests/watch.test.mjs
```

Browser tests additionally require Playwright and Chrome (or adapt the launch channel for an installed test browser): `node tests/browser.cjs`. Database tests require `@electric-sql/pglite`: `node tests/database.cjs`. Set `NODE_PATH` / `PGLITE_MODULE` if using externally installed test tools. Production frontend/backend have no npm runtime dependencies. PGlite uses explicit Supabase auth/storage stubs and is not a replacement for live tests.

Local records remain readable to someone with access to this browser profile; owner partitions prevent accidental account mixing, not local encryption. Export and securely retain backups. A signed-out reload opens the member landing page; saved browser caches are not an encrypted vault.

See [ROADMAP.md](docs/ROADMAP.md) for all unimplemented and unverified requirements.
