const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {memberFixture,setupRound}=require('./member-fixture.cjs'),root=path.resolve(__dirname,'../web');
const server=http.createServer((req,res)=>{let p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(p===root)p=path.join(root,'index.html');if(!p.startsWith(root+path.sep)||!fs.existsSync(p)){res.writeHead(404).end();return;}res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p));});
(async()=>{let browser;const checks=[],errors=[];try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));browser=await chromium.launch({channel:'chrome',headless:true});const ctx=await browser.newContext({viewport:{width:390,height:844}});await memberFixture(ctx);const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.IDENTITY_TEST_URL||'http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>memberVerified);
 const check=async(name,fn)=>{await fn();checks.push(name);console.log('PASS '+name);};
 let old,newId,oldState;
 await check('Start at same course and tees creates a new ID and blank scores without altering prior history',async()=>{
  await setupRound(page,'Synthetic Identity Links','White');old=await page.evaluate(()=>{const r=currentRound();r.holeData=[{hole:'1',par:4,score:5,shots:[{id:'keep-drive',club:'Driver',total:230}]},{hole:'3',par:4,score:7}];data.active.hole=8;persist();return r.id;});oldState=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming({rounds:[currentRound()]}).rounds[0]));
  await setupRound(page,'Synthetic Identity Links','White');newId=await page.evaluate(()=>currentRound().id);assert.notEqual(newId,old);assert.equal(await page.evaluate(()=>data.active.hole),1);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),0);assert.equal(await page.evaluate(id=>JSON.stringify(ScratchRoundExpiry.withoutTiming({rounds:[data.rounds.find(r=>r.id===id)]}).rounds[0]),old),oldState);
 });
 await check('Resume is explicit and keeps the selected round ID, scores and playing hole',async()=>{
  await page.evaluate(()=>{data.active.hole=6;roundSetupOpen=true;render();});assert.equal(await page.getByLabel('Starting hole',{exact:true}).inputValue(),'1');await page.getByRole('button',{name:'Resume current round',exact:true}).click();assert.equal(await page.evaluate(()=>currentRound().id),newId);assert.equal(await page.evaluate(()=>data.active.hole),6);
 });
 await check('course card reuse copies printed metadata, never another round scores',async()=>{
  await page.evaluate(()=>{const c=data.courses.find(c=>c.name==='Synthetic Identity Links');c.cards=[{id:'identity-card',teeName:'White',units:'yd',holeCount:18,source:'SYNTHETIC',reviewedAt:today(),holes:[{number:1,par:4,yardage:390},{number:2,par:3,yardage:150}]}];c.preferredCardId='identity-card';});await setupRound(page,'Synthetic Identity Links','White');newId=await page.evaluate(()=>currentRound().id);assert.equal(await page.evaluate(()=>currentRound().courseCard.id),'identity-card');assert.equal(await page.evaluate(()=>currentRound().holeData[0].par),4);assert.equal(await page.evaluate(()=>currentRound().holeData.filter(h=>h.score!=null).length),0);assert.equal(await page.evaluate(id=>JSON.stringify(ScratchRoundExpiry.withoutTiming({rounds:[data.rounds.find(r=>r.id===id)]}).rounds[0]),old),oldState);
 });
 await check('an entry bound to a previous round cannot change the active round or be retargeted by ID reuse',async()=>{
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(id=>enqueueRoundTurn('I scored five.',{id:'old-capture',roundId:id,hole:1}),old);assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.at(-1).roundId),old);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');const original=await page.evaluate(()=>JSON.stringify(data.notes.at(-1)));await page.evaluate(id=>enqueueRoundTurn('I scored six.',{id:'old-capture',roundId:id,hole:1}),newId);assert.equal(await page.evaluate(()=>JSON.stringify(data.notes.at(-1))),original);
 });
 await check('unknown offline round phrases stay notes instead of using the legacy unscoped writer',async()=>{
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(()=>{aiSettings.enabled=false;return converse('I took five.');});assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'note');
 });
 await check('queued local entries stay bound to the original round through a round change',async()=>{
  await page.evaluate(()=>{aiSettings.enabled=true;roundWorker=true;window.pendingIdentity=converse('I hit my driver.');});
  await page.evaluate(()=>{data=Core.applyPlan(data,{message:'New test round',needsReview:false,operations:[{type:'start_round',course:'Synthetic Other Links',tees:'Blue',hole:1}]},{requestId:uid(),makeId:uid,date:today()});});const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(async()=>{roundWorker=false;await runRoundQueue();await pendingIdentity;});assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');assert.match(await page.evaluate(()=>data.notes.at(-1).result),/original round/);
 });
 await check('late Live transcript keeps its original round ID after switching rounds',async()=>{
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(id=>submitLiveTranscript({epoch:accountEpoch,owner:localOwner,roundId:id},{id:'identity-late-live',text:'I scored five.',finished:true,roundId:id,hole:1}),old);assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.at(-1).roundId),old);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');
 });
 await check('native dictation keeps the round captured when listening began',async()=>{
  const captured=await page.evaluate(()=>{window.SpeechRecognition=class{start(){window.identityNative=this;}abort(){}};assistantMic();return currentRound().id;});
  await page.evaluate(()=>{data=Core.applyPlan(data,{message:'New test',needsReview:false,operations:[{type:'start_round',course:'Synthetic Native Links',tees:'White'}]},{requestId:uid(),makeId:uid,date:today()});});const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));
  await page.evaluate(()=>{identityNative.onresult({results:[Object.assign([{transcript:'I scored five.'}],{isFinal:true})]});identityNative.onend();});await page.waitForFunction(()=>!roundWorker&&!roundWork.length);assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.at(-1).roundId),captured);assert.equal(await page.evaluate(()=>data.notes.at(-1).kind),'waiting');
 });
 await check('a late remaining yardage cannot finish another round’s drive',async()=>{
  await page.evaluate(()=>converse('I hit my driver.'));
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));
  await page.evaluate(id=>enqueueRoundTurn('187 yards to the flag',{roundId:id,hole:1}),old);
  assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);
  assert.equal(await page.evaluate(()=>data.notes.at(-1).roundId),old);
  await page.evaluate(()=>undoConversation(data.notes.findLast(n=>n.kind==='saved').id));
 });
 await check('spoken Undo in a new round never chooses a saved interaction from another round',async()=>{
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(id=>{data.notes.push({id:'old-undo-entry',roundId:id,mode:'Conversation',kind:'saved',date:today(),notes:'Old result',undo:[{path:['active','hole'],before:1,after:2,hadBefore:true,hadAfter:true}]});return converse('Undo that.');},old);assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);assert.equal(await page.evaluate(()=>data.notes.find(n=>n.id==='old-undo-entry').undone),undefined);assert.match(await page.evaluate(()=>data.notes.at(-1).result),/nothing to undo/);
 });
 await check('round references and old history survive reload without merging same-course rounds',async()=>{
  const ids=await page.evaluate(()=>data.rounds.map(r=>r.id));await page.reload();await page.waitForFunction(()=>memberVerified);assert.deepEqual(await page.evaluate(()=>data.rounds.map(r=>r.id)),ids);assert.equal(await page.evaluate(id=>JSON.stringify(ScratchRoundExpiry.withoutTiming({rounds:[data.rounds.find(r=>r.id===id)]}).rounds[0]),old),oldState);assert.equal(new Set(ids).size,ids.length);
 });
 await check('refused Live input is never replayed implicitly after resuming, but explicit retry updates its original round once',async()=>{
  const oldScore=await page.evaluate(id=>data.rounds.find(r=>r.id===id).holeData.find(h=>Number(h.hole)===1).score,old);
  await page.evaluate(id=>{window.refusedIdentitySession={epoch:accountEpoch,owner:localOwner,roundId:id};window.refusedIdentityInput={id:'identity-refused',roundId:id,hole:1,text:'My final score for hole one is six.',finished:true};return submitLiveTranscript(refusedIdentitySession,refusedIdentityInput);},old);
  await page.evaluate(id=>{data.active={mode:'round',roundId:id,hole:1};return submitLiveTranscript(refusedIdentitySession,refusedIdentityInput);},old);
  assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===1).score),oldScore);assert.equal(await page.evaluate(()=>data.notes.find(n=>n.id==='live-identity-refused').kind),'waiting');
  await page.evaluate(()=>retryConversation('live-identity-refused'));assert.equal(await page.evaluate(()=>currentRound().holeData.find(h=>Number(h.hole)===1).score),6);assert.equal(await page.evaluate(()=>data.notes.filter(n=>n.id==='live-identity-refused').length),1);
  const before=await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds));await page.evaluate(()=>submitLiveTranscript(refusedIdentitySession,refusedIdentityInput));assert.equal(await page.evaluate(()=>JSON.stringify(ScratchRoundExpiry.withoutTiming(data).rounds)),before);
 });
 assert.deepEqual(errors,[]);fs.writeFileSync('docs/round-identity-browser-results.json',JSON.stringify({scope:'Synthetic Chrome Auth/provider/storage; no customer data, physical iPhone or real inference.',checks,errors},null,2));
 }finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
