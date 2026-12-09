# Gemini Live voice and logging — December 8, 2026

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

