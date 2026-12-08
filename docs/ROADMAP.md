ROUND SETUP / ASSISTANT REPAIR — December 7, 2026: Course, tees, round length and valid starting hole are required before round microphone/logging. Existing configured active rounds remain usable, and changing tees on the active same-course/same-length round retains its records. AI-enabled logging now actually calls Gemini instead of preferring local phrases; general questions use AI while yardages/club readiness remain deterministic. AI off is labelled local logging. A real authenticated Test AI connection action validates a synthetic provider reply without applying records.

Optional explicit direct-audio consent sends one bounded <=20-second, mono 16 kHz WAV to Gemini and receives transcript plus plan in one request; it does not save raw audio to the journal or file storage. Capture/retained retry audio is cleared on navigation/sign-out/page hide. Existing free-tier gate, per-user cap, auth, Origin controls and validation remain in place. This is not the Live API or continuous speech-to-speech. Replies still use the device speech voice, with visible playback errors/start-timeout and manual test/replay.

Diagnostics: read-only aggregate ledger inspection found a recent 502 validation failure, not a quota error. It did not expose a transcript/key. Exact historical cause cannot be recovered from the old generic catch. Backend now filters thought parts, tolerates fenced JSON, and logs only safe phase/finish-reason/timeout diagnostics. data-caddy v11 is ACTIVE. Free input audio/text for the configured Gemini 3.1 Flash-Lite was checked against official pricing; no paid service/billing change. Charwood green mapping remains unavailable.

Verification: 44 unit/backend/Undo checks and 67 synthetic browser checks pass (including 9 new assistant checks). Provider speech, real iPhone capture/playback/silence detection and direct-audio inference remain unverified until separately recorded. Deployment evidence follows below. No database migration or existing customer-data change.

CONVERSATIONAL EXPERIENCE — December 7, 2026: Five main tabs (Dashboard, Round Caddie, My Bag, Course Library, Practice Lab); Account icon for settings, history/progress under Dashboard, map/location tools inside Round Caddie. Primary interaction is one tap-to-talk microphone plus chronological journal; keyboard is optional. Clear local entries auto-save with spoken confirmation. Optional Gemini handles broader phrasing and performance questions through the existing free-tier/authenticated function. Uncertain entries stay memos; interruptions retain words with explicit retry. No automatic cloud synchronization was added: connection text distinguishes device saves from pending cloud backup.

Each new conversation entry supports Undo; conditional field/record patches preserve unrelated later changes and refuse conflicting reversals. Undo that is supported by voice. Corrections update existing hole records, and closing a round reports only known scores. Account-specific competition preferences are retained; missing preferences now default off. The Watch endpoint retains its existing conservative competition default when no explicit context is supplied, and Watch notes remain inbox-for-review. No changes to data/schema or hosted backend were required for this frontend release.

Verification: 41 unit/backend/undo checks and 58 isolated browser checks (20 regression, 11 account, 5 bag/voice, 8 GPS/course, 14 conversation) pass. Speech recognition, speech synthesis, AI failures and GPS are mocked in browser checks; real phone microphone/voice playback, interruptions, background/locked-screen behavior and Watch acceptance remain unverified. This is tap-to-talk, not continuous hands-free conversation. Frontend deployment verification follows separately.

COURSE / LOCATION UPDATE — December 6, 2026: Added keyless OpenGolfAPI course-name search and explicit course confirmation; API search/detail returned 200 with CORS allowed for the live origin. Charwood still has zero green coordinates, so it cannot provide automatic green-center GPS yardages yet. No provider scorecard totals or clubhouse coordinates are substituted as green geometry. Missing centers can be explicitly marked by the user while standing at the correct green (fresh GPS within 10 m); these are approximate user measurements, not surveyed pins. Provider centers require course/hole review before saving. Existing saved geometry is retained on duplicate course lookup. Precise phone position stays on the device; only the course-name query is sent to OpenGolfAPI.

Round Caddie recognizes ready-to-hit and reported flag-distance phrases without recording a shot. Center yardage is shown even without club evidence; personalized carry comparisons retain the 20-full-measured-shot/3-date/180-day gate. Competition mode blocks advice, not basic distances. GPS callbacks update status without replacing dictated/typed text, reject stale/poor/distant fixes, and cannot restore location after sign-out. Microphone errors remain visible; keyboard dictation remains the fallback. Physical phone microphone, location accuracy and Apple Watch acceptance remain unverified.

Verification: 37 unit/backend tests, 36 prior browser checks and 8 new synthetic GPS/course/speech browser checks pass. New tests do not establish real course geometry or physical device compatibility. Supabase data-caddy v10 / watch-caddy v8 are ACTIVE; live unauthenticated requests still return 401. No schema, stored live data, secrets or billing were changed. Frontend deployment verification is recorded separately.

