STABILIZATION / VOICE ROLLBACK — December 7, 2026: User rejected the voice as terrible/scary. Experimental natural-voice UI and automatic enhanced-voice selection are removed; saved experimental preferences are ignored and phone-default voice/rate/pitch restored. The backend speech path now requires an explicit server enable flag, unset in this project; default requests are rejected before provider/quota work. No new voice-quality claims or model changes.

Read-only logs identified the latest failure as Gemini HTTP 503 in voice interpretation. Failed input text had been retained, but no score was processed. Journal failure labels now say Not processed — no scores changed when the validated records are unchanged; concurrent-change cases say Not confirmed instead. Error speech no longer says a reply was finished/saved. A single retry on provider 502/503 shares the original 20-second provider deadline and request ledger entry; quota errors are never retried. Existing round data and transcripts are preserved.

Verification: 52 unit/backend/command/Undo tests and 75 isolated browser checks pass. New failure checks cover preview disablement despite stale preferences, no score changes on failure, and one saved entry after explicit retry. data-caddy v13 ACTIVE. Subjective phone voice quality and real-provider recovery remain device/service acceptance items; no claim that the phone default is a natural human voice. No schema, secrets, billing or existing customer records changed. Deployment verification follows separately.

VOICE MILESTONES — December 7, 2026: Retain Gemini as the interpretation provider; do not train/rebuild a model or require a local server. Read-only aggregate ledger/log checks confirmed two recent successful AI requests plus one 20-second voice-model timeout. Fast exact golf commands now use a validated contextual path (opt-out available), while broader language and direct-audio interpretation use Gemini. Five, two putts / Actually, three / move hole / previous score are tested with no model calls for those exact turns. Ambiguous bare corrections ask one question, and missing layouts get a short honest answer.

Direct-audio silence window is reduced from 2.2 to 1.4 seconds. Request context omits photos/accumulated hole transcripts, retains needed record IDs and recent conversation, and prompts for short companion-style answers. Per-device in-memory timing records capture listening, request round trips and playback start; these do not promise an end-to-end speed. Device voice selection prefers available enhanced/natural voices and allows user choice. Voice-list loading updates the selector in place rather than closing open controls.

Optional Natural voice preview uses the pinned Gemini 3.1 Flash TTS Preview model (official free-tier pricing checked December 7); it shares the existing per-user daily AI cap and can add delay. Device voice is the default and fallback. Generated audio is bounded, cached only in client memory (six clips), cleared on sign-out/page hide, and never written to file storage or the request ledger. The ledger stores a metadata-only speech receipt. Interruption/navigation/account guards prevent late speech playback. No paid fallback, billing change, secret exposure or schema migration. data-caddy v12 deployed.

Verification: 49 unit/backend/undo/command checks and 75 isolated browser checks pass, including 8 new voice-flow checks. Natural-voice provider generation, subjective voice quality and physical iPhone end-to-end latency remain unverified. This remains tap-to-talk, not a continuous or locked-screen assistant. Previous user testing confirmed device speech is audible but robotic. Deployment verification is recorded separately.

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

MEMBER EXPERIENCE UPDATE — December 6, 2026: Added a professional sign-in landing page and private account screens; removed database/deployment setup copy from member pages. Session verification, account-specific caches, sign-out cleanup and async ownership guards preserve account separation. 33 unit/backend tests, 20 existing browser checks, 5 Round Caddie checks and 11 new mocked-Auth member checks pass. Live rollback SQL owner-isolation checks passed again. Browser caches are not encrypted storage. Password recovery is locally tested, but the live redirect configuration and delivery remain unverified. Public signup is still enabled at the Auth service; changing that policy was blocked by automatic approval review and requires explicit user approval. No schema/data or billing changes were made.

CURRENT LIVE STATUS (December 6, 2026): See docs/LIVE-STATUS.md. Five migrations applied; both backend functions deployed and unauthorized HTTP rejection verified; live rollback SQL isolation tests passed. Frontend publication, Auth configuration and Gemini secret/inference are still pending. Prior no-deployment statements below are historical.

# Verification report

## Round Caddie and equipment update — December 6

33 deterministic/mocked endpoint tests pass, including bag backup validation, 20-shot/3-date/180-day readiness boundaries, source/carry/swing exclusion, equipment baseline separation, nonmutating questions and the shared Watch gate. The existing 20 isolated Chrome browser checks pass again. Five additional mobile checks in tests/round-caddie-browser.cjs pass: equipment add/edit/reload and HTML escaping; single-tap mocked speech submission; a second tap answering in place without mutation; mixed hole context awaiting review; unsupported-speech keyboard fallback. Screenshots were inspected at 390px width. Browser speech was mocked; no actual microphone, iOS Safari or Watch test is claimed. No real account records were used. No database migration or data deletion is required by this update.

December 6, 2026. Tests use disposable synthetic data; no personal history is seeded into the website.

## Original source audit

All four supplied archive files were inspected before editing. Baseline VM checks are in baseline-results.json; findings/statuses are in AUDIT.md. This archive is usable V2 source, but identity with the earlier unavailable sandbox ZIP is unverified.

## Shared logic and server endpoints

25 tests passed using Node.js 24.22.3: validation, atomic operations, idempotency, round context, target vs actual distances, correction, units/coordinates, line/polygon intersections, carry quantiles, authenticated AI handler, rejected origins/invalid actions, explicitly confirmed free-tier gating, quota failures without paid fallback, cached requests, scoped Watch replies and stale/missing geometry handling. AI/Auth/database requests in endpoint tests are mocked; no real Gemini API key or invocation was used.

## Browser behavior

20 browser checks passed in an isolated headless installed Chrome through Playwright, at a 390px mobile viewport; desktop/mobile captures inspected. See browser-results.json. Coverage includes all ten pages, voice draft-before-save, Charwood start/context, target/actual separation, shot/hole correction, complete example narrative, range volume, 68%/60%/80% short-game cases, imported measurement volume, mapped CSV conversion/preview, known unscored FIR opportunities, reload persistence, missing course data, synthetic geometry, stale GPS, competition target restrictions, photo attachment, scorecard reconciliation, account switching and width overflow.

The synthetic narrative inference is limited, not evidence that all free-form narration works. Browser speech recognition, native camera behavior, actual GPS movement/permission prompts and iOS Safari remain untested. The preview screenshots show an empty/synthetic test workspace, not the user's golf history.

## Database behavior

20 migration/security checks passed against PGlite 0.6.1 (PostgreSQL 19), using explicit auth/storage stubs. See database-results.json. All four SQL files execute. Tests cover owner isolation, anon read denial, restricted writes/token hashes, revision conflicts, Watch retry/reused-ID rules, storage paths, service-only ledger operations, cached results, revoked/expired tokens and daily limits.

This engine is not the user's live Supabase Postgres version. Auth/Storage stubs do not simulate every Supabase service/API or existing project policies. Live advisors, PostgREST grants, Auth/JWT behavior, private bucket behavior and two-device sync remain required before a production-complete claim.

## Not yet verified live

- No Supabase production schema changes or function deployments confirmed.
- No GitHub repository push or Pages URL confirmed.
- No live Gemini inference/scorecard extraction.
- No physical Apple Watch or real SC4 export test.
- No verified Charwood hole/hazard geometry or on-course GPS test.
- No automatic cloud merge or automatic Watch structured scoring.

No paid plan, API billing or recurring subscription was activated. Code/configuration is prepared for free services, but this does not guarantee permanent free availability or unlimited capacity.
