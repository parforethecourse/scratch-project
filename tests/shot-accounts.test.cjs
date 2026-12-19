// Local disposable PostgreSQL instance only. Run with node --test tests/shot-accounts.test.cjs
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const C=require('../web/core.js'),G=require('../web/shot-tracking.js');
test('players can reuse a nickname and round ID without sharing history or pending distances',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth;create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon;
    grant execute on function auth.uid() to authenticated,anon;`);
  for(const path of ['supabase/migrations/202612060001_v2_foundation.sql','supabase/proposals/round_expiry.sql'])
    await db.exec(fs.readFileSync(path,'utf8'));
  const players=[{id:crypto.randomUUID(),club:'Driver',left:187},{id:crypto.randomUUID(),club:'3 Wood',left:215}];
  async function asPlayer(id,work){
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    await db.exec('set role authenticated');
    try{await work();}finally{await db.exec('reset role');}
  }
  const meta=()=>({requestId:crypto.randomUUID(),makeId:()=>crypto.randomUUID(),date:'2026-12-18'});
  const turn=(s,raw)=>G.apply(s,G.parse(raw,s),{...meta(),roundId:'same'});
  const save=(s,revision)=>db.query('select public.scratch_save_round_state($1,$2::jsonb)',[revision,JSON.stringify(s)]);
  async function read(id){
    const {rows}=await db.query('select user_id,payload from public.scratch_state');
    assert.deepEqual(rows.map(x=>x.user_id),[id]);
    return C.validateState(rows[0].payload);
  }
  for(const {id,club} of players){
    await db.query('insert into auth.users values($1)',[id]);
    await asPlayer(id,async()=>{
      const s=C.applyPlan({rounds:[],notes:[],practice:[],shotAliases:[G.alias('big stick',club)]},
        {message:'Start',needsReview:false,operations:[{type:'start_round',course:'Test',tees:'Gold'}]},
        {...meta(),makeId:()=>'same'});
      s.rounds[0].courseCard={id:'card',teeName:'Gold',units:'yd',holeCount:18,source:'Synthetic',reviewedAt:'2026-12-18',holes:[{number:1,par:4,yardage:400}]};
      await save(turn(s,'I hit my big stick'),0);
    });
  }
  for(const {id,club,left} of players)await asPlayer(id,async()=>{
    const s=await read(id);
    assert.equal(s.shotAliases[0].club,club);
    const first=s.rounds[0].holeData[0].shots[0];
    assert.equal(first.club,club);assert.equal(first.distanceSource,'pending');
    await save(turn(s,left+' yards to the flag'),1);
    const result=await read(id);
    assert.equal(result.rounds[0].holeData[0].shots[0].estimatedYards,400-left);
  });
 }finally{await db.close();}
});