CURRENT LIVE STATUS (December 6, 2026): See docs/LIVE-STATUS.md. Five migrations applied; both backend functions deployed and unauthorized HTTP rejection verified; live rollback SQL isolation tests passed. Frontend publication, Auth configuration and Gemini secret/inference are still pending. Prior no-deployment statements below are historical.

# Development roadmap and feature status

December 6 update: My Bag equipment CRUD and a unified Round Caddie screen are implemented and tested locally. Phone tap-to-talk routes questions to deterministic evidence-based answers and logging to the existing review-before-save flow. Shared readiness: 20 measured full shots / 3 practice dates / 180 days, known bag equipment, carry SD at most 25% of mean. This is a product guardrail, not a calibrated confidence interval. Equipment edits preserve history and require a new measurement baseline. Watch uses one endpoint for both intents; raw logging remains inbox-for-review, not automatic structured scoring. Real phone/Watch microphone/GPS tests and verified Charwood geometry remain pending. Historical status rows below predate this update.

The master brief is the product specification. This continuation does not mark all 21 sections complete. Audit, local behavior and mocked services are distinct from live verification.

| Area | Implemented / locally verified | Remaining or blocked |
|---|---|---|
| Foundation | Supplied V2 preserved; audit before edits; modular additions; regression tests | Live schema inspection and migration history, actual deployment |
| Branding/navigation | Original palette/theme; all 10 page generators render on mobile | User feedback outdoors and real phone usability |
| Dashboard | Existing stats, trends, recent activity; active-session resume; repetition/round goals | Personal record overview, AI insight feed, duration goals, exact session-open navigation |
| Voice | Contextual local parser, draft review, structured target/actual distances, prior-shot and hole corrections, sample narrative, transcripts | Broad phrasing requires real Gemini; mixed/multiple drills and full narratives remain limited locally; ambiguity UI refinement |
| Rounds | Existing summaries/holes/FIR/GIR/putts/chips/penalties; structured shots/source notes; zero display fixed | Comprehensive recovery/bunker/lie/miss direction editing, validated scrambling/up-and-down opportunity models |
| Scorecards | Local compressed photo; optional private original upload; server extraction and review/reconciliation UI; existing values protected | Actual Gemini image test, live Storage isolation, access/download/retention cleanup for originals |
| Practice | Correct stated-vs-measured volume; putting/chipping/bunker weighted rates; goals | Full drill-edit UI, durations/objectives, dates/filter improvements, practice-to-round comparisons |
| SC4 | Generic mapped CSV, unit normalization, preview, exact-file and reliable identity dedupe | Actual SC4 export schema/device test; no direct sync/API; ambiguous overlapping files cannot be reliably deduplicated |
| My Bag | Existing weighted averages; individual-shot median/reliable carry/SD | Full source/swing filters, wedge matrix, dispersion when supported, reliable group-vs-row source classification |
| Caddie Mode | Reviewed geometry import, deterministic GPS/green/hazard distances, target map, approach estimate, evidence-limited carry comparisons, competition restrictions | Verified Charwood geometry, safe dogleg/landing-zone strategy, hole history, auto course/hole selection, field GPS validation |
| Course Library | Provenance/review metadata and safe missing-data state; import corrections | Automatic licensed provider adapters, visual editing/version history, broader course coverage |
| Watch | Expiring/revocable scoped tokens, idempotent inbox, deterministic spoken-response endpoint | Shortcut creation/device tests, automatic structured cloud scoring, context reconciliation, offline queue |
| Path to Par | Existing separated 9/18 trends and short-game rates | Comprehensive date/course/tee/club filters, penalties/scrambling charts, practice outcome comparisons |
| AI analyst | Secure replaceable HTTP endpoint, no direct model SQL, server validators, quota/idempotency guards | Real free-tier configuration and model/output checks; coaching quality evaluation |
| Database/privacy | Four migrations execute locally; cross-user/RPC/storage tests pass; owner partitions | Actual project advisors and grants, live two-device sync, refresh/session lifecycle, more robust merge synchronization |
| Publishing | Pages workflow prepared and local source ready | GitHub/Supabase action tools not exposed in active chat despite confirmed connections; repository/Pages/function deployment pending |

## Next order of work

1. Restore live connector actions and inspect the intended existing project/repository.
2. Back up existing data, adapt/apply migrations, run live isolation and revision-conflict tests.
3. Configure Gemini privately with billing disabled and a verified free model; deploy functions and test real voice/image requests.
4. Publish the frontend and verify HTTPS/subpath/auth/CORS across two devices.
5. Obtain and review licensed Charwood geometry; no invented substitute yardages.
6. Test the Watch shortcut on the actual watch. Finalize SC4 mapping when a real export is available.
7. Complete the remaining advanced analytics and practice interfaces listed above, preserving all master requirements.
