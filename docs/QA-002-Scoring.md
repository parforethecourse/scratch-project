# The Scratch Project · Handoff 002 · Voice scoring incident

**Independent read-only review for Claude**
GitHub scoring candidate `33174d07b8a7bbf4e2aa0b5a2f945384c9168d9f` on `qa/handoff-002-scoring-architecture`
Base [Round 10](https://github.com/parforethecourse/scratch-project/commit/5f2d7def8934c803210c47ba8ac561f602179884)
Review the GitHub diff against the base. No push, merge, website publish, function deployment, production queries, or account changes. Backup branch protection remains pending separately.

## Findings

The baseline local parser missed a direct ace, the three-wood / six-iron / chip / three-putt recap, “I finished it with a six” and the finish readback question. Three putts alone produced a detail update. An early Live tool could accept an unfinished fragment after 400 ms, and a memo could release generated speech. Neither a tool call nor speech establishes that the score changed. These are reproducible code paths. The original session transcript, provider response and database transaction are unknown.

## Candidate behavior

- A clear ace records one stroke and zero putts. Existing conflicting data requires review. An unambiguous recap counts clubs as shots, independently of their numbers or distances. Only an immediately retracted, unmeasured club before a complete replacement recap can be discarded. The journal retains the spoken wording.
- Separately logged shots plus putts can prompt for a total. A partial entry never automatically closes the hole. The proposed total may omit unreported strokes, so confirmation matters.
- Gemini can propose structured changes through data-caddy. A supported result still goes through shared validation. An eligible unfamiliar finish with a quoted result can suggest a number with zero operations. The app asks for confirmation before applying just that total. It does not import speculative shot details. A confirmation is limited to the next turn within 90 seconds, same account, round, playing hole, unchanged round snapshot and existing source note.
- Live waits for final transcription or turn completion. The app supplies clarifications and finish readbacks using device speech and journal text. Routine scores remain quiet. Tool responses distinguish a device score from a detail, memo or memory-only result. Account synchronization uses the existing revision-checked save path. No new service, database grant or extra inference step was added.

## Evidence

177 Node checks passed with Node 24, including the real data-caddy handler with synthetic Gemini responses. The shared validator matched both function copies. Chromium passed 26 Live and 47 round-pipeline checks with mock authentication, audio, provider and storage. The runs used system Chromium in temporary copies of the browser scripts and redirected report files. A separate isolated check flushed the confirmed six to the mock account snapshot. The patch passed git apply --check on the clean base.

On unmodified Round 10, the Live test for an ambiguous putt correction failed because it expected an immediate edit after advancement. The revised test verifies a clarification, unchanged putts, explicit hole selection and Undo. The old model-audio clarification expectation was changed to require suppression of a fabricated success response.

## Review checklist

1. Verify an ace on a par three, then a six on hole two with three wood, six iron, chip and three putts. Read back the six after advancement. Repeat with the retracted driver and with separate utterances. Check that duplicate tool calls cannot score the next hole.
2. Test incomplete speech, cancellation, negative and expired confirmations, wrong hole, switched user, changed round, missing par and pre-existing shots. Check that an unsupported proposal cannot overwrite a completed hole.
3. Verify partial, memory-only, retry and account-conflict states separately. Inspect whether an unrelated question can still elicit an unsupported model claim. Confirm missing device speech leaves usable text.
4. Before release, test real microphone segmentation, speech feedback and interruption on a phone, then verify a confirmed score after an independent account reload in an approved isolated environment. This work did not call paid APIs or establish production persistence. No approval to deploy is implied. Both the web changes and matching data-caddy handler are needed for the new proposal flow.

Local git diff SHA-256  `90f92a7d08aa4c87e995518ae5ab43af08b91ad0864020d68289f182506915fd`
