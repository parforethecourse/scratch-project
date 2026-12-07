CONVERSATIONAL EXPERIENCE — December 7, 2026: Five main tabs (Dashboard, Round Caddie, My Bag, Course Library, Practice Lab); Account icon for settings, history/progress under Dashboard, map/location tools inside Round Caddie. Primary interaction is one tap-to-talk microphone plus chronological journal; keyboard is optional. Clear local entries auto-save with spoken confirmation. Optional Gemini handles broader phrasing and performance questions through the existing free-tier/authenticated function. Uncertain entries stay memos; interruptions retain words with explicit retry. No automatic cloud synchronization was added: connection text distinguishes device saves from pending cloud backup.

Each new conversation entry supports Undo; conditional field/record patches preserve unrelated later changes and refuse conflicting reversals. Undo that is supported by voice. Corrections update existing hole records, and closing a round reports only known scores. Account-specific competition preferences are retained; missing preferences now default off. The Watch endpoint retains its existing conservative competition default when no explicit context is supplied, and Watch notes remain inbox-for-review. No changes to data/schema or hosted backend were required for this frontend release.

Verification: 41 unit/backend/undo checks and 58 isolated browser checks (20 regression, 11 account, 5 bag/voice, 8 GPS/course, 14 conversation) pass. Speech recognition, speech synthesis, AI failures and GPS are mocked in browser checks; real phone microphone/voice playback, interruptions, background/locked-screen behavior and Watch acceptance remain unverified. This is tap-to-talk, not continuous hands-free conversation. Frontend deployment verification follows separately.

COURSE FRONTEND DEPLOYMENT VERIFIED: Commit 9e318ba6c357495a2a57ecfeea21a9159317655b; workflow https://github.com/parforethecourse/scratch-project/actions/runs/47741273223 succeeded. Deployed index.html/core.js/courses.js/round-caddie.js/member.js matched workspace bytes. Fresh isolated Chrome rendered sign-in; with synthetic mocked Auth, the deployed Course Library queried the real OpenGolfAPI and displayed Charwood with zero usable green centers and no browser errors. No real user session, GPS fix, microphone or course save was exercised. Live data-caddy v10 and watch-caddy v8 still rejected requests without credentials (401).

COURSE / LOCATION UPDATE — December 6, 2026: Added keyless OpenGolfAPI course-name search and explicit course confirmation; API search/detail returned 200 with CORS allowed for the live origin. Charwood still has zero green coordinates, so it cannot provide automatic green-center GPS yardages yet. No provider scorecard totals or clubhouse coordinates are substituted as green geometry. Missing centers can be explicitly marked by the user while standing at the correct green (fresh GPS within 10 m); these are approximate user measurements, not surveyed pins. Provider centers require course/hole review before saving. Existing saved geometry is retained on duplicate course lookup. Precise phone position stays on the device; only the course-name query is sent to OpenGolfAPI.

Round Caddie recognizes ready-to-hit and reported flag-distance phrases without recording a shot. Center yardage is shown even without club evidence; personalized carry comparisons retain the 20-full-measured-shot/3-date/180-day gate. Competition mode blocks advice, not basic distances. GPS callbacks update status without replacing dictated/typed text, reject stale/poor/distant fixes, and cannot restore location after sign-out. Microphone errors remain visible; keyboard dictation remains the fallback. Physical phone microphone, location accuracy and Apple Watch acceptance remain unverified.

Verification: 37 unit/backend tests, 36 prior browser checks and 8 new synthetic GPS/course/speech browser checks pass. New tests do not establish real course geometry or physical device compatibility. Supabase data-caddy v10 / watch-caddy v8 are ACTIVE; live unauthenticated requests still return 401. No schema, stored live data, secrets or billing were changed. Frontend deployment verification is recorded separately.

MEMBER DEPLOYMENT VERIFIED: Commit a26dd0c6ef0824184ced5377d9787a4e4293a694; workflow https://github.com/parforethecourse/scratch-project/actions/runs/47739118653 succeeded. Read-only HTTPS checks matched the deployed index.html, member.js, member.css, app.js, upgrades.js and imports.js byte-for-byte with the workspace. An isolated fresh Chrome rendered Welcome back with private navigation hidden and no page errors. No real account sign-in or recovery email was exercised for this revision.

