ROUND RELIABILITY DEPLOYMENT VERIFIED — December 11, 2026: Commit f8ec731041a07aab1b742f9c47482f909a1a3af2; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48917237420 succeeded. data-caddy v17, watch-caddy v11 and live-caddie v6 ACTIVE. Twelve changed hosted assets matched workspace SHA-256; all three unsigned backend POSTs returned 401. Hosted synthetic browser checks passed: 17 round-pipeline, 23 Live, 12 course-input and one exhausted-allowance manual-score scenario. Local verification passed 97 logic/backend and 160 browser checks. Real Supabase rollback tests confirmed persisted six-hole total 26, unchanged playing hole 10, reusable tee data, revision protection and owner isolation; no fixtures remained. These are not actual iPhone/Google acceptance tests. No cloud card/state existed to recover; phone-local data is preserved and reviewed cards can now sync automatically. See docs/ROUND-RELIABILITY.md for behavior and limits. No schema, billing, secret, model or quota changes.

CURRENT ROUND RELIABILITY UPDATE — December 11: See docs/ROUND-RELIABILITY.md. Ordered durable transcript processing, deterministic relative scoring, reviewed card reuse and automatic revision-safe account saving are implemented. Preserve historical snapshots and all user data. Actual iPhone/Google acceptance remains pending. See LIVE-STATUS.md for deployment evidence.

COURSE-CARD DEPLOYMENT VERIFIED — December 11, 2026: Commit 3395e4eb6c7270979eb607df07649e621e95c1a6; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48793674326 completed successfully. Seven deployed assets (index, core, caddie UI, styles and all three new course modules) matched local SHA-256 hashes. All ten course-card browser scenarios also passed against the hosted website using isolated synthetic Auth/storage and a mocked image result. A separate hosted-page check saved a manual score with an exhausted allowance and no AI requests. data-caddy v15 and watch-caddy v9 rejected unsigned POSTs with 401. No actual user records were read or changed. Real iPhone photo extraction/selected-tee accuracy and audio acceptance remain unverified. The 30-request cap is unchanged.

COURSE CARDS / COURSE PERFORMANCE — December 11, 2026: Personal Course Library now accepts manual printed tee values or an explicit, review-required photo extraction. Course selection automatically loads its preferred saved tee card; planned rounds pin their own card and do not enter played statistics. Starting copies pars and printed lengths, never scores. Updating a course does not rewrite round snapshots. Adding a matching first card after starting attaches it while preserving recorded scores. Cards/plans remain in the existing per-account device state and explicit revision-protected cloud backup, not a shared course database or automatic cloud sync.

Dashboard filters recorded rounds by course, 9/18 holes and tees, with on-course carry/total statistics separate from unassigned range measurements. Lowest-average highlights require three completed same-course/same-tee rounds; FIR/GIR highlights require 18 known opportunities across three rounds. Driver highlights use recorded total distance, labelled reported or measured. These raw comparisons are not difficulty-adjusted. Existing data, geometry and audited source are preserved. GPS/provider search controls are retired from the visible site; no geolocation starts. Live context distinguishes printed hole length from remaining target distance and uses user-reported distances. No paid GPS upgrade, trial/paywall, quota increase or 200-turn optimization is implemented.

Checks: 75 deterministic/mocked-backend tests and 123 isolated browser checks passed. Photo extraction and camera/microphone/voice behavior on a real iPhone remain acceptance items; mocked image results are not a live Google OCR claim. data-caddy v15 and watch-caddy v9 are ACTIVE; Live remains v4. The former adds authenticated printed-card extraction, the latter only synchronizes the shared validator. No schema, secrets, billing or customer-record mutation. The existing 30 shared AI requests/account/UTC day remains; manual cards, planning and statistics use no AI requests. A requested photo read uses one application request (bounded provider transient retry unchanged). Frontend publication verification is recorded separately after deployment.

CURRENT LIVE STATUS (December 6, 2026): See docs/LIVE-STATUS.md. Five migrations applied; both backend functions deployed and unauthorized HTTP rejection verified; live rollback SQL isolation tests passed. Frontend publication, Auth configuration and Gemini secret/inference are still pending. Prior no-deployment statements below are historical.

# Deployment handoff and current status

## Current state

