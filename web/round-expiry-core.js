/* Pure round timing policy. No Auth, network, timers, notifications or mutations. */
(function(root){'use strict';
const HOUR=3600000,copy=x=>JSON.parse(JSON.stringify(x)),stamp=s=>typeof s==='string'?Date.parse(s):NaN;
function status(round,now=Date.now()){
 if(!round)return {kind:'missing',canResume:false};
 if(round.closed)return {kind:'closed',canResume:false};
 if(round.timing?.version!==1)return {kind:'legacy',canResume:true};
 const start=stamp(round.timing.startedAt),last=stamp(round.timing.lastActivityAt);
 if(!Number.isFinite(start)||!Number.isFinite(last)||last<start)return {kind:'invalid',canResume:false};
 const autoEndAt=start+24*HOUR,resumeUntil=Math.min(last+8*HOUR,autoEndAt);
 return {kind:now>=autoEndAt?'expired':now>=resumeUntil?'idle':'open',canResume:now<resumeUntil,autoEndAt,resumeUntil};
}
function touch(round,now=Date.now(),event='activity'){
 const s=status(round,now);if(!['activity','login','resume'].includes(event)||!['open','idle'].includes(s.kind)||s.kind==='idle'&&event!=='login')return copy(round);
 const next=copy(round);next.timing.lastActivityAt=new Date(Math.max(now,stamp(next.timing.lastActivityAt))).toISOString();return next;
}
function closeDue(state,now=Date.now()){
 const next=copy(state),closed=[];
 for(const r of next.rounds||[])if(status(r,now).kind==='expired'){
  r.closed=true;r.finishedAt=new Date(now).toISOString();r.closeReason='timeout';r.timing.closedAt=r.finishedAt;r.timing.closeReason='timeout';closed.push(r.id);
  if(next.active?.roundId===r.id)next.active=null;
 }
 return {state:next,closed};
}
// Server-only timing normalization is excluded from optimistic-save digests.
// Golf data, closed flags and the active pointer remain part of those digests.
function withoutTiming(state){const next=copy(state);for(const r of next.rounds||[])delete r.timing;return next;}
root.ScratchRoundExpiry={HOUR,status,touch,closeDue,withoutTiming};if(typeof module!=='undefined')module.exports=root.ScratchRoundExpiry;
})(globalThis);
