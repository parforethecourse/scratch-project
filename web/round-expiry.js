'use strict';
// Timing stays in this app/Supabase. No AI, notification, device subscription or
// email endpoint is used. Server closure is authoritative; offline work is kept.
const Expiry=ScratchRoundExpiry;
let expiryOffset=0,expiryPromptId=null,expiryBusy=false,expiryMessage='',expiryOwnerEpoch=accountEpoch;
const expiryPersist=persist,expiryRequest=request,expiryActivate=activateMember,expiryResume=resumeConfiguredRound,expiryFinish=finishCaddieRound,expiryEnqueue=enqueueRoundTurn,expiryMic=startMic,expiryUndo=undoConversation;
let expiryFingerprint=new Map(),expiryNavigation=0,expiryClockOnlyRender=false;
const expiryDraw=render,expiryGo=go;
// Clock-only acknowledgements persist state without replacing a form the user is editing.
render=function(...args){if(!expiryClockOnlyRender)return expiryDraw(...args);};
go=function(...args){expiryNavigation++;return expiryGo(...args);};
function persistClockMetadata(redraw){expiryClockOnlyRender=!redraw||!!roundSetupOpen||!!manualScoreDraft||!!keyboardOpen;try{expiryPersist(false);}finally{expiryClockOnlyRender=false;}roundQueueView();}
const expiryNow=()=>Date.now()+expiryOffset;
function expiryContent(r){const x=Core.clone(r);delete x.timing;return JSON.stringify([x,data.notes.filter(n=>n.roundId===r.id),data.active?.roundId===r.id?data.active.hole:null]);}
function rememberExpiryContent(){expiryFingerprint=new Map(data.rounds.map(r=>[r.id,expiryContent(r)]));}
function expiryState(r){return Expiry.status(r,expiryNow());}
function timingEnvelope(value,expectedRevision){
 if(!value||!Number.isInteger(value.revision)||!Number.isFinite(Date.parse(value.serverNow))||!Array.isArray(value.rounds))throw Error('Round timing could not be verified.');
 const previousKinds=new Map(data.rounds.map(r=>[r.id,expiryState(r).kind]));const next=Core.clone(data);let closedActive=false;
 for(const item of value.rounds){
  const r=next.rounds.find(r=>r.id===item.id);if(!r)continue;
  const check=Expiry.status({timing:item.timing},Date.parse(value.serverNow));if(check.kind==='invalid'||check.kind==='legacy')throw Error('Invalid server round timing.');
  r.timing=Core.clone(item.timing);
  if(item.timing.closedAt){r.closed=true;r.finishedAt=item.timing.closedAt;r.closeReason=item.timing.closeReason;if(next.active?.roundId===r.id){next.active=null;closedActive=true;finishedRecapId=r.id;}}
 }
 data=Core.validateState(next);expiryOffset=Date.parse(value.serverNow)-Date.now();
 if(expectedRevision===value.previousRevision||revision===value.revision){revision=value.revision;cloudOwner=localOwner;}
 else{roundCloudBlocked=true;roundCloudStatus='Account changed · device entries kept. Review in Account.';}
 if(closedActive){expiryPromptId=null;expiryMessage='This round ended automatically. Saved entries are retained; missing results stay blank.';if(liveTrial)stopRoundRecording();if(micSession)micSession.stop();if(audioCapture)stopAssistantCapture();}
 persistClockMetadata(closedActive||data.rounds.some(r=>previousKinds.get(r.id)!==expiryState(r).kind));rememberExpiryContent();
}
// The original save RPC remains compatible for untimed legacy records. Timed
// saves use its owner-checked wrapper, which returns canonical clock metadata.
request=async function(path,method='GET',body=null,...args){
 if(path==='/rest/v1/rpc/scratch_save_state'&&body?.p_payload?.rounds?.some(r=>r.timing?.version===1)){
  const epoch=accountEpoch,owner=localOwner,out=await expiryRequest('/rest/v1/rpc/scratch_save_round_state',method,body,...args);
  if(epoch!==accountEpoch||owner!==localOwner)throw Error('Account changed.');
  timingEnvelope(out,body.p_expected);return out.revision;
 }
 return expiryRequest(path,method,body,...args);
};
persist=function(mark=true){
 if(mark&&memberVerified){const r=currentRound();if(r?.timing?.version===1&&!r.closed&&expiryFingerprint.get(r.id)!==expiryContent(r)){
  const next=Expiry.touch(r,expiryNow(),'activity');r.timing=next.timing;
 }}
 expiryPersist(mark);rememberExpiryContent();
};
async function syncRoundTiming(id,event='status'){
 const r=data.rounds.find(r=>r.id===id);if(!memberVerified||r?.timing?.version!==1||!navigator.onLine)return;
 if(expiryBusy)return;expiryBusy=true;const epoch=accountEpoch,owner=localOwner;
 try{
  // Clean status checks need only the small timing envelope, not a full account
  // download/save. Flush outstanding edits before requesting clock metadata.
  if(dirty)await flushRoundCloud();if(epoch!==accountEpoch||owner!==localOwner)return;
  // Even with a revision conflict, read closure metadata without overwriting golf data.
  const expected=revision,out=await expiryRequest('/rest/v1/rpc/scratch_round_access','POST',{p_round_id:id,p_event:roundCloudBlocked?'status':event});
  if(epoch!==accountEpoch||owner!==localOwner)return;timingEnvelope(out,expected);expiryMessage=roundCloudBlocked?'Account changes need review. Your device entries are kept.':'';
 }catch(e){if(epoch===accountEpoch){expiryMessage=e.message||'Round timing is unavailable. Device entries are kept.';expiryPersist(false);}}
 finally{if(epoch===accountEpoch)expiryBusy=false;}
}
resumeConfiguredRound=async function(id){
 const r=data.rounds.find(r=>r.id===id);if(r?.timing?.version!==1)return expiryResume(id);const navigation=expiryNavigation,form=document.querySelector('form[onsubmit="startConfiguredRound(event)"]'),formValues=form?JSON.stringify([...new FormData(form)]):null;
 if(navigator.onLine){await syncRoundTiming(id,'resume');if(expiryBusy||expiryMessage||roundCloudBlocked)return;}
 if(navigation!==expiryNavigation||form&&(!form.isConnected||formValues!==JSON.stringify([...new FormData(form)])))return;const current=data.rounds.find(r=>r.id===id);if(!expiryState(current).canResume){expiryMessage='The resume window has ended. End this round, or sign in again before its 24-hour deadline.';expiryPersist(false);return;}
 expiryResume(id);expiryPromptId=null;expiryMessage='';go('Voice Log');expiryPersist(false);
};
activateMember=async function(signed,options={}){
 await expiryActivate(signed,options);if(!memberVerified)return;
 expiryOwnerEpoch=accountEpoch;rememberExpiryContent();const r=currentRound();
 if(r?.timing?.version===1){
  if(options.recordLogin&&!r.closed){r.timing=Expiry.touch(r,expiryNow(),'login').timing;expiryPersist(true);}
  await syncRoundTiming(r.id,options.recordLogin?'login':'status');
  if(currentRound()?.id===r.id&&!r.closed)expiryPromptId=r.id;
  settleRoundExpiry();expiryPersist(false);
 }
};
finishCaddieRound=function(){const r=currentRound();if(!r)return;const id=r.id;expiryFinish();const after=data.rounds.find(r=>r.id===id);
 if(after?.closed&&after.timing?.version===1){after.closeReason='manual';after.timing.closedAt=after.finishedAt;after.timing.closeReason='manual';expiryPromptId=null;persist();}
};
function endTimedRound(id){
 const r=data.rounds.find(r=>r.id===id);if(!r||r.closed)return;
 if(currentRound()?.id!==id&&roundLifecycleBusy(currentRound()?.id)){toast('Finish the current recording first.');return;}
 if(data.active?.roundId!==id)data.active={mode:'round',roundId:id,hole:1};finishCaddieRound();
}
function settleRoundExpiry(){
 if(!memberVerified||expiryOwnerEpoch!==accountEpoch)return;const due=data.rounds.filter(r=>expiryState(r).kind==='expired');if(!due.length)return;
 if(liveTrial&&due.some(r=>r.id===liveTrial.roundId))stopRoundRecording();
 if(micSession&&due.some(r=>r.id===data.active?.roundId))micSession.stop();if(audioCapture&&due.some(r=>r.id===audioCapture.roundId))stopAssistantCapture();if(audioOpening&&due.some(r=>r.id===data.active?.roundId))stopAssistantCapture(true);if(roundWorker||roundWork.length||drainingRounds.size||micSession||audioCapture||audioOpening)return;
 const out=Expiry.closeDue(data,expiryNow());if(!out.closed.length)return;
 data=Core.validateState(out.state);finishedRecapId=out.closed.at(-1);expiryPromptId=null;expiryMessage='The 24-hour limit ended this round. Recorded entries are retained; unrecorded holes stay blank.';persist();
}
// Captured words remain a retryable note if a timer boundary is crossed while
// speaking. Neither a new round nor statistics are invented from those words.
enqueueRoundTurn=function(raw,options={}){
 const id=options.roundId??currentRound()?.id,r=data.rounds.find(r=>r.id===id),s=expiryState(r);
 if(r?.timing?.version===1&&['idle','expired','closed','invalid'].includes(s.kind)&&!/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(raw)){
  const entryId=options.id||uid();let n=data.notes.find(n=>n.id===entryId);
  if(!n){n={id:entryId,date:today(),createdAt:new Date().toISOString(),mode:'Conversation',roundId:id,hole:options.hole||data.active?.hole,notes:String(raw),kind:'waiting',undo:[],result:'Round resume is unavailable. Your words are kept; no statistics were changed.'};data.notes.push(n);persist();}
  expiryPromptId=r.closed?null:id;return Promise.resolve(n);
 }
 return expiryEnqueue(raw,options);
};
startMic=function(...args){const r=currentRound(),s=expiryState(r);if(r?.timing?.version===1&&(expiryPromptId===r.id||!s.canResume)){expiryPromptId=r.id;settleRoundExpiry();expiryPersist(false);return;}return expiryMic(...args);};
undoConversation=function(id){
 const n=data.notes.find(n=>n.id===id),r=data.rounds.find(r=>r.id===n?.roundId),reopens=n?.undo?.some(p=>p.path[0]==='rounds'&&p.path.at(-1)==='closed');
 if(reopens&&r?.timing?.version===1&&(r.closed||expiryState({...r,closed:false}).kind==='expired')){toast('An ended timed round cannot be reopened. Edit its recorded statistics from history.');return;}
 expiryUndo(id);const after=data.rounds.find(x=>x.id===r?.id);if(after&&!after.closed&&after.timing?.version===1&&!after.timing.confirmed){delete after.timing.closedAt;delete after.timing.closeReason;delete after.closeReason;persist();}
};
function expiryPrompt(){
 if(roundSetupOpen)return '';const r=currentRound();if(!r||r.timing?.version!==1||r.closed)return '';const s=expiryState(r);
 if(expiryPromptId!==r.id&&s.kind==='open')return '';
 return `<section class="card" aria-label="Resume or end round"><h2>${s.canResume?'Continue your round?':'Resume window ended'}</h2><p>${esc(r.course)} · hole ${Number(data.active?.hole||1)} · round ${esc(r.id.slice(0,8))}</p><p>${s.canResume?'Resume where you left off, or end this round and keep the results already recorded.':'Your recorded entries are safe. End the round, or sign in again before the 24-hour maximum.'}</p><div class="actions">${s.canResume?button('Resume round',`resumeConfiguredRound('${r.id}')`,'primary'):''}${button('End round',`endTimedRound('${r.id}')`)}</div>${expiryMessage?'<p role="status">'+esc(expiryMessage)+'</p>':''}<p class="member-small">Resume is available for 8 hours after activity/sign-in, up to 24 hours from starting. Missing holes stay unrecorded.</p></section>`;
}
const expiryDashboard=dashboard,expiryVoice=voicePage;
dashboard=function(){return expiryPrompt()+expiryDashboard();};
voicePage=function(){if(roundSetupOpen)return expiryVoice();const prompt=expiryPrompt();return prompt||expiryVoice();};
const expiryClear=clearMemberTransient;clearMemberTransient=function(...args){expiryPromptId=null;expiryBusy=false;expiryMessage='';expiryOffset=0;expiryFingerprint.clear();return expiryClear(...args);};
setInterval(()=>{if(memberVerified&&document.visibilityState==='visible'){settleRoundExpiry();const r=currentRound();if(r?.timing?.confirmed)syncRoundTiming(r.id,'status');}},60000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){settleRoundExpiry();const r=currentRound();if(r?.timing?.version===1){expiryPromptId=r.id;syncRoundTiming(r.id,'status');expiryPersist(false);}}});
rememberExpiryContent();if(memberVerified&&currentRound()?.timing?.version===1){expiryOwnerEpoch=accountEpoch;expiryPromptId=currentRound().id;syncRoundTiming(currentRound().id,'status');}render();