Local source is prepared and tested. Supabase and GitHub installation/connection status was confirmed through plugin settings, but their project/repository action tools were not exposed in the active chat. The native browser fallback remained minimized and could not be inspected through the available control methods. No live database changes, secrets configuration, repository publication, or Pages deployment are claimed.

## Supabase: inspect before applying

1. Confirm the intended free project by organization, name and reference. Inspect existing tables/functions/policies, Data API exposed schemas and role grants, Auth configuration, bucket settings and function deployments. Read no secret values into chat.
2. Export existing application data and schema before changes. Do not replace populated tables. Check migrations against actual definitions, especially an existing `scorecards` bucket/policies. If the initial V2 objects differ, adapt the additive changes and retest before applying.
3. Apply the four migrations in filename order using the project's migration workflow. Apply once, with migration history: migration 003 creates named storage policies and is not designed to be blindly rerun. The first is the supplied V2 SQL, unchanged.
4. Confirm every private table has RLS, correct SELECT grants and restricted write RPCs. Check that anon cannot read snapshots, authenticated user B cannot see user A, expired/revoked devices fail, retries dedupe, and stale revisions fail. Run security advisors. Local database tests are provided but do not establish live security.
5. Confirm the scorecards bucket is **private**, MIME/size restrictions are active, and no existing broader object policy exposes it. New originals use user-ID-prefixed immutable paths. Removing a local photo does not yet delete its private original; retention cleanup is pending.
6. Use an existing intended app user, or have the user securely establish sign-in. Do not put user passwords in scripts. Keep public signup disabled if the application is personal and that matches the actual account setup; inspect settings rather than assuming.

## Functions and Gemini

Run `node scripts/prepare-functions.cjs` before deployment. Both `data-caddy` and `watch-caddy` need their copied `core.js` sibling. Config uses handler-level authorization; `verify_jwt=false` is not anonymous access to private data: the Gemini handler verifies the bearer with Auth, and Watch validates a hashed expiring device token through service-only RPCs. Do not disable the handlers' checks.

Use connected deployment tools, or discover the installed Supabase CLI version/options via `--help` before invoking it. CLI behavior has changed; do not assume hosted targets. Existing config.toml remains supported according to the current changelog. Deploy only to the confirmed intended project.

Built-in server configuration must provide SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Add these server-only secrets:

- GEMINI_API_KEY: entered privately into Supabase secrets.
- GEMINI_MODEL: a model confirmed currently eligible for the user's Gemini API free tier and structured/image support.
- GEMINI_FREE_TIER_CONFIRMED=true: only after checking actual pricing, project tier and active limits. This flag is an operator assertion, not a billing guarantee; keep billing disabled and never choose a paid-only model.
- ALLOWED_ORIGINS: exact frontend origins, e.g. `https://account.github.io`, not URL paths. Add localhost only for a deliberate local test.

Do not activate paid services. Confirm regional eligibility, free limits and content-use terms in Google AI Studio. The server limits attempts to 30 per UTC day/user, including failed attempts. Gemini rate limits can be lower and are project/model dependent. Backend tests use mocked inference; an actual free-tier request remains required.

## GitHub and Pages

Create or use the intended repository; inspect for existing source first. Commit source, migrations, tests, README and roadmap. Never commit `.env`, real exports/photos, watch tokens, access tokens, original user backup files or local private handoffs. The provided `.gitignore` excludes these common paths. Check staged files and scan for real secrets before pushing.

The Pages workflow tests Node modules and publishes **web/** only. Enable GitHub Pages with GitHub Actions as the source. Public repositories are eligible under GitHub Free; do not enable paid plans. Confirm the published URL, HTTPS, subpath-relative assets and mobile load. The workflow itself cannot deploy Supabase functions or set server secrets.

Configure the actual app with its project URL and publishable/anon key via Settings. Sign in. Test push/pull across two authenticated browsers, deliberate revision conflict, private photo upload, AI voice draft/cancel/save, scorecard review, quota failure and unauthorized endpoint requests. Do not treat successful CI as live end-to-end verification.

## Acceptance blockers to resolve

- Project/repository tools need to become available in the chat (connections already confirmed).
- A Gemini secret/model/free-tier project must be securely configured and tested.
- Charwood coordinates/hazards must be obtained from a suitable licensed source and reviewed; current provider data is insufficient.
- Watch shortcut requires actual device testing, including timestamp/accuracy availability and network loss.
- SC4 requires a real export once the device is available.
