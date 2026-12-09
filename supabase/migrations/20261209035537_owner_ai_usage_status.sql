-- Applied through the connected Supabase migration tool; version assigned by Supabase.
-- Owner-only aggregate; leaves the private request ledger and all customer data untouched.
create or replace function public.scratch_ai_usage()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare u uuid:=auth.uid(); used integer; day_start timestamptz:=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if u is null then raise exception 'Sign in required' using errcode='28000'; end if;
 select count(*)::integer into used from public.scratch_ai_requests where user_id=u and created_at>=day_start;
 return jsonb_build_object('used',used,'limit',30,'remaining',greatest(0,30-used),'resetAt',day_start+interval '24 hours');
end $$;
revoke all on function public.scratch_ai_usage() from public,anon,authenticated;
grant execute on function public.scratch_ai_usage() to authenticated;
comment on function public.scratch_ai_usage() is 'Returns only the signed-in owner daily AI count and reset; does not reserve requests or expose ledger records.';
