const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),{memberFixture,setupRound}=require('./member-fixture.cjs');
const root=path.resolve(__dirname,'../web'),server=http.createServer((req,res)=>{const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname),file=p===root?path.join(root,'index.html'):p;if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;const checks=[],errors=[],calls=[];try{browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844}});await memberFixture(context);await context.route('**/functions/v1/data-caddy',route=>{const x=route.request().postDataJSON();calls.push(x);return route.fulfill({json:x.mode==='health'?{ready:true}:x.mode==='audio'?{transcript:'Five, two putts.',plan:{message:'Saved.',needsReview:false,operations:[{type:'hole',hole:1,score:5,putts:2}]}}:{plan:{message:'Saved.',needsReview:false,operations:[{type:'hole',hole:1,score:6,putts:2}]}}});});const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>memberVerified);const check=async(name,fn)=>{await fn();checks.push(name);console.log('PASS '+name);};
await check('course setup is required before round microphone or logging',async()=>{await page.locator('nav').getByRole('button',{name:'Round Caddie',exact:true}).click();assert.equal(await page.locator('#roundTalkButton').count(),0);await page.evaluate(()=>converse('Hole one, score five, two putts.'));assert.equal(await page.evaluate(()=>data.rounds.length),0);await setupRound(page);assert.equal(await page.locator('#roundTalkButton').count(),1);assert.equal(await page.evaluate(()=>currentRound().tees),'green');});
await check('round setup rejects starting hole outside the selected length without data changes',async()=>{const before=await page.evaluate(()=>JSON.stringify(data.rounds));await page.evaluate(()=>{const f=document.createElement('form');f.innerHTML='<input name=course value=Wrong><input name=tees value=Green><input name=holes value=9><input name=hole value=10>';startConfiguredRound({preventDefault(){},target:f});});assert.equal(await page.evaluate(()=>JSON.stringify(data.rounds)),before);});
await check('AI-enabled text commands stay local',async()=>{await page.evaluate(()=>{saveAssistantChoice('enabled',true);saveAssistantChoice('quickCommands',false);});await page.evaluate(()=>converse('Six, two putts.'));assert.equal(calls.length,0);assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),6);});
await check('the connection test invokes the backend without creating a journal record',async()=>{const n=await page.evaluate(()=>data.notes.length);await page.evaluate(()=>testAssistantConnection());assert.equal(calls.at(-1).mode,'health');assert.equal(await page.evaluate(()=>data.notes.length),n);assert.match(await page.evaluate(()=>assistantHealth),/real response passed validation/);});
await check('recovering interrupted speech retains partial words without applying a score',async()=>{
 const result=await page.evaluate(()=>{
   const before=JSON.stringify(currentRound().holeData);
   data.notes.push({id:uid(),date:today(),kind:'capturing',mode:'Conversation',roundId:currentRound().id,hole:2,notes:'Score ten',undo:[]});
   recoverRoundQueue();return [data.notes.at(-1).kind,data.notes.at(-1).notes,JSON.stringify(currentRound().holeData)===before];
 });assert.deepEqual(result,['waiting','Score ten',true]);
});
await check('leaving the round aborts phone dictation and discards late results',async()=>{
 const result=await page.evaluate(()=>{
   window.SpeechRecognition=class{start(){window.rec=this;}abort(){this.aborted=true;this.onend?.();}};
   const before=data.notes.length;startMic();go('Dashboard');
   rec.onresult({results:[[{transcript:'Score ten'}]]});rec.onend();
   return [!!rec.aborted,micSession,data.notes.length-before,conversationDraft];
 });assert.deepEqual(result,[true,null,0,'']);
});
await check('experimental GPS discards stale fixes and permission denial leaves voice logging available',async()=>{
 const state=await page.evaluate(()=>{
   go('Voice Log');let cleared=false;
   Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
     watchPosition(ok,fail){window.sendFix=ok;window.deny=fail;return 71;},
     clearWatch(id){cleared=id===71;}
   }});
   const off=shotWatch===null;toggleShotGPS();
   sendFix({coords:{longitude:1,latitude:1,accuracy:2},timestamp:Date.now()-30000});
   const old=ScratchShots.reliableFix(shotFix(currentRound().id).fix,Date.now());
   deny({code:1});return [off,old,cleared,shotWatch,!!document.getElementById('roundTalkButton')];
 });assert.deepEqual(state,[true,false,true,null,true]);
});
await check('playback errors are visible instead of silently dropping the caddie response',async()=>{await page.evaluate(()=>{window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){},resume(){},speak(u){u.onerror({error:'not-allowed'});}},configurable:true});spokenReply('Synthetic playback test.');});assert.match(await page.evaluate(()=>speechStatus),/could not play/);assert.match(await page.locator('#conversationState').innerText(),/Read aloud/);});
await check('old audio settings stay off after reload and sign-out clears microphone state',async()=>{
 await page.evaluate(()=>{saveAssistantChoice('audio',true);saveAssistantChoice('liveMic',true);});
 await page.reload();await page.waitForFunction(()=>memberVerified);
 assert.deepEqual(await page.evaluate(()=>[aiSettings.audio,aiSettings.liveMic]),[false,false]);
 await page.evaluate(()=>go('Voice Log'));await page.getByRole('button',{name:'Resume round',exact:true}).click();await page.waitForFunction(()=>!expiryPromptId&&!expiryBusy);
 assert.deepEqual(await page.evaluate(()=>{window.SpeechRecognition=class{start(){}abort(){window.didAbort=true;}};startMic();signOut();return [micSession,window.didAbort];}),[null,true]);
});
assert.deepEqual(errors,[]);fs.writeFileSync('docs/assistant-browser-results.json',JSON.stringify({scope:'isolated Chrome with synthetic Auth, provider responses and playback errors; no physical iPhone capture or real provider audio',checks,errors},null,2));}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
