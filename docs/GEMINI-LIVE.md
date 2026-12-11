QUIET LOGGING DEPLOYMENT VERIFIED — December 11, 2026: Final frontend commit 5493dad86ca501be547a937841250d70f5ff9983; workflow https://github.com/parforethecourse/scratch-project/actions/runs/48798261271 succeeded on retry. The first attempt passed all 76 tests but its deploy step temporarily could not find the just-uploaded Pages artifact; retrying the failed job resolved it without source or hosting changes. Six public assets matched workspace SHA-256 hashes. All 23 Live and 17 regular conversation browser scenarios passed against the hosted site with synthetic Auth/storage, mocked Google/socket responses and mocked playback. This is not real iPhone or Google speech acceptance. The Live timing case covers a tool preceding its independent user transcript and early turn completion. live-caddie v5 ACTIVE and rejected an unsigned POST with 401; data-caddy v15 and watch-caddy v9 remain unchanged. In total 76 deterministic/backend and 131 isolated browser checks pass. No actual user records, billing, credentials or allowance changes. Current shared cap remains 30 AI requests/account/UTC day. Physical phone tone/permissions/Live acceptance is pending.

QUIET VOICE LOGGING — December 11, 2026: Routine logs, corrections, hole changes, round completion and Undo now use a green check and a short local tone instead of spoken acknowledgements. The normal text/dictation/direct-audio paths speak for requested answers or missing-data clarification. Explicit Read aloud and voice auditions remain available. Uncertain statements remain memos; questions do not create shot statistics. Failures and memory-only saves are visible, silent and never receive a success tone. The tone requires an already-unlocked running audio context; physical iPhone audibility remains unverified.

Gemini Live adds a per-user-turn playback gate: generated text/audio waits for a validated tool decision, routine output is discarded, and only a requested question or a clarification opens playback. New input, cancellation, interruption, turn completion and account/session cleanup prevent stale speech from carrying over. Buffered output is bounded to 30 seconds/4,000 text characters. Tool replay does not resave or repeat the ding. Server instructions request silent logging too. No new model, billing, schema, stored-round migration, permanent credential or cap changes. Live sessions remain two minutes and the shared application allowance remains 30 AI requests/account/UTC day; quiet playback is not a quota-increase or unlimited-use claim.

Verification: 76 deterministic/mocked-backend tests and 131 isolated browser checks passed, including 23 Live and 17 conversation checks. Real iPhone microphone/Live turn-taking, volume and tone acceptance remain pending. Deployment and public-site verification are recorded separately after publication.

# Gemini Live voice and logging — December 8, 2026

## Manual scoring and allowance — December 8

The reported limit was confirmed as the application's real 30-request cap, not a tracking outage: owner usage reached 30. The cap and existing ledger records remain unchanged. The current UTC-day allowance resets at 2026-12-10T00:00:00Z (December 9, 7 p.m. Eastern). Google has independent quotas; this is not an unlimited-use guarantee.

Enter score is available next to the microphone; Edit scores and tappable score cells are on the same scorecard. The inline editor accepts hole/strokes and optional putts/par without an AI request, microphone or connection during an active signed-in round. Saves use Core validation, per-account device persistence and conditional Undo. Editing an earlier hole preserves the current playing hole. Invalid counts and edits whose hole changed since opening are rejected. Storage failures say memory-only rather than Saved. No automatic cloud sync is implied.

The new scratch_ai_usage() summary returns only auth.uid()'s daily count, remaining allowance and reset time, without reserving a request or exposing request records. It has no caller-supplied user ID; anonymous execute and raw ledger SELECT remain revoked. SQL rollback checks verified owner usage 30, an unrelated identity 0, missing-identity rejection and private raw-ledger grants. The signed-in SECURITY DEFINER linter notice is reviewed and intentional: this narrow owner-count aggregate needs protected-ledger access, has an empty search_path and explicit auth.uid() restriction. [Supabase lint reference](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). No existing records were changed.

The UI reads the allowance without consuming AI requests, throttled to once per minute plus refresh after AI actions; the reset is shown in the device timezone. Live and interpretation endpoints now distinguish a verified daily-cap error (429, daily_limit) from unavailable accounting (503, usage_unavailable), without exposing raw database messages. Both point to manual scoring. Provider quotas remain separate. No paid fallback or billing change.

Verification: 63 unit/backend checks and 115 mocked browser checks pass, including nine manual-scoring checks for a blocked allowance, same-screen saves, past-hole edits, stale/invalid edits, Undo, offline persistence, memory-only storage failure and account cleanup. The mobile editor was visually inspected. Live database aggregate/permissions checks passed without editing customer records. Signed-in iPhone manual-entry acceptance remains the final device check.

