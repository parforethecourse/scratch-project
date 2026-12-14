-- Review before use. Restore frontend commit 9f082db42dc55c2329b0ea41632811c491453e05
-- first. This stops automatic expiry but never deletes golf records or clocks.
begin;
do $$declare j record;begin
 if to_regclass('cron.job') is not null then
  for j in select jobid from cron.job where jobname='scratch-round-expiry' loop
   perform cron.unschedule(j.jobid);
  end loop;
 end if;
end $$;
drop trigger if exists scratch_round_clock on public.scratch_state;
drop function if exists public.scratch_round_access(text,text);
drop function if exists public.scratch_save_round_state(integer,jsonb);
drop function if exists public.scratch_expire_rounds(uuid);
drop function if exists public.scratch_round_state_clock();
drop function if exists public.scratch_round_envelope(integer);
drop function if exists public.scratch_round_timing(public.scratch_round_sessions);
-- Keep the owner-readable metadata table as a recovery record. Do not drop
-- pg_cron: other jobs may use it. Any eventual data/table removal needs review.
commit;
