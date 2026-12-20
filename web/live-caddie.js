'use strict';
// Live requests use the existing validated logging, account partitions and Undo path.
let liveTrial=null,liveNotice='Choose a voice, then talk. Clear logs save on this device; cloud backup remains manual.',liveLines=[];
const liveAssistantControls=assistantControls,liveGo=go,liveClear=clearMemberTransient,liveRegularMic=startMic,liveConverse=converse,liveChoice=saveAssistantChoice,liveStopCapture=stopAssistantCapture,liveDeviceReply=spokenReply,liveUpdateState=updateConversationState,liveUndo=undoConversation,liveRead=readJournal;
undoConversation=function(...args){if(!liveTrial?.executing)stopLiveCaddie('Live stopped.');return liveUndo(...args);};
readJournal=function(...args){stopLiveCaddie('Live stopped.');return liveRead(...args);};
startMic=function(...args){clearEntryFeedback();if(aiSettings.enabled&&aiSettings.liveMic&&conversationMode==='round')return toggleLiveCaddie();stopLiveCaddie('Live stopped. Phone microphone is ready.');return liveRegularMic(...args);};
spokenReply=function(text){if(liveTrial?.executing){roundReply=text;liveTrial.confirmation=text;return;}return liveDeviceReply(text);};
updateConversationState=function(){liveUpdateState();if(liveTrial){const b=$('roundTalkButton');if(b){b.disabled=false;b.dataset.state='listening';b.setAttribute('aria-label','Stop Live conversation');b.textContent='■';}const status=$('conversationState');if(status)status.textContent=liveNotice;}};
converse=function(...args){stopLiveCaddie('Live stopped. Regular round logging is ready.');return liveConverse(...args);};
stopAssistantCapture=function(...args){stopLiveCaddie();return liveStopCapture(...args);};
saveAssistantChoice=function(name,value){if(name==='enabled'&&!value||name==='liveVoice'||name==='liveMic')stopLiveCaddie('Voice preference changed. Tap the microphone to start.');return liveChoice(name,value);};
assistantControls=function(){return liveAssistantControls()+`<details class="round-tools" ${liveTrial?'open':''}><summary>Gemini Live · voice and logging</summary><label><input type="checkbox" style="display:inline;width:auto;min-height:0" ${aiSettings.liveMic?'checked':''} onchange="saveAssistantChoice('liveMic',this.checked)"> Use Gemini Live for the round microphone</label><label>Caddie voice<select id="liveVoiceChoice" onchange="saveAssistantChoice('liveVoice',this.value)">${[['default','Default'],['Kore','Kore'],['Zephyr','Zephyr']].map(([v,label])=>'<option value="'+v+'" '+((aiSettings.liveVoice||'default')===v?'selected':'')+'>'+label+'</option>').join('')}</select></label><p>Tap the main microphone to start or stop after enabling Live. Routine logs use a check and quiet tone. Spoken replies are for questions or missing details. Talk naturally and interrupt replies. The microphone stays on while connected, up to two minutes. Changing voice starts a new session.</p><p>Audio, course context and requested score/distance answers go to Google; free-tier content may be used to improve its products. No precise GPS or photos are sent. Clear logs save on this device with Undo in your journal. Cloud backup is still manual.</p><div class="actions">${button(liveTrial?'Stop Live conversation':'Start Live conversation','toggleLiveCaddie()')}</div><p id="liveTrialStatus" role="status">${esc(liveNotice)}</p><div id="liveTrialJournal" aria-label="Live conversation">${liveLines.map(x=>'<p>'+esc(x)+'</p>').join('')}</div></details>`;};
go=function(...args){stopLiveCaddie('Live stopped. Check your journal for saved entries.');return liveGo(...args);};
clearMemberTransient=function(...args){stopLiveCaddie('Live stopped.');liveLines=[];return liveClear(...args);};
function liveStatus(text){liveNotice=text;const el=$('liveTrialStatus');if(el)el.textContent=text;if(liveTrial)updateConversationState();}
function liveLine(role,text,finished=false){if(!text)return;const last=liveLines.at(-1),prefix=role+': ';if(last?.startsWith(prefix)&&liveTrial?.lastRole===role)liveLines[liveLines.length-1]=(last+text).slice(0,4000);else liveLines.push((prefix+text).slice(0,4000));liveLines=liveLines.slice(-40);if(liveTrial)liveTrial.lastRole=finished?null:role;const el=$('liveTrialJournal');if(el){el.replaceChildren(...liveLines.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));}}
function stopLivePlayback(s){for(const node of s.sources){node.onended=null;try{node.stop();}catch{}node.disconnect();}s.sources.clear();s.playAt=0;}
function stopLiveCaddie(message='Live stopped. Check your journal for saved entries.'){
 const s=liveTrial;if(!s)return;liveTrial=null;s.abort.abort();clearTimeout(s.timeout);clearTimeout(s.handshake);s.stream?.getTracks().forEach(t=>t.stop());s.capture?.disconnect();s.source?.disconnect();s.mute?.disconnect();stopLivePlayback(s);if(s.ws){s.ws.onclose=null;s.ws.onmessage=null;s.ws.onerror=null;s.ws.onopen=null;try{s.ws.close();}catch{}}s.ctx?.close().catch(()=>{});liveStatus(message);if(memberVerified&&page==='Voice Log'){render();$('liveTrialStatus')?.closest('details')?.setAttribute('open','');}
}
function liveIsCurrent(s){return liveTrial===s&&s.epoch===accountEpoch&&s.owner===localOwner&&memberVerified&&page==='Voice Log';}
function liveRoundContext(raw=''){
 const r=currentRound(),quick=raw?ScratchConversation.quickTurn(normalized(raw),data):null,answer=quick&&!quick.operations.length?quick.message:raw&&golfQuestionNeedsMath(raw)?conciseGolfReply(raw):null;return {course:r?.course||null,tees:r?.tees||null,hole:data.active?.hole||null,competition,scores:(r?.holeData||[]).map(h=>({hole:h.hole,score:h.score??null,putts:h.putts??null})),answer,saveLocation:'device; cloud backup is manual'};
}

