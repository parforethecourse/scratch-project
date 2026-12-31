'use strict';
// Practice Lab's start and resume buttons (Ben, 2026-12-31). Which page Voice Log shows is decided by conversationMode,
// so changing the page alone left the golfer on Round Caddie. Practice is entered here only: session, mode, then page.
let leftRound=null; // the round and hole practice was started from
function enterPractice(open){
 if(!memberVerified)return;
 if(currentRound()&&roundLifecycleBusy(currentRound().id)){toast('Stop recording and let captured entries finish before starting practice.');return;}
 const left=currentRound()?{id:currentRound().id,hole:data.active.hole}:leftRound;
 if(!open())return;
 leftRound=left;
 roundSetupOpen=false;conversationMode='practice';persist();go('Voice Log');
}
/** An empty session from today is used again, so tapping twice does not leave blank sessions behind. */
function startPracticeSession(){enterPractice(()=>{
 const blankSession=p=>!p.closed&&p.date===today()&&p.rangeTotal==null&&!Object.keys(p.clubReps||{}).length&&!(p.drills||[]).length&&!(p.notes||[]).length&&!data.practice.some(x=>x.sessionId===p.id);
 const p=data.practiceSessions.find(blankSession);
 if(p)data.active={mode:'practice',practiceId:p.id};else newSession();
 return true;
});}
resumePractice=function(id){enterPractice(()=>{const p=data.practiceSessions.find(p=>p.id===id);if(!p)return false;p.closed=false;data.active={mode:'practice',practiceId:id};return true;});};
/** Practice does not end a round that is under way. It stays open, and this is the way back to it. */
function waitingRound(){return data.active?.mode==='practice'?[...data.rounds].reverse().find(r=>r.timing?.version===1&&!r.closed&&expiryState(r).canResume)||null:null;}
/** The hole it was left on; after a reload, the last one talked about, or the first with no score. Resuming itself is the existing checked path. */
function backToRound(id){
 const r=data.rounds.find(r=>r.id===id);if(!r||r.closed)return;
 const scored=new Set((r.holeData||[]).filter(h=>h.score!=null).map(h=>Number(h.hole))),last=[...data.notes].reverse().find(n=>n.roundId===id&&!n.undone&&n.kind==='saved');
 let hole=leftRound?.id===id?leftRound.hole:last?.nextHole||last?.hole;
 if(!hole){hole=1;while(scored.has(hole)&&hole<Number(r.holes))hole++;}
 data.active={mode:'round',roundId:id,hole:Number(hole)};return resumeConfiguredRound(id);
}
const practiceStartVoice=voicePage;
voicePage=function(){const html=practiceStartVoice(),r=conversationMode==='practice'?waitingRound():null;return r?`<div class="notice" id="waitingRound">Your round at ${esc(r.course)} is still open. ${button('Back to my round',`backToRound('${r.id}')`)}</div>`+html:html;};
render();
