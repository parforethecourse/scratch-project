-- Preserve the automatic RLS event trigger while denying direct API invocation.
begin;
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
  execute 'revoke execute on function public.rls_auto_enable() from public,anon,authenticated';
 end if;
end $$;
alter policy scratch_state_read on public.scratch_state using ((select auth.uid())=user_id);
alter policy scratch_inbox_read on public.scratch_voice_inbox using ((select auth.uid())=user_id);
alter policy scratch_courses_owner on public.scratch_courses using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
commit;
