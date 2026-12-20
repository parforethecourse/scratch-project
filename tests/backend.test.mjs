import test from 'node:test';import assert from 'node:assert/strict';import {createHandler} from '../supabase/functions/data-caddy/index.ts';
const user='11111111-1111-4111-8111-111111111111',requestId='22222222-2222-4222-8222-222222222222';
function setup(options={}){const calls=[];const env={SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'private-test',GEMINI_API_KEY:'gemini-test',GEMINI_MODEL:'free-test-model',GEMINI_FREE_TIER_CONFIRMED:'true',ALLOWED_ORIGINS:'https://example.github.io',...options.env};const handler=createHandler({env:k=>env[k],fetcher:async(url,init)=>{calls.push({url,init});if(url.endsWith('/auth/v1/user'))return Response.json(options.authError?{error:'invalid'}:{id:user},{status:options.authError?401:200});if(url.endsWith('/scratch_claim_ai'))return options.claimError?Response.json({message:options.claimError},{status:options.claimStatus||500}):Response.json(options.claim||{status:'claimed'});if(url.endsWith('/scratch_finish_ai'))return Response.json(null);if(options.timeout)throw new DOMException('timeout','TimeoutError');if(options.offline)throw TypeError('offline');if(url.includes('generativelanguage')&&options.providerResponses?.length)return options.providerResponses.shift();if(url.includes('generativelanguage'))return options.geminiResponse?Response.json(options.geminiResponse):options.geminiError?Response.json({error:{message:options.geminiMessage||'quota'}},{status:options.geminiStatus||429}):Response.json({candidates:[{content:{parts:[{text:JSON.stringify({intent:'other',evidence:'',...(options.plan||{message:'Record',needsReview:false,operations:[{type:'shot',club:'8 Iron',target:145}]})})}]}}]});throw Error('Unexpected network call '+url);}});return {handler,calls};}
const req=(body={},extra={})=>new Request('https://test.supabase.co/functions/v1/data-caddy',{method:'POST',headers:{Origin:'https://example.github.io',Authorization:'Bearer test-user-token','Content-Type':'application/json',...extra},body:JSON.stringify({mode:'voice',requestId,transcript:'145 out hitting eight iron',context:{location:{longitude:1,latitude:2}},...body})});
const autoCard=()=>({course:'Printed Test',units:'yd',holeCount:18,holes:[{number:1,par:4,strokeIndex:5,score:9}],tees:[{name:'Blue',rating:72,slope:130,yardages:[{hole:1,yardage:385}]},{name:'Green',rating:null,slope:null,yardages:[{hole:1,yardage:340}]}]});
const autoRequest=()=>req({mode:'course_card',auto:true,image:'data:image/jpeg;base64,AAAA'});

