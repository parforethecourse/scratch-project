// PGlite exercises PostgreSQL policy/function behavior with explicit Supabase auth/storage stubs.
// Set PGLITE_MODULE to an installed @electric-sql/pglite module path if not in node_modules.
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',req='33333333-3333-4333-8333-333333333333';
(async()=>{const db=new PGlite(),checks=[];try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to anon,authenticated,service_role;grant execute on function auth.uid() to anon,authenticated,service_role;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;`);
 const dir=path.resolve(__dirname,'../supabase/migrations');for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort()){// PGlite has no background worker. Capture the real migration's schedule and execute its SQL below.
 await db.exec(fs.readFileSync(path.join(dir,f),'utf8').replace('create extension if not exists pg_cron with schema pg_catalog;',()=>`
   create schema cron;
   create table cron.job(jobid serial primary key,jobname text,schedule text,command text);
   create table cron.job_run_details(jobid int,end_time timestamptz);
   create function cron.schedule(text,text,text) returns int language sql as $$
     insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning jobid
   $$;`));checks.push('Applied '+f);}
 const jobs=(await db.query("select * from cron.job where jobname='scratch-round-expiry'")).rows;
 assert.equal(jobs.length,1);assert.equal(jobs[0].schedule,'*/5 * * * *');
 await db.exec(jobs[0].command);checks.push('Expiry job SQL and schedule (stubbed scheduler)');
 await db.exec(fs.readFileSync(path.join(__dirname,'live-database.sql'),'utf8'));
 checks.push('Role and revocation SQL on disposable PostgreSQL');
 await db.query('insert into auth.users values($1),($2)',[a,b]);
 const as=async(role,user,fn)=>{await db.exec(`set role ${role};select set_config('request.jwt.claim.sub','${user||''}',false)`);try{return await fn()}finally{await db.exec('reset role');}};
 const fail=async(fn)=>assert.rejects(fn);
 const state=JSON.stringify({rounds:[],practice:[],notes:[],practiceSessions:[],active:null});
 await as('authenticated',a,()=>db.query('select public.scratch_save_state($1,$2::jsonb)',[0,state]));
 assert.equal((await as('authenticated',b,()=>db.query('select * from public.scratch_state'))).rows.length,0);checks.push('Second user cannot read first user snapshot');
 await fail(()=>as('anon',null,()=>db.query('select * from public.scratch_state')));checks.push('Anonymous snapshot read denied');
 await fail(()=>as('authenticated',b,()=>db.query('update public.scratch_state set revision=99')));checks.push('Direct snapshot mutation denied');
 await fail(()=>as('authenticated',a,()=>db.query('select public.scratch_save_state(99,$1::jsonb)',[state])));checks.push('Stale cloud revision rejected');
 let token=(await as('authenticated',a,()=>db.query('select public.scratch_rotate_watch_token() token'))).rows[0].token;assert.equal(token.length,64);
 await fail(()=>as('authenticated',a,()=>db.query('select * from public.scratch_watch_tokens')));checks.push('Device token hashes are not client-readable');
 const note=()=>as('anon',null,()=>db.query('select public.scratch_submit_note_v2($1,$2,$3,$4::jsonb) result',[token,'test note',req,'{}']));
 const first=(await note()).rows[0].result.id,second=(await note()).rows[0].result.id;assert.equal(first,second);checks.push('Watch retries return one inbox record');
 await fail(()=>as('anon',null,()=>db.query('select public.scratch_submit_note_v2($1,$2,$3,$4::jsonb)',[token,'different note',req,'{}'])));checks.push('Same Watch request ID with changed content rejected');
 await fail(()=>as('anon',null,()=>db.query('select public.scratch_watch_snapshot($1)',[token])));checks.push('Device cannot directly read full snapshot');
 assert.equal((await as('authenticated',b,()=>db.query('select * from public.scratch_voice_inbox'))).rows.length,0);checks.push('Watch inbox isolated between users');
 await as('authenticated',a,()=>db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['scorecards',a+'/photo.jpg']));
 assert.equal((await as('authenticated',b,()=>db.query('select * from storage.objects'))).rows.length,0);
 await fail(()=>as('authenticated',b,()=>db.query('insert into storage.objects(bucket_id,name) values($1,$2)',['scorecards',a+'/intrusion.jpg'])));checks.push('Private image paths cannot be read or written by another user');
 await fail(()=>as('authenticated',a,()=>db.query('select public.scratch_claim_ai($1,$2,$3)',[a,req,'a'.repeat(64)])));checks.push('Clients cannot bypass AI quota ledger');
 const claim=(await as('service_role',null,()=>db.query('select public.scratch_claim_ai($1,$2,$3) result',[a,req,'a'.repeat(64)]))).rows[0].result;assert.equal(claim.status,'claimed');
 await as('service_role',null,()=>db.query('select public.scratch_finish_ai($1,$2,$3::jsonb)',[a,req,JSON.stringify({status:200,body:{message:'ok'}})]));
 const cached=(await as('service_role',null,()=>db.query('select public.scratch_claim_ai($1,$2,$3) result',[a,req,'a'.repeat(64)]))).rows[0].result;assert.equal(cached.status,'cached');checks.push('AI request cached without duplicate work');
 await fail(()=>as('service_role',null,()=>db.query('select public.scratch_claim_ai($1,$2,$3)',[a,req,'b'.repeat(64)])));checks.push('AI request-ID collision rejected');
 await as('authenticated',a,()=>db.query('select public.scratch_revoke_watch_token()'));
 await fail(()=>note());checks.push('Revoked device token rejected');
 token=(await as('authenticated',a,()=>db.query('select public.scratch_rotate_watch_token() token'))).rows[0].token;
 await db.query("update public.scratch_watch_tokens set expires_at=now()-interval '1 second' where user_id=$1",[a]);await fail(()=>note());checks.push('Expired device token rejected');
 for(let i=0;i<249;i++)await as('service_role',null,()=>db.query('select public.scratch_claim_ai($1,$2,$3)',[a,`44444444-4444-4444-8444-${String(i).padStart(12,'0')}`,'c'.repeat(64)]));
 await fail(()=>as('service_role',null,()=>db.query('select public.scratch_claim_ai($1,$2,$3)',[a,'55555555-5555-4555-8555-555555555555','d'.repeat(64)])));checks.push('251st daily AI request denied');
 fs.writeFileSync(path.resolve(__dirname,'../docs/database-results.json'),JSON.stringify({engine:'PGlite (local PostgreSQL with Supabase auth/storage stubs; not a live Supabase project)',checks},null,2));console.log(checks.map(x=>'PASS '+x).join('\n'));
 }finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1});
