begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('scorecards','scorecards',false,5000000,array['image/jpeg','image/png'])
 on conflict(id) do nothing;
-- Never convert an existing bucket to public or loosen other bucket policies.
create policy scratch_scorecard_read on storage.objects for select to authenticated
 using(bucket_id='scorecards' and (storage.foldername(name))[1]=auth.uid()::text);
create policy scratch_scorecard_insert on storage.objects for insert to authenticated
 with check(bucket_id='scorecards' and (storage.foldername(name))[1]=auth.uid()::text);
create policy scratch_scorecard_delete on storage.objects for delete to authenticated
 using(bucket_id='scorecards' and (storage.foldername(name))[1]=auth.uid()::text);
commit;