MEMBER EXPERIENCE UPDATE — December 6, 2026: Added a professional sign-in landing page and private account screens; removed database/deployment setup copy from member pages. Session verification, account-specific caches, sign-out cleanup and async ownership guards preserve account separation. 33 unit/backend tests, 20 existing browser checks, 5 Round Caddie checks and 11 new mocked-Auth member checks pass. Live rollback SQL owner-isolation checks passed again. Browser caches are not encrypted storage. Password recovery is locally tested, but the live redirect configuration and delivery remain unverified. Public signup is still enabled at the Auth service; changing that policy was blocked by automatic approval review and requires explicit user approval. No schema/data or billing changes were made.

# Live setup status — December 6, 2026

ROUND CADDIE DEPLOYED: Commit `52bdb1de45ad1537303c96967a344d8869293fc1`, workflow https://github.com/parforethecourse/scratch-project/actions/runs/47733359165 succeeded. The live homepage and core.js/round-caddie.js/imports.js/upgrades.js returned HTTPS 200 and matched workspace SHA-256 content. Public My Bag form and unified Round Caddie screen were inspected live. data-caddy version 8 and watch-caddy version 6 are ACTIVE. User explicitly accepted the 20-shot/3-date starting rule. No schema/data migration, private data export, billing change or credential disclosure occurred. Physical device acceptance and automatic Watch score application remain pending.

ROUND CADDIE / EQUIPMENT UPDATE: New equipment setup in My Bag and unified question/logging UI passed the existing 20 browser checks plus 5 new isolated mobile browser checks (speech mocked). Deterministic readiness rules and Watch share the same core; real phone/Watch speech, GPS and Shortcuts remain hardware-unverified. Club questions use deterministic measured carry comparisons, not Gemini-generated yardages. New records still require review; Watch raw entries remain inbox-for-review. Deployment of this revision is being verified below/in the current chat; earlier deployment URLs refer to the preceding version.

LATEST GEMINI RESULT: User saved all four function secrets privately and confirmed Google billing is disabled/free tier. Signed-in website authentication was observed working. Gemini voice interpretation passed a real authenticated website-to-function-to-Google request: the synthetic Charwood/green tees/hole one transcript returned a validated start-round draft. The draft was cancelled; no round, practice record or voice-history entry was saved. Competition mode blocked the analyst test as designed, so analyst generation and image extraction are still unverified. The first voice request exposed provider schema complexity (HTTP 400); removing provider-side maxItems from the action array fixed it, while Core.validatePlan retains the 30-operation limit. Backend version 7 includes this fix and safe provider error classification. Prior no-Gemini/no-user statements below are historical. Secrets and passwords were never copied into source or chat.

LATEST FRONTEND RESULT: https://parforethecourse.github.io/scratch-project/ is live. Fresh workflow run https://github.com/parforethecourse/scratch-project/actions/runs/47663029758 succeeded at commit `5864ffec300680074f95b454b8d9a6b60a3016f6`. HTTPS returned 200 for the homepage and all four JavaScript assets. The actual Chrome page rendered the empty performance dashboard and all ten navigation controls; screenshot layout was inspected. This is a deployment/render smoke check, not a new full browser regression run. The earlier transient Pages deployment failure below was resolved by a fresh workflow. Gemini and signed-in end-to-end tests remain pending.

Continued from the restored audited source; no rebuild. Supabase organization `The Scratch Project` is confirmed `free/tier_free`; project `fotkvsygsikspergigix` is the only connected project.

## Database check

Preflight found no public tables, app data, auth users, buckets or storage objects. The existing automatic-RLS event-trigger function was inspected and preserved. Preflight evidence is stored in ignored `backups/live-preflight-2026-12-06.json`.

Applied four baseline migrations through the connected Supabase migration tool, plus `live_hardening`: revoke direct API execution of the existing automatic-RLS helper and use scalar auth lookups in owner policies. All five private tables have RLS. The scorecards bucket is private, JPEG/PNG only, maximum 5,000,000 bytes.

