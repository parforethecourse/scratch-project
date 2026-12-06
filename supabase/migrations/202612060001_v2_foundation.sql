-- The Scratch Project / personal Supabase setup (run in SQL Editor).
-- Data is private per authenticated user. The watch token only permits inserting notes.
begin;
create table if not exists public.scratch_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.scratch_voice_inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  note text not null check (char_length(note) between 1 and 4000)
);
create index if not exists scratch_voice_user_date on public.scratch_voice_inbox(user_id,created_at desc);
create table if not exists public.scratch_watch_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash bytea not null unique
);
alter table public.scratch_state enable row level security;
alter table public.scratch_voice_inbox enable row level security;
alter table public.scratch_watch_tokens enable row level security;
revoke all on public.scratch_state,public.scratch_voice_inbox,public.scratch_watch_tokens from public,anon,authenticated;
grant select on public.scratch_state,public.scratch_voice_inbox to authenticated;
drop policy if exists scratch_state_read on public.scratch_state;
create policy scratch_state_read on public.scratch_state for select to authenticated using (auth.uid()=user_id);
drop policy if exists scratch_inbox_read on public.scratch_voice_inbox;
create policy scratch_inbox_read on public.scratch_voice_inbox for select to authenticated using (auth.uid()=user_id);

create or replace function public.scratch_save_state(p_expected integer,p_payload jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v integer;
begin
 if u is null then raise exception 'Sign in required'; end if;
 if p_expected is null or p_expected < 0 or p_payload is null or jsonb_typeof(p_payload) is distinct from 'object' or jsonb_typeof(p_payload->'rounds') is distinct from 'array' or jsonb_typeof(p_payload->'practice') is distinct from 'array' or jsonb_typeof(p_payload->'notes') is distinct from 'array' or octet_length(p_payload::text)>5000000 then raise exception 'Invalid backup'; end if;
 if p_expected=0 then
  insert into public.scratch_state(user_id,payload) values(u,p_payload) on conflict(user_id) do nothing returning revision into v;
 else
  update public.scratch_state set payload=p_payload,revision=revision+1,updated_at=now() where user_id=u and revision=p_expected returning revision into v;
 end if;
 if v is null then raise exception 'Cloud backup changed. Export local data before pulling the latest cloud backup.'; end if;
 return v;
end $$;
revoke all on function public.scratch_save_state(integer,jsonb) from public,anon,authenticated;
grant execute on function public.scratch_save_state(integer,jsonb) to authenticated;

create or replace function public.scratch_rotate_watch_token()
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
begin
 if u is null then raise exception 'Sign in required'; end if;
 insert into public.scratch_watch_tokens(user_id,token_hash) values(u,sha256(convert_to(t,'UTF8'))) on conflict(user_id) do update set token_hash=excluded.token_hash;
 return t;
end $$;
revoke all on function public.scratch_rotate_watch_token() from public,anon,authenticated;
grant execute on function public.scratch_rotate_watch_token() to authenticated;

create or replace function public.scratch_submit_note(p_token text,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid; v uuid;
begin
 if p_token is null or char_length(p_token)<>64 or p_note is null or char_length(trim(p_note)) not between 1 and 4000 then raise exception 'Invalid entry'; end if;
 select user_id into u from public.scratch_watch_tokens where token_hash=sha256(convert_to(p_token,'UTF8')) for update;
 if u is null then raise exception 'Invalid watch token'; end if;
 if (select count(*) from public.scratch_voice_inbox where user_id=u and created_at>now()-interval '1 minute')>=30 then raise exception 'Too many notes; retry later'; end if;
 insert into public.scratch_voice_inbox(user_id,note) values(u,trim(p_note)) returning id into v;
 return v;
end $$;
revoke all on function public.scratch_submit_note(text,text) from public,anon,authenticated;
grant execute on function public.scratch_submit_note(text,text) to anon,authenticated;
commit;
