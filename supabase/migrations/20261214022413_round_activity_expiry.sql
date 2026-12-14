-- PROPOSAL ONLY: apply through a reviewed migration after owner approval.
-- Lifecycle metadata only. Existing date-only rounds are not backfilled/expired.
-- No transcripts, audio, score values, notifications or external requests here.
begin;
create table public.scratch_round_sessions (
 user_id uuid not null references auth.users(id) on delete cascade,
 round_id text not null check (round_id ~ '^[A-Za-z0-9_.-]{1,100}$'),
 started_at timestamptz not null,
 last_activity_at timestamptz not null,
 closed_at timestamptz,
 close_reason text check (close_reason in ('manual','timeout')),
 primary key(user_id,round_id),
 check(last_activity_at>=started_at),
 check((closed_at is null)=(close_reason is null))
);
alter table public.scratch_round_sessions enable row level security;
revoke all on public.scratch_round_sessions from public,anon,authenticated,service_role;
grant select on public.scratch_round_sessions to authenticated;
create policy scratch_round_sessions_owner on public.scratch_round_sessions for select to authenticated using ((select auth.uid())=user_id);
create index scratch_round_sessions_expiry on public.scratch_round_sessions(started_at) where closed_at is null;

-- Pure metadata representation shared by save/access/expiry. No dynamic SQL.
create function public.scratch_round_timing(s public.scratch_round_sessions) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('version',1,'startedAt',s.started_at,'lastActivityAt',s.last_activity_at,'confirmed',true)
 || case when s.closed_at is null then '{}'::jsonb else jsonb_build_object('closedAt',s.closed_at,'closeReason',s.close_reason) end;
$$;
revoke all on function public.scratch_round_timing(public.scratch_round_sessions) from public,anon,authenticated,service_role;

-- Runs under the existing owner-checked save RPC's database role. Clients have
-- SELECT only; they cannot write lifecycle clocks or invoke this trigger as RPC.
create function public.scratch_round_state_clock() returns trigger
language plpgsql set search_path='' as $$
declare r jsonb; old_r jsonb; out_rounds jsonb:='[]'; s public.scratch_round_sessions;
 claimed timestamptz; changed boolean; old_notes jsonb; new_notes jsonb;
