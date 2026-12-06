# V2 audit before changes

Source supplied by user: Scratch-Project-V2-Fresh.zip, SHA-256 `5041D2E47A77B084A576A373B91819B8EB6B4825741A685DB88479703543B95B`.
The supplied fresh archive is the development baseline. Its identity with the earlier unavailable sandbox ZIP cannot be established. Untouched bytes are retained under work/v2-original and work/Scratch-Project-V2-Fresh-original.zip outside the deployable site.

Inspection: all four ZIP entries read; inline JavaScript loaded in a Node VM with a minimal document/storage adapter. Baseline results are in baseline-results.json. VM checks verify behavior and generated markup, not browser/device behavior or live services. No code edits preceded this audit.

| Master section | Baseline status | Evidence / gaps |
|---|---|---|
| 1–5 foundation, branding, navigation | Partial | Correct colors, responsive CSS, eight working page generators. Caddie Mode and Course Library absent. No external JS dependencies. |
| 6 dashboard | Partial | Actual-data 18-hole average, FIR/GIR, putts, trends, recent activity. Weekly goals, personal-record overview, resume and AI insights incomplete. |
| 7 voice | Partial | Course/tees/hole context, local phrase matching, original transcripts, typed input and conditional browser dictation. Starting Charwood succeeds in baseline. No AI. Narrative fails to infer five strokes; shots/distances are raw notes. Drive correction does not update a structured shot. |
| 8 rounds | Partial | Manual rounds/holes, known FIR/GIR denominators, score/par/putts/chips/penalties. Structured shots, recovery/bunker/up-and-down/scrambling and measurement sources absent. |
| 9 scorecards | Partial | Compressed local JPEG attached to existing round; manual score review. No OCR, original-image private object storage, reconciliation workflow or camera capture hint. |
| 10 practice | Working tested core / partial overall | 90 balls and 45 assigned reps remains 90. Putting 17/25, chipping 18/30, bunker 8/10 produce correct drill records and percentages. Goals/duration/drill edits incomplete. |
| 11 SC4 | Generic importer only | CSV quoted cells parse. Mapping, basic validation, session assignment, value-based dedupe. Synthetic fixture is honestly labeled. No actual device export verified. Value-only dedupe can suppress genuinely identical shots; timestamp/source IDs not mapped. Unit conversion absent. |
| 12 My Bag | Partial | Shot-count-weighted mean verified (1×100 + 9×200 => 190). Median, reliable carry, dispersion, swing classifications and wedge matrix absent. Group/shot source types may mix. |
| 13–14 GPS, Course Library | Not implemented | No geometry, location code or course data. No fictitious on-course yardages found. |
| 15 Watch | Implemented but live/device untested | Write-only hashed token RPC and manual inbox fetch. No location/context payload, reply/caddie endpoint, request idempotency, offline retry queue or revocation button. |
| 16 progress | Partial | 9/18 separated; scores, par, FIR/GIR, putting, short-game trends and range volume. Date/course/tee filters and advanced outcomes absent. |
| 17 AI | Placeholder clearly disclosed | Export/copy analysis prompt only. No Gemini key or live inference. |
| 18 database | Implemented but untested SQL | RLS owner-only SELECT; restricted security-definer RPCs; revision checks; 5MB snapshot limit; hashed Watch credentials. No original SQL execution evidence. Manual whole-snapshot synchronization only. |
| 19–21 deployment/tests | Documentation only | No repository remote, deployed URL, CI or automated tests supplied. README has stale V1 text and refers to nonexistent setup.sql rather than database-setup.sql. |

## Confirmed defects and risks

1. **High: stored HTML injection from backup data.** validData checks outer IDs but accepts nonnumeric drill distance/radius/success/attempts and club counts; practiceDashboard interpolates some values without escaping. A malformed local/cloud backup can inject markup. Active context and nested hole data are also undervalidated.
2. **High: shared local account data.** Cloud sign-out leaves all private rounds/photos/transcripts in the same browser key; another signed-in account can push those records. No owner isolation. Session lives in memory and expires without refresh; manual sync must remain explicit.
3. **Medium: known opportunities ignored.** stats filters holes to scored holes before calculating FIR/GIR, so a known miss on a score-unknown hole is excluded. A baseline fixture returns 100% instead of 50%.
4. **Medium: corrections/voice ambiguity.** Narrative only captures two putts, not a five-stroke hole. Target distance is not misrecorded as carry, but neither target nor club becomes structured data. Short-game corrections append another drill. Starting practice again can create duplicate sessions.
5. **Medium: no request idempotency for Watch.** Retried POST creates a second note. Per-minute token lock/rate cap exists, but no expiry, revoke UI or request identifier.
6. **Medium: practice import ambiguity.** Values/occurrence dedupe is not true shot identity; invalid optional values may be silently dropped. Max stated/breakdown/import totals avoids 90+85 double counting but lacks discrepancy messaging.
7. **Medium: data loss on invalid load.** Invalid local state resets to blank in memory; later writes can replace the only saved copy. Storage quota errors leave edits only in memory. Backup export remains essential.
8. **Low: zero display.** Hole table uses x[k]||'—', hiding zero putts/penalties. Some HTML inputs allow fractions for integral counts.

No secret credentials were found in supplied files. RLS/functions have sensible initial restrictions, but this is code inspection, not proof of live isolation. Inline event handlers constrain a strict CSP; incoming text must be escaped and domain-validated. Whole-state backups and photos can approach free storage limits. No dependency install, cloud mutation or deployment occurred during audit.

## Preservation decision

Retain existing round/manual practice forms, local storage key/migration, weighted averages, short-game grouping, export/restore, revision-checked cloud backup, theme and SVG charts. Add tested modules for validation, voice/AI and GPS; extend rather than discard the baseline. Refer to TESTING.md and ROADMAP.md for post-change state; baseline statuses above intentionally remain historical.
