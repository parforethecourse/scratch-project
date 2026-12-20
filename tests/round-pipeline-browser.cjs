const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),{memberFixture,clockSaveReply}=require('./member-fixture.cjs');
const root=path.resolve(__dirname,'../web'),server=http.createServer((req,res)=>{const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname),f=p===root?path.join(root,'index.html'):p;if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
const six='I scored a bogey on four, par on five, double bogey on six, birdie on seven, bogey on eight, and par on nine.';
(async()=>{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;let cloud=null,cloudRevision=0,holdAI=false,releaseAI,failAI=false,lostAck=false;const checks=[],errors=[],provider=[],writes=[];try{browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'}),headless:true});const context=await browser.newContext({viewport:{width:390,height:844}});await memberFixture(context);
const storageRoutes=async ctx=>{await ctx.route('**/rest/v1/scratch_state?*',route=>route.fulfill({json:cloud?[{payload:cloud,revision:cloudRevision}]:[]}));await ctx.route('**/rest/v1/rpc/scratch_save*state',route=>{const x=route.request().postDataJSON();writes.push(x);if(x.p_expected!==cloudRevision)return route.fulfill({status:409,json:{message:'Cloud backup changed.'}});cloud=structuredClone(x.p_payload);cloudRevision++;if(lostAck){lostAck=false;return route.abort('failed');}const response=route.request().url().includes('scratch_save_round_state')?clockSaveReply(ctx,x,cloudRevision,route.request().headers().authorization):cloudRevision;if(typeof response==='object')for(const item of response.rounds){const r=cloud.rounds.find(r=>r.id===item.id);if(r)r.timing=item.timing;}return route.fulfill({json:response});});};await storageRoutes(context);
await context.route('**/functions/v1/live-caddie',route=>route.fulfill({json:{token:'auth_tokens/synthetic',setup:{model:'models/gemini-4-live',generationConfig:{responseModalities:['AUDIO']}},expireTime:new Date(Date.now()+120000).toISOString(),maxSeconds:120,logging:true}}));await context.route('**/functions/v1/data-caddy',async route=>{const body=route.request().postDataJSON();provider.push(body);if(holdAI)await new Promise(ok=>releaseAI=ok);if(body.mode==='audio'){const score=body.audio==='SECOND'?6:5;return route.fulfill({json:{transcript:'On four I got a '+score,plan:{message:'Score',needsReview:false,operations:[{type:'hole',hole:4,score}]}}});}return failAI?route.fulfill({status:503,json:{error:'Synthetic provider failure'}}):route.fulfill({json:{plan:{message:'Six hole results.',needsReview:false,operations:[1,0,2,-1,1,0].map((relativeScore,i)=>({type:'hole',hole:i+4,relativeScore}))}}});});
await context.addInitScript(()=>{window.roundMock={sockets:[],sent:[],stops:0,audio:0};const node=()=>({connect(){},disconnect(){},port:{},gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}});window.AudioContext=class{constructor(){this.currentTime=0;this.state='running';this.destination={};this.audioWorklet={addModule:async()=>{}};}resume(){return Promise.resolve();}close(){return Promise.resolve();}createMediaStreamSource(){return node();}createGain(){return node();}createBuffer(c,n,r){return {duration:n/r,getChannelData:()=>new Float32Array(n)};}createBufferSource(){return {...node(),start(){roundMock.audio++;},stop(){}};}};window.AudioWorkletNode=class{constructor(){Object.assign(this,node());}};Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>({getTracks:()=>[{stop(){roundMock.stops++;}}]})});window.WebSocket=class{static OPEN=1;constructor(){this.readyState=1;this.bufferedAmount=0;roundMock.sockets.push(this);setTimeout(()=>this.onopen?.(),0);}send(x){roundMock.sent.push(JSON.parse(x));}close(){this.readyState=3;}emit(x){return this.onmessage?.({data:JSON.stringify(x)});}};});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.ROUND_TEST_URL||'http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>memberVerified);const check=async(name,fn)=>{await fn();checks.push(name);console.log('PASS '+name);},idle=()=>page.waitForFunction(()=>!roundWorker&&!roundWork.length),start=async()=>{await page.evaluate(()=>startMic());await page.waitForFunction(()=>!!liveTrial?.ws);await page.evaluate(()=>roundMock.sockets.at(-1).emit({setupComplete:{}}));};
await check('saved green tee card populates by stable course ID with pars, lengths, indexes and rating',async()=>{await page.evaluate(()=>{const card={id:'reviewed-green',teeName:'Green (Men)',units:'yd',holeCount:18,source:'SYNTHETIC test only',reviewedAt:today(),rating:70,slope:120,holes:Array.from({length:18},(_,i)=>({number:i+1,par:({4:4,5:3,6:5,7:4,8:3,9:4})[i+1]||4,yardage:300+i,strokeIndex:i+1}))};data.courses=[{id:'test-course',name:'Charwood — SYNTHETIC ONLY',source:'Hypothetical acceptance fixture',verified:true,verifiedAt:today(),holes:[],cards:[card],preferredCardId:card.id}];useSavedCourse('test-course');});await page.getByLabel('Available tees',{exact:true}).selectOption('__other');await page.locator('input[name=tees]').fill('green');await page.locator('input[name=hole]').fill('10');await page.getByRole('button',{name:'Start round',exact:true}).click();assert.equal(await page.evaluate(()=>currentRound().courseId),'test-course');assert.equal(await page.evaluate(()=>currentRound().courseCard.teeName),'Green (Men)');assert.match(await page.locator('.round-scorecard').innerText(),/Rating 70.*Slope 120/);assert.match(await page.locator('.round-scorecard').innerText(),/Front nine: par/);assert.match(await page.locator('.round-scorecard').innerText(),/Index/i);await page.evaluate(()=>{saveAssistantChoice('enabled',true);saveAssistantChoice('liveMic',true);});});
await check('Stop ends microphone capture while six-hole interpretation continues',async()=>{holdAI=true;await start();await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'Score the fourth hole bogey, the fifth par, the sixth double bogey, the seventh birdie, the eighth bogey and the ninth par.',finished:true}}}));await page.waitForFunction(()=>roundWorker&&data.notes.some(n=>n.kind==='waiting'));await page.getByRole('button',{name:'Stop Live conversation',exact:true}).click();assert.equal(await page.evaluate(()=>liveTrial),null);assert.ok(await page.evaluate(()=>roundMock.stops>0));assert.ok(await page.evaluate(()=>roundMock.sent.some(x=>x.realtimeInput?.audioStreamEnd)));assert.equal(await page.getByRole('button',{name:'Talk to your caddie',exact:true}).isEnabled(),true);assert.equal(await page.evaluate(()=>data.notes[0].notes.includes('fourth')),true);});
await check('another recording can start while earlier work finishes, and a correction is applied in order',async()=>{await start();await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'Actually, hole seven was a par, not a birdie.',finished:true}}}));await page.waitForFunction(()=>roundWork.length===1);holdAI=false;releaseAI();await idle();assert.deepEqual(await page.evaluate(()=>currentRound().holeData.filter(h=>Number(h.hole)>=4&&Number(h.hole)<=9).map(h=>h.score)),[5,3,7,4,4,4]);assert.equal(await page.evaluate(()=>data.active.hole),10);assert.equal(await page.evaluate(()=>data.notes.filter(n=>n.kind==='saved').length),2);assert.equal(await page.evaluate(()=>!!liveTrial),true);await page.evaluate(()=>stopRoundRecording());});
await check('natural catch-up statement produces total 26 without inferring non-score statistics',async()=>{await page.evaluate(raw=>converse(raw),six);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).reduce((n,h)=>n+h.score,0)),26);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===5).putts),undefined);assert.equal(await page.evaluate(()=>data.active.hole),10);assert.match(await page.locator('#roundProcessing').innerText(),/updated 6 holes/);});
await check('phone-dictation fallback captures consecutive results until Stop and then updates all six holes',async()=>{await page.evaluate(raw=>{saveAssistantChoice('enabled',false);saveAssistantChoice('liveMic',false);window.nativeContinuous=false;window.SpeechRecognition=class{start(){nativeContinuous=this.continuous;this.onresult({results:[Object.assign([{transcript:raw}],{isFinal:true})]});}stop(){this.onend();}abort(){}};},six);await page.getByRole('button',{name:'Talk to your caddie',exact:true}).click();assert.equal(await page.evaluate(()=>nativeContinuous),true);await page.getByRole('button',{name:'Stop listening',exact:true}).click();await idle();assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).reduce((n,h)=>n+h.score,0)),26);assert.equal(await page.evaluate(()=>data.active.hole),10);await page.evaluate(()=>{saveAssistantChoice('enabled',true);saveAssistantChoice('liveMic',true);});});
await check('course and scores are acknowledged by revision-protected account storage',async()=>{await page.evaluate(()=>flushRoundCloud());assert.ok(cloudRevision>0);assert.equal(cloud.rounds[0].courseCard.id,'reviewed-green');assert.equal(cloud.rounds[0].holeData.filter(h=>h.score!=null).reduce((n,h)=>n+h.score,0),26);assert.equal(cloud.active.hole,10);assert.equal(await page.evaluate(()=>roundCloudStatus),'Saved to your account');});
await check('missing par retains a pending relative result and resolves when reviewed course data arrives',async()=>{await page.evaluate(()=>{for(const c of [currentRound().courseCard,data.courses[0].cards[0]])delete c.holes.find(h=>h.number===6).par;delete currentRound().holeData.find(h=>Number(h.hole)===6).par;});await page.evaluate(()=>converse('Double bogey on six'));assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===6).scorePending),'course');assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===6).score),undefined);assert.match(await page.locator('.round-scorecard').innerText(),/Totals incomplete/);await page.evaluate(()=>{data.courses[0].cards[0].holes.find(h=>h.number===6).par=5;persist();});assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===6).score),7);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===6).scorePending),undefined);});
await check('numerical-relative discrepancy requires review and preserves shots',async()=>{await page.evaluate(()=>{currentRound().holeData.find(h=>Number(h.hole)===7).shots=[{id:'keep-shot',club:'7 Iron',total:150}];});await page.evaluate(()=>converse('Hole seven score six, but par',{providedPlan:{message:'Review',needsReview:false,operations:[{type:'hole',hole:7,score:6,relativeScore:0}]}}));assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===7).scorePending),'review');assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===7).shots[0].id),'keep-shot');await page.evaluate(()=>converse('On seven I got a four'));assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===7).score),4);assert.equal(await page.evaluate(()=>data.active.hole),10);});
await check('failed interpretation retains words; retry uses the same entry and does not duplicate holes',async()=>{failAI=true;const raw='Please record bogey at fourth, par at fifth, double bogey at sixth, birdie at seventh, bogey at eighth and par at ninth.';await page.evaluate(raw=>converse(raw),raw);const id=await page.evaluate(()=>data.notes.at(-1).id);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');assert.equal(await page.evaluate(()=>data.notes.at(-1).notes),raw);failAI=false;await page.evaluate(id=>retryConversation(id),id);assert.equal(await page.evaluate(id=>data.notes.filter(n=>n.id===id).length,id),1);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>Number(h.hole)===7).length),1);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'saved');});
await check('direct-audio reservations retain recording order even if the later recording decodes first',async()=>{const calls=provider.filter(p=>p.mode==='audio').length;await page.evaluate(()=>{window.firstAudio={};window.secondAudio={};reserveRoundAudio(firstAudio);reserveRoundAudio(secondAudio);assistantAudioRetry={requestId:secondAudio.entryId,audio:'SECOND'};window.secondAudioDone=submitAssistantAudio();});await page.waitForTimeout(50);assert.equal(provider.filter(p=>p.mode==='audio').length,calls);await page.evaluate(async()=>{assistantAudioRetry={requestId:firstAudio.entryId,audio:'FIRST'};await submitAssistantAudio();await secondAudioDone;});await idle();assert.equal(provider.filter(p=>p.mode==='audio').length,calls+2);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===4).score),6);assert.equal(await page.evaluate(()=>data.active.hole),10);assert.equal(await page.evaluate(()=>JSON.stringify(data).includes('SECOND')),false);});
await check('lost account acknowledgement reconciles a committed revision without duplicate writes',async()=>{lostAck=true;await page.evaluate(()=>converse('On four I got a seven'));await page.evaluate(()=>flushRoundCloud());const rev=cloudRevision;assert.match(await page.evaluate(()=>roundCloudStatus),/pending/);await page.evaluate(()=>flushRoundCloud());assert.equal(cloudRevision,rev);assert.equal(await page.evaluate(()=>roundCloudStatus),'Saved to your account');});
await check('verified account state survives a refresh',async()=>{const before=await page.evaluate(()=>canonical(ScratchRoundExpiry.withoutTiming(data)));await page.reload();await page.waitForFunction(()=>memberVerified);assert.equal(await page.evaluate(()=>canonical(ScratchRoundExpiry.withoutTiming(data))),before);assert.equal(await page.evaluate(()=>data.active.hole),10);});
await check('a fresh device retrieves the saved course snapshot and score records',async()=>{const device=await browser.newContext();await memberFixture(device);await storageRoutes(device);const p=await device.newPage();await p.goto(process.env.ROUND_TEST_URL||'http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>memberVerified&&data.rounds.length>0);assert.equal(await p.evaluate(()=>data.rounds[0].courseCard.id),'reviewed-green');assert.equal(await p.evaluate(()=>data.rounds[0].holeData.find(h=>Number(h.hole)===4).score),7);assert.equal(await p.evaluate(()=>data.active.hole),10);await device.close();});
await check('an external cloud revision is not silently overwritten',async()=>{cloud={...structuredClone(cloud),notes:[...cloud.notes,{id:'other-device-note',date:'2026-12-11',notes:'Other device entry'}]};cloudRevision++;await page.evaluate(()=>converse('On five I got a five'));const remote=JSON.stringify(cloud);await page.evaluate(()=>flushRoundCloud());assert.equal(JSON.stringify(cloud),remote);assert.equal(await page.evaluate(()=>roundCloudBlocked),true);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===5).score),5);});
await check('a reviewed course card is reused for another round without modifying history',async()=>{const old=await page.evaluate(()=>{currentRound().closed=true;return JSON.stringify(currentRound().courseCard);});await page.evaluate(()=>useSavedCourse('test-course'));await page.getByLabel('Available tees',{exact:true}).selectOption('__other');await page.locator('input[name=tees]').fill('green');await page.getByRole('button',{name:'Start round',exact:true}).click();assert.equal(await page.evaluate(()=>currentRound().courseCard.id),'reviewed-green');assert.equal(await page.evaluate(()=>JSON.stringify(data.rounds.find(r=>r.closed).courseCard)),old);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),0);});
await check('a legacy transcription mismatch is linked explicitly, while ambiguous tee colors are never guessed',async()=>{await page.evaluate(()=>{const r=currentRound();delete r.courseId;delete r.courseMapId;delete r.courseCard;r.course='Chartwood';render();});assert.equal(await page.getByLabel('Link saved course',{exact:true}).count(),1);await page.getByLabel('Link saved course',{exact:true}).selectOption('test-course');assert.equal(await page.evaluate(()=>currentRound().courseId),'test-course');assert.equal(await page.evaluate(()=>currentRound().course),'Chartwood');assert.equal(await page.evaluate(()=>currentRound().courseCard.id),'reviewed-green');assert.equal(await page.evaluate(()=>{const c=Core.clone(data.courses[0]);c.cards.push({...Core.clone(c.cards[0]),id:'women-green',teeName:'Green (Women)'});return savedTeeCard(c,'green');}),null);});
await check('Stop after an already processed entry settles to completion rather than a permanent processing indicator',async()=>{await start();await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'Six, two putts.',finished:true}}}));await idle();await page.getByRole('button',{name:'Stop Live conversation',exact:true}).click();await page.waitForFunction(()=>!roundProcessStatus.includes('Finishing')&&!roundProcessStatus.includes('Processing captured'),{timeout:8000});assert.match(await page.locator('#roundProcessing').innerText(),/Hole 1: 6.*Ready for hole 2/);assert.equal(await page.evaluate(()=>liveTrial),null);});
await check('whole-hole recap saves shots and putts and renders snapshot pars and yardages',async()=>{await page.evaluate(()=>{const r=currentRound();r.courseCard.holes.find(h=>h.number===2).par=4;r.courseCard.holes.find(h=>h.number===2).yardage=410;data.active.hole=3;go('Voice Log');});await page.evaluate(()=>converse('On hole two, Hit my driver 245 yards. My six iron 165 and two putted for par. Period.'));await idle();const h=await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===2));assert.equal(h.score,4);assert.equal(h.putts,2);assert.deepEqual(h.shots.map(s=>[s.club,s.total]),[['Driver',245],['6 Iron',165]]);assert.equal(await page.evaluate(()=>data.active.hole),3);const text=await page.locator('.round-scorecard').innerText();assert.match(text,/410/);assert.match(text,/par/i);assert.equal(await page.locator('.round-scorecard tr').filter({has:page.locator('th[scope="row"]', {hasText:'Yards'})}).count(),1);});
await check('exhausted AI allowance uses phone dictation and logs without provider requests',async()=>{const before=provider.length,sockets=await page.evaluate(()=>roundMock.sockets.length);await page.evaluate(()=>{aiAllowance={used:30,limit:30,remaining:0,resetAt:'2026-12-13T00:00:00Z'};window.SpeechRecognition=class{start(){this.onresult({results:[Object.assign([{transcript:'Five, two putts.'}],{isFinal:true})]});}stop(){this.onend();}abort(){}};});await page.getByRole('button',{name:'Talk to your caddie',exact:true}).click();await page.getByRole('button',{name:'Stop listening',exact:true}).click();await idle();assert.equal(provider.length,before);assert.equal(await page.evaluate(()=>roundMock.sockets.length),sockets);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===3).score),5);await page.evaluate(()=>{aiAllowance=null;});});
await check('empty saved cards explain missing values and cannot be saved again without numbers',async()=>{await page.evaluate(()=>{const r=currentRound();r.courseCard.holes=r.courseCard.holes.map(h=>({number:h.number}));data.courses[0].cards[0].holes=Core.clone(r.courseCard.holes);render();});assert.match(await page.locator('.round-scorecard').innerText(),/no pars or yardages/i);await page.getByRole('button',{name:'Complete tee card',exact:true}).click();const before=await page.evaluate(()=>data.courses[0].cards.length);await page.locator('input[name=confirm]').check();await page.getByRole('button',{name:'Save course card',exact:true}).click();assert.equal(await page.evaluate(()=>data.courses[0].cards.length),before);assert.ok(await page.evaluate(()=>!!courseCardDraft));});
await check('per-hole shot state distinguishes saved shots from final score and answers from records',async()=>{const before=provider.length;await page.evaluate(()=>{courseCardDraft=null;data.rounds=[{id:'integrity-round',date:today(),course:'Synthetic Links',tees:'White',holes:18,holeData:[{hole:'1',par:4},{hole:'2',par:4}],courseCard:{id:'integrity-card',teeName:'White',units:'yd',holeCount:18,source:'SYNTHETIC',reviewedAt:today(),holes:[{number:1,par:4},{number:2,par:4}]}}];data.active={mode:'round',roundId:'integrity-round',hole:1};data.notes=[{id:'old-round-note',date:today(),roundId:'older-round',mode:'Conversation',kind:'saved',notes:'Older round: holes three through nine all scored.',result:'Old context'}];aiAllowance=null;go('Voice Log');});await page.evaluate(()=>converse('All right, hole one at Synthetic Links. I just hit a 240-yard drive.'));await idle();await page.evaluate(()=>converse('I hit my seven iron 152 just right of the flag.'));await idle();assert.equal(provider.length,before);assert.match(await page.locator('#holeRecordStatus').innerText(),/2 shots recorded.*Final score not recorded/);await page.evaluate(()=>converse('Did you record my shots?'));await idle();assert.match(await page.evaluate(()=>data.notes.at(-1).result),/2 shots recorded.*No final score/);await page.evaluate(()=>converse('A 24 foot putt, missed it right, missed my tap-in, and in for bogey.'));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='1').score),5);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='1').putts),undefined);await page.evaluate(()=>converse('Moving to hole two.'));await idle();assert.equal(await page.evaluate(()=>data.active.hole),2);assert.match(await page.locator('#holeRecordStatus').innerText(),/0 shots recorded.*Final score not recorded/);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='1').shots.length),2);});
await check('an unrelated provider score plan is refused and previous-round conversation is excluded',async()=>{await page.evaluate(()=>converse('I played my eight iron toward the flag.'));await idle();assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),1);assert.ok(!JSON.stringify(provider.at(-1).context.conversation).includes('Older round'));});
await check('Stop waits for late completion instead of interpreting an unfinished final score',async()=>{await start();await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'In for',finished:false}}}));await page.getByRole('button',{name:'Stop Live conversation',exact:true}).click();await page.waitForTimeout(4500);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='2').score),undefined);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'capturing');await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:' bogey.',finished:true},turnComplete:true}}));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='2').score),5);});
await check('Live recording-status question returns actual saved state and permits a spoken response',async()=>{await page.evaluate(()=>{data.active.hole=1;render();});await start();const audio=await page.evaluate(()=>roundMock.audio);await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'Did you record my shots?',finished:true}}}));await idle();await page.evaluate(()=>roundMock.sockets.at(-1).emit({toolCall:{functionCalls:[{id:'verify-records',name:'get_round_context',args:{}}]}}));await page.waitForFunction(()=>roundMock.sent.some(x=>x.toolResponse?.functionResponses?.some(r=>r.id==='verify-records')));const reply=await page.evaluate(()=>roundMock.sent.flatMap(x=>x.toolResponse?.functionResponses||[]).find(x=>x.id==='verify-records').response);assert.equal(reply.replyMode,'answer');assert.match(reply.message,/2 shots recorded.*Final score 5/);assert.equal(await page.evaluate(()=>liveTrial?.replyGate?.mode),'speak',JSON.stringify(await page.evaluate(()=>({gate:liveTrial?.replyGate,inputs:liveTrial?.inputs?.map(i=>({id:i.id,finished:i.finished})),active:!!liveTrial}))));await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:'AAAAAA=='}}]},outputTranscription:{text:'Two shots and a score of five are recorded.'}}}));await page.waitForFunction(before=>roundMock.audio>before,audio);await page.evaluate(()=>stopRoundRecording());});
await check('voice retry reuses the current hole without duplicating shots, and connection readiness is honest',async()=>{await page.evaluate(()=>stopRoundRecording());await page.evaluate(()=>startMic());await page.waitForFunction(()=>!!liveTrial?.ws);assert.equal(await page.getByRole('button',{name:'Cancel connection',exact:true}).count(),1);assert.match(await page.locator('#conversationState').innerText(),/wait to speak/);await page.evaluate(()=>roundMock.sockets.at(-1).emit({setupComplete:{}}));for(let i=0;i<2;i++){await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'My final score for hole one is five.',finished:true}}}));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='1').score),5);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='1').shots.length),2);}await page.evaluate(()=>stopRoundRecording());});
await check('a transcript first arriving after Stop is accepted without showing the prior save as new',async()=>{await start();await page.evaluate(()=>entryResponse('Earlier score saved',{kind:'saved',entryId:'prior-test'}));await page.getByRole('button',{name:'Stop Live conversation',exact:true}).click();assert.equal(await page.locator('#entryFeedback.entry-saved').count(),0);await page.waitForTimeout(4500);await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'My final score for hole one is five.',finished:true},turnComplete:true}}));await idle();assert.equal(await page.evaluate(()=>data.notes.at(-1).notes),'My final score for hole one is five.');assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'saved');assert.match(await page.locator('#entryFeedback').innerText(),/Score saved/);});
await check('connection loss retains incomplete words without saving an inferred score',async()=>{await start();await page.evaluate(()=>{roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'My final score is',finished:false}}});endRoundLive(liveTrial,'Synthetic disconnect');});await idle();assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');assert.match(await page.evaluate(()=>data.notes.at(-1).result),/Incomplete transcript/);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>h.hole==='2').score),5);});
await check('complete recap advances, next shot targets the next hole, and status remains about the completed result',async()=>{
 await page.evaluate(()=>{stopRoundRecording();data.rounds=[{id:'completion-round',date:today(),course:'Synthetic Links',tees:'White',holes:18,holeData:[{hole:'1',par:4},{hole:'2',par:4}]}];data.active={mode:'round',roundId:'completion-round',hole:1};data.notes=[];saveAssistantChoice('enabled',false);aiAllowance=null;render();});
 const calls=provider.length;await page.evaluate(()=>converse('I hit driver 235 and seven iron 150 and chipped on and three putted.'));await idle();
 assert.equal(await page.evaluate(()=>data.active.hole),2);assert.match(await page.locator('#roundProcessing').innerText(),/Hole 1: 6, double bogey.*hole 2/);assert.match(await page.locator('.round-last-action p').innerText(),/Hole 1: 6, double bogey.*hole 2/);
 assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),1);
 await page.evaluate(()=>converse('Did you record my shots?'));await idle();assert.match(await page.evaluate(()=>data.notes.at(-1).result),/Hole 1: 2 shots recorded.*Final score 6/);
 await page.evaluate(()=>converse('Actually, three putts.'));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData[0].putts),3);assert.equal(await page.evaluate(()=>data.active.hole),2);
 await page.evaluate(()=>converse('I hit driver 220.'));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===2).shots[0].total),220);assert.equal(provider.length,calls);
});
await check('completion Undo restores score, shots and playing hole as one action',async()=>{
 await page.evaluate(()=>{currentRound().holeData=[{hole:'1',par:4},{hole:'2',par:4}];data.active.hole=1;data.notes=[];render();});
 await page.evaluate(()=>converse('I hit the driver, I hit an eight iron, I chipped on, I two putted for bogey.'));await idle();assert.equal(await page.evaluate(()=>data.active.hole),2);
 const id=await page.evaluate(()=>data.notes.at(-1).id);await page.evaluate(id=>undoConversation(id),id);assert.equal(await page.evaluate(()=>data.active.hole),1);assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),undefined);assert.equal(await page.evaluate(()=>currentRound().holeData[0].shots?.length||0),0);
});
await check('queued new shot follows completed hole while repeated score does not score the next hole',async()=>{
 await page.evaluate(()=>{data.notes=[];window.completionJobs=[converse('I finished with a five.'),converse('I hit driver 225.')];});await page.evaluate(()=>Promise.all(completionJobs));await idle();assert.equal(await page.evaluate(()=>data.active.hole),2);assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===2).shots[0].total),225);
 await page.evaluate(()=>{currentRound().holeData=[{hole:'1',par:4},{hole:'2',par:4}];data.active.hole=1;data.notes=[];render();});
 for(const phrase of ['I finished with a five.','I shot a bogey.','Actually, three putts.','I finished with a five.']){await page.evaluate(raw=>converse(raw),phrase);await idle();}assert.equal(await page.evaluate(()=>data.active.hole),2);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),1);
});
await check('relative putt finishes use stored par after separate shots with no interpretation request',async()=>{
 await page.evaluate(()=>{stopRoundRecording();data.rounds=[{id:'relative-finishes',date:today(),course:'Synthetic Relative Links',tees:'White',holes:9,holeData:[{hole:'1',par:4},{hole:'2',par:4},{hole:'3',par:3}]}];data.active={mode:'round',roundId:'relative-finishes',hole:1};data.notes=[];saveAssistantChoice('enabled',true);saveAssistantChoice('liveMic',true);aiAllowance={used:0,limit:250,remaining:250};render();});
 const calls=provider.length;failAI=true;
 for(const [raw,hole] of [['I hit driver 240.',1],['I hit seven iron 150.',1],['I two-putted for par.',1],['I hit driver 230.',2],['I hit eight iron 140.',2],['I three-putted for bogey.',2]]){await page.evaluate(raw=>converse(raw),raw);await idle();assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'saved',raw);assert.equal(await page.evaluate(()=>data.notes.at(-1).hole),hole,raw);}
 const rounds=await page.evaluate(()=>data.rounds);assert.equal(rounds.length,1);assert.equal(rounds[0].holeData[0].score,4);assert.equal(rounds[0].holeData[0].putts,2);assert.equal(rounds[0].holeData[0].shots.length,2);assert.equal(rounds[0].holeData[1].score,5);assert.equal(rounds[0].holeData[1].putts,3);assert.equal(rounds[0].holeData[1].shots.length,2);assert.equal(rounds[0].holeData[2].score,undefined);assert.equal(await page.evaluate(()=>data.active.hole),3);assert.equal(provider.length,calls);assert.match(await page.locator('#entryFeedback').innerText(),/Score saved/);failAI=false;
});
await check('a differently worded relative finish updates the same completed hole without scoring the next',async()=>{
 const calls=provider.length;await page.evaluate(()=>converse('I finished with a bogey.'));await idle();assert.equal(await page.evaluate(()=>data.active.hole),3);assert.equal(await page.evaluate(()=>currentRound().holeData[1].score),5);assert.equal(await page.evaluate(()=>currentRound().holeData[2].score),undefined);
 await page.evaluate(()=>converse('I hit seven iron 165.'));await idle();await page.evaluate(()=>converse('I finished with a par.'));await idle();assert.equal(await page.evaluate(()=>currentRound().holeData[2].score),3);assert.equal(await page.evaluate(()=>data.active.hole),4);assert.equal(provider.length,calls);
});
await check('missing par retains the relative finish and putts without a numeric score or success check',async()=>{
 await page.evaluate(()=>{data.active.hole=4;currentRound().holeData.push({hole:'4'});data.notes=[];render();});const calls=provider.length;await page.evaluate(()=>converse('I two-putted for par.'));await idle();const h=await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===4));assert.equal(h.score,undefined);assert.equal(h.scorePending,'course');assert.equal(h.relativeScore,0);assert.equal(h.putts,2);assert.equal(await page.evaluate(()=>data.active.hole),4);assert.equal(await page.locator('#entryFeedback.entry-saved').count(),0);assert.equal(provider.length,calls);
});
await check('an open-ended finish uses the provider once, saves eight and asks before touching the next hole',async()=>{
 await page.evaluate(()=>{currentRound().holeData=[{hole:'1',par:5,shots:[{id:'tee',club:'Driver'}]},{hole:'2',par:4}];data.notes=[];data.active.hole=1;aiSettings.enabled=true;aiAllowance=null;render();});
 let calls=0;
 const mock=route=>{calls++;return route.fulfill({json:{plan:{message:'Triple bogey',needsReview:false,operations:[{type:'hole',hole:1,relativeScore:3}]}}});};
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>converse('I tripled that hole.'));await idle();
  assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),8);
  assert.equal(await page.evaluate(()=>data.active.hole),2);
  await page.evaluate(()=>converse('I tripled that hole.'));await idle();
  assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'note');
  assert.equal(await page.evaluate(()=>currentRound().holeData[1].score),undefined);
  assert.equal(calls,1);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('T27 rephrased triple after advancement asks without scoring hole two',async()=>{
 const before=provider.length;
 for(const raw of ['I tripled it','yeah, a triple']){
  await page.evaluate(text=>converse(text),raw);await idle();
  const snapshot=await page.evaluate(()=>[data.active.hole,currentRound().holeData[0].score,currentRound().holeData[1].score??null,data.notes.at(-1).kind,data.notes.at(-1).result]);
  assert.deepEqual(snapshot.slice(0,4),[2,8,null,'note']);assert.match(snapshot[4],/hole 1 or hole 2/i);
 }
 assert.equal(provider.length,before);
});
await check('Live bogey question recaps the previous hole without changing scores',async()=>{await page.evaluate(()=>{const h=currentRound().holeData[0];Object.assign(h,{par:4,relativeScore:2,score:6,shots:[{id:uid(),club:'Driver',total:250},{id:uid(),club:'9 iron',total:145}],chips:2,putts:2});data.active.hole=2;render();});const before=await page.evaluate(()=>JSON.stringify(currentRound().holeData));await start();const audio=await page.evaluate(()=>roundMock.audio);await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{inputTranscription:{text:'Did I bogey that hole?',finished:true}}}));await idle();await page.evaluate(()=>roundMock.sockets.at(-1).emit({toolCall:{functionCalls:[{id:'verify-recap',name:'get_round_context',args:{}}]}}));await page.waitForFunction(()=>roundMock.sent.some(x=>x.toolResponse?.functionResponses?.some(r=>r.id==='verify-recap')));const reply=await page.evaluate(()=>roundMock.sent.flatMap(x=>x.toolResponse?.functionResponses||[]).find(x=>x.id==='verify-recap').response);assert.equal(reply.replyMode,'answer');assert.match(reply.message,/driver 250 yards.*9 iron 145 yards.*2 chips.*2 putts.*6 on a par 4, double bogey/);assert.equal(await page.evaluate(()=>liveTrial?.replyGate?.mode),'speak',JSON.stringify(await page.evaluate(()=>({gate:liveTrial?.replyGate,inputs:liveTrial?.inputs?.map(i=>({id:i.id,finished:i.finished})),active:!!liveTrial}))));await page.evaluate(()=>roundMock.sockets.at(-1).emit({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:'AAAAAA=='}}]},outputTranscription:{text:'Six on a par four, double bogey.'}}}));await page.waitForFunction(before=>roundMock.audio>before,audio);await page.evaluate(()=>stopRoundRecording());assert.equal(await page.evaluate(()=>JSON.stringify(currentRound().holeData)),before);});
await check('T11 simultaneous repeated finishes save once and call once',async()=>{
 await page.evaluate(()=>{currentRound().holeData=[{hole:'1',par:5},{hole:'2',par:4}];data.notes=[];data.active.hole=1;render();});
 let calls=0;
 const mock=route=>{calls++;return route.fulfill({json:{plan:{message:'Triple bogey',needsReview:false,operations:[{type:'hole',hole:1,relativeScore:3}]}}});};
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>Promise.all([converse('I tripled that hole.'),converse('I tripled that hole.')]));
  await idle();
  assert.equal(calls,1);
  assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[0].score,data.active.hole,currentRound().holeData[1].score??null,data.notes.filter(n=>n.kind==='saved').length]),[8,2,null,1]);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('T12 ledger unavailable still permits manual scoring',async()=>{
 let calls=0;
 const mock=route=>{calls++;return route.fulfill({status:503,json:{code:'usage_unavailable',error:'Use manual scoring.'}});};
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>converse('Please figure out my approach shot from the fairway.'));
  await idle();assert.equal(calls,1);
  await page.getByRole('button',{name:'Enter score',exact:true}).click({timeout:4000});
  await page.getByLabel('Strokes',{exact:true}).fill('5');
  await page.getByRole('button',{name:'Save score',exact:true}).click();
  assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===2).score),5);
  assert.equal(calls,1);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('T28–T30 current hole after advance, explicit previous correction and read-only recap',async()=>{
 const before=provider.length;
 const reset=()=>page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,score:4},{hole:2,score:6},{hole:3,par:4,score:5,putts:2},{hole:4,par:4},{hole:5,par:4}];
  data.active.hole=4;
  data.notes=[{id:uid(),date:today(),createdAt:new Date().toISOString(),notes:'Bogey',kind:'saved',roundId:r.id,completedHole:3,nextHole:4}];
  aiSettings.enabled=true;aiAllowance=null;render();
 });
 const say=async t=>{await page.evaluate(x=>converse(x),t);await idle();return page.evaluate(()=>data.notes.at(-1).result);};
 const card=()=>page.evaluate(()=>[data.active.hole,...currentRound().holeData]);
 await reset();
 for(const raw of ['I hit driver 230 yards','I hit my 9 iron 120 yards','I chipped on and three-putted']){
  assert.doesNotMatch(await say(raw),/or hole/i);
 }
 const saved=await card(),four=saved[4];
 assert.equal(saved[0],4);assert.deepEqual(four.shots.map(s=>s.total),[230,120]);
 assert.deepEqual([four.chips,four.putts,four.score],[1,3,undefined]);
 assert.match(await say('What did I score on the last hole?'),/Hole 3.*5 on a par 4/);
 assert.deepEqual(await card(),saved);
 assert.match(await say('Actually, I three-putted on the last hole'),/hole number/i);
 assert.deepEqual(await card(),saved);
 await say('Hole three, I three-putted');
 const corrected=await card();assert.deepEqual([corrected[0],corrected[3].putts,corrected[3].score],[4,3,5]);
 assert.deepEqual(corrected[4],four);
 await reset();await say('I made par');
 const scored=await card();assert.deepEqual([scored[0],scored[3].score,scored[4].score],[5,5,4]);
 assert.match(await say('I made par'),/hole 4 or hole 5/i);
 assert.deepEqual(await card(),scored);
 await reset();
 assert.match(await say('I have driver 230 yards, 9 iron 120 yards, 1 chip, 2 putts'),/Hole 4.*5, bogey/i);
 const recap=await card();assert.deepEqual([recap[0],recap[4].score,recap[4].putts,recap[4].chips],[5,5,2,1]);
 assert.equal(provider.length,before);
});
await check('T32–T36 corrections ask before inference and audio cannot guess the target',async()=>{
 const before=provider.length;
 await page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,par:5,score:8},{hole:2,par:4}];data.active.hole=2;
  data.notes=[{id:uid(),notes:'Triple',kind:'saved',mode:'Conversation',date:today(),roundId:r.id,completedHole:1,nextHole:2}];
  aiSettings.enabled=true;aiAllowance=null;render();
 });
 const snapshot=()=>page.evaluate(()=>JSON.stringify([data.active,currentRound().holeData]));
 const initial=await snapshot();
 await page.evaluate(()=>converse('Actually, 2 putts'));await idle();
 assert.equal(await snapshot(),initial);
 assert.match(await page.evaluate(()=>data.notes.at(-1).result),/hole 1 or hole 2/i);
 assert.equal(provider.length,before);
 let audio=0;
 const mock=route=>{audio++;assert.equal(route.request().postDataJSON().mode,'audio');return route.fulfill({json:{
  transcript:'Correction, two putts',plan:{message:'Putting',needsReview:false,operations:[{type:'hole',hole:2,putts:2}]}
 }})};
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>enqueueRoundTurn('pending',{audioReady:Promise.resolve({audio:'SYNTHETIC'}),engine:'Gemini audio'}));await idle();
  assert.equal(audio,1);assert.equal(await snapshot(),initial);
  assert.match(await page.evaluate(()=>data.notes.at(-1).result),/hole 1 or hole 2/i);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('chip events and putt counts are visible without inventing or adding strokes to a score',async()=>{
 await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:4},{hole:2,par:4}];data.active.hole=1;render();});
 const before=provider.length;
 await page.evaluate(()=>converse('I fatted my chip and had to chip again'));await idle();
 assert.match(await page.evaluate(()=>data.notes.at(-1).result),/2 chips/);
 assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),undefined);
 await page.evaluate(()=>converse('I hit 2 putts and finished with a 5'));await idle();
 assert.deepEqual(await page.evaluate(()=>{const h=currentRound().holeData[0];return [h.chips,h.putts,h.score,data.active.hole]}),[2,2,5,2]);
 assert.equal(provider.length,before);
});
await check('T35 clarification recaps the prior shots and accepts a single hole reply',async()=>{
 const before=provider.length;
 await page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,par:4,score:5,shots:[{id:uid(),club:'Driver',total:230},{id:uid(),club:'9 Iron',total:120}],chips:1,putts:2},{hole:2,par:4}];
  data.active.hole=2;data.notes=[{id:uid(),date:today(),kind:'saved',mode:'Conversation',roundId:r.id,notes:'Bogey',completedHole:1,nextHole:2}];render();
 });
 const say=async t=>{await page.evaluate(x=>converse(x),t);await idle();return await page.evaluate(()=>data.notes.at(-1).result);};
 const prompt=await say('Actually, three putts');
 assert.match(prompt,/driver 230 yards.*9 iron 120 yards.*1 chip.*2 putts.*5 on a par 4.*3 putts.*hole 1 or hole 2/i);
 assert.equal(await page.evaluate(()=>currentRound().holeData[0].putts),2);
 await say('Hole one');
 assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[0].putts,currentRound().holeData[0].score,data.active.hole]),[3,5,2]);
 assert.match(await say('I made par'),/hole 2.*4, par/i);
 assert.deepEqual(await page.evaluate(()=>currentRound().holeData.slice(0,2).map(h=>h.score)),[5,4]);
 assert.equal(provider.length,before);
});
await check('Under-par narration waits for a numbered confirmation, accepts a missed chip and honours no',async()=>{
 const reset=()=>page.evaluate(()=>{data.notes=[];data.active.hole=1;currentRound().holeData=[{hole:1,par:5},{hole:2,par:4}];render();});
 const say=async raw=>{await page.evaluate(t=>converse(t),raw);await idle();return page.evaluate(()=>data.notes.at(-1).result);};
 const card=()=>page.evaluate(()=>[data.active.hole,currentRound().holeData[0].score??null,currentRound().holeData[0].shots?.length||0]);
 const calls=provider.length;
 for(const answer of ['Yep, four','No','No, I forgot a chip']){
  await reset();
  assert.match(await say('Driver 250 yards, 1 chip, 2 putts'),/birdie/i);
  assert.deepEqual(await card(),[1,null,0]);
  const result=await say(answer);
  assert.deepEqual(await card(),answer==='No'?[1,null,0]:[2,answer==='Yep, four'?4:5,1],result);
 }
 await reset();await say('I made an eagle');assert.deepEqual(await card(),[2,3,0]);
 assert.equal(provider.length,calls);
});
await check('Round 10 incident: ace, full recap and readback stay on the correct holes',async()=>{
 const calls=provider.length;
 await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:3},{hole:2,par:4}];data.active.hole=1;aiAllowance=null;aiSettings.enabled=true;render();});
 const say=t=>page.evaluate(raw=>converse(raw),t);
 await say('I got a hole in one');
 assert.equal(await page.evaluate(()=>data.active.hole),2);
 await say('I hit my driver and then, no, I hit my three wood and then I hit a six iron and then I chipped and three putted on to end the hole.');
 assert.deepEqual(await page.evaluate(()=>[...currentRound().holeData.filter(h=>h.score!=null).map(h=>h.score),data.active.hole]),[1,6,3]);
 assert.match(await page.evaluate(()=>data.notes.at(-1).notes),/driver/);
 assert.match((await say('What did I finish that hole with?')).result,/Hole 2.*3 wood.*6 iron.*1 chip.*3 putts.*shows 6/);
 assert.equal(provider.length,calls);
});
await check('Separate shot turns offer a subtotal, never an automatic score',async()=>{
 await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:3,score:1},{hole:2,par:4}];data.active.hole=2;render();});
 const say=t=>page.evaluate(raw=>converse(raw),t);
 for(const raw of ['I hit my three wood','I hit a six iron','I chipped'])await say(raw);
 assert.match((await say('I three putted')).result,/Should I record 6 on hole 2/);
 assert.equal(await page.evaluate(()=>currentRound().holeData[1].score),undefined);
 await say('Yes, six');
 assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[1].score,data.active.hole]),[6,3]);
});
await check('Gemini proposal needs confirmation and empty success prose cannot claim a write',async()=>{
 const say=t=>page.evaluate(raw=>converse(raw),t);
 const raw='From the tee to the fringe in two, chipped close, finished after three putts.';
 let calls=0;
 const mock=route=>route.fulfill({json:{plan:{message:'Logged it!',operations:[],needsReview:++calls>1,...(calls>1?{components:{shots:2,chips:1,putts:3}}:{})}}});
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:4}];data.active.hole=1;render();});
  assert.match((await say(raw)).result,/No score changed/);
  assert.match((await say(raw)).result,/Should I record 6 on hole 1/);
  await say('No');
  assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),undefined);
  assert.match((await say(raw)).result,/Should I record 6 on hole 1/);
  await say('Yes, six');
  assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[0].score,data.active.hole]),[6,2]);
  assert.equal(calls,3);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('Pre-prompt numbered answers and unnumbered replies never confirm a total',async()=>{
 const raw='From the tee to the fringe in two, chipped close, finished after three putts.';
 const mock=route=>route.fulfill({json:{plan:{message:'Logged',needsReview:true,operations:[],components:{shots:2,chips:1,putts:3}}}});
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:4}];data.active.hole=1;render();});
  const replies=await page.evaluate(t=>Promise.all([converse(t),converse('Yes, six')]),raw);
  assert.match(replies[0].result,/Should I record 6/);
  assert.match(replies[1].result,/No score changed/);
  for(const reply of ['Yeah','Yes, five']){
   await page.evaluate(t=>converse(t),raw);
   await page.evaluate(t=>converse(t),reply);
   assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[0].score,data.active.hole]),[undefined,1]);
  }
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('Unattributed ace, correction after advance and unresolved history never update the active hole',async()=>{
 const say=t=>page.evaluate(raw=>converse(raw),t);
 await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:3},{hole:2,par:4}];data.active.hole=1;render();});
 const mock=route=>route.fulfill({json:{plan:{message:'Logged',needsReview:false,operations:[{type:'hole',hole:2,relativeScore:2}]}}});
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  for(const raw of ['That was a hole in one!','It was an ace.'])assert.equal((await say(raw)).kind,'note');
  await say('I two putted for par');
  assert.match((await say('Nah, double bogey.')).result,/hole 1 or hole 2/);
  for(const raw of ['Two holes back I got a bogey','Back on the previous green I two putted for bogey'])assert.match((await say(raw)).result,/Which hole/);
  assert.deepEqual(await page.evaluate(()=>[data.active.hole,currentRound().holeData[1].score,currentRound().holeData[1].putts]),[2,undefined,undefined]);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('Shared routing resolves spoken ordinals, rejects AI guesses and separates score recovery from history',async()=>{
 const say=t=>page.evaluate(raw=>converse(raw),t);
 const reset=hole=>page.evaluate(n=>{data.notes=[];currentRound().holeData=[1,2,3,4,5].map(hole=>({hole,par:4}));data.active.hole=n;aiSettings.enabled=true;aiAllowance=null;render();},hole);
 const card=()=>page.evaluate(()=>[data.active.hole,...currentRound().holeData.slice(0,4).map(h=>h.score??null)]);
 const mock=route=>route.fulfill({json:{plan:{message:'Logged',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:1}]}}});
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  for(const raw of ['I made bogey on that hole.','I had a bogey, I miscounted.']){
   await reset(1);await say('I made par');
   assert.match((await say(raw)).result,/hole 1 or hole 2/i);
   assert.deepEqual(await card(),[2,4,null,null,null]);
  }
  for(const raw of ['I made bogey on number three','I bogeyed the third']){
   await reset(4);await say(raw);
   assert.deepEqual(await card(),[4,null,null,5,null]);
  }
  await reset(4);await say('The hole I just finished was a bogey');
  assert.deepEqual(await card(),[4,null,null,null,null]);
  await say('I birdied to get one back');
  assert.deepEqual(await card(),[5,null,null,null,3]);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('Equipment, streaks and backward references preserve the saved card on hole five',async()=>{
 const rows=require('./golf-phrases.json').filter(row=>row.context==='fifth');
 for(const row of rows){
  await page.evaluate(()=>{
   pendingHoleReply=null;data.notes=[];data.active.hole=5;aiSettings.enabled=true;aiAllowance=null;
   currentRound().holes=9;
   currentRound().holeData=Array.from({length:9},(_,i)=>({hole:i+1,par:4,...(i<4?{score:4}:{})}));
   render();
  });
  const before=provider.length;
  const reply=await page.evaluate(raw=>converse(raw),row.say);
  const [cursor,card]=await page.evaluate(()=>[data.active.hole,currentRound().holeData]);
  assert.equal(provider.length,before,row.say);
  const scores=[4,4,4,4,null,null,null,null,null];
  if(row.expect==='record')scores[(row.hole??5)-1]=4+row.relativeScore;
  assert.deepEqual(card.map(h=>h.score??null),scores,row.say);
  assert.equal(cursor,row.expect==='record'&&!row.hole?6:5,row.say);
  if(row.expect==='ask')assert.match(reply.result,/hole/i,row.say);
  const shots=card.flatMap(h=>(h.shots||[]).map(x=>[+h.hole,x.club,x.total]));
  assert.deepEqual(shots,row.expect==='shot'?[[5,row.club,row.total]]:[],row.say);
 }
});
await check('Unrecognized history and numbered edits override a supplied active-hole bogey',async()=>{
 const wrong={message:'Saved',needsReview:false,operations:[{type:'hole',hole:5,relativeScore:1}]};
 for(const raw of ['Earlier I made a bogey','Before this I made a bogey','The hole prior was a bogey','I made a bogey there','Correction: 3 was a bogey','Change three to a bogey','Make the third a bogey','Mark 3 as a bogey']){
  const edit=/^(Correction|Change|Make|Mark)/.test(raw);
  const result=await page.evaluate(async({raw,wrong})=>{
   pendingHoleReply=null;data.active.hole=5;data.notes=[];
   currentRound().holeData=Array.from({length:9},(_,i)=>({hole:i+1,par:4,...(i<4?{score:4}:{})}));
   const note=await converse(raw,{providedPlan:wrong});
   return [data.active.hole,currentRound().holeData.map(h=>h.score??null),note.result];
  },{raw,wrong});
  assert.equal(result[0],5,raw);
  assert.deepEqual(result[1],[4,4,edit?5:4,4,null,null,null,null,null],raw);
  if(!edit)assert.match(result[2],/which hole/i,raw);
 }
});
await check('Live waits for the final transcript, reads the saved hole and discards premature model claims',async()=>{
 await page.evaluate(()=>{stopLiveCaddie();data.notes=[];currentRound().holeData=[{hole:1,par:3,score:1},{hole:2,par:4}];data.active.hole=2;aiSettings.liveMic=true;aiSettings.enabled=true;aiAllowance=null;go('Voice Log');});
 await start();
 const emit=x=>page.evaluate(msg=>roundMock.sockets.at(-1).emit(msg),x);
 const input=(text,finished)=>emit({serverContent:{inputTranscription:{text,finished}}});
 const tool=(name,id)=>emit({toolCall:{functionCalls:[{id,name,args:{}}]}});
 const response=id=>page.evaluate(async id=>{await liveTrial.toolQueue;return roundMock.sent.flatMap(x=>x.toolResponse?.functionResponses||[]).find(r=>r.id===id).response;},id);
 const before=await page.evaluate(()=>roundMock.audio);
 await input('I hit my three wood',false);
 await tool('record_round_entry','fragment');
 await page.waitForTimeout(550);
 assert.equal(await page.evaluate(()=>currentRound().holeData[1].shots?.length||0),0);
 await input(' and then I hit a six iron and then I chipped and three putted on to end the hole.',true);
 const receipt=await response('fragment');
 assert.equal(receipt.scoreRecorded,true);assert.equal(receipt.replyMode,'silent');
 assert.equal(receipt.scores.find(h=>Number(h.hole)===2).score,6);
 await input('What did I finish that hole with?',true);
 await tool('get_round_context','finish-recap');
 const answer=await response('finish-recap');
 assert.match(answer.message,/Hole 2.*shows 6/);assert.equal(answer.replyMode,'silent');
 await emit({serverContent:{outputTranscription:{text:'Logged seven!'},modelTurn:{parts:[{inlineData:{data:'AAAAAA==',mimeType:'audio/pcm;rate=24000'}}]}}});
 assert.equal(await page.evaluate(()=>roundMock.audio),before);
 assert.equal(await page.evaluate(()=>currentRound().holeData[1].score),6);
 await page.evaluate(()=>stopLiveCaddie());
});
assert.deepEqual(errors,[]);fs.writeFileSync('docs/round-pipeline-browser-results.json',JSON.stringify({scope:'Isolated Chrome with synthetic card pars, mocked Auth/Live/provider and revisioned account storage. Not physical iPhone or actual customer data.',checks,errors},null,2));}finally{releaseAI?.();await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
