'use strict';
// Opt-in conversation trial. Deliberately has no access to the scoring mutation path.
let liveTrial=null,liveNotice='Try a natural conversation. Scores and corrections are not saved in this trial.',liveLines=[];
const liveAssistantControls=assistantControls,liveGo=go,liveClear=clearMemberTransient,liveRegularMic=startMic,liveConverse=converse,liveChoice=saveAssistantChoice,liveStopCapture=stopAssistantCapture;
startMic=function(...args){stopLiveCaddie('Live stopped. Regular round logging is ready.');return liveRegularMic(...args);};
converse=function(...args){stopLiveCaddie('Live stopped. Regular round logging is ready.');return liveConverse(...args);};
stopAssistantCapture=function(...args){stopLiveCaddie();return liveStopCapture(...args);};
saveAssistantChoice=function(name,value){if(name==='enabled'&&!value)stopLiveCaddie('Live stopped. AI understanding is off.');return liveChoice(name,value);};
assistantControls=function(){return liveAssistantControls()+`<details class="round-tools"><summary>Gemini Live · conversation trial</summary><p>Talk naturally and interrupt replies. Your microphone stays on until you stop, leave this page, or the two-minute trial ends. Audio and course/tee/hole context go to Google; free-tier content may be used to improve its products. No GPS, club history or saved scores are sent.</p><p><b>This trial does not save round statistics.</b> Use the regular microphone for logging.</p><div class="actions">${button(liveTrial?'Stop Live conversation':'Start Live conversation','toggleLiveCaddie()')}</div><p id="liveTrialStatus" role="status">${esc(liveNotice)}</p><div id="liveTrialJournal" aria-label="Temporary Live conversation">${liveLines.map(x=>'<p>'+esc(x)+'</p>').join('')}</div></details>`;};
go=function(...args){stopLiveCaddie('Live stopped. Your round is unchanged.');return liveGo(...args);};
clearMemberTransient=function(...args){stopLiveCaddie('Live stopped.');liveLines=[];return liveClear(...args);};
function liveStatus(text){liveNotice=text;const el=$('liveTrialStatus');if(el)el.textContent=text;}
function liveLine(role,text,finished=false){if(!text)return;const last=liveLines.at(-1),prefix=role+': ';if(last?.startsWith(prefix)&&liveTrial?.lastRole===role)liveLines[liveLines.length-1]=(last+text).slice(0,4000);else liveLines.push((prefix+text).slice(0,4000));liveLines=liveLines.slice(-40);if(liveTrial)liveTrial.lastRole=finished?null:role;const el=$('liveTrialJournal');if(el){el.replaceChildren(...liveLines.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));}}
function stopLivePlayback(s){for(const node of s.sources){node.onended=null;try{node.stop();}catch{}node.disconnect();}s.sources.clear();s.playAt=0;}
function stopLiveCaddie(message='Live stopped. Your round is unchanged.'){
 const s=liveTrial;if(!s)return;liveTrial=null;s.abort.abort();clearTimeout(s.timeout);clearTimeout(s.handshake);s.stream?.getTracks().forEach(t=>t.stop());s.capture?.disconnect();s.source?.disconnect();s.mute?.disconnect();stopLivePlayback(s);if(s.ws){s.ws.onclose=null;s.ws.onmessage=null;s.ws.onerror=null;s.ws.onopen=null;try{s.ws.close();}catch{}}s.ctx?.close().catch(()=>{});liveStatus(message);if(memberVerified&&page==='Voice Log'){render();liveTrialStatus?.closest('details')?.setAttribute('open','');}
}
async function toggleLiveCaddie(){
 if(liveTrial){stopLiveCaddie();return;}
 if(!memberVerified||!session)return;
 if(!roundIsConfigured()){roundSetupOpen=true;render();return;}
 if(!aiSettings.enabled){liveStatus('Enable AI understanding above before starting Live.');return;}
 if(!navigator.onLine){liveStatus('Live needs an internet connection.');return;}
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){liveStatus('Live audio is unavailable in this browser. The regular microphone is still available.');return;}
 if(aiBusy){liveStatus('Wait for the current caddie reply before starting Live.');return;}
 stopAssistantCapture(true);const oldMic=micSession;micSession=null;oldMic?.abort?.();stopCaddieVoice();
 const s={epoch:accountEpoch,abort:new AbortController(),sources:new Set(),playAt:0,lastRole:null};liveTrial=s;liveLines=[];
 const current=()=>liveTrial===s&&accountEpoch===s.epoch&&memberVerified&&page==='Voice Log';
 try{
  // Resume output within the button gesture for Safari audio permissions.
  const AC=window.AudioContext||window.webkitAudioContext;s.ctx=new AC();const resumed=s.ctx.resume();
  render();$('liveTrialStatus')?.closest('details')?.setAttribute('open','');liveStatus('Allow microphone access to start Live…');
  s.timeout=setTimeout(()=>stopLiveCaddie('Live connection timed out. Tap Start to try again.'),20000);
  s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
  if(!current()){s.stream.getTracks().forEach(t=>t.stop());return;}await resumed;
  await s.ctx.audioWorklet.addModule('./live-capture-worklet.js?v=20261207-live');if(!current())return;
  const r=currentRound(),response=await fetch(cloudConfig.url+'/functions/v1/live-caddie',{method:'POST',headers:{'Content-Type':'application/json',apikey:cloudConfig.key,Authorization:'Bearer '+session.access_token},signal:s.abort.signal,body:JSON.stringify({requestId:uid(),consent:true,context:{course:r.course,tees:r.tees,hole:data.active.hole,competition}})});
  const token=await response.json();if(!current())return;if(!response.ok)throw Error(token.error||'Live is unavailable.');
  if(typeof token.token!=='string'||!token.token.startsWith('auth_tokens/')||!token.setup||token.maxSeconds!==120)throw Error('Live returned an invalid session.');
  s.source=s.ctx.createMediaStreamSource(s.stream);s.capture=new AudioWorkletNode(s.ctx,'scratch-live-capture');s.mute=s.ctx.createGain();s.mute.gain.value=0;s.source.connect(s.capture);s.capture.connect(s.mute);s.mute.connect(s.ctx.destination);
  s.ws=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(token.token));
  liveStatus('Connecting to Gemini Live…');
  s.ws.onopen=()=>{if(current())s.ws.send(JSON.stringify({setup:token.setup}));};
  s.capture.port.onmessage=e=>{if(!current()||!s.ready||s.ws.readyState!==WebSocket.OPEN)return;if(s.ws.bufferedAmount>128000){stopLiveCaddie('Connection is too slow. Live stopped; your round is unchanged.');return;}const bytes=new Uint8Array(e.data);let raw='';for(let i=0;i<bytes.length;i++)raw+=String.fromCharCode(bytes[i]);s.ws.send(JSON.stringify({realtimeInput:{audio:{data:btoa(raw),mimeType:'audio/pcm;rate=16000'}}}));};
  s.ws.onmessage=async event=>{
   try{const raw=typeof event.data==='string'?event.data:await event.data.text();if(!current())return;if(raw.length>2000000)throw Error('Live response was too large.');const message=JSON.parse(raw);
    if(message.error)throw Error('Google Live could not continue. Please start a new trial.');
    if(message.setupComplete){s.ready=true;clearTimeout(s.timeout);s.timeout=setTimeout(()=>stopLiveCaddie('Two-minute trial finished. Your round is unchanged.'),Math.max(1,Math.min(120000,Date.parse(token.expireTime)-Date.now())));liveStatus('Listening · Live microphone is on. Speak naturally, or tap Stop.');}
    if(message.goAway){stopLiveCaddie('Google ended this Live session. Tap Start for a new conversation.');return;}
    const c=message.serverContent;if(!c)return;
    if(c.interrupted){stopLivePlayback(s);s.lastRole=null;liveStatus('Listening · reply interrupted.');}
    if(c.inputTranscription?.text){liveLine('You',c.inputTranscription.text,c.inputTranscription.finished);if(!s.sources.size)liveStatus('Thinking…');}
    if(c.outputTranscription?.text)liveLine('Caddie',c.outputTranscription.text,c.outputTranscription.finished);
    if(!c.interrupted)for(const p of c.modelTurn?.parts||[])if(p.inlineData?.data){const audio=p.inlineData;if(!/^audio\/pcm(?:;|$)/.test(audio.mimeType||''))throw Error('Unsupported Live audio format.');const rate=Number(/rate=(\d+)/.exec(audio.mimeType)?.[1]||24000);if(rate!==24000)throw Error('Unsupported Live audio rate.');const rawAudio=atob(audio.data);if(rawAudio.length%2)throw Error('Invalid Live audio.');const buffer=s.ctx.createBuffer(1,rawAudio.length/2,rate),out=buffer.getChannelData(0);for(let i=0;i<out.length;i++){let value=rawAudio.charCodeAt(i*2)|(rawAudio.charCodeAt(i*2+1)<<8);if(value>=32768)value-=65536;out[i]=value/32768;}const start=Math.max(s.ctx.currentTime,s.playAt||0);if(start-s.ctx.currentTime+buffer.duration>30)throw Error('Live reply exceeded the playback limit.');const node=s.ctx.createBufferSource();node.buffer=buffer;node.connect(s.ctx.destination);s.sources.add(node);node.onended=()=>{s.sources.delete(node);node.disconnect();if(current()&&!s.sources.size)liveStatus('Listening · Live microphone is on.');};node.start(start);s.playAt=start+buffer.duration;liveStatus('Speaking · you can interrupt.');}
    if(c.turnComplete){s.lastRole=null;if(!s.sources.size)liveStatus('Listening · Live microphone is on.');}
   }catch(e){if(current())stopLiveCaddie(e.message||'Live stopped. Your round is unchanged.');}
  };
  s.ws.onerror=()=>{if(current())stopLiveCaddie('Live connection failed. Tap Start to try again; your round is unchanged.');};
  s.ws.onclose=()=>{if(current())stopLiveCaddie('Live disconnected. Tap Start to reconnect; your round is unchanged.');};
 }catch(e){if(current())stopLiveCaddie(e.name==='NotAllowedError'?'Microphone access was denied. Allow it in Safari website settings.':e.message||'Live could not start.');}
}
window.addEventListener('pagehide',()=>stopLiveCaddie());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopLiveCaddie('Live stopped when the app went into the background.');});
window.addEventListener('offline',()=>stopLiveCaddie('Connection lost. Live stopped; your round is unchanged.'));
render();