## Current UI update — December 8

Round Caddie shows Default/Kore/Zephyr audition buttons. A tap selects and automatically plays a fixed short Gemini Live sample, without microphone access, course setup or recording tools. First generation uses one shared AI request; subsequent plays for that voice reuse account-bound in-memory audio for the visit. Navigation, sign-out, backgrounding and a new selection stop playback. No audio is automatically generated on page load. Preview tokens have no tools, no input transcription, no course context, a 25-second start window and a 30-second expiry. Recording sessions retain their existing two-minute limit and daily cap. Real iPhone preset audition remains pending.

AI understanding, direct audio, quick commands and Live microphone preferences default on for accounts without saved choices. Explicit false preferences are preserved. All advanced Gemini/voice/timing panels live under Account; the landing page retains only voice auditions and normal round controls. No microphone starts without a tap. The transcript journal is visually replaced with a front/back-nine scorecard showing known par and recorded score, automatically following the current hole. A nine-switch button changes only the display. Incomplete totals are not presented as complete scores. A recent action keeps Undo/retry accessible; full activity and recovery remain under Account. Journal data is retained.

Round setup includes a saved-course dropdown, Add course link and a manual-name fallback. Selecting a saved course attaches its map by ID. Course Library stores the OpenGolfAPI provider ID/fetch time and available green centers together; available valid par is also retained. Saving a provider link again preserves existing/user-marked mapping. Use course opens setup without changing the current round. Missing green coordinates remain unmapped; clubhouse position is never used as a green. Course saves and cloud backups remain manual/local as before.

Verification: 61 unit/backend tests and 106 mocked browser checks pass, including 13 new UI checks for auditions, caching, no microphone/provider call on load, course mapping/selection, scorecard nine switching, Account controls and default-on versus explicit-off preferences. Mobile scorecard screenshot inspected. Actual iPhone autoplay and subjective selected-voice quality require acceptance.

The user tested the deployed Live conversation on an iPhone and reported it was very good. New preset voices and logging tools still require phone acceptance.

## Current use

Set up course/tees/hole in Round Caddie. Under Gemini Live · voice and logging, enable Use Gemini Live for the round microphone and choose Default, Kore or Zephyr. AI understanding must be enabled. Starting Live explicitly also saves the microphone preference. The large microphone then starts/stops Live. Preferences are per account; voice changes stop the session and apply on the next start. Turn off the Live microphone preference to retain the old phone-dictation/direct-recording route.

The two-minute limit, explicit reconnect, stop-on-background/navigation/sign-out/AI opt-out and interruption cleanup remain. No locked-screen, Watch or all-day hands-free claim.

## Logging and safety

Two fixed tools are constrained into the token. record_round_entry uses the app's independently received user transcript, ignoring model text arguments. It routes through existing Core validation, journal, correction and conditional Undo. Exact commands avoid a second model request; broader logs use the existing authenticated interpretation endpoint. Questions cannot create statistics; uncertain information stays a memo. Failed interpretation creates a retryable Not processed journal entry with no score changes.

get_round_context returns course/hole and recorded hole scores plus a deterministic distance/club-evidence answer. No precise GPS or photos are returned. Club suggestions retain the approved 20 measured shots / 3 dates / recent equipment and variation gates; absent layouts are acknowledged.

Live must wait for a tool receipt before confirming. saved_on_device means a local save; cloud backup is manual. memory_only, not_saved, memo and question are separate statuses. Device TTS is suppressed during Live saves so Gemini supplies the voice confirmation. Spoken corrections update existing records, and spoken Undo uses the existing conditional reversal path. Manual journal playback/Undo stops Live first.

Tool IDs and transcript identities are deduplicated in-session; calls run sequentially. Cancellation, account/navigation and changed-record checks run before applying a prepared interpretation. Late interpretation after stopping cannot write. No automatic retry/reconnect/replay. Logs/failures persist in the normal journal; other Live dialogue stays temporary. No schema or existing record migration.

## Current configuration and verification

Only Default, Kore and Zephyr are accepted by the server and locked into the token setup; no custom replication. Existing server credentials and free-tier confirmation remain. Billing stays disabled, with no paid fallback. Initial context is course/tees/hole/competition; requested context tool results can include recorded scores and verified distance/advice text. The API key is never sent to the client. The shared 30-request daily ledger still applies; broad interpretation may consume another request while exact commands/context tools run locally.