test('one current-hole final score cannot authorize scores for untouched holes',async()=>{const {handler}=setup({plan:{message:'Unexpected holes',needsReview:false,operations:[1,3,4,5,6,7,8,9].map(hole=>({type:'hole',hole,score:5}))}});const r=await handler(req({transcript:'I finished with a five.',context:{active:{mode:'round',hole:1}}}));assert.equal(r.status,502);assert.equal((await r.json()).code,'AI_INTENT_MISMATCH');});
test('a single wrong-hole score is rejected even if its numeric value was spoken',async()=>{const {handler}=setup({plan:{message:'Unexpected target',needsReview:false,operations:[{type:'hole',hole:8,score:5}]}});const r=await handler(req({transcript:'I scored five.',context:{active:{mode:'round',hole:1}}}));assert.equal(r.status,502);assert.equal((await r.json()).code,'AI_INTENT_MISMATCH');});
test('AI score interpretation returns signed relative intent for deterministic application',async()=>{const {handler,calls}=setup({plan:{message:'Three results',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:1},{type:'hole',hole:5,relativeScore:-1},{type:'hole',hole:6,relativeScore:2}]}});const x=await(await handler(req({transcript:'Bogey four, birdie five, double bogey six'}))).json();assert.equal(x.plan.operations[1].relativeScore,-1);const input=JSON.parse(calls.find(c=>c.url.includes('generativelanguage')).init.body);assert.match(input.contents[0].parts[0].text,/Never calculate a relative result into score/);});
test('out-of-range relative interpretation is rejected before any client record mutation',async()=>{const {handler}=setup({plan:{message:'Bad relative',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:9}]}});assert.equal((await handler(req())).status,502);});
test('exhausted photo allowance gives manual-card recovery without calling Google',async()=>{const {handler,calls}=setup({claimError:'Daily AI limit reached; use local logging'});const r=await handler(autoRequest()),x=await r.json();assert.equal(r.status,429);assert.equal(x.code,'daily_limit');assert.match(x.error,/printed numbers manually/);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,0);});
test('automatic photo reading returns separate printed tee cards without preselecting tees or returning scores',async()=>{const {handler,calls}=setup({plan:autoCard()});const r=await handler(autoRequest()),x=await r.json();assert.equal(r.status,200);assert.equal(x.courseCards.length,2);assert.equal(x.courseCards[0].holes[0].yardage,385);assert.equal(x.courseCards[1].holes[0].yardage,340);assert.equal(x.courseCards[0].holes[0].score,undefined);assert.equal(x.plan,undefined);assert.equal(calls.filter(c=>c.url.includes('scratch_claim_ai')).length,1);});
test('automatic printed-card validation rejects duplicate tees, duplicate yardages and impossible pars',async()=>{for(const mutate of [x=>x.tees.push(x.tees[0]),x=>x.tees[0].yardages.push(x.tees[0].yardages[0]),x=>x.holes[0].par=99]){const x=autoCard();mutate(x);const {handler}=setup({plan:x});assert.equal((await handler(autoRequest())).status,502);}});
test('automatic reading preserves unreadable units as a review warning rather than converting lengths',async()=>{const card=autoCard();card.units=null;const {handler}=setup({plan:card});const x=await(await handler(autoRequest())).json();assert.equal(x.unitsNeedReview,true);assert.equal(x.courseCards[0].holes[0].yardage,385);});
test('printed-card 503 recovery is bounded to three attempts under one ledger entry',async()=>{const {handler,calls}=setup({providerResponses:[Response.json({error:'busy'},{status:503}),Response.json({error:'busy'},{status:503}),Response.json({candidates:[{content:{parts:[{text:JSON.stringify(autoCard())}]}}]})]});assert.equal((await handler(autoRequest())).status,200);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,3);assert.equal(calls.filter(c=>c.url.includes('scratch_claim_ai')).length,1);});
test('persistent card busy responses give card-specific recovery and no unbounded or paid fallback',async()=>{const {handler,calls}=setup({geminiError:true,geminiStatus:503});const r=await handler(autoRequest()),x=await r.json();assert.equal(r.status,502);assert.match(x.error,/photo is still here/);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,3);assert.equal(calls.filter(c=>c.url.includes('scratch_claim_ai')).length,1);});
test('printed course-card reading returns course metadata but never player scores',async()=>{const {handler,calls}=setup({plan:{course:'Test course',tees:'Blue',rating:72,slope:130,holes:[{hole:1,par:4,yardage:385,strokeIndex:5,score:99}]}});const r=await handler(req({mode:'course_card',teeName:'Blue',units:'yd',holeCount:18,image:'data:image/jpeg;base64,'+'A'.repeat(100)})),x=await r.json();assert.equal(r.status,200);assert.equal(x.courseCard.holes[0].yardage,385);assert.equal(x.courseCard.holes[0].score,undefined);assert.equal(x.courseCard.teeName,'Blue');assert.ok(!JSON.stringify(x).includes('99'));const input=JSON.parse(calls.find(c=>c.url.includes('generativelanguage')).init.body);assert.match(input.contents[0].parts[0].text,/ONLY PRINTED/);assert.equal(x.plan,undefined);});
test('course-card extraction rejects missing tee selection before quota work',async()=>{const {handler,calls}=setup();assert.equal((await handler(req({mode:'course_card',teeName:'',units:'yd',holeCount:18,image:'data:image/jpeg;base64,AAAA'}))).status,400);assert.ok(!calls.some(c=>c.url.includes('scratch_claim_ai')));});
test('interpretation distinguishes daily quota from unavailable usage tracking',async()=>{for(const [claimError,claimStatus,status,code] of [['Daily AI limit reached; use local logging',429,429,'daily_limit'],['private-ledger-error',500,503,'usage_unavailable']]){const {handler,calls}=setup({claimError,claimStatus}),r=await handler(req()),body=await r.json();assert.equal(r.status,status);assert.equal(body.code,code);assert.match(body.error,/Enter score/);assert.ok(!body.error.includes('private-ledger-error'));assert.ok(!calls.some(c=>c.url.includes('generativelanguage')));}});
test('unauthenticated request cannot reach Gemini',async()=>{const {handler,calls}=setup({authError:true});assert.equal((await handler(req())).status,401);assert.equal(calls.length,1);});
test('origin denied before any backend call',async()=>{const {handler,calls}=setup();assert.equal((await handler(req({}, {Origin:'https://evil.test'}))).status,403);assert.equal(calls.length,0);});
test('free tier requires explicit verified configuration',async()=>{const {handler,calls}=setup({env:{GEMINI_FREE_TIER_CONFIRMED:'false'}});assert.equal((await handler(req())).status,503);assert.ok(!calls.some(c=>c.url.includes('generativelanguage')));});
test('validated plan returned, secrets and precise coordinates excluded',async()=>{const {handler,calls}=setup();const response=await handler(req());assert.equal(response.status,200);const body=await response.json();assert.equal(body.plan.operations[0].target,145);assert.ok(!JSON.stringify(body).includes('gemini-test'));const input=calls.find(c=>c.url.includes('generativelanguage')).init.body;assert.ok(!input.includes('longitude'));assert.ok(!input.includes('latitude'));assert.ok(!input.includes('private-test'));});
test('arbitrary SQL action rejected and result cached as failure',async()=>{const {handler,calls}=setup({plan:{message:'x',needsReview:false,operations:[{type:'sql',text:'drop table'}]}});assert.equal((await handler(req())).status,502);assert.ok(calls.some(c=>c.url.endsWith('scratch_finish_ai')));});
test('cached idempotent retry does not call Gemini',async()=>{const {handler,calls}=setup({claim:{status:'cached',response:{status:200,body:{plan:{message:'cached'}}}}});const r=await handler(req());assert.equal((await r.json()).plan.message,'cached');assert.ok(!calls.some(c=>c.url.includes('generativelanguage')));});
test('pending request returns conflict without repeat inference',async()=>{const {handler}=setup({claim:{status:'pending'}});assert.equal((await handler(req())).status,409);});
test('quota response never invokes a paid fallback',async()=>{const {handler,calls}=setup({geminiError:true});assert.equal((await handler(req())).status,429);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,1);});
test('invalid input does not consume quota or inference',async()=>{const {handler,calls}=setup();assert.equal((await handler(req({transcript:'a'.repeat(4001)}))).status,400);assert.ok(!calls.some(c=>c.url.includes('scratch_claim_ai')));});
test('assistant test makes a real provider call but returns no record operations',async()=>{const {handler,calls}=setup();const body=await(await handler(req({mode:'health'}))).json();assert.equal(body.ready,true);assert.equal(body.plan,undefined);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,1);});
test('direct WAV audio returns transcript and validated plan without exposing location',async()=>{const {handler,calls}=setup({plan:{transcript:'Five, two putts.',message:'Saved.',needsReview:false,operations:[{type:'hole',hole:1,score:5,putts:2}]}});const body=await(await handler(req({mode:'audio',mimeType:'audio/wav',audio:'UklGR'+ 'A'.repeat(95)}))).json();assert.equal(body.transcript,'Five, two putts.');assert.equal(body.plan.operations[0].score,5);const input=JSON.parse(calls.find(c=>c.url.includes('generativelanguage')).init.body);assert.equal(input.contents[0].parts[1].inline_data.mime_type,'audio/wav');assert.ok(!JSON.stringify(input).includes('longitude'));});
test('invalid or oversized audio is rejected before consuming AI quota',async()=>{for(const input of [{audio:'a'.repeat(1000001),mimeType:'audio/wav'},{audio:'a'.repeat(100),mimeType:'audio/mp4'}]){const {handler,calls}=setup();assert.equal((await handler(req({mode:'audio',...input}))).status,400);assert.ok(!calls.some(c=>c.url.includes('scratch_claim_ai')));}});

