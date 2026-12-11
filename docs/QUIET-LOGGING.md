# Quiet voice logging

QUIET VOICE LOGGING — December 11, 2026: Routine logs, corrections, hole changes, round completion and Undo now use a green check and a short local tone instead of spoken acknowledgements. The normal text/dictation/direct-audio paths speak for requested answers or missing-data clarification. Explicit Read aloud and voice auditions remain available. Uncertain statements remain memos; questions do not create shot statistics. Failures and memory-only saves are visible, silent and never receive a success tone. The tone requires an already-unlocked running audio context; physical iPhone audibility remains unverified.

Gemini Live adds a per-user-turn playback gate: generated text/audio waits for a validated tool decision, routine output is discarded, and only a requested question or a clarification opens playback. New input, cancellation, interruption, turn completion and account/session cleanup prevent stale speech from carrying over. Buffered output is bounded to 30 seconds/4,000 text characters. Tool replay does not resave or repeat the ding. Server instructions request silent logging too. No new model, billing, schema, stored-round migration, permanent credential or cap changes. Live sessions remain two minutes and the shared application allowance remains 30 AI requests/account/UTC day; quiet playback is not a quota-increase or unlimited-use claim.

Verification: 76 deterministic/mocked-backend tests and 131 isolated browser checks passed, including 23 Live and 17 conversation checks. Real iPhone microphone/Live turn-taking, volume and tone acceptance remain pending. Deployment and public-site verification are recorded separately after publication.

## Phone acceptance

Refresh the website, set up or resume a round, then tap the microphone. Say “Five, two putts.” Expect a check and short tone, without a spoken read-back. Say “Actually, three putts.” Expect a quiet correction, then test Undo. Ask “What was my score on the last hole?” and expect a spoken answer. Try an ambiguous correction such as “Actually, four” after a question and expect one clarification. Interrupt a spoken answer with another log; it should stop talking and save only the new explicit entry. Disconnect during an entry and check the visible recovery state rather than assuming it saved. Do not treat a mocked browser result as real iPhone acceptance.

## API reference

The [Google Live WebSocket reference](https://aistudio.google.com/api-reference/live) documents independent transcription delivery and server turn-completion events. The tested gate waits for the independent user transcript and validated tool policy; pending tools survive an early completion event, while completed or interrupted output cannot reopen stale playback.