60 unit/backend/command/Undo checks and 18 mocked Chrome Live checks pass. New checks cover voice allowlisting/preferences, main microphone routing, score saves, duplicate tool calls, correction/Undo, questions/memos, cancellation, failure notes and late interpretation after stopping. Existing 75 browser checks are the regression suite. Physical iPhone tool-call/voice/correction acceptance is pending; the user's earlier trial confirms conversation quality only. See LIVE-STATUS.md for deployment evidence.

Current official references: https://aistudio.google.com/docs/live-api/capabilities#change-voice-and-language and https://aistudio.google.com/docs/live-api/tools . Free-tier audio pricing rechecked December 8 at https://aistudio.google.com/docs/pricing#gemini-4-live . Free-tier content may be used to improve Google products; the opt-in explains audio and requested context sharing.

---

# Historical December 7 conversation-only trial

December 7, 2026. User auditioned Gemini Live in AI Studio and preferred it. This additive milestone does not replace the existing logging or device voice. No database migration or customer record change.

Round Caddie → Voice and assistant: enable AI understanding. Open Gemini Live · conversation trial and tap Start Live conversation. Round course, tees and hole must already be configured. The trial listens continuously while open, speaks generated audio, supports server-detected interruptions, and displays temporary input/output transcripts. Stop ends the microphone. Navigating, changing modes, turning AI off, signing out, hiding the page, disconnecting, or reaching two minutes stops capture/playback. A fresh explicit start is needed after failure. No background/locked-screen operation is claimed.

**This trial does not save scores, shots or corrections, and cannot access saved club measurements.** The regular microphone and journal remain the working logging flow. Temporary Live transcripts are memory-only, cleared on a new trial or sign-out. There is no automatic transfer of uncertain speech into statistics. Future logging tools must use the existing validated action, correction and Undo flow and must not acknowledge a save before success.

## Cost and credentials

Google's pricing checked December 7 lists gemini-4-live audio input/output as free of charge on the free tier, with limits. AI Studio audition success does not establish API access or quota for this project's key. Billing stays disabled, with no paid fallback or additional service. Free-tier content may be used by Google to improve its products; consent is shown before starting.

The new live-caddie function reuses GEMINI_API_KEY, GEMINI_FREE_TIER_CONFIRMED=true, ALLOWED_ORIGINS and Supabase's reserved server credentials. GEMINI_LIVE_DISABLED=true can disable provisioning. It verifies Auth through /auth/v1/user and rejects anonymous users. The shared scratch_claim_ai ledger caps starts using the existing 30-request/user/day allowance; a session start counts as one request, not each conversational turn. Existing AI requests share that allowance.

Tokens are minted with uses=1, a one-minute new-session window, a two-minute message expiry, and bidiGenerateContentSetup constraints for models/gemini-4-live, audio output, transcription and a read-only caddie instruction. No tools, search, video or model chosen by the client. Only course name, tees, hole and competition preference are shared as context; no precise GPS, photos, saved scores or club history. The permanent key stays server-side. Short-lived bearer tokens exist only in memory and in the required secure WebSocket access_token parameter; do not log socket URLs. They remain sensitive until expiry. The request ledger stores only issuance metadata, never the token or audio. No automatic retries.

## Implementation

Native REST token creation and constrained WebSocket avoid new runtime dependencies. AudioWorklet captures mono PCM16 at 16 kHz; incoming PCM16 at 24 kHz plays through Web Audio, with queued sources cancelled on interruption. The phone must download no speech model. Safari microphone/output permissions, echo cancellation, audio routes, latency and actual interruption behavior require real-device acceptance. This is a bounded continuous conversation trial, not a verified hands-free golf assistant.

## Verification

59 unit/backend/command/Undo checks pass, including seven new mocked token-service checks: authentication, consent, configuration gates, model/expiry constraints, quota/idempotency, metadata-only ledger and safe provider failures. Nine mocked Chrome Live checks cover explicit start, context, PCM transmission, generated audio/transcripts with unchanged data, interruption, disconnect, late permissions, denial and navigation/sign-out cleanup. These are not live Google or physical iPhone tests.

Live authenticated token minting, provider audio acceptance, subjective voice quality and iPhone end-to-end latency remain pending the signed-in user's phone test. An unauthenticated deployed endpoint check alone does not verify the provider path.

## Official references

- https://aistudio.google.com/docs/pricing#gemini-4-live
- https://aistudio.google.com/docs/live-api/ephemeral-tokens
- https://aistudio.google.com/docs/live-api/get-started-websocket
- https://aistudio.google.com/api-reference/live
- https://github.com/google-gemini/gemini-live-api-examples/tree/main/gemini-live-ephemeral-tokens-websocket