begin
 if exists(select 1 from jsonb_array_elements(new.payload->'rounds') item group by item->>'id' having count(*)>1) then raise exception 'Duplicate round IDs'; end if;
 for r in select value from jsonb_array_elements(new.payload->'rounds') loop
  if coalesce(r->>'id','') !~ '^[A-Za-z0-9_.-]{1,100}$' then raise exception 'Invalid round ID'; end if;
  old_r:=null;
  if tg_op='UPDATE' then select value into old_r from jsonb_array_elements(old.payload->'rounds') where value->>'id'=r->>'id'; end if;
  select * into s from public.scratch_round_sessions where user_id=new.user_id and round_id=r->>'id' for update;
  if not found and r->'timing'->>'version'='1' then
   -- An existing legacy ID cannot be relabelled as a newly started timed round.
   if old_r is not null and coalesce(old_r->'timing'->>'version','')<>'1' then raise exception 'Legacy round start time is unknown; start a new round instead'; end if;
   if coalesce(r->'timing'->>'startedAt','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}' then raise exception 'Invalid round start time'; end if;
   begin claimed:=(r->'timing'->>'startedAt')::timestamptz;
   exception when others then raise exception 'Invalid round start time'; end;
   if claimed is null or not isfinite(claimed) or claimed>now()+interval '5 minutes' or claimed<'2000-01-01'::timestamptz then raise exception 'Invalid round start time'; end if;
   insert into public.scratch_round_sessions(user_id,round_id,started_at,last_activity_at)
    values(new.user_id,r->>'id',least(claimed,now()),now()) returning * into s;
  end if;
  if s.round_id is not null then
   if s.closed_at is null then
    if now()>=s.started_at+interval '24 hours' then
     update public.scratch_round_sessions set closed_at=now(),close_reason='timeout' where user_id=new.user_id and round_id=s.round_id returning * into s;
    elsif r->>'closed'='true' then
     update public.scratch_round_sessions set closed_at=now(),close_reason='manual' where user_id=new.user_id and round_id=s.round_id returning * into s;
    else
     select coalesce(jsonb_agg(n),'[]') into new_notes from jsonb_array_elements(new.payload->'notes') n where n->>'roundId'=s.round_id;
     old_notes:='[]';
     if tg_op='UPDATE' then select coalesce(jsonb_agg(n),'[]') into old_notes from jsonb_array_elements(old.payload->'notes') n where n->>'roundId'=s.round_id; end if;
     changed:=(r-'timing') is distinct from (old_r-'timing') or (new.payload->'active'->>'roundId'=s.round_id and new_notes is distinct from old_notes);
     if changed then
      if old_r is not null and now()>=s.last_activity_at+interval '8 hours' then
       -- Pending/failed words may still be retained without reopening a clock.
       if (r-'timing') is distinct from (old_r-'timing') then raise exception 'Resume window ended. End this round or sign in again before resuming'; end if;
      else
       update public.scratch_round_sessions set last_activity_at=now() where user_id=new.user_id and round_id=s.round_id returning * into s;
      end if;
     end if;
    end if;
   end if;
   r:=jsonb_set(r,'{timing}',public.scratch_round_timing(s));
   if s.closed_at is not null then
    r:=r||jsonb_build_object('closed',true,'finishedAt',s.closed_at,'closeReason',s.close_reason);
    if new.payload->'active'->>'roundId'=s.round_id then new.payload:=jsonb_set(new.payload,'{active}','null'); end if;
   end if;
  end if;
  out_rounds:=out_rounds||jsonb_build_array(r);
 end loop;
 new.payload:=jsonb_set(new.payload,'{rounds}',out_rounds);
 -- A deliberate round deletion also deletes its clock metadata, not other IDs.
 delete from public.scratch_round_sessions q where q.user_id=new.user_id and not exists(select 1 from jsonb_array_elements(out_rounds) item where item->>'id'=q.round_id);
 return new;
end $$;
revoke all on function public.scratch_round_state_clock() from public,anon,authenticated,service_role;
create trigger scratch_round_clock before insert or update of payload on public.scratch_state for each row execute function public.scratch_round_state_clock();

-- Owner-only metadata response. It never returns golf notes or another user's ID.
create function public.scratch_round_envelope(p_before integer) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('previousRevision',p_before,'revision',st.revision,'serverNow',now(),'rounds',coalesce((select jsonb_agg(jsonb_build_object('id',q.round_id,'timing',public.scratch_round_timing(q))) from public.scratch_round_sessions q where q.user_id=auth.uid()),'[]'::jsonb))
 from public.scratch_state st where st.user_id=auth.uid();
$$;
revoke all on function public.scratch_round_envelope(integer) from public,anon,authenticated,service_role;
-- These two helpers are invoked by definer RPCs with a checked auth.uid().

create function public.scratch_save_round_state(p_expected integer,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 v:=public.scratch_save_state(p_expected,p_payload);
 return public.scratch_round_envelope(p_expected);
end $$;
revoke all on function public.scratch_save_round_state(integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.scratch_save_round_state(integer,jsonb) to authenticated;

-- Only metadata, closure flags and the active pointer change. Score/shot/note
-- fields stay byte-for-byte intact. Snapshot first, then clock rows: one lock order.
create function public.scratch_expire_rounds(p_owner uuid default null) returns integer
language plpgsql security invoker set search_path='' as $$
declare st record; total integer:=0;
begin
 for st in select s.user_id from public.scratch_state s
  where (p_owner is null or s.user_id=p_owner) and exists(select 1 from public.scratch_round_sessions q where q.user_id=s.user_id and q.closed_at is null and q.started_at<=now()-interval '24 hours')
  order by s.user_id limit 100 for update of s skip locked loop
  -- The trigger closes every due clock belonging to this locked snapshot.
  update public.scratch_state set payload=payload,revision=revision+1,updated_at=now() where user_id=st.user_id;
  total:=total+1;
 end loop;
 return total;
end $$;
revoke all on function public.scratch_expire_rounds(uuid) from public,anon,authenticated,service_role;
-- Scheduled execution is restricted to the database owner; no client/service RPC grant.

create function public.scratch_round_access(p_round_id text,p_event text default 'status') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); before_rev integer; s public.scratch_round_sessions;
begin
 if u is null then raise exception 'Sign in required'; end if;
 if p_event not in ('status','login','resume') then raise exception 'Unknown round access event'; end if;
 select revision into before_rev from public.scratch_state where user_id=u for update;
 if before_rev is null or not exists(select 1 from public.scratch_state st,jsonb_array_elements(st.payload->'rounds') r where st.user_id=u and r->>'id'=p_round_id) then raise exception 'Round not found'; end if;
 perform public.scratch_expire_rounds(u);
 select * into s from public.scratch_round_sessions where user_id=u and round_id=p_round_id for update;
 if found and s.closed_at is null and p_event in ('login','resume') then
  if p_event='resume' and now()>=s.last_activity_at+interval '8 hours' then raise exception 'Resume window ended. End this round or sign in again'; end if;
  update public.scratch_round_sessions set last_activity_at=now() where user_id=u and round_id=p_round_id;
  update public.scratch_state set payload=payload,revision=revision+1,updated_at=now() where user_id=u;
 end if;
 return public.scratch_round_envelope(before_rev);
end $$;
revoke all on function public.scratch_round_access(text,text) from public,anon,authenticated,service_role;
grant execute on function public.scratch_round_access(text,text) to authenticated;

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

commit;
