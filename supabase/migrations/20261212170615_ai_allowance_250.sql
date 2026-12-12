-- Owner-approved application allowance; not a promise of Google quota.
-- Changes only function logic. Keeps UTC reset, private history, locking and replay protection.
create or replace function public.scratch_claim_ai(p_user uuid,p_request uuid,p_signature text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior public.scratch_ai_requests%rowtype;
begin
 if p_user is null or p_request is null or p_signature !~ '^[a-f0-9]{64}$' then raise exception 'Invalid request'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 select * into prior from public.scratch_ai_requests where user_id=p_user and request_id=p_request;
 if found then
  if prior.signature<>p_signature then raise exception 'Request ID already used with different content'; end if;
  return jsonb_build_object('status',case when prior.response is null then 'pending' else 'cached' end,'response',prior.response);
 end if;
 if (select count(*) from public.scratch_ai_requests where user_id=p_user and created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=250 then raise exception 'Daily AI limit reached; use local logging'; end if;
 insert into public.scratch_ai_requests(user_id,request_id,signature) values(p_user,p_request,p_signature);
 return '{"status":"claimed"}'::jsonb;
end $$;
revoke all on function public.scratch_claim_ai(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.scratch_claim_ai(uuid,uuid,text) to service_role;

-- Applied through the connected Supabase migration tool; version assigned by Supabase.
-- Owner-only aggregate; leaves the private request ledger and all customer data untouched.
create or replace function public.scratch_ai_usage()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); used integer; day_start timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if u is null then raise exception 'Sign in required' using errcode='28000'; end if;
 select count(*)::integer into used from public.scratch_ai_requests where user_id=u and created_at>=day_start;
 return jsonb_build_object('used',used,'limit',250,'remaining',greatest(0,250-used),'resetAt',day_start+interval '24 hours');
end $$;
revoke all on function public.scratch_ai_usage() from public,anon,authenticated;
grant execute on function public.scratch_ai_usage() to authenticated;
comment on function public.scratch_ai_usage() is 'Returns only the signed-in owner daily AI count and reset; does not reserve requests or expose ledger records.';