test('provider grammar avoids expanding operation bounds while server rejects overlong plans',async()=>{const {handler,calls}=setup({plan:{message:'too many',needsReview:true,operations:Array.from({length:31},()=>({type:'note',text:'test'}))}});assert.equal((await handler(req())).status,502);const sent=JSON.parse(calls.find(c=>c.url.includes('generativelanguage')).init.body);assert.equal(sent.generationConfig.responseJsonSchema.properties.operations.maxItems,undefined);});
test('schema rejection gives safe diagnostics without exposing provider message',async()=>{const {handler}=setup({geminiError:true,geminiStatus:400,geminiMessage:'response schema too complex: gemini-test private-test'});const r=await handler(req());const body=await r.json();assert.equal(r.status,502);assert.equal(body.providerStatus,400);assert.match(body.error,/response format/);assert.ok(!JSON.stringify(body).includes('gemini-test'));assert.ok(!JSON.stringify(body).includes('private-test'));});

test('natural speech is authenticated, bounded and not stored in the request ledger',async()=>{const audio={data:'AAAA',mimeType:'audio/L16;codec=pcm;rate=24000'};const {handler,calls}=setup({env:{GEMINI_NATURAL_VOICE_ENABLED:'true'},geminiResponse:{candidates:[{content:{parts:[{inlineData:audio}]}}]}});const body=await(await handler(req({mode:'speech',text:'Got it.'}))).json();assert.equal(body.audio,'AAAA');assert.equal(body.sampleRate,24000);const ledger=JSON.parse(calls.find(c=>c.url.endsWith('scratch_finish_ai')).init.body);assert.equal(ledger.p_response.body.speechGenerated,true);assert.ok(!JSON.stringify(ledger).includes('AAAA'));const sent=JSON.parse(calls.find(c=>c.url.includes('generativelanguage')).init.body);assert.deepEqual(sent.generationConfig.responseModalities,['AUDIO']);});
test('oversized natural speech is rejected before quota or provider work',async()=>{const {handler,calls}=setup({env:{GEMINI_NATURAL_VOICE_ENABLED:'true'}});assert.equal((await handler(req({mode:'speech',text:'x'.repeat(351)}))).status,400);assert.ok(!calls.some(c=>c.url.includes('scratch_claim_ai')));});

