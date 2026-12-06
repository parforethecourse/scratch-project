-- Run through an admin connection. Synthetic fixtures and every change roll back.
begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ begin
 if public.scratch_save_state(0,'{"rounds":[],"practice":[],"notes":[]}')<>1 then raise exception 'initial revision'; end if;
 if public.scratch_save_state(1,'{"rounds":[],"practice":[],"notes":[]}')<>2 then raise exception 'next revision'; end if;
 begin
  perform public.scratch_save_state(1,'{"rounds":[],"practice":[],"notes":[]}');
  raise exception 'stale revision accepted';
 exception when raise_exception then
  if sqlerrm='stale revision accepted' then raise; end if;
 end;
 perform set_config('scratch.test_token',public.scratch_rotate_watch_token(),true);
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$ begin
 if exists(select 1 from public.scratch_state) then raise exception 'cross-user read'; end if;
 begin
  update public.scratch_state set revision=99;
  raise exception 'direct update allowed';
 exception when insufficient_privilege then null; end;
 begin
  perform public.scratch_claim_ai('22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333',repeat('a',64));
  raise exception 'quota bypass allowed';
 exception when insufficient_privilege then null; end;
 insert into storage.objects(bucket_id,name) values ('scorecards','22222222-2222-4222-8222-222222222222/test.jpg');
 begin
  insert into storage.objects(bucket_id,name) values ('scorecards','11111111-1111-4111-8111-111111111111/intrusion.jpg');
  raise exception 'cross-user storage write';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ begin
 if exists(select 1 from storage.objects where bucket_id='scorecards') then raise exception 'cross-user storage read'; end if;
 begin
  perform 1 from public.scratch_watch_tokens;
  raise exception 'token hash readable';
 exception when insufficient_privilege then null; end;
end $$;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$ declare first jsonb; second jsonb; begin
 begin
  perform 1 from public.scratch_state;
  raise exception 'anonymous snapshot readable';
 exception when insufficient_privilege then null; end;
 first:=public.scratch_submit_note_v2(current_setting('scratch.test_token'),'synthetic test','33333333-3333-4333-8333-333333333333','{}');
 second:=public.scratch_submit_note_v2(current_setting('scratch.test_token'),'synthetic test','33333333-3333-4333-8333-333333333333','{}');
 if first->>'id' is distinct from second->>'id' then raise exception 'retry duplicated'; end if;
 begin
  perform public.scratch_submit_note_v2(current_setting('scratch.test_token'),'changed','33333333-3333-4333-8333-333333333333','{}');
  raise exception 'changed retry accepted';
 exception when raise_exception then
  if sqlerrm='changed retry accepted' then raise; end if;
 end;
 begin
  perform public.scratch_watch_snapshot(current_setting('scratch.test_token'));
  raise exception 'device full snapshot readable';
 exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select public.scratch_revoke_watch_token();
set local role anon;
do $$ begin
 begin
  perform public.scratch_submit_note_v2(current_setting('scratch.test_token'),'synthetic test','33333333-3333-4333-8333-333333333333','{}');
  raise exception 'revoked token accepted';
 exception when raise_exception then
  if sqlerrm='revoked token accepted' then raise; end if;
 end;
end $$;
reset role;
rollback;
select 'PASS: live roles, owner isolation, revision conflict, storage paths, retry dedupe, revocation and service-only grants; all fixtures rolled back' as result;
