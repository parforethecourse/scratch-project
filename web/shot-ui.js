'use strict';
// Measurements only. Coordinates are ephemeral and never enter a journal, backup or AI request.
const shotPositions=new Map();
let shotWatch=null;
function shotFix(id){
  if(!id||shotWatch?.roundId!==id||shotWatch.owner!==localOwner||page!=='Voice Log')return null;
  return {watch:shotWatch,fix:shotWatch.fix};
}
function stopShotGPS(){
  clearTimeout(shotWatch?.staleTimer);
  if(shotWatch?.id!=null)navigator.geolocation.clearWatch(shotWatch.id);
  shotWatch=null;shotPositions.clear();
}
function toggleShotGPS(){
  if(shotWatch){stopShotGPS();render();return;}
  if(!navigator.geolocation||!memberVerified||!roundIsConfigured()){toast('GPS unavailable. Use remaining yardages.');return;}
  const watch={roundId:currentRound().id,owner:localOwner,status:'Waiting for location…'};
  shotWatch=watch;
  function update(fix,status){
    if(shotWatch!==watch)return;
    clearTimeout(watch.staleTimer);
    watch.fix=fix;watch.status=status;
    if(fix&&ScratchShots.reliableFix(fix,Date.now())){
      watch.staleTimer=setTimeout(()=>update(null,'Stale GPS · use remaining yardages'),Math.max(0,fix.timestamp+10000-Date.now()));
    }
    const el=$('shotAccuracy');if(el)el.textContent=status;
  }
  try{
    watch.id=navigator.geolocation.watchPosition(p=>{
      const fix={point:[p.coords.longitude,p.coords.latitude],accuracy:p.coords.accuracy,timestamp:p.timestamp};
      update(fix,ScratchShots.reliableFix(fix,Date.now())?'GPS accuracy radius '+Math.ceil(fix.accuracy/.9144)+' yd':'Weak GPS · use remaining yardages');
    },error=>{
      if(shotWatch!==watch)return;
      if(error.code===1){stopShotGPS();render();toast('Location denied. Use remaining yardages.');}
      else update(null,'GPS unavailable · use remaining yardages');
    },{enableHighAccuracy:true,maximumAge:0,timeout:15000});
  }catch{stopShotGPS();toast('Location unavailable. Use remaining yardages.');}
  render();
}
const shotClear=clearMemberTransient,shotRender=render,shotCard=roundScorecard,shotBag=bag;
clearMemberTransient=function(...args){stopShotGPS();return shotClear(...args);};
render=function(...args){
  if(shotWatch&&(page!=='Voice Log'||conversationMode!=='round'||currentRound()?.id!==shotWatch.roundId||roundSetupOpen))stopShotGPS();
  return shotRender(...args);
};
window.addEventListener('pagehide',stopShotGPS);
window.addEventListener('pageshow',e=>{if(e.persisted)render();});
function shotPanel(r){
  const n=Number(data.active.hole),h=r.holeData?.find(x=>+x.hole===n)||{},count=ScratchShots.tally(h);
  const details=(h.shots||[]).map(x=>esc((x.club||'Shot')+(x.swing&&x.swing!=='Full'&&x.swing!==x.club?' · '+x.swing:'')+' · '+ScratchShots.label(x)));
  for(const key of ['chips','putts','penalties'])if(+h[key])details.push(key+' · '+Number(h[key]));
  if(h.ballYards)details.push(Number(h.ballYards)+' yd remaining');
  if(h.plannedClub)details.push(esc(h.plannedClub.club)+' selected · awaiting shot');
  return `<section class="notice" aria-label="Shot log"><strong>Hole ${n} · ${count} stroke${count===1?'':'s'} logged</strong>
    ${details.length?'<p>'+details.join('<br>')+'</p>':''}
    ${h.dogleg?'<p>Dogleg · subtraction off</p>':''}
    ${!h.plannedClub&&count>0&&h.score==null&&!h.scorePending&&count<=30?button('Finish with '+count,'confirmShotTally('+n+','+count+')','subtle'):''}
    ${photoButtons(courseForRound(r),r.tees)}
    <details${shotWatch?' open':''}><summary>Shot tracking &amp; GPS</summary>
      <p class="member-small">Say “I hit driver”, then “187 to the flag, hitting 5 iron”. A selection counts once you confirm the swing or report a new distance. Say “dogleg” to remove subtraction estimates or “my drive went 250” to correct a distance.</p>
      <p class="member-small">Log at the ball. Experimental GPS runs on this screen. Coordinates stay in memory until you leave or stop GPS. Weak or stale locations are skipped. Estimates include roll and are excluded from carry advice.</p>
      ${button(shotWatch?'Stop shot GPS':'Start shot GPS','toggleShotGPS()','subtle')}
      <span id="shotAccuracy" role="status">${esc(shotWatch?.status||'')}</span>
    </details></section>`;
}
function confirmShotTally(n,count){
  const h=currentRound()?.holeData?.find(x=>+x.hole===n);
  if(!h||h.plannedClub||h.scorePending||data.active.hole!==n||roundWorker||h.score!=null||ScratchShots.tally(h)!==count)return;
  return converse('Final score for hole '+n+' is '+count);
}
roundScorecard=function(){
  const html=shotCard(),r=currentRound();
  return r?html.replace('<table>',()=>shotPanel(r)+'<table>'):html;
};
function aliases(){
  const list=[];
  if(Array.isArray(data.shotAliases))for(const item of data.shotAliases.slice(0,50)){
    try{list.push(ScratchShots.alias(item.phrase,item.club));}catch{}
  }
  return list;
}
function saveShotAlias(e){
  const f=formData(e);
  if(!memberVerified||localOwner!==session?.user?.id)return;
  try{
    const a=ScratchShots.alias(f.phrase,f.club),list=aliases().filter(x=>x.phrase!==a.phrase);
    if(list.length>=50)throw Error('Remove a nickname before adding another.');
    data.shotAliases=[...list,a];persist();render();
  }catch(err){toast(err.message);}
}
function removeShotAlias(index){
  if(!memberVerified||localOwner!==session?.user?.id)return;
  data.shotAliases=aliases().filter((_,i)=>i!==index);persist();render();
}
function courseDistances(){
  const groups=new Map();
  for(const round of data.rounds)for(const h of round.holeData||[])for(const s of h.shots||[]){
    if(!s.club||s.swing&&s.swing!=='Full'||/putt|chip|punch|recovery|bunker/i.test(s.club))continue;
    const value=Number(s.total||s.gpsYards||s.estimatedYards);
    if(!(value>0&&value<=600))continue;
    const name=ScratchShots.clubFor(ScratchShots.normalize(s.club),data)||s.club;
    if(!groups.has(name))groups.set(name,[[],[],[]]);
    groups.get(name)[s.total?0:s.gpsYards?1:2].push(value);
  }
  if(!groups.size)return '';
  const cell=xs=>xs.length?Math.round(Core.quantile(xs,.5))+' ('+xs.length+')':'—';
  return `<section class="card"><h2>On-course distances</h2><p class="member-small">Median yards (shots) by source. Includes roll. Carry advice uses measured practice shots separately.</p>
  <div style="overflow:auto"><table><thead><tr><th>Club</th><th>Reported</th><th>GPS</th><th>Estimated</th></tr></thead>
  <tbody>${[...groups].map(([club,values])=>'<tr><th>'+esc(club)+'</th>'+values.map(xs=>'<td>'+cell(xs)+'</td>').join('')+'</tr>').join('')}</tbody></table></div></section>`;
}
bag=function(){
  return shotBag()+courseDistances()+`<section class="card"><h2>My golf phrases</h2>
    <p>Give a club a nickname, then say “I hit my big stick”. Saved to your account.</p>
    ${aliases().map((a,i)=>'<div class="actions">'+esc(a.phrase)+' → '+esc(a.club)+button('Remove','removeShotAlias('+i+')','subtle')+'</div>').join('')}
    <form onsubmit="saveShotAlias(event)"><label>Nickname<input name="phrase" maxlength="32" placeholder="big stick" required></label>
      <label>Club<select name="club">${Object.keys(ScratchShots.vocabulary).map(c=>'<option>'+esc(c)+'</option>').join('')}</select></label>
      <button class="btn">Save nickname</button></form></section>`;
};