test('experimental voice is disabled by default without consuming quota',async()=>{const {handler,calls}=setup();assert.equal((await handler(req({mode:'speech',text:'Preview'}))).status,503);assert.ok(!calls.some(c=>c.url.includes('scratch_claim_ai')||c.url.includes('generativelanguage')));});
test('transient model unavailability retries once under one request ledger entry',async()=>{const plan={message:'Recorded.',needsReview:false,operations:[{type:'hole',hole:1,score:5,putts:2}]};const {handler,calls}=setup({providerResponses:[Response.json({error:'busy'},{status:503}),Response.json({candidates:[{content:{parts:[{text:JSON.stringify({...plan,intent:"other",evidence:""})}]}}]})]});const r=await handler(req({transcript:'Hole one, score five, two putts.'}));assert.equal(r.status,200);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,2);assert.equal(calls.filter(c=>c.url.includes('scratch_claim_ai')).length,1);assert.equal(calls.filter(c=>c.url.includes('scratch_finish_ai')).length,1);});
test('persistent unavailability stops after two attempts and says not processed',async()=>{const {handler,calls}=setup({geminiError:true,geminiStatus:503});const r=await handler(req());assert.match((await r.json()).error,/not processed/);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,2);});

test('health reconciliation returns only allowlisted real-response metadata, never secrets or output text',async()=>{const plan={message:'Synthetic output text',needsReview:false,operations:[]};const {handler,calls}=setup({geminiResponse:{responseId:'provider-test-id',modelVersion:'free-test-v1',usageMetadata:{promptTokenCount:100,candidatesTokenCount:20,totalTokenCount:120,privateField:'DO-NOT-RETURN'},candidates:[{content:{parts:[{text:JSON.stringify(plan)}]}}]}});const r=await handler(req({mode:'health'})),x=await r.json();assert.equal(r.status,200);assert.equal(x.providerEvidence.responseId,'provider-test-id');assert.equal(x.providerEvidence.upstreamAttempts,1);assert.equal(x.providerEvidence.usageMetadata.totalTokenCount,120);assert.equal(x.providerEvidence.usageMetadata.thoughtsTokenCount,null);for(const secret of ['gemini-test','private-test','test-user-token','Synthetic output text','DO-NOT-RETURN'])assert.ok(!JSON.stringify(x).includes(secret));const stored=JSON.parse(calls.find(c=>c.url.endsWith('/scratch_finish_ai')).init.body);assert.deepEqual(stored.p_response.body.providerEvidence,x.providerEvidence);});
test('health missing provider metadata remains explicitly unknown',async()=>{const {handler}=setup();const x=await(await handler(req({mode:'health'}))).json();assert.equal(x.providerEvidence.responseId,null);assert.equal(x.providerEvidence.modelVersion,null);assert.equal(x.providerEvidence.usageMetadata.totalTokenCount,null);});

