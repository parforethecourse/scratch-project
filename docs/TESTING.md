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
