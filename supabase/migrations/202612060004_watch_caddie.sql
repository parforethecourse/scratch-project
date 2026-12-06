begin;
alter table public.scratch_voice_inbox add column if not exists reply jsonb;
create or replace function public.scratch_watch_snapshot(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; snapshot jsonb;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Invalid device'; end if;
 select user_id into u from public.scratch_watch_tokens where token_hash=sha256(convert_to(p_token,'UTF8')) and expires_at>now();
 if u is null then raise exception 'Invalid device'; end if;
 select payload into snapshot from public.scratch_state where user_id=u;
 return jsonb_build_object('user_id',u,'state',snapshot);
end $$;
revoke all on function public.scratch_watch_snapshot(text) from public,anon,authenticated;
grant execute on function public.scratch_watch_snapshot(text) to service_role;
create or replace function public.scratch_store_watch_reply(p_token text,p_note text,p_request_id uuid,p_context jsonb,p_reply jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb; entry uuid; result jsonb;
begin
 if p_reply is null or jsonb_typeof(p_reply) is distinct from 'object' or octet_length(p_reply::text)>10000 then raise exception 'Invalid response'; end if;
 receipt:=public.scratch_submit_note_v2(p_token,p_note,p_request_id,p_context);
 entry:=(receipt->>'id')::uuid;
 update public.scratch_voice_inbox set reply=p_reply where id=entry and reply is null;
 select reply into result from public.scratch_voice_inbox where id=entry;
 return result;
end $$;
revoke all on function public.scratch_store_watch_reply(text,text,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.scratch_store_watch_reply(text,text,uuid,jsonb,jsonb) to service_role;
commit;
