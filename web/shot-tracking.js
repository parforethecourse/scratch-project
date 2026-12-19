/* Golf vocabulary and per-hole state transitions. No network, credentials or shared player data. */
(function(root){
'use strict';
const core=root.ScratchCore || require('./core.js');
const tens='twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const units='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const vocabulary={
  Driver:['driver','drive','1 wood'], 'Mini Driver':['mini driver'],
  PW:['pw','pitching wedge'], AW:['aw','approach wedge'], GW:['gw','gap wedge'],
  SW:['sw','sand wedge'], LW:['lw','lob wedge'], Putter:['putter','putt']
};
for(const type of ['Iron','Wood','Hybrid']){
  for(let i=2;i<=9;i++)vocabulary[i+' '+type]=[i+' '+type.toLowerCase(),i+type[0].toLowerCase()];
}
const clubs=new Map(Object.entries(vocabulary).flatMap(([key,names])=>names.map(name=>[name,key])));
function normalize(raw){
  return String(raw).toLowerCase().replace(/[’‘]/g,"'").replace(/[-‐‑–,;:!.]/g,' ')
    .replace(/\b(?:uh|um|okay|ok|alright|all right|please)\b/g,' ').replace(/\s+/g,' ').trim()
    .replace(new RegExp('\\b('+tens.join('|')+')(?: ('+units.slice(1,10).join('|')+'))?\\b','g'),
      (_,t,u)=>String(20+tens.indexOf(t)*10+(u?units.indexOf(u):0)))
    .replace(new RegExp('\\b('+units.join('|')+')\\b','g'),u=>String(units.indexOf(u)))
    .replace(/\b([1-9]) hundred(?: (?:and )?(\d{1,2})(?!\d| (?:iron|wood|hybrid)))?\b/g,
      (_,a,b)=>String(+a*100+Number(b||0)))
    .replace(/\b([1-5]) (\d{2})\b/g,'$1$2').replace(/\b([2-9])(iron|wood|hybrid)\b/g,'$1 $2')
    .replace(/^(?:and then|then|and) /,'').trim();
}
function alias(raw,club){
  const phrase=normalize(raw);
  if(!/^[a-z][a-z ]{1,31}$/.test(phrase)||clubs.has(phrase)||!Object.hasOwn(vocabulary,club)||
    /\b(?:no|not|never|maybe|dont|stop|cancel|undo|hit|shot|score|par|bogey|chip|putt|penalty|hole|what|how|should|if|or|and)\b/.test(phrase))
    throw Error('Use a unique club nickname with letters only, such as big stick.');
  return {phrase,club};
}
function clubFor(s,state){
  if(clubs.has(s))return clubs.get(s);
  const loft=s.match(/^([456]\d)(?: degrees?|°)(?: wedge)?$/);
  if(loft)return loft[1]+'°';
  if(Array.isArray(state.shotAliases))for(const entry of state.shotAliases.slice(0,50)){
    try{const a=alias(entry.phrase,entry.club);if(a.phrase===s)return a.club;}catch{}
  }
  return null;
}
function tally(h={}){
  const shots=h.shots||[],count=pattern=>shots.filter(s=>pattern.test(s.club)||pattern.test(s.swing)).length;
  return shots.length+Math.max(0,Number(h.putts||0)-count(/putt/i))+
    Math.max(0,Number(h.chips||0)-count(/chip/i))+Number(h.penalties||0);
}
function yardage(r,h){
  const card=r.courseCard,printed=card?.holes?.find(p=>+p.number===+h.hole)?.yardage;
  return printed>0?Math.round(printed/(card.units==='m' ? 0.9144 : 1)):null;
}
function parse(raw,state){
  const r=state.rounds?.find(r=>r.id===state.active?.roundId);
  if(!r||state.active.mode!=='round'||/\d\.\d/.test(raw))return null;
  let s=normalize(raw),hole=Number(state.active.hole);
  if(/\b(?:maybe|not|never|should|could|would|if|think|probably|might|practice|provisional|yesterday|mulligan|don't|didn't)\b/.test(s))return null;
  const prefix=s.match(/^(?:on )?hole (\d+) (.+)$/);
  if(prefix){hole=Number(prefix[1]);s=prefix[2];}
  if(!hole||hole>+r.holes)return null;
  const h=r.holeData?.find(h=>+h.hole===hole)||{hole};
  const plan=(message,ops,tracking)=>({message,operations:ops.map(op=>({hole,...op})),needsReview:false,tracking});
  const review=message=>({message,operations:[],needsReview:true});
  const detail=(fields,tracking)=>plan('Hole '+hole+' updated.',[{type:'hole',...fields}],{hole,...tracking});
  if(/^(?:how many (?:shots|strokes)(?: have i (?:hit|taken))?|what am i lying)(?: on this hole)?[?]?$/.test(s))
    return plan('Hole '+hole+' has '+tally(h)+' logged strokes.',[]);
  if(raw.includes('?'))return null;
  if(/^(?:i )?(?:doubled|tripled|quadrupled)(?: (?:this|that|the) hole)?$/.test(s)){
    const last=[...(state.notes||[])].reverse().find(n=>n.roundId===r.id&&n.kind==='saved'&&!n.undone);
    if(!prefix&&last?.completedHole&&/that hole/.test(s))return review('Which hole did you mean?');
    return plan('Hole result recorded.',[{type:'hole',relativeScore:s.includes('quadrupled')?4:s.includes('tripled')?3:2}]);
  }
  const correction=s.match(/^(?:actually |correction )?(?:that (?:shot|drive)|my (?:last shot|drive)) (?:was|went) (\d+)(?: yards?)?$/);
  if(correction){
    const shot=/drive/.test(s)?h.shots?.find(x=>/driver/i.test(x.club)):h.shots?.at(-1);
    if(!shot||+correction[1]<1||+correction[1]>600)return review('Which shot and distance should I update?');
    return plan('Distance corrected.',[{type:'correct_shot',shotId:shot.id,total:+correction[1]}],{hole,correct:shot.id});
  }
  if(/^(?:this is a |it is a |it's a )?dog ?leg(?: left| right)?$/.test(s))return detail({},{dogleg:true});
  if(h.score!=null&&!h.scorePending){
    if(/^(?:i )?(?:just )?hit (?:my |a |an )?(?:driver|[2-9] (?:iron|wood|hybrid))\b/.test(s))
      return review('This hole already has a final score. Which hole is this shot for?');
    return null;
  }
  if(/^(?:i )?(?:took |take )?(?:a )?(?:free )?drop$/.test(s))return review('Was that a penalty stroke or free relief?');
  let m=s.match(/^(?:i )?(?:took |take |add |had )?(?:a |an |(1|2) )?(?:penalty(?: strokes?| shots?| drop)?|penalties|stroke penalty)$/);
  if(m&&h.plannedClub)return review('Confirm the swing or undo the club selection before adding a penalty.');
  if(m)return detail({penalties:Number(h.penalties||0)+Number(m[1]||1)},{stop:true});
  if(/^(?:i )?(?:hit (?:the )?fairway|fairway hit|missed (?:the )?fairway(?: left| right)?)$/.test(s))
    return detail({fir:s.includes('missed')?s.match(/left|right/)?.[0]||'no':'yes'},{});
  if(/^(?:i )?(?:hit|missed) (?:the )?green in regulation$/.test(s))return detail({gir:s.includes('missed')?'no':'yes'},{});
  const dogleg=/\bdog ?leg\b/.test(s);
  s=s.replace(/^(?:on (?:a |this )?)?dog ?leg(?: left| right)? /,'').replace(/ (?:on (?:a |this )?)?dog ?leg(?: left| right)?$/,'');
  s=s.replace(/^(?:(?:this|the) hole is |(?:i have|i've got|i got) )(\d+) (?:yards?|yds?)(?=$| (?:and |so |i |i'm |hitting |going ))/,'$1 left');
  const remaining=s.match(/^(?:(?:i have|i've got|i got|i am|i'm|im|there's|now|from|my next shot is) )?(\d+)(?: (?:yards?|yds?))? (?:left|remaining|in|out|away|to go|(?:to|from) (?:the )?(?:flag|pin|hole|green))(?: (?:to|from) (?:the )?(?:flag|pin|hole|green))?(?: |$)/);
  let yards=null;
  if(remaining){
    yards=+remaining[1];
    if(!yards||yards>1500)return review('How many yards remain to the flag?');
    s=s.slice(remaining[0].length).replace(/^(?:and then |and |then |so )/,'');
  }
  // Dictating a measured drive in distance-first order is still a single swing.
  s=s.replace(/^(?:i )?(?:just )?hit (?:a )?(\d+) yards? drive$/,'hit driver $1 yards');
  const pending=h.plannedClub;
  const ops=[];
  // A declaration alone is a selection. A new ball position or a stated swing confirms it once.
  if(pending&&yards!=null&&yards!==(h.ballYards??(!h.shots?.length?yardage(r,h):null)))ops.push({type:'shot',club:pending.club,swing:pending.swing});
  const track={hole,yards,dogleg,confirm:ops.length};
  const finish=()=>track.stop&&pending&&!track.confirm?review('Did you hit the selected club? Confirm the shot or undo the selection first.'):plan('Hole '+hole+' updated.',ops.length?ops:[{type:'hole'}],track);
  if(!s&&yards!=null)return finish();
  m=s.match(/^(?:i )?(?:had |took |made |hit |just )?(?:(\d+) |a |another )?(putt(?:ed|s)?|chips?|chipped(?: it)?(?: on(?: the green)?| in)?)$/);
  if(m){
    const key=m[2].startsWith('putt')?'putts':'chips',n=Number(m[1]||1);
    if(n>10||!n)return review('How many '+key+' should I record?');
    const amount=m[1]&&!/another/.test(s)?n:Number(h[key]||0)+n;
    ops.push({type:'hole',[key]:amount});track.stop=true;
    return finish();
  }
  // A selection followed immediately by the actual swing in one dictation counts once.
  const combined=s.match(/^(?:i'm|i am) (?:going to hit|hitting) (?:my )?(.+?) (?:and )?(?:then )?i hit (?:my )?(.+)$/);
  if(combined&&clubFor(combined[1],state)&&clubFor(combined[1],state)===clubFor(combined[2],state))s=combined[2];
  const intention=/^(?:i(?:'m| am) (?:going to|gonna|about to) (?:hit|play|use)|i(?:'m| am) (?:hitting|playing|using|going with)|i'll (?:hit|play|use)|going to hit|hitting|taking|using|switch to) /.exec(s);
  if(intention)s=s.slice(intention[0].length);
  else s=s.replace(/^(?:i )?(?:just )?(?:hit|played|used|log|record|took) /,'');
  s=s.replace(/^(?:a|an|the|my) /,'');
  let swing='Full';
  for(const [pattern,name] of [[/^(?:punch(?:ed)?(?: out)?|recovery)(?: shot)?/,'Recovery'],[/^(?:bunker shot|sand shot)/,'Bunker'],[/^pitch(?:ed| shot)?\b/,'Pitch'],[/^half swing/,'Partial']]){
    const match=s.match(pattern);if(match){swing=name;s=s.slice(match[0].length).replace(/^ (?:with )?(?:my |a )?/,'');break;}
  }
  const distance=s.match(/ (\d+)(?: yards?| yds?)?$/);
  if(distance)s=s.slice(0,distance.index);
  const club=s?clubFor(s,state):swing!=='Full'?swing:null;
  if(!club)return null;
  // Repeating the selected club with its starting distance is one swing.
  if(track.confirm&&club===pending.club&&h.ballYards==null&&!h.shots?.length){
    ops.length=0;track.confirm=0;
  }
  if(club==='Putter'){
    if(distance||intention)return null;
    ops.push({type:'hole',putts:Number(h.putts||0)+1});track.stop=true;return finish();
  }
  if(intention){
    if(distance)return review('Is that your target distance or the distance the ball went?');
    track.select={club,swing};
  }else{
    if(distance&&(+distance[1]<1||+distance[1]>600))return review('How far did the ball go?');
    ops.push({type:'shot',club,swing,...(distance?{total:+distance[1]}:{})});
  }
  return finish();
}
function reliableFix(fix,now){
  return !!fix&&core.coordinate(fix.point)&&Number.isFinite(fix.accuracy)&&fix.accuracy>0&&fix.accuracy<=5&&
    Number.isFinite(fix.timestamp)&&now-fix.timestamp>=0&&now-fix.timestamp<10000;
}
function apply(base,plan,meta,{fix,positions,now=Date.now()}={}){
  const after=core.applyPlan(base,plan,meta);
  if(base.appliedRequests?.includes(meta.requestId))return after;
  const r=after.rounds.find(x=>x.id===base.active?.roundId);
  if(!r)return after;
  const t=plan.tracking;
  // Explicit totals from existing recap grammar are separate from inferred distances.
  for(const op of plan.operations){
    const h=r.holeData?.find(x=>+x.hole===Number(op.hole));
    if(!h)continue;
    if(op.type==='hole'&&(op.score!=null||op.relativeScore!=null)){
      delete h.plannedClub;delete h.ballYards;
    }
    if(!t&&op.type==='shot'){delete h.ballYards;delete h.plannedClub;}
  }
  if(!t)return after;
  const h=r.holeData.find(x=>+x.hole===t.hole);
  const shots=h.shots||[],added=plan.operations.filter(x=>x.type==='shot').length;
  const old=shots.length-added;
  if(t.correct){
    const shot=shots.find(x=>x.id===t.correct);shot.distanceSource='reported';
    delete shot.estimatedYards;delete shot.gpsYards;delete shot.gpsAccuracy;
    return after;
  }
  if(t.dogleg){
    h.dogleg=true;
    for(const shot of shots)if(shot.estimatedYards!=null){delete shot.estimatedYards;shot.distanceSource='unknown';}
  }
  const good=reliableFix(fix,now)&&positions;
  function resolve(shot){
    if(!shot||shot.distanceSource!=='pending')return;
    const start=positions?.get(shot.id);
    if(good&&start&&!(t.stop&&t.yards==null)){
      const d=Math.round(core.distance(start.point,fix.point));
      if(d>=30&&d<=600){
        shot.gpsYards=d;shot.gpsAccuracy=[start.accuracy,fix.accuracy];shot.distanceSource='gps';return;
      }
    }
    const d=shot.fromYards-t.yards;
    if(!h.dogleg&&shot.swing==='Full'&&t.yards!=null&&d>0&&d<=600){
      shot.estimatedYards=d;shot.distanceSource='remaining';
    }else shot.distanceSource='unknown';
  }
  function record(index,position){
    const shot=shots[index];
    shot.distanceSource=shot.total!=null?'reported':'pending';
    shot.fromYards=h.ballYards??(index===0&&!h.chips&&!h.putts&&!h.penalties?yardage(r,h):null);
    if(position&&positions)positions.set(shot.id,position);
    delete h.ballYards;delete h.plannedClub;
  }
  if(t.confirm)record(old,positions?.get(h.plannedClub?.id));
  const next=old+(t.confirm||0);
  if(t.yards!=null||added>Number(t.confirm||0)||t.stop){
    const previous=shots[next-1];
    if(t.stop&&t.yards==null&&plan.operations.some(o=>o.penalties!=null)){
      if(previous?.distanceSource==='pending')previous.distanceSource='unknown';
    }else resolve(previous);
    if(t.yards!=null)h.ballYards=t.yards;
  }
  if(t.select){
    h.plannedClub={...t.select,id:meta.requestId};
    if(good)positions.set(meta.requestId,fix);
  }
  if(added>Number(t.confirm||0))record(next,good?fix:null);
  if(t.stop){delete h.ballYards;delete h.plannedClub;}
  return core.validateState(after);
}
function label(s){
  return s.total!=null?s.total+' yd reported':s.gpsYards!=null?s.gpsYards+' yd GPS':
    s.estimatedYards!=null?s.estimatedYards+' yd estimated':s.carry!=null?s.carry+' yd carry':
    s.distanceSource==='pending'?'distance pending':'distance unknown';
}
root.ScratchShots={normalize,alias,vocabulary,clubFor,parse,tally,reliableFix,apply,label};
if(typeof module!=='undefined')module.exports=root.ScratchShots;
})(globalThis);