function playLiveReplyAudio(s,audio){if(!liveIsCurrent(s))return;if(!/^audio\/pcm(?:;|$)/.test(audio.mimeType||''))throw Error('Unsupported Live audio format.');const rate=Number(/rate=(\d+)/.exec(audio.mimeType)?.[1]||24000);if(rate!==24000)throw Error('Unsupported Live audio rate.');const rawAudio=atob(audio.data);if(rawAudio.length%2)throw Error('Invalid Live audio.');const buffer=s.ctx.createBuffer(1,rawAudio.length/2,rate),out=buffer.getChannelData(0);for(let i=0;i<out.length;i++){let value=rawAudio.charCodeAt(i*2)|(rawAudio.charCodeAt(i*2+1)<<8);if(value>=32768)value-=65536;out[i]=value/32768;}const start=Math.max(s.ctx.currentTime,s.playAt||0);if(start-s.ctx.currentTime+buffer.duration>30)throw Error('Live reply exceeded the playback limit.');const node=s.ctx.createBufferSource();node.buffer=buffer;node.connect(s.ctx.destination);s.sources.add(node);node.onended=()=>{s.sources.delete(node);node.disconnect();if(liveIsCurrent(s)&&!s.sources.size)liveStatus('Listening · Live microphone is on.');};node.start(start);s.playAt=start+buffer.duration;liveStatus('Speaking · you can interrupt.');}
function flushLiveReply(s){const g=s.replyGate;if(!g||g.mode==='pending')return;const texts=g.texts.splice(0),audio=g.audio.splice(0);if(g.mode!=='speak')return;if(texts.length)liveLine('Caddie',texts.join(''),false);for(const part of audio)playLiveReplyAudio(s,part);}
function queueLiveReply(s,c){const g=s.replyGate;if(!g||g.mode==='silent')return;if(c.outputTranscription?.text){g.textLength+=c.outputTranscription.text.length;if(g.textLength>4000)throw Error('Live reply exceeded the text limit.');g.texts.push(c.outputTranscription.text);}for(const p of c.modelTurn?.parts||[])if(p.inlineData?.data){g.audioSeconds+=p.inlineData.data.length*.75/48000;if(g.audioSeconds>30)throw Error('Live reply exceeded the playback limit.');g.audio.push(p.inlineData);}flushLiveReply(s);}
function liveReplyPolicy(s,result){const g=s.replyGate;if(!g||g.closed||g.inputId!==result.userTurnId||s.inputs.at(-1)?.id!==g.inputId)return;g.mode=result.replyMode==='answer'||result.replyMode==='clarify'?'speak':'silent';flushLiveReply(s);if(g.mode==='silent'&&!s.sources.size)liveStatus('Listening · Live microphone is on.');}

