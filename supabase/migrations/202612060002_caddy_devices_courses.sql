-- Additive V2 extension. Apply only after inspecting the existing project and taking a backup.
begin;
alter table public.scratch_watch_tokens add column if not exists expires_at timestamptz not null default (now()+interval '90 days');
alter table public.scratch_voice_inbox add column if not exists request_id uuid;
alter table public.scratch_voice_inbox add column if not exists context jsonb not null default '{}'::jsonb;
create unique index if not exists scratch_inbox_request on public.scratch_voice_inbox(user_id,request_id) where request_id is not null;

create table if not exists public.scratch_courses (
 user_id uuid not null references auth.users(id) on delete cascade,
 id text not null check (id ~ '^[A-Za-z0-9_.-]{1,100}$'),
 geometry jsonb not null check (jsonb_typeof(geometry)='object' and octet_length(geometry::text)<=1000000),
 updated_at timestamptz not null default now(), primary key(user_id,id)
);
alter table public.scratch_courses enable row level security;
revoke all on public.scratch_courses from public,anon,authenticated;
grant select,insert,update,delete on public.scratch_courses to authenticated;
drop policy if exists scratch_courses_owner on public.scratch_courses;
create policy scratch_courses_owner on public.scratch_courses for all to authenticated
 using(auth.uid()=user_id) with check(auth.uid()=user_id);

create table if not exists public.scratch_ai_requests (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, signature text not null,
 created_at timestamptz not null default now(), response jsonb,
 primary key(user_id,request_id)
);
create index if not exists scratch_ai_usage on public.scratch_ai_requests(user_id,created_at);
alter table public.scratch_ai_requests enable row level security;
revoke all on public.scratch_ai_requests from public,anon,authenticated;
-- No direct client grants or policies. Only the constrained service-only RPCs below can access usage records.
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
 if (select count(*) from public.scratch_ai_requests where user_id=p_user and created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=30 then raise exception 'Daily AI limit reached; use local logging'; end if;
 insert into public.scratch_ai_requests(user_id,request_id,signature) values(p_user,p_request,p_signature);
 return '{"status":"claimed"}'::jsonb;
end $$;
revoke all on function public.scratch_claim_ai(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.scratch_claim_ai(uuid,uuid,text) to service_role;
create or replace function public.scratch_finish_ai(p_user uuid,p_request uuid,p_response jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_response is null or octet_length(p_response::text)>100000 then raise exception 'Invalid response'; end if;
 update public.scratch_ai_requests set response=p_response where user_id=p_user and request_id=p_request and response is null;
end $$;
revoke all on function public.scratch_finish_ai(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.scratch_finish_ai(uuid,uuid,jsonb) to service_role;

create or replace function public.scratch_rotate_watch_token()
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
 if u is null then raise exception 'Sign in required'; end if;
 insert into public.scratch_watch_tokens(user_id,token_hash,expires_at) values(u,sha256(convert_to(t,'UTF8')),now()+interval '90 days')
 on conflict(user_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at;
 return t;
end $$;
revoke all on function public.scratch_rotate_watch_token() from public,anon,authenticated;
grant execute on function public.scratch_rotate_watch_token() to authenticated;
create or replace function public.scratch_revoke_watch_token()
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 delete from public.scratch_watch_tokens where user_id=auth.uid();
end $$;
revoke all on function public.scratch_revoke_watch_token() from public,anon,authenticated;
grant execute on function public.scratch_revoke_watch_token() to authenticated;

create or replace function public.scratch_submit_note_v2(p_token text,p_note text,p_request_id uuid,p_context jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; v uuid; prior public.scratch_voice_inbox%rowtype;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_note is null or char_length(trim(p_note)) not between 1 and 4000 or p_request_id is null or jsonb_typeof(p_context) is distinct from 'object' or octet_length(p_context::text)>4000 then raise exception 'Invalid entry'; end if;
 select user_id into u from public.scratch_watch_tokens where token_hash=sha256(convert_to(p_token,'UTF8')) and expires_at>now() for update;
 if u is null then raise exception 'Invalid or expired watch token'; end if;
 select * into prior from public.scratch_voice_inbox where user_id=u and request_id=p_request_id;
 if found then
  if prior.note<>trim(p_note) or prior.context<>p_context then raise exception 'Request ID reused with different content'; end if;
  return jsonb_build_object('id',prior.id,'message','Already received; ready for review.');
 end if;
 if (select count(*) from public.scratch_voice_inbox where user_id=u and created_at>now()-interval '1 minute')>=30 then raise exception 'Too many notes; retry later'; end if;
 insert into public.scratch_voice_inbox(user_id,note,request_id,context) values(u,trim(p_note),p_request_id,p_context) returning id into v;
 return jsonb_build_object('id',v,'message','Saved to your inbox; review on the website.');
end $$;
revoke all on function public.scratch_submit_note_v2(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.scratch_submit_note_v2(text,text,uuid,jsonb) to anon,authenticated;
-- Keep old shortcuts working, but enforce expiry and share all rate/validation behavior.
create or replace function public.scratch_submit_note(p_token text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 result:=public.scratch_submit_note_v2(p_token,p_note,gen_random_uuid(),'{}'::jsonb);
 return (result->>'id')::uuid;
end $$;
revoke all on function public.scratch_submit_note(text,text) from public,anon,authenticated;
grant execute on function public.scratch_submit_note(text,text) to anon,authenticated;
commit;