test('exhausted app allowance reports 250 and never calls provider',async()=>{const {handler,calls}=setup({claimError:'Daily AI limit reached; use local logging'});const r=await handler(req()),x=await r.json();assert.equal(r.status,429);assert.equal(x.limit,250);assert.match(x.error,/250 AI requests/);assert.equal(calls.filter(c=>c.url.includes('generativelanguage')).length,0);});

test('provider cannot append unrelated score results to a shot-only utterance',async()=>{const {handler}=setup({plan:{message:'Wrong replay',needsReview:false,operations:[{type:'shot',hole:1,club:'7 Iron',carry:152},{type:'hole',hole:3,score:4}]}});const r=await handler(req({transcript:'I hit my seven iron 152 just right of the flag.'}));assert.equal(r.status,502);});

test('a vague request for a score cannot authorize an invented numeric result',async()=>{const {handler}=setup({plan:{message:'Invented',needsReview:false,operations:[{type:'hole',hole:1,score:5}]}});const r=await handler(req({transcript:'Please record my score.'})),x=await r.json();assert.equal(r.status,502);assert.equal(x.code,'AI_INTENT_MISMATCH');});

// Exercise the actual handler with synthetic Gemini outputs. The input wording
// varies independently from the proposed action. These do not test inference.
async function semanticTurn(transcript,op,opts={}){
 const plan={intent:'finish',evidence:transcript,operations:[{type:'hole',hole:1,...op}],message:'Result',needsReview:false,...opts};
 const {handler,calls}=setup({plan});
 const r=await handler(req({transcript,context:{active:{mode:'round',hole:1},round:{holeData:[{hole:'1',par:4}]}}}));
 const body=await r.json();assert.equal(r.status,200,JSON.stringify(body));
 const inference=calls.filter(c=>c.url.includes('generativelanguage'));
 assert.equal(inference.length,1);assert.ok(JSON.parse(inference[0].init.body).generationConfig.responseJsonSchema.required.includes('intent'));
 assert.equal('evidence' in body.plan,false);return body.plan;
}
test('varied final results use relative scores without trusting provider arithmetic',async()=>{
 for(const [raw,score,delta] of [['That wraps it up, a bogey for me.',5,1],['After that scramble, par was the end result.',4,0],['Somehow walked away with a birdie!',3,-1]]){
  const p=await semanticTurn(raw,{score});assert.deepEqual(p.operations,[{type:'hole',hole:1,relativeScore:delta}]);
 }
 const p=await semanticTurn('Well, two putts later I walked off with bogey.',{score:5,putts:2},{evidence:'bogey'});
 assert.equal(p.operations[0].putts,2);assert.equal(p.operations[0].relativeScore,1);
});
test('ambiguity and conflicting evidence ask once with no writes',async()=>{
 for(const [raw,op,opts] of [['Made a par.',{score:6}],['That was a bogey.',{relativeScore:-1}],['In for bogey.',{score:5,putts:2}],['Five for par.',{score:5}],['I almost saved par.',{score:4}],['That is it for me.',{score:5},{evidence:'a five'}],['It took some doing.',{score:5},{intent:'unclear'}]]){
  const p=await semanticTurn(raw,op,opts);assert.deepEqual(p.operations,[],raw);assert.equal(p.needsReview,true);assert.match(p.message,/\?/);
 }
});
test('question intent discards even plausible scoring actions',async()=>{
 const p=await semanticTurn('Would that give me par?',{score:4},{intent:'question'});assert.deepEqual(p.operations,[]);assert.equal(p.needsReview,false);
});
test('Gemini proposal for tripled reaches the real score engine and moves only once',async()=>{
 const C=globalThis.ScratchCore;
 await import('../web/score-language.js');
 const L=globalThis.ScratchScoreLanguage,raw='I tripled that hole.';
 const d={active:{mode:'round',roundId:'r',hole:1},rounds:[{id:'r',date:'2026-12-14',course:'Test',holes:9,tees:'White',holeData:[{hole:'1',par:5,shots:[{id:'tee',club:'Driver'}]},{hole:'2',par:3}]}],notes:[],practice:[]};
 assert.equal(L.parse(raw,d),null);
 const p=await semanticTurn(raw,{relativeScore:3});
 assert.equal(p.needsReview,false);C.validateTranscriptIntent(raw,p,d);
 const done=L.complete(raw,d,p);
 const result=C.applyPlan(d,done.plan,{requestId:'test-triple',makeId:()=>crypto.randomUUID(),date:'2026-12-14',roundId:'r'});
 assert.equal(result.rounds[0].holeData[0].score,8);assert.equal(result.active.hole,2);
 assert.equal(result.rounds[0].holeData[0].shots.length,1);assert.equal(result.rounds[0].holeData[1].score,undefined);
 result.notes.push({roundId:'r',kind:'saved',completedHole:1,nextHole:2,notes:raw});
 assert.equal(L.parse(raw,result).needsReview,true);
 for(const text of ['I tripled my distance.','I almost tripled that hole.','I tripled that hole?']){
  const q=await semanticTurn(text,{relativeScore:3});assert.deepEqual(q.operations,[],text);
 }
 assert.deepEqual((await semanticTurn(raw,{relativeScore:3,putts:2})).operations,[]);
 assert.deepEqual((await semanticTurn(raw,{relativeScore:1})).operations,[]);
});

