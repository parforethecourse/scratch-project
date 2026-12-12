# Round reliability — December 11, 2026

Recording and processing are separate. Stop ends microphone capture; captured transcripts remain in an ordered queue. Another recording can begin while processing continues. Each transcript is retained before interpretation, retries keep the same record identity, and corrections update existing holes. Raw audio stays in memory; a reload before transcription requires recording again. Signing out prevents late work from writing under another account.

Common multi-hole score statements are interpreted locally. Relative results use only the saved hole par: albatross -3, eagle -2, birdie -1, par 0, bogey +1, double +2, triple +3, quadruple +4. Missing pars leave pending results; numerical conflicts require review. No putts, fairways, greens or shot outcomes are invented. Updating previous holes leaves the playing hole unchanged.

Reviewed tee cards populate round snapshots, lengths, pars, indexes, totals and rating/slope. Matching uses stable IDs or explicit aliases; ambiguous tee names are not guessed. Legacy spelling mismatches can be linked explicitly. Existing historical snapshots are preserved. Other extracted tee rows remain unreviewed until selected and saved.

Changes now save automatically through the existing authenticated revision-checked snapshot RPC. Offline changes remain on the device. A conflicting cloud revision blocks automatic replacement and requires account review; it never silently overwrites another device. The existing 5 MB snapshot limit remains.

Investigation found no cloud state rows or successful retained scorecard extraction to recover. This does not prove a phone-local card is missing. An already-reviewed local card can now sync; a card that never saved cannot be reconstructed or fabricated.

Verification: 97 deterministic/backend checks and 160 isolated Chrome browser checks passed. Browser tests use synthetic cards and mocked Auth, Live, AI and account transport; they cover ordered concurrent capture, Stop, retries, reload, fresh-device retrieval, course reuse, conflicts and owner changes. A real Supabase transaction tested six persisted scores totaling 26, playing hole 10, reusable tee data, revision rejection and cross-owner isolation. All synthetic database fixtures rolled back; a subsequent query confirmed zero remaining test users and unchanged zero state rows.

Actual signed-in iPhone microphone, Google Live response quality, uploaded real scorecard and real-device sync acceptance remain unverified. This is tap-to-talk, not a claim of tested hands-free operation. No new paid service, model, quota or schema was introduced: the shared 30 AI requests/starts per UTC day and two-minute Live session limit remain. Local score parsing does not need an additional AI call, but Live session starts still count.

Deployment evidence belongs in LIVE-STATUS.md; do not infer a deployment from local test results alone.
