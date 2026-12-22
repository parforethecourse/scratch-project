-- PROPOSAL ONLY. Not a migration: it lives in docs/ so no deploy step applies it.
-- Copy into supabase/migrations/ through a reviewed migration only after Ben approves.
--
-- Server-enforced scorecard rules for the voice engine (Handoff 003 REVISE, must-fix 2):
-- every scorecard change is one row in a per-round log, written only through this function, which checks
--   * the owner (auth.uid(), never a parameter),
--   * a unique batch ID per owner and round (same ID + same digest = replay; changed content = rejected),
--   * the expected version (a stale tab gets a conflict instead of overwriting),
--   * that the round is not closed,
--   * the event shapes and ranges.
-- It does not replay the round, so "a score is never below the strokes on the hole" and who may change a closed
-- hole are still enforced only by web/engine/reducer.js. Before live use the same rules must run here too.
-- No transcripts, audio or model output are stored. Free tier: plain Postgres, no extensions.
begin;
create table public.scratch_score_batches (
 user_id uuid not null references auth.users(id) on delete cascade,
 round_id text not null check (round_id ~ '^[A-Za-z0-9_.-]{1,100}$'),
 batch_id text not null check (batch_id ~ '^[A-Za-z0-9:_.-]{1,120}$'),
 digest text not null check (digest ~ '^[0-9a-f]{8,64}$'),
 version integer not null check (version >= 1),
 events jsonb not null check (jsonb_typeof(events) = 'array' and jsonb_array_length(events) between 1 and 40),
 undo_of text,
 created_at timestamptz not null default now(),
 primary key (user_id, round_id, batch_id),
 unique (user_id, round_id, version)
);
alter table public.scratch_score_batches enable row level security;
revoke all on public.scratch_score_batches from public, anon, authenticated, service_role;
grant select on public.scratch_score_batches to authenticated;
create policy scratch_score_batches_owner on public.scratch_score_batches for select to authenticated using ((select auth.uid()) = user_id);

create function public.scratch_apply_score_batch(p_round_id text, p_batch_id text, p_digest text, p_expected_version integer, p_events jsonb, p_undo_of text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 cur integer;
 prior_digest text;
 prior_version integer;
begin
 if uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
 if p_round_id !~ '^[A-Za-z0-9_.-]{1,100}$' or p_batch_id !~ '^[A-Za-z0-9:_.-]{1,120}$' or p_digest !~ '^[0-9a-f]{8,64}$' then
  return jsonb_build_object('status', 'rejected', 'reason', 'bad_ids');
 end if;
 -- One writer at a time per owner and round.
 perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || p_round_id, 0));
 select b.digest, b.version into prior_digest, prior_version from public.scratch_score_batches b
  where b.user_id = uid and b.round_id = p_round_id and b.batch_id = p_batch_id;
 if found then
  if prior_digest = p_digest then return jsonb_build_object('status', 'replay', 'version', prior_version); end if;
  return jsonb_build_object('status', 'rejected', 'reason', 'id_reuse');
 end if;
 if exists (select 1 from public.scratch_round_sessions s where s.user_id = uid and s.round_id = p_round_id and s.closed_at is not null) then
  return jsonb_build_object('status', 'rejected', 'reason', 'closed');
 end if;
 select coalesce(max(b.version), 0) into cur from public.scratch_score_batches b where b.user_id = uid and b.round_id = p_round_id;
 if cur <> p_expected_version then return jsonb_build_object('status', 'conflict', 'version', cur); end if;
 if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) not between 1 and 40 then
  return jsonb_build_object('status', 'rejected', 'reason', 'bad_events');
 end if;
 if exists (
  select 1 from jsonb_array_elements(p_events) e
  where jsonb_typeof(e) <> 'object'
   or e->>'type' not in ('RecordResult', 'CorrectResult', 'PendingResult', 'WriteActs', 'AddNote', 'SkipHole', 'PlayFrom', 'Restore')
   or (e ? 'hole' and (jsonb_typeof(e->'hole') <> 'number' or (e->>'hole')::numeric not between 1 and 18 or (e->>'hole')::numeric % 1 <> 0))
   or (e->>'type' in ('RecordResult', 'CorrectResult') and (jsonb_typeof(e->'strokes') is distinct from 'number' or (e->>'strokes')::numeric not between 1 and 30))
   or (e->>'type' = 'WriteActs' and (jsonb_typeof(e->'acts') is distinct from 'array' or jsonb_array_length(e->'acts') > 60))
 ) then
  return jsonb_build_object('status', 'rejected', 'reason', 'bad_events');
 end if;
 insert into public.scratch_score_batches(user_id, round_id, batch_id, digest, version, events, undo_of)
  values (uid, p_round_id, p_batch_id, p_digest, cur + 1, p_events, p_undo_of);
 return jsonb_build_object('status', 'applied', 'version', cur + 1);
end;
$$;
revoke all on function public.scratch_apply_score_batch(text, text, text, integer, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public.scratch_apply_score_batch(text, text, text, integer, jsonb, text) to authenticated;
commit;