test('T9 hedged and negated finishes require clarification',async()=>{
 for(const raw of ["I didn't make par","I couldn’t make par","It wasn't par","I haven't made par","I think that was a bogey","probably a par","I guess par","never made par","no par"]){
  const word=raw.includes('bogey')?'bogey':'par';
  const p=await semanticTurn(raw,{relativeScore:word==='par'?0:1},{evidence:word});
  assert.deepEqual(p.operations,[],raw);assert.equal(p.needsReview,true,raw);
 }
});
test('T13 other cannot authorize score writes on spoken questions',async()=>{
 for(const raw of ['Did I make par','Would that give me par?','What did I score on one?']){
  const p=await semanticTurn(raw,{relativeScore:0},{intent:'other'});
  assert.deepEqual(p.operations,[]);
 }
});
test('large prompts rejected before allowance claim',async()=>{
 const {handler,calls}=setup();
 assert.equal((await handler(req({context:{notes:'x'.repeat(61000)}}))).status,400);
 assert.equal(calls.length,1);
});
test('T10 network failure is distinct and cached 502 cannot repeat inference',async()=>{
 const a=setup({offline:true});
 const r=await a.handler(req());assert.equal(r.status,502);
 const body=await r.json();assert.equal(body.code,'AI_PROVIDER_NETWORK');
 const stored=JSON.parse(a.calls.find(c=>c.url.endsWith('scratch_finish_ai')).init.body).p_response;
 const b=setup({claim:{status:'cached',response:stored}});
 const replay=await b.handler(req());assert.equal(replay.status,502);
 assert.deepEqual(await replay.json(),body);assert.equal(b.calls.length,2);
});
test('T13b punctuation-free questions block a misclassified action',async()=>{
 for(const raw of ['whats my score','remind me what I made','give me my score']){
  const p=await semanticTurn(raw,{score:4},{intent:'other'});
  assert.deepEqual(p.operations,[],raw);assert.equal(p.needsReview,false);
 }
});
test('T15 future, attempted and uncertain results require clarification',async()=>{
 for(const raw of ["I'm gonna make par","I'll birdie this","I’ll birdie this","hoping for par","tried to birdie","I believe that was a bogey","I am going to make par","I want a par","hopefully par","I will make par"]){
  const evidence=raw.match(/par|birdie|bogey/)[0];
  const p=await semanticTurn(raw,{relativeScore:{par:0,birdie:-1,bogey:1}[evidence]},{evidence});
  assert.equal(p.needsReview,true,raw);assert.deepEqual(p.operations,[],raw);
 }
});
test('T16 conservative policy keeps ambiguous reports read only',async()=>{
 for(const [raw,relativeScore,ask] of [['Bogey, no penalties',1,true],['Missed the green but made par',0,true],['Actually, that was a par, not a birdie',0,true]]){
  const p=await semanticTurn(raw,{relativeScore});assert.deepEqual(p.operations,[],raw);assert.equal(p.needsReview,ask,raw);
 }
});
test('T19 interpretation failures have distinct codes and messages',async()=>{
 const errors=new Set();
 for(const [opts,status,code] of [
  [{offline:true},502,'AI_PROVIDER_NETWORK'],[{timeout:true},502,'AI_TIMEOUT'],
  [{providerResponses:[new Response('{')]},502,'AI_RESPONSE_JSON'],
  [{plan:{operations:[{type:'invalid'}],message:'x',needsReview:false}},502,'AI_RESPONSE_VALIDATION'],
  [{geminiError:true},429,'AI_PROVIDER_QUOTA'],[{claimError:'offline'},503,'usage_unavailable']]){
  const r=await setup(opts).handler(req()),x=await r.json();
  assert.equal(r.status,status);assert.equal(x.code,code);assert.ok(x.error);errors.add(x.error);
 }
 assert.equal(errors.size,6);
});
test('T20 unfinished request returns 409 without inference',async()=>{
 const {handler,calls}=setup({claim:{status:'pending'}});
 assert.equal((await handler(req())).status,409);assert.equal(calls.length,2);
});
test('T22 prefixed questions cannot authorize a score',async()=>{
 const results=[];
 for(const raw of ['So what did I score on three','Hey Claude, what did I score on three','Um, quick question, did I score three on three']){
  const p=await semanticTurn(raw,{hole:3,score:3},{intent:'other'});
  results.push(p.operations);
 }
 console.log('T22 proposed operations after validation',JSON.stringify(results));
 assert.deepEqual(results,[[],[],[]]);
});
test('QA-012 pending and mismatched request IDs have separate 409 codes',async()=>{
 for(const [opts,code] of [[{claim:{status:'pending'}},'request_pending'],[{claimError:'Request ID already used with different content'},'request_conflict']]){
  const {handler,calls}=setup(opts),r=await handler(req()),x=await r.json();
  assert.equal(r.status,409);assert.equal(x.code,code);assert.doesNotMatch(x.error,/same ID|temporarily unavailable/);assert.equal(calls.length,2);
 }
});
test('R2 a reported drive survives other intent',async()=>{
 const shot={type:'shot',hole:1,club:'Driver',total:280};
 const p=await semanticTurn('That was my best drive, 280 yards',{}, {intent:'other',operations:[shot]});
 assert.deepEqual(p.operations,[shot]);
});
test('R3 achieved birdie survives finish classification',async()=>{
 const p=await semanticTurn('That was my birdie',{relativeScore:-1},{evidence:'birdie'});
 assert.deepEqual(p.operations,[{type:'hole',hole:1,relativeScore:-1}]);
});
test('T31 completed birdie and exclamatory drive survive question detection',async()=>{
 const shot={type:'shot',hole:1,club:'Driver',total:280};
 const drive=await semanticTurn('What a drive, 280 yards',{}, {intent:'other',operations:[shot]});
 assert.deepEqual(drive.operations,[shot]);
 const birdie=await semanticTurn('Birdie, which was my best',{relativeScore:-1},{evidence:'Birdie'});
 assert.deepEqual(birdie.operations,[{type:'hole',hole:1,relativeScore:-1}]);
 const question=await semanticTurn('What a drive, what did I score', {score:4},{intent:'other'});
 assert.deepEqual(question.operations,[]);
});
test('T34 relative clauses and exclamations retain the proposed action',async()=>{
 for(const raw of ['Birdie, which was great','What a hole, birdie!','What a hole, I made birdie!']){
  const p=await semanticTurn(raw,{relativeScore:-1},{evidence:'birdie'});
  assert.equal(p.operations[0]?.relativeScore,-1,raw);
 }
 const shot={type:'shot',hole:1,club:'Putter'};
 const p=await semanticTurn('What a putt, 30 feet',{}, {intent:'other',operations:[shot]});
 assert.deepEqual(p.operations,[shot]);
});

