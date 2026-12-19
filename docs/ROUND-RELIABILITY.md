# Round reliability — December 11, 2026

Recording and processing are separate. Stop ends microphone capture; captured transcripts remain in an ordered queue. Another recording can begin while processing continues. Each transcript is retained before interpretation, retries keep the same record identity, and corrections update existing holes. Raw audio stays in memory; a reload before transcription requires recording again. Signing out prevents late work from writing under another account.

Common multi-hole score statements are interpreted locally. Relative results use only the saved hole par: albatross -3, eagle -2, birdie -1, par 0, bogey +1, double +2, triple +3, quadruple +4. Missing pars leave pending results; numerical conflicts require review. No putts, fairways, greens or shot outcomes are invented. Updating previous holes leaves the playing hole unchanged.

Reviewed tee cards populate round snapshots, lengths, pars, indexes, totals and rating/slope. Matching uses stable IDs or explicit aliases; ambiguous tee names are not guessed. Legacy spelling mismatches can be linked explicitly. Existing historical snapshots are preserved. Other extracted tee rows remain unreviewed until selected and saved.

Changes now save automatically through the existing authenticated revision-checked snapshot RPC. Offline changes remain on the device. A conflicting cloud revision blocks automatic replacement and requires account review; it never silently overwrites another device. The existing 5 MB snapshot limit remains.

Investigation found no cloud state rows or successful retained scorecard extraction to recover. This does not prove a phone-local card is missing. An already-reviewed local card can now sync; a card that never saved cannot be reconstructed or fabricated.

Verification: 97 deterministic/backend checks and 160 isolated Chrome browser checks passed. Browser tests use synthetic cards and mocked Auth, Live, AI and account transport; they cover ordered concurrent capture, Stop, retries, reload, fresh-device retrieval, course reuse, conflicts and owner changes. A real Supabase transaction tested six persisted scores totaling 26, playing hole 10, reusable tee data, revision rejection and cross-owner isolation. All synthetic database fixtures rolled back; a subsequent query confirmed zero remaining test users and unchanged zero state rows.

Actual signed-in iPhone microphone, Google Live response quality, uploaded real scorecard and real-device sync acceptance remain unverified. This is tap-to-talk, not a claim of tested hands-free operation. No new paid service, model, quota or schema was introduced: the shared 30 AI requests/starts per UTC day and two-minute Live session limit remain. Local score parsing does not need an additional AI call, but Live session starts still count.

Deployment evidence belongs in LIVE-STATUS.md; do not infer a deployment from local test results alone.

## Conversational scoring and clarification · QA 001, Round 7

The owner chose to ask every time a hole result is ambiguous after automatic advancement. Elapsed time never chooses the hole. The most recent saved, non-undone note in the active round must link the completed hole to the active one. A shot, stored score, relative score or pending score on the active hole ends that ambiguity. Other rounds and undone entries cannot establish it.

An unnumbered score, putt count, chip count, penalty or other hole update asks for the target. “This hole”, “current hole” and “actually” are insufficient. Explicit numbered holes still pass through validation. Recording a normal new shot is allowed. The browser checks recognized text before inference and checks proposed actions again before applying them. Audio can require transcription first. Neither a guessed model target nor a repeated phrase is authority to overwrite the previous hole.

The prompt describes saved shots on the completed hole, up to eight details, and the recorded score. Missing shot details stay missing. When the caddie can repeat a single locally parsed proposal, it states what it heard. The next reply may name just the hole. The queue retains the original words in memory for one turn, checks the account, round snapshot and completion note, and reparses with the chosen hole. A different reply consumes the choice. Sign-out and reload clear it. A provider proposal alone cannot be replayed. When no safe proposal is available the prompt requests both hole and result.

Earlier tests expected a repeat and a reworded score to select the previous hole. Both now require no write. Unqualified putt corrections follow the same rule. The T28–T30 browser fixture originally expected two unnecessary voice requests. It now expects zero.

## Testing golf language

The editable examples live in tests/golf-phrases.json. Each row gives the words, the situation, the expected decision and the exact fields. The application never loads this file. Counts describe category totals. Two putts and a five means five strokes, including two putts. A chip followed by a stated repeat gives two chips and leaves the final score open. The app asks for a chip total if chips already exist and the new narrative could duplicate them. A relative finish uses the reviewed par or remains pending.

To cover another phrasing, add a row with an independently chosen expectation. Include similar questions, negations and ambiguous contexts. Run npm run prepare:functions and npm test. The Pages workflow already runs scripts/prepare-functions.cjs before tests. tests/round-scoring.test.cjs includes the language suite so the same cases run with all three copies. Use npm run test:round-pipeline for simulated browser interaction. These tests do not measure live transcription accuracy.
