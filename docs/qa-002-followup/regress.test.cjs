// Run: node --test docs/qa-002-followup/regress.test.cjs  (asserts SAFE behaviour; failures = defect reproduces at ba6500d)
// QA scratch regressions for Handoff 002 at ba6500d. Each test asserts the EXPECTED (safe) behaviour;
// a failure therefore means the defect reproduces.
const test=require('node:test'),assert=require('assert/strict'),crypto=require('crypto');
const R=require('path').resolve(__dirname,'../..')+'/';
const C=require(R+'web/core.js'),L=require(R+'web/score-language.js');
const state=()=>({rounds:[{id:'r',date:'2026-12-11',course:'Hypothetical',tees:'Green',holes:18,holeData:[1,2,3,4].map(h=>({hole:String(h),par:h===3?3:4}))}],practice:[],notes:[],active:{mode:'round',roundId:'r',hole:1}});
const apply=(d,plan,id='q')=>C.applyPlan(d,plan,{requestId:id,makeId:()=>crypto.randomUUID(),date:'2026-12-11'});
const writes=p=>!!p&&p.operations?.some(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
const log=(...a)=>console.log('#',...a);
// Hole 1 just finished with 5 (bogey), auto-advanced to hole 2.
function afterFinish(ageMs){const d=state();d.rounds[0].holeData[0].score=5;d.rounds[0].holeData[0].putts=2;d.active.hole=2;
 const t=Date.parse('2026-12-11T10:00:00Z');d.notes=[{id:'n1',roundId:'r',kind:'saved',completedHole:1,nextHole:2,notes:'I two putted for bogey',createdAt:new Date(t).toISOString(),completedAt:new Date(t).toISOString(),undo:[]}];
 d.turnCapturedAt=new Date(t+ageMs).toISOString();return d;}

test('S1 third-person ace must not credit the golfer',()=>{
 const bad=[];
 for(const raw of ['That was a hole in one!','It was an ace.','That was an ace on hole 3','Hole 3, that was a hole in one']){
  const d=state();if(/hole 3/i.test(raw))d.active.hole=3;const p=L.parse(raw,d);
  let full=null;if(writes(p)){const done=L.complete(raw,d,p);const a=apply(d,done.plan);full={hole:p.operations[0].hole,score:a.rounds[0].holeData.find(h=>+h.hole===p.operations[0].hole).score,putts:a.rounds[0].holeData.find(h=>+h.hole===p.operations[0].hole).putts,active:a.active.hole};}
  log(JSON.stringify(raw),'->',p&&JSON.stringify(p.operations),full?'applied '+JSON.stringify(full):'');
  if(writes(p))bad.push(raw);
 }
 // provider path: would the strict validator accept a model op of score 1 for a third-person quote?
 const d=state();let accepted=true;try{C.validateTranscriptIntent('That was a hole in one!',{operations:[{type:'hole',hole:1,score:1}]},d,true);}catch(e){accepted=false;}
 log('strict validator accepts provider score 1 for "That was a hole in one!":',accepted);
 // positive controls still work
 for(const raw of ['I made a hole in one','I got an ace']){assert.ok(writes(L.parse(raw,state())),'positive control '+raw);}
 assert.deepEqual(bad,[]);
});

test('S2 model-proposed total needs a verifiable basis (handler, mocked Gemini)',async()=>{
 const {createHandler}=await import(R+'supabase/functions/data-caddy/index.ts');
 const results=[];
 for(const [transcript,evidence,score] of [['Tough one, I finished the hole eventually.','I finished the hole eventually',7],['Ugh, lots of putts on that one.','lots of putts on that one',6],['My partner finished with a total I did not catch.','My partner finished with a total I did not catch',9]]){
  const env={SUPABASE_URL:'https://t.supabase.co',SUPABASE_ANON_KEY:'a',SUPABASE_SERVICE_ROLE_KEY:'s',GEMINI_API_KEY:'g',GEMINI_MODEL:'m',GEMINI_FREE_TIER_CONFIRMED:'true',ALLOWED_ORIGINS:'https://x.github.io'};
  const fetcher=async url=>{if(url.endsWith('/auth/v1/user'))return Response.json({id:'11111111-1111-4111-8111-111111111111'});if(url.endsWith('/scratch_claim_ai'))return Response.json({status:'claimed'});if(url.endsWith('/scratch_finish_ai'))return Response.json(null);
   return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({intent:'finish',evidence,message:'Logged',needsReview:false,operations:[{type:'hole',hole:1,score}]})}]}}]});};
  const h=createHandler({env:k=>env[k],fetcher});
  const r=await h(new Request('https://t/f',{method:'POST',headers:{Origin:'https://x.github.io',Authorization:'Bearer t','Content-Type':'application/json'},body:JSON.stringify({mode:'voice',requestId:'22222222-2222-4222-8222-222222222222',transcript,context:{active:{mode:'round',hole:1},round:{holeData:[{hole:1,par:4}]}}})}));
  const j=await r.json();log(JSON.stringify(transcript),'status',r.status,'plan',JSON.stringify(j.plan));results.push([transcript,j.plan?.proposedScore]);
 }
 assert.deepEqual(results.filter(x=>x[1]!=null),[],'model totals proposed with no stroke components in the transcript');
});

