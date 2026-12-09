'use strict';
// Fixed, no-microphone auditions. Cached only for the current verified account in memory.
let voicePreview=null,voiceSamples=new Map(),voicePreviewNotice='Tap to hear a Gemini voice. First samples use one AI request each; replays are cached for this visit.';
const previewVoicePage=voicePage,previewControls=assistantControls,previewClear=clearMemberTransient,previewGo=go,previewMic=startMic,previewStop=stopAssistantCapture;
function voicePicker(){return `<section class="card" aria-label="Caddie voice"><h2>Your caddie’s voice</h2><div class="actions">${[['default','Default'],['Kore','Kore'],['Zephyr','Zephyr']].map(([v,label])=>`<button type="button" class="btn ${(aiSettings.liveVoice||'default')===v?'primary':'subtle'}" aria-pressed="${(aiSettings.liveVoice||'default')===v}" onclick="previewLiveVoice('${v}')">${label} ▷</button>`).join('')}${voicePreview?button('Stop sample','stopVoicePreview()','subtle'):''}</div><p id="voicePreviewStatus" class="member-small" role="status">${esc(voicePreviewNotice)}</p></section>`;}
voicePage=function(){const html=previewVoicePage(),card=voicePicker();return html.includes('<form class="card" onsubmit="startConfiguredRound(event)">')?html.replace('<form class="card" onsubmit="startConfiguredRound(event)">',card+'<form class="card" onsubmit="startConfiguredRound(event)">'):html.replace('<div class="conversation-modes"',card+'<div class="conversation-modes"');};
assistantControls=function(){return previewControls().replace(/<label>Caddie voice<select[\s\S]*?<\/select><\/label>/,'');};
clearMemberTransient=function(...args){stopVoicePreview();voiceSamples.clear();voicePreviewNotice='Tap to hear a Gemini voice. First samples use one AI request each; replays are cached for this visit.';return previewClear(...args);};
go=function(...args){stopVoicePreview();return previewGo(...args);};
startMic=function(...args){stopVoicePreview();return previewMic(...args);};
stopAssistantCapture=function(...args){stopVoicePreview();return previewStop(...args);};
function previewStatus(text){voicePreviewNotice=text;const el=$('voicePreviewStatus');if(el)el.textContent=text;}
function stopVoicePreview(message='Sample stopped.'){
 const s=voicePreview;if(!s)return;voicePreview=null;s.abort.abort();clearTimeout(s.timer);s.ws?.close();for(const node of s.sources){node.onended=null;try{node.stop();}catch{}node.disconnect();}s.ctx.close().catch(()=>{});previewStatus(message);if(memberVerified&&page==='Voice Log')render();
}
function previewCurrent(s){return voicePreview===s&&s.epoch===accountEpoch&&s.owner===localOwner&&memberVerified&&page==='Voice Log';}
function finishVoicePreview(s){if(!previewCurrent(s))return;if(!s.cached&&s.chunks.length)voiceSamples.set(s.voice,s.chunks);stopVoicePreview('Voice selected. Tap it again to replay, or choose another.');}
function playVoiceChunk(s,audio){
 if(!previewCurrent(s))return;
 if(!/^audio\/pcm;rate=24000$/.test(audio.mimeType||'')||typeof audio.data!=='string'||audio.data.length>1000000)throw Error('This sample could not be played.');
 const raw=atob(audio.data);if(!raw.length||raw.length%2)throw Error('Invalid sample audio.');const buffer=s.ctx.createBuffer(1,raw.length/2,24000),out=buffer.getChannelData(0);
 for(let i=0;i<out.length;i++){let n=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);if(n>=32768)n-=65536;out[i]=n/32768;}
 const when=Math.max(s.ctx.currentTime,s.playAt);if(when-s.ctx.currentTime+buffer.duration>15)throw Error('Voice sample exceeded its playback limit.');
 const node=s.ctx.createBufferSource();node.buffer=buffer;node.connect(s.ctx.destination);s.sources.add(node);node.onended=()=>{s.sources.delete(node);node.disconnect();if(s.done&&!s.sources.size)finishVoicePreview(s);};node.start(when);s.playAt=when+buffer.duration;previewStatus('Playing your voice sample…');
}
async function previewLiveVoice(voice){
 if(!['default','Kore','Zephyr'].includes(voice)||!memberVerified||!session||page!=='Voice Log')return;
 if(voicePreview?.voice===voice)return;
 stopVoicePreview();stopLiveCaddie('Live stopped for the voice sample.');
 saveAssistantChoice('liveVoice',voice);
 if(!aiSettings.enabled){previewStatus('Voice selected. Enable AI understanding in Account to hear a sample.');return;}
 if(aiBusy){previewStatus('Voice selected. Wait for your current entry, then tap to hear it.');return;}
 stopAssistantCapture(true);const mic=micSession;micSession=null;mic?.abort?.();stopCaddieVoice();
 let s;
 try{
  const AC=window.AudioContext||window.webkitAudioContext,ctx=new AC();s={voice,ctx,abort:new AbortController(),epoch:accountEpoch,owner:localOwner,sources:new Set(),chunks:[],playAt:0,done:false,cached:voiceSamples.has(voice),queue:Promise.resolve()};voicePreview=s;const resume=ctx.resume();render();previewStatus(s.cached?'Playing cached voice sample…':'Preparing a short voice sample…');s.timer=setTimeout(()=>{if(previewCurrent(s))stopVoicePreview('The sample timed out. Voice selection is saved; tap to try again.');},30000);await resume;
  if(!previewCurrent(s))return;
  if(s.cached){for(const chunk of voiceSamples.get(voice))playVoiceChunk(s,chunk);s.done=true;if(!s.sources.size)finishVoicePreview(s);return;}
  if(!navigator.onLine)throw Error('Connect to hear this voice for the first time.');
  const r=await fetch(cloudConfig.url+'/functions/v1/live-caddie',{method:'POST',headers:{'Content-Type':'application/json',apikey:cloudConfig.key,Authorization:'Bearer '+session.access_token},signal:s.abort.signal,body:JSON.stringify({requestId:uid(),consent:true,preview:true,voice})}),token=await r.json();
  if(!previewCurrent(s))return;if(!r.ok)throw Error(token.error||'Voice sample is unavailable.');
  if(token.preview!==true||token.logging!==false||typeof token.token!=='string'||!token.token.startsWith('auth_tokens/')||!token.setup||token.setup.tools)throw Error('Voice preview is unavailable. Refresh and try again.');
  s.ws=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(token.token));
  s.ws.onopen=()=>{if(previewCurrent(s))s.ws.send(JSON.stringify({setup:token.setup}));};
  s.ws.onmessage=e=>{s.queue=s.queue.then(async()=>{const raw=typeof e.data==='string'?e.data:await e.data.text();if(!previewCurrent(s))return;if(raw.length>2000000)throw Error('Voice sample was too large.');const x=JSON.parse(raw);if(x.error)throw Error('Google could not generate this sample.');if(x.setupComplete)s.ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text:'Say exactly: I’m your caddie. Ready when you are.'}]}],turnComplete:true}}));for(const part of x.serverContent?.modelTurn?.parts||[]){if(part.inlineData){playVoiceChunk(s,part.inlineData);s.chunks.push(part.inlineData);if(s.chunks.reduce((n,c)=>n+c.data.length,0)>2000000)throw Error('Voice sample was too large.');}}if(x.serverContent?.turnComplete){s.done=true;if(!s.sources.size)finishVoicePreview(s);}}).catch(e=>{if(previewCurrent(s))stopVoicePreview(e.message||'Voice sample could not be played.');});};
  s.ws.onerror=()=>{if(previewCurrent(s))stopVoicePreview('Voice sample connection failed. Your selected voice is saved.');};
  s.ws.onclose=()=>{if(previewCurrent(s)&&!s.done)stopVoicePreview('Voice sample disconnected. Tap to try again.');};
 }catch(e){if(s&&previewCurrent(s))stopVoicePreview(e.message||'Voice sample could not start.');else if(!s)previewStatus('This browser could not start audio playback.');}
}
window.addEventListener('pagehide',()=>{stopVoicePreview();voiceSamples.clear();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoicePreview();});
render();