async function liveInputFor(s,forContext=false){
 const end=Date.now()+1800;let input;
 while(liveIsCurrent(s)&&Date.now()<end){input=s.inputs.at(-1);if(input&&(forContext?s.replyGate?.inputId===input.id&&!s.replyGate.closed:!s.entries.has(input.id))&&input.finished)return {...input};await new Promise(ok=>setTimeout(ok,40));}
 return !forContext&&input&&s.entries.has(input.id)?{...input}:null;
}
async function handleLiveTools(s,calls){
 if(!liveIsCurrent(s))return;
 if(!Array.isArray(calls)||calls.length>8){liveStatus('Too many actions in one turn. Please say one entry at a time.');return;}
 for(const call of calls){
  if(!liveIsCurrent(s))return;
  if(typeof call.id!=='string'||call.id.length>200)continue;
  if(s.cancelled.has(call.id))continue;
  let result=s.calls.get(call.id),attemptedInput=null;
  if(!result){try{
   if(call.name==='get_round_context'){attemptedInput=await liveInputFor(s,true);if(!liveIsCurrent(s)||s.cancelled.has(call.id))continue;result=attemptedInput?{status:'context',...liveRoundContext(attemptedInput.text)}:{status:'not_saved',message:'No complete user question arrived. Ask the golfer to repeat; do not infer their words.'};}
   else if(call.name==='record_round_entry'){
    const input=await liveInputFor(s);attemptedInput=input;
    if(!liveIsCurrent(s)||s.cancelled.has(call.id))continue;
    if(!input)result={status:'not_saved',message:'No complete user transcript arrived. Ask the golfer to repeat; do not infer their words.'};
    else if(s.entries.has(input.id))result=s.entries.get(input.id);
    else{
     const raw=input.text.trim(),question=requestedCaddieReply(raw),undo=/^(?:undo(?: that)?|scratch that|cancel (?:the )?last entry)[.!]?$/i.test(raw);
     if(question)result={status:'question',message:'No record created.',...liveRoundContext(raw)};
     else if(!roundIsConfigured())result={status:'not_saved',message:'Set up or resume the round before logging.'};
     else if(aiBusy)result={status:'not_saved',message:'Another entry is being processed. Wait before trying again.'};
     else{
      const snapshot=JSON.stringify(data),beforeNotes=new Set(data.notes.map(n=>n.id));let plan=null;
      if(!undo){
       if(/\b(?:maybe|perhaps|probably|might|not sure|i think|if i|do not|don’t|don't)\b/i.test(raw))plan={message:'Kept as a memo. What would you like me to record?',needsReview:true,operations:[]};
       else plan=ScratchConversation.quickTurn(normalized(raw),data);
       if(!plan){const x=await caddyRequest({mode:'voice',requestId:uid(),transcript:raw,context:{...limitedContext(),conversation:data.notes.slice(-6).map(n=>({said:n.notes.slice(0,600),reply:(n.result||'').slice(0,600)}))}});plan=x.plan;}
       Core.validatePlan(plan);if(plan.operations.some(op=>!['move_hole','hole','shot','correct_shot','note','end'].includes(op.type)))throw Error('Choose a round in setup before starting a different session.');
      }
      if(!liveIsCurrent(s)||s.cancelled.has(call.id))continue;
      if(snapshot!==JSON.stringify(data))throw Error('Your round changed while processing. Repeat the entry with the current hole.');
      s.executing=true;s.confirmation='';
      try{await liveConverse(raw,{providedPlan:plan,engine:'Gemini Live'});}finally{s.executing=false;}
      if(!liveIsCurrent(s))return;
      const note=data.notes.find(n=>!beforeNotes.has(n.id)),changed=snapshot!==JSON.stringify(data),reply=entryFeedback?.message||s.confirmation||note?.result||'No change was made.';
      result={status:!storageOK?'memory_only':note?.kind==='waiting'?'not_saved':note?.kind==='note'?'memo':note?.kind==='question'?'question':changed?'saved_on_device':'not_saved',message:reply,entryId:note?.id||null,...liveRoundContext()};
      s.entries.set(input.id,result);
     }
    }
   }else result={status:'not_saved',message:'Unsupported action. No record created.'};
  }catch(e){const message=e.message||'Entry not processed. Please repeat.';let entryId=null;if(attemptedInput&&liveIsCurrent(s)&&!s.cancelled.has(call.id)&&!s.entries.has(attemptedInput.id)){entryId=uid();data.notes.push({id:entryId,date:today(),createdAt:new Date().toISOString(),mode:'Conversation',notes:attemptedInput.text,result:'Not processed — no scores changed. '+message,kind:'waiting',engine:'Gemini Live',roundId:currentRound()?.id||null,hole:data.active?.hole||null,undo:[]});persist();render();}result={status:'not_saved',message,entryId};if(attemptedInput)s.entries.set(attemptedInput.id,result);}
  result.userTurnId=attemptedInput?.id||result.userTurnId||null;result.replyMode=(result.status==='context'||result.status==='question')&&requestedCaddieReply(attemptedInput?.text||'')?'answer':result.status==='memo'?'clarify':'silent';
  s.calls.set(call.id,result);
  }
  if(liveIsCurrent(s)&&!s.cancelled.has(call.id))liveReplyPolicy(s,result);
  if(liveIsCurrent(s)&&!s.cancelled.has(call.id)&&s.ws.readyState===WebSocket.OPEN)s.ws.send(JSON.stringify({toolResponse:{functionResponses:[{id:call.id,name:call.name,response:result}]}}));
 }
}
async function toggleLiveCaddie(){
 if(liveTrial){stopRoundRecording();return;}
 if(!memberVerified||!session)return;
 if(!roundIsConfigured()){roundSetupOpen=true;render();return;}
 if(!aiSettings.enabled){liveStatus('Enable AI understanding above before starting Live.');return;}
 if(!navigator.onLine){liveStatus('Live needs an internet connection.');return;}
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){liveStatus('Live audio is unavailable in this browser. The regular microphone is still available.');return;}
 if(aiBusy){liveStatus('Wait for the current caddie reply before starting Live.');return;}
 stopAssistantCapture(true);const oldMic=micSession;micSession=null;oldMic?.abort?.();stopCaddieVoice();
 aiSettings={...aiSettings,liveMic:true};localStorage.setItem(key+'-ai-'+session.user.id,JSON.stringify(aiSettings));
 const s={epoch:accountEpoch,owner:localOwner,roundId:currentRound()?.id,practiceId:data.active?.practiceId,abort:new AbortController(),sources:new Set(),playAt:0,lastRole:null,inputs:[],calls:new Map(),entries:new Map(),cancelled:new Set(),toolQueue:Promise.resolve()};liveTrial=s;liveLines=[];
 const current=()=>liveIsCurrent(s);
 try{
  // Resume output within the button gesture for Safari audio permissions.
  const AC=window.AudioContext||window.webkitAudioContext;s.ctx=new AC();const resumed=s.ctx.resume();
  render();$('liveTrialStatus')?.closest('details')?.setAttribute('open','');liveStatus('Allow microphone access to start Live…');
  s.timeout=setTimeout(()=>endRoundLive(s,'Live connection timed out. Tap Start to try again.'),20000);
  s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(!current()||s.draining){s.stream.getTracks().forEach(t=>t.stop());return;}await resumed;
  await s.ctx.audioWorklet.addModule('./live-capture-worklet.js?v=20261207-live');if(!current()||s.draining)return;
  const r=currentRound(),response=await fetch(cloudConfig.url+'/functions/v1/live-caddie',{method:'POST',headers:{'Content-Type':'application/json',apikey:cloudConfig.key,Authorization:'Bearer '+session.access_token},signal:s.abort.signal,body:JSON.stringify({requestId:uid(),consent:true,voice:aiSettings.liveVoice||'default',context:{course:r.course,tees:r.tees,hole:data.active.hole,competition}})});
  const token=await response.json();if(!current()||s.draining)return;if(!response.ok)throw Error(token.error||'Live is unavailable.');
  if(typeof token.token!=='string'||!token.token.startsWith('auth_tokens/')||!token.setup||token.maxSeconds!==120||!token.logging)throw Error('Live logging is unavailable. Refresh before trying again.');
  s.source=s.ctx.createMediaStreamSource(s.stream);s.capture=new AudioWorkletNode(s.ctx,'scratch-live-capture');s.mute=s.ctx.createGain();s.mute.gain.value=0;s.source.connect(s.capture);s.capture.connect(s.mute);s.mute.connect(s.ctx.destination);
  s.ws=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(token.token));
  liveStatus('Connecting to Gemini Live…');
  s.ws.onopen=()=>{if(current())s.ws.send(JSON.stringify({setup:token.setup}));};
  s.capture.port.onmessage=e=>{if(!current()||!s.ready||s.ws.readyState!==WebSocket.OPEN)return;if(s.ws.bufferedAmount>128000){endRoundLive(s,'Connection is too slow. Live stopped; check your journal for saved entries.');return;}const bytes=new Uint8Array(e.data);let raw='';for(let i=0;i<bytes.length;i++)raw+=String.fromCharCode(bytes[i]);s.ws.send(JSON.stringify({realtimeInput:{audio:{data:btoa(raw),mimeType:'audio/pcm;rate=16000'}}}));};
  s.ws.onmessage=async event=>{
   try{const raw=typeof event.data==='string'?event.data:await event.data.text();if(!current())return;if(raw.length>2000000)throw Error('Live response was too large.');const message=JSON.parse(raw);
    if(message.error)throw Error('Google Live could not continue. Please start a new trial.');
    if(message.setupComplete){s.ready=true;clearTimeout(s.timeout);s.timeout=setTimeout(()=>endRoundLive(s,'Live session finished. Saved entries are in your journal. Tap to reconnect.'),Math.max(1,Math.min(120000,Date.parse(token.expireTime)-Date.now())));liveStatus('Listening · Live microphone is on. Speak naturally, or tap Stop.');}
    for(const id of message.toolCallCancellation?.ids||[]){s.cancelled.add(id);if(s.replyGate){s.replyGate.closed=true;s.replyGate.mode='silent';flushLiveReply(s);}stopLivePlayback(s);}
    if(message.toolCall?.functionCalls){const calls=message.toolCall.functionCalls;s.pendingTools=(s.pendingTools||0)+1;s.toolQueue=s.toolQueue.then(()=>handleLiveTools(s,calls)).catch(()=>{if(current())liveStatus('That entry could not be processed. Please check the journal.');}).finally(()=>{s.pendingTools--;});}
    if(message.goAway){endRoundLive(s,'Google ended this Live session. Tap Start for a new conversation.');return;}
    const c=message.serverContent;if(!c)return;
    if(c.interrupted){stopLivePlayback(s);if(s.replyGate){s.replyGate.closed=true;s.replyGate.mode='silent';flushLiveReply(s);}s.lastRole=null;liveStatus('Listening · reply interrupted.');}
    if(c.inputTranscription?.text){let input=s.inputs.at(-1);if(!input||input.finished){input={id:uid(),text:'',finished:false,roundId:s.roundId,hole:data.active?.hole};stopLivePlayback(s);globalThis.speechSynthesis?.cancel();clearEntryFeedback();roundReply='';s.replyGate={inputId:input.id,mode:'pending',texts:[],audio:[],textLength:0,audioSeconds:0};s.inputs.push(input);s.inputs=s.inputs.slice(-20);}input.text=(input.text+c.inputTranscription.text).slice(0,4000);input.at=Date.now();input.finished=!!c.inputTranscription.finished;rememberRoundTranscript(s,input);if(!s.draining){liveLine('You',c.inputTranscription.text,c.inputTranscription.finished);if(!s.sources.size)liveStatus('Thinking…');}if(input.finished)submitLiveTranscript(s,input);}
    if(!c.interrupted&&(!liveTrial||liveTrial===s))queueLiveReply(s,c);
    // A question can finish transcribing before the context tool arrives.
    // Drop unsolicited audio, but let that same question receive a late tool
    // response. A new input replaces the gate. Interruptions cancel it.
    if(c.turnComplete){if(s.draining)s.stopAcknowledged=true;if(s.replyGate&&!(s.replyGate.mode==='pending'&&s.pendingTools>0)){const gate=s.replyGate;
     const awaitingContext=gate.mode==='pending'&&requestedCaddieReply(s.inputs.at(-1)?.text||'');
     gate.closed=!awaitingContext;gate.mode='silent';flushLiveReply(s);
    }s.lastRole=null;if(s.inputs.at(-1)){s.inputs.at(-1).finished=true;submitLiveTranscript(s,s.inputs.at(-1));}if(!data.active){endRoundLive(s,'Round finished. Your recap and saved entries are in the journal.');return;}if(!s.sources.size)liveStatus('Listening · Live microphone is on.');}
   }catch(e){if(current())endRoundLive(s,e.message||'Live stopped. Check your journal for saved entries.');}
  };
  s.ws.onerror=()=>{if(current())endRoundLive(s,'Live connection failed. Tap Start to try again; check your journal for saved entries.');};
  s.ws.onclose=()=>{if(current())stopLiveCaddie('Live disconnected. Tap Start to reconnect; check your journal for saved entries.');};
 }catch(e){if(current())endRoundLive(s,e.name==='NotAllowedError'?'Microphone access was denied. Allow it in Safari website settings.':e.message||'Live could not start.');}
}
window.addEventListener('pagehide',()=>stopLiveCaddie());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLiveCaddie('Live stopped when the app went into the background.');});
window.addEventListener('offline',()=>stopLiveCaddie('Connection lost. Live stopped; check your journal for saved entries.'));
render();
