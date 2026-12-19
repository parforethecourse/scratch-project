# Original live project · QA 001 · Round 2

Review branch based on main at efb3752. This revision covers conversational scoring and read-only recaps. It excludes the separate local shot tracking feature. No deployment or schema changes.

## Decisions and limits

- A named hole takes priority. Ambiguous, unsupported and out-of-range references should prompt for one hole. A bare question retains the previous completed hole when a matching saved note points to the active hole, otherwise the active hole. “Last hole” means previous and asks when that link is missing.
- Negations and uncertain results should trigger clarification. Keep explicit affirmative corrections and completed putts after earlier misses. Questions cannot authorize a score even if classified as other.
- The audio transcript still comes from the same provider as its proposed actions. A transcript confirmation step requires a separate product decision.

## Requests and allowance

POST /functions/v1/data-caddy requires a valid user session. Voice sends a UUID requestId, transcript and context. Audio sends WAV data instead of typed words. Both return a plan, with a transcript also returned for audio. A plan must pass client validation before changing a round.

The handler now rejects oversized prompts before claiming allowance. The existing SQL counts each new claim toward 250 per user per UTC day, including failures. An internal voice retry for upstream 502 or 503 uses the same claim. A matching ID and signature replays a stored response including errors. An unfinished claim returns 409 and has no automatic expiry in the reviewed functions. Midnight resets the count, not the identity of that request. The explicit retry button retains the note ID but assigns a new AI request ID, so it can consume another allowance unit. Manual scoring works without AI. No refund policy was changed.

Invalid inputs can return 400, invalid sessions 401, quota 429 and unavailable usage tracking 503. Provider failures generally return 502, including AI_PROVIDER_NETWORK for a fetch exception in interpretation. Timeouts and invalid responses have separate codes. Upstream 429 remains 429.

## Local checks

- npm test passed 143 tests with Node 24.
- tests/round-pipeline-browser.cjs passed 37 scenarios with Playwright 1.62.1 and system Chromium 156 using a local launch override. Auth, storage, audio and inference were simulated.
- tests/ai-allowance.test.cjs passed with local PGlite 0.6.1. The test inserts a simulated finished response to check SQL replay and the count.
- Browser, data-caddy and watch-caddy core.js files matched byte for byte.

These checks do not establish live deployment, real account sync, Gemini transcription accuracy or physical iPhone behavior.
