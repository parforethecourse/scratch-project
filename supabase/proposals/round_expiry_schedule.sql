-- PROPOSAL ONLY. No HTTP, notification delivery, keep-alive traffic or AI calls.
-- The job uses the existing project's compute. Five-minute cadence while running;
-- RPC access also catches up after outages/pauses. Does not guarantee exact-time uptime.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
do $install$
declare job_sql text:=$job$
 select public.scratch_expire_rounds();
 -- Retain this job's operational run records for seven days; never prune other jobs.
 delete from cron.job_run_details where end_time<now()-interval '7 days'
 and jobid in(select jobid from cron.job where jobname='scratch-round-expiry');
$job$;
begin
 if exists(select 1 from cron.job where jobname='scratch-round-expiry' and command is distinct from job_sql) then raise exception 'A different job already uses scratch-round-expiry; review it before proceeding'; end if;
 perform cron.schedule('scratch-round-expiry','*/5 * * * *',job_sql);
end $install$;