`tests/live-database.sql` passed against the actual Supabase database using SQL roles and synthetic users inside a rolled-back transaction. Checks cover snapshot owner isolation, anonymous denial, direct-write denial, stale revisions, token-hash secrecy, service-only grants, private storage paths, Watch retry deduplication/content collision and revoked tokens. Final counts confirmed zero users, snapshots, inbox entries, device tokens and storage objects. This is live SQL verification, not authenticated browser/PostgREST or Storage HTTP end-to-end testing.

Advisors completed security/performance/health checks. The automatic-RLS helper and policy performance warnings were fixed. Remaining security-definer warnings concern deliberately constrained client RPCs: user-scoped snapshot save/token rotation/revocation and token-authenticated Watch submission. Deny-all RLS on token hashes/AI ledger is intentional; no client policies should be added merely to clear the informational warning. The remaining unused AI ledger index should stay for quota queries. See https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable and https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable.

## Backend deployment check

Deployed `data-caddy` and `watch-caddy`, version 1, status ACTIVE. Gateway JWT verification is false because the source handlers enforce Auth-user validation and scoped device-token validation themselves. Do not remove those handler checks.

Live HTTP POST checks:
- data-caddy without credentials: 401, Sign in required.
- data-caddy with an untrusted Origin: 403, Origin not allowed.
- watch-caddy without a device token: 401, Device token required.

Local deterministic/mocked endpoint suite: 25 passed again. Browser/PGlite dependencies are absent in this restored workspace; prior browser/PGlite results remain historical evidence and were not rerun. No real Gemini invocation was made.

## GitHub and frontend check

Repository created and audited source published: https://github.com/parforethecourse/scratch-project, source commit `4c81d730f2167ba34588d97c8f405a489a6f0391`. Public upload excludes private handoff, continuation notes, original archive, backups and preview images. GitHub Actions also passed all 25 tests. Pages source was enabled as GitHub Actions through the signed-in browser. The initial run preceded Pages enablement; its retry built/uploaded web/ successfully but GitHub's deployment service returned "Deployment failed, try again later." A fresh deployment is being attempted; public URL verification is pending. Earlier empty-repository statements below are historical.

Connected GitHub login: `parforethecourse`. Accessible repository listing returned empty. The current plugin exposes file/Git writes but no repository creation or Pages administration tool. No local gh/Supabase CLI was found. User confirms a repository still needs creating. No public website URL or frontend deployment is claimed.

User action: create a public empty repository `scratch-project` at https://github.com/new and grant the connected GitHub app repository access. Return the repository URL. Publish only web/ through the existing Pages workflow after source upload and Pages Actions configuration. Do not upload the original ZIP, private handoff, backups, real photos/exports or credentials.

## Gemini and authentication check

User confirms no Gemini key/project is configured. No secrets were entered, no billing was enabled, and no paid service was selected. AI remains disabled until secure configuration is complete.

Official pricing checked December 6: `gemini-3.1-flash-lite` lists free input/output and supports image input and structured outputs. This is a candidate, not proof of eligibility or available quota for the user's future project. Sources: https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite and https://aistudio.google.com/docs/models/gemini-3.1-flash-lite. Free-tier content may be used to improve Google's products. Check actual project tier, regional eligibility, terms and limits, with billing disabled, before setting the operator confirmation flag.

Secure entry destination: https://supabase.com/dashboard/project/fotkvsygsikspergigix/functions/secrets
Required values: GEMINI_API_KEY (private), GEMINI_MODEL (verified free model), GEMINI_FREE_TIER_CONFIRMED=true only after verification, ALLOWED_ORIGINS=https://parforethecourse.github.io once this is the actual hosting origin. No secret-management or Auth-configuration action is exposed by the current Supabase plugin.

There are no app Auth users. User must securely establish their personal app login in Supabase Auth. Public signup, redirect URLs, Data API HTTP grants, signed-in browser sync, real private image upload, Gemini voice/image behavior and two-device revision conflict remain unverified.

## Next steps

1. User creates repository and grants connector access; upload reviewed source, enable Pages Actions, verify HTTPS and subpath assets.
2. User creates a Gemini free-tier key with billing disabled and enters it only in Supabase secrets; verify model/quota and configure exact origins.
3. User securely establishes app login; verify signup configuration, authenticate through the website and test cloud sync/photo isolation and real AI.
4. Test actual Watch/iPhone and SC4 export when available; verified Charwood geometry and advanced roadmap work remain incomplete.
