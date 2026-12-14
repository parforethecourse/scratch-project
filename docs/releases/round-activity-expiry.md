# Round activity and expiry

New rounds can resume for eight hours after their latest recorded activity or explicit sign-in, up to 24 hours from starting. Returning offers Resume or End. Ending preserves recorded statistics; unrecorded holes stay blank. Older rounds without an actual-start timestamp are not automatically assigned one.

The existing Supabase database stores owner-scoped round timing and runs expiry every five minutes while available. Access/save also catches up overdue rounds. Free-project pauses, outages and scheduling backlog can delay background execution. Notifications are deferred. No new AI provider, billing activation or paid fallback is introduced.

Stale clients cannot reopen a server-ended round. Unsynced device words are retained; conflicting account revisions require review rather than silently overwriting golf records. Save acknowledgements preserve open setup and score drafts. Clean timing checks avoid downloading the whole account.

Local validation: 129 logic/mocked-backend checks, 15 PostgreSQL/PGlite checks, 11 browser/local-database integration cases and 118 existing browser regressions passed. These synthetic checks do not establish physical-device acceptance, real provider inference or an independent security audit. Production verification is recorded separately by the operator.

Apply the additive round_activity_expiry migration before publishing the dependent frontend. Review supabase/proposals/round_expiry_rollback.sql for rollback: restore the previous frontend first, unschedule only the named expiry job, retain golf records and clock metadata. Do not drop pg_cron or other jobs.