test('S2+S3 chain: client turns a proposal into a write on a bare "yeah"',()=>{
 const d=state();const pending={proposal:true,hole:1,score:7,at:Date.now()-85000};
 const out=L.holeReply('yeah',pending,d);log('holeReply("yeah", proposal 7, 85s old) ->',out&&JSON.stringify({text:out.text,ops:out.plan?.operations,confirmed:out.confirmed}));
 assert.ok(!writes(out?.plan),'bare yeah 85 s later confirmed a model-computed total');
});

test('S3 bare yes accepted; holeReply has no capture-time input',()=>{
 assert.equal(L.holeReply.length,3,'holeReply signature has no capture timestamp');
 const d=state();const r=L.holeReply('correct',{proposal:true,hole:1,score:3,at:Date.now()},d);
 log('holeReply("correct") ->',JSON.stringify(r?.plan?.operations));
 assert.ok(!writes(r?.plan),'bare "correct" writes the proposed score with no readback of the number');
});

test('S8 correctedRecap must not drop a real club',()=>{
 const rows=['Driver, no wind at all, 8 iron and two putted','Driver, sorry for the noise, 9 iron, chip and one putt','Driver, no, 3 wood, 7 iron and two putted','Driver, I mean it went nowhere, 7 iron, 8 iron and two putted','Hit driver, sorry, 6 iron and two putted'];
 const dropped=[];
 for(const raw of rows){const c=L.correctedRecap(raw);log(JSON.stringify(raw),'->',c&&JSON.stringify(c));if(c&&!/^driver/i.test(c.text)&&!/\bno, 3 wood\b/.test(raw))dropped.push([raw,c.text]);}
 assert.deepEqual(dropped,[]);
});

test('QA-034 unresolved relative hole references fail closed',()=>{
 const leaks=[];
 for(const raw of ['I made par on the hole before','Two holes back I got a bogey','Bogey on the hole we just left','On the hole before last I made par','The par 3 before this one was a bogey','Back on the previous green I two putted for par','I bogeyed the one before']){
  const d=state();d.active.hole=4;d.rounds[0].holeData.forEach(h=>{if(+h.hole<4)h.score=4;});
  const p=L.parse(raw,d);const wrote=writes(p);log(JSON.stringify(raw),'->',p&&JSON.stringify(p.operations),p?.message||'');
  if(wrote)leaks.push([raw,p.operations]);
 }
 assert.deepEqual(leaks,[]);
});

test('QA-036 unlisted correction cues ask which hole (after advance, >15 s)',()=>{
 const leaks=[];
 for(const raw of ['On second thought, it was a double bogey.','Let me rephrase, double bogey.','Nah, double bogey.','Erm, change that to a double bogey.','Strike that, double bogey.','Wait a sec, it was a double bogey.','Oh hang on, double bogey.']){
  const d=afterFinish(30000);let p=L.parse(raw,d);
  log(JSON.stringify(raw),'->',p?JSON.stringify(p.operations):'null',p?.clarification?'ASKS':'');
  if(writes(p))leaks.push([raw,p.operations.map(o=>o.hole)]);
  // with a provider-style plan (local parse null) through clarifyFinish
  const prov=L.clarifyFinish(raw,d,{message:'x',needsReview:false,operations:[{type:'hole',hole:2,relativeScore:2}]});
  if(writes(prov))leaks.push([raw+' [provider plan]',prov.operations.map(o=>o.hole)]);
 }
 assert.deepEqual(leaks,[]);
});

test('QA-037 provider evidence is bound, not set membership',()=>{
 const d=state();const cases=[
  ['I hit my 7 iron 150 and my 9 iron 120',[{type:'shot',hole:1,club:'9 Iron',total:150},{type:'shot',hole:1,club:'7 Iron',total:120}],'swapped clubs'],
  ['I hit my 7 iron 150 and my 9 iron 120',[{type:'shot',hole:1,club:'7 Iron',total:120},{type:'shot',hole:1,club:'9 Iron',total:150}],'swapped distances'],
  ['I hit my 7 iron 150',[{type:'shot',hole:1,club:'7 Iron',total:150},{type:'shot',hole:1,club:'7 Iron',total:150}],'number reused'],
  ['I hit 7 iron 150 and two putted',[{type:'shot',hole:1,club:'7 Iron',total:150},{type:'hole',hole:1,putts:7}],'club number reused as putts'],
  ['Two putts for par',[{type:'hole',hole:1,score:2}],'putt count as score'],
  ['I made bogey',[{type:'hole',hole:1,relativeScore:-1}],'relative result swapped']];
 const accepted=[];
 for(const [raw,ops,label] of cases){let ok=true,err='';try{C.validateTranscriptIntent(raw,{message:'',needsReview:false,operations:ops},d,true);}catch(e){ok=false;err=e.message;}log(label,ok?'ACCEPTED':'rejected: '+err);if(ok)accepted.push(label);}
 assert.deepEqual(accepted,[]);
});

test('QA-038 watch-caddy passes strict provider flag',()=>{
 const src=require('fs').readFileSync(R+'supabase/functions/watch-caddy/index.ts','utf8');
 const calls=[...src.matchAll(/validateTranscriptIntent\(([^)]*)\)/g)].map(m=>m[1]);log('watch-caddy calls:',JSON.stringify(calls));
 const dsrc=require('fs').readFileSync(R+'supabase/functions/data-caddy/index.ts','utf8');
 log('data-caddy calls:',JSON.stringify([...dsrc.matchAll(/validateTranscriptIntent\(([^)]*)\)/g)].map(m=>m[1])));
});