test('unverified Gemini totals are proposals only and require current-turn evidence',async()=>{
 const raw='From the tee to the fringe in two, chipped close, finished after three putts.';
 const p=await semanticTurn(raw,{score:6});
 assert.deepEqual(p.components,{shots:2,chips:1,putts:3});assert.equal(p.proposedScore,undefined);assert.equal(p.needsReview,true);assert.deepEqual(p.operations,[]);
 for(const text of ['Maybe I finished in six','Did I take six strokes?','I played the last hole and finished in six','I hit my six iron']){
  const answer=await semanticTurn(text,{score:6});
  assert.equal(answer.proposedScore,undefined);assert.deepEqual(answer.operations,[]);
 }
});

test('Gemini cannot substitute the active hole for an ordinal or back-reference',async()=>{
 for(const transcript of ['I bogeyed the third','I made bogey on number three','The hole I just finished was a bogey','I made bogey on that hole']){
  for(const hole of [3,4]){
   const {handler}=setup({plan:{intent:'finish',evidence:transcript,message:'Result',needsReview:false,operations:[{type:'hole',hole,relativeScore:1}]}});
   const r=await handler(req({transcript,context:{active:{mode:'round',hole:4},round:{holes:18,holeData:[{hole:3,par:4},{hole:4,par:4}]}}}));
   const body=await r.json();
   assert.equal(r.status,200,JSON.stringify(body));
   const valid=hole===3&&/third|three/.test(transcript);
   assert.deepEqual(body.plan.operations,valid?[{type:'hole',hole:3,relativeScore:1}]:[],transcript);
  }
 }
});
test('finish endpoint refuses equipment, repetition and history as AI-selected targets',async()=>{
 for(const [transcript,hole] of [
  ['Bogey for the second hole in a row',2],['I made bogey with my number 3 wood off the tee',3],
  ['I bogeyed the hole I just walked off',5],['I made bogey back there',5],['Went back and fixed three: bogey',5],
  ['I made bogey on the par 4 we just played',5],['I made bogey on the hole we came from',5]
 ]){
  const {handler}=setup({plan:{intent:'finish',evidence:transcript,message:'Saved',needsReview:false,operations:[{type:'hole',hole,relativeScore:1}]}});
  const r=await handler(req({transcript,context:{active:{mode:'round',hole:5},round:{holes:9,holeData:[{hole:5,par:4}]}}}));
  const body=await r.json();
  assert.equal(r.status,200,JSON.stringify(body));
  assert.deepEqual(body.plan.operations,[],transcript);
  assert.equal(body.plan.needsReview,true,transcript);
 }
});
test('score authorization is independent of provider intent, claimed evidence and target',async()=>{
 for(const intent of ['finish','other']){
  for(const transcript of ['Earlier I made a bogey','Before this I made a bogey','The hole prior was a bogey','I made a bogey there','I made a bogey, 3','I made a bogey near the oak','Correction: 3 was a bogey','Change three to a bogey','Make the third a bogey','Mark 3 as a bogey','I made a bogey']){
   const edit=/^(Correction|Change|Make|Mark)/.test(transcript);
   for(const hole of [3,5]){
    const {handler}=setup({plan:{intent,evidence:'bogey',message:'Recorded',needsReview:false,operations:[{type:'hole',hole,relativeScore:1}]}});
    const r=await handler(req({transcript,context:{active:{mode:'round',hole:5},round:{holes:9,holeData:[{hole:3,par:4,score:4},{hole:5,par:4}]}}}));
    const body=await r.json();
    const target=edit?3:transcript==='I made a bogey'?5:null;
    if(intent==='other'&&target&&hole!==target){assert.equal(body.code,'AI_INTENT_MISMATCH',transcript);continue;}
    assert.equal(r.status,200,transcript);
    assert.deepEqual(body.plan.operations,hole===target?[{type:'hole',hole,relativeScore:1}]:[],transcript);
    if(!target)assert.equal(body.plan.needsReview,true,transcript);
   }
  }
 }
});
