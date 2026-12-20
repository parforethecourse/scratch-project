/* Shared deterministic validation, statistics and geometry. No network or DOM access. */
(function(root){
'use strict';
const clone=x=>JSON.parse(JSON.stringify(x));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,100}$/.test(x);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const optional=x=>x===null||x===undefined||x==='';
function number(x,min=0,max=100000,integer=false){if(optional(x))return; if(typeof x!=='number'&&!(typeof x==='string'&&/^-?\d+(?:\.\d+)?$/.test(x))||!finite(Number(x))||Number(x)<min||Number(x)>max||integer&&!Number.isInteger(Number(x)))throw Error('Invalid numeric value.');}
function text(x,max=4000){if(typeof x!=='string'||x.length>max)throw Error('Invalid text value.');return x;}
function coordinate(p){return Array.isArray(p)&&p.length===2&&finite(p[0])&&finite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90;}
function unique(records){const ids=new Set();for(const r of records){if(!object(r)||!id(r.id)||ids.has(r.id))throw Error('Invalid or duplicate record ID.');ids.add(r.id);}}
function resolveRoundScores(r){for(const h of Array.isArray(r.holeData)?r.holeData:[]){if(h.relativeScore==null)continue;number(h.relativeScore,-3,4,true);number(h.reportedScore,1,30,true);const par=h.par??r.courseCard?.holes?.find(c=>Number(c.number)===Number(h.hole))?.par;if(par==null){h.scorePending='course';delete h.score;continue;}number(par,3,6,true);const calculated=Number(par)+Number(h.relativeScore);if(calculated<1||calculated>30||h.reportedScore!=null&&Number(h.reportedScore)!==calculated||h.putts!=null&&Number(h.putts)>calculated){h.scorePending='review';h.scoreConflict={reported:h.reportedScore??null,calculated};delete h.score;continue;}h.par=Number(par);h.score=calculated;delete h.scorePending;delete h.scoreConflict;}return r;}
function validateState(value){
 if(!object(value))throw Error('Invalid backup.');const x=clone(value);
 for(const k of ['rounds','practice','notes']){if(!Array.isArray(x[k])||x[k].length>50000)throw Error('Invalid '+k);unique(x[k]);for(const r of x[k])if(typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error('Invalid date.');}
 x.practiceSessions??=[];unique(x.practiceSessions);
 for(const r of x.rounds){if(r.timing!=null){if(!object(r.timing)||r.timing.version!==1||typeof r.timing.startedAt!=='string'||typeof r.timing.lastActivityAt!=='string'||!Number.isFinite(Date.parse(r.timing.startedAt))||!Number.isFinite(Date.parse(r.timing.lastActivityAt))||Date.parse(r.timing.lastActivityAt)<Date.parse(r.timing.startedAt)||r.timing.closedAt!=null&&!Number.isFinite(Date.parse(r.timing.closedAt)))throw Error('Invalid round timing.');}resolveRoundScores(r);text(r.course,300);if(![9,18].includes(+r.holes))throw Error('Round must have 9 or 18 holes.');if(r.tees!=null)text(r.tees,100);for(const k of ['score','par','putts','chips','penalties','fir','fairways','gir'])number(r[k],0,1000,true);if(r.fir!==undefined&&r.fairways!==undefined&&+r.fir>+r.fairways)throw Error('Fairway count exceeds opportunities.');
  if(r.holeData!=null){if(!Array.isArray(r.holeData))throw Error('Invalid holes.');const holes=new Set();for(const h of r.holeData){if(!object(h))throw Error('Invalid hole.');number(h.hole,1,+r.holes,true);if(optional(h.hole)||holes.has(+h.hole))throw Error('Duplicate/invalid hole.');holes.add(+h.hole);for(const k of ['score','putts','chips','penalties','bunker','recovery'])number(h[k],0,100,true);number(h.par,3,6,true);if(!optional(h.score)&&+h.putts>+h.score)throw Error('Putts exceed score.');if(h.notes!=null)text(h.notes,100000);if(h.shots){unique(h.shots);for(const s of h.shots)validateShot(s);}}}
  if(r.scorecard&&!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.scorecard))throw Error('Invalid scorecard image.');
 }
 for(const p of x.practice){if(p.club!=null)text(p.club,100);number(p.shots,1,100000,true);for(const k of ['carry','total','ballSpeed','swingSpeed','spin','smash'])number(p[k]);number(p.launch,-90,90);if(p.sessionId!=null&&!id(p.sessionId))throw Error('Invalid session link.');}
 for(const p of x.practiceSessions){text(p.title,300);if(typeof p.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!object(p.clubReps)||!Array.isArray(p.drills)||!Array.isArray(p.notes))throw Error('Invalid practice session.');number(p.rangeTotal,0,100000,true);for(const [club,n] of Object.entries(p.clubReps)){text(club,100);number(n,0,100000,true);}for(const d of p.drills){if(!object(d)||!['Putting','Chipping','Bunker'].includes(d.kind))throw Error('Invalid drill.');number(d.attempts,1,100000,true);if(optional(d.attempts))throw Error('Drill requires attempts.');number(d.success,0,+d.attempts,true);number(d.distance);number(d.radius);if(!['ft','yd'].includes(d.unit))throw Error('Invalid drill unit.');}p.notes.forEach(n=>text(n,100000));}
 for(const n of x.notes){text(n.notes,100000);if(n.result!=null)text(n.result,100000);}
 if(x.active){if(!object(x.active))throw Error('Invalid active session.');if(x.active.mode==='round'){const r=x.rounds.find(r=>r.id===x.active.roundId);if(!r)throw Error('Active round missing.');number(x.active.hole,1,+r.holes,true);}else if(x.active.mode==='practice'){if(!x.practiceSessions.some(p=>p.id===x.active.practiceId))throw Error('Active practice missing.');}else throw Error('Invalid active mode.');}
 x.clubs??=[];if(!Array.isArray(x.clubs)||x.clubs.length>100)throw Error('Invalid bag.');unique(x.clubs);
 const slots=new Set();for(const c of x.clubs){for(const k of ['name','brand']){text(c[k],100);if(!c[k].trim())throw Error('Club name and brand required.');}if(slots.has(c.name.toLowerCase()))throw Error('Use a distinct club name for each bag slot.');slots.add(c.name.toLowerCase());number(c.loft,0,90);if(optional(c.loft)&&c.name.toLowerCase()!=='putter')throw Error('Club loft required.');for(const k of ['model','grip','shaft','mods'])if(c[k]!=null)text(c[k],k==='mods'?1000:200);if(c.updatedAt!=null&&!/^\d{4}-\d{2}-\d{2}$/.test(c.updatedAt))throw Error('Invalid club update date.');}
 x.courses??=[];unique(x.courses);x.courses.forEach(c=>{validateCourse(c);if(c.aliases!=null){if(!Array.isArray(c.aliases)||c.aliases.length>100)throw Error('Invalid course aliases.');c.aliases.forEach(a=>text(a,300));}if(c.cardCandidates!=null){if(!Array.isArray(c.cardCandidates)||c.cardCandidates.length>12)throw Error('Invalid extracted tee candidates.');unique(c.cardCandidates);c.cardCandidates.forEach(validateCourseCard);}if(c.cards!=null){if(!Array.isArray(c.cards)||c.cards.length>100)throw Error('Invalid course cards.');unique(c.cards);c.cards.forEach(validateCourseCard);}if(c.preferredCardId!=null&&!id(c.preferredCardId))throw Error('Invalid preferred card.');});
 for(const r of x.rounds)if(r.courseCard!=null)validateCourseCard(r.courseCard);
 x.roundPlans??=[];if(!Array.isArray(x.roundPlans)||x.roundPlans.length>5000)throw Error('Invalid planned rounds.');unique(x.roundPlans);for(const p of x.roundPlans){text(p.course,300);text(p.tees,100);if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||![9,18].includes(Number(p.holes)))throw Error('Invalid planned round.');if(!Number.isInteger(p.hole)||p.hole<1||p.hole>Number(p.holes))throw Error('Invalid planned hole.');if(p.startedRoundId!=null&&!id(p.startedRoundId))throw Error('Invalid planned round link.');if(p.card!=null)validateCourseCard(p.card);if(p.courseId!=null&&!id(p.courseId))throw Error('Invalid planned course.');}
 x.appliedRequests??=[];if(!Array.isArray(x.appliedRequests)||x.appliedRequests.some(r=>!id(r)))throw Error('Invalid request history.');
 if(x.goals!=null){if(!object(x.goals))throw Error('Invalid goals.');Object.values(x.goals).forEach(n=>number(n,0,100000,true));}
 return x;
}
function validateShot(s){if(!object(s)||!id(s.id))throw Error('Invalid shot.');for(const k of ['carry','total','target','proximity'])number(s[k]);for(const k of ['club','lie','result','source','swing'])if(s[k]!=null)text(s[k],100);for(const k of ['start','end'])if(s[k]!=null&&!coordinate(s[k]))throw Error('Invalid shot location.');}
function validateCourseCard(c){if(!object(c)||!id(c.id))throw Error('Invalid course card.');text(c.teeName,100);if(!c.teeName.trim()||!['yd','m'].includes(c.units)||![9,18].includes(Number(c.holeCount))||!Array.isArray(c.holes)||c.holes.length>18)throw Error('Invalid tee card.');text(c.source,300);if(!/^\d{4}-\d{2}-\d{2}$/.test(c.reviewedAt||''))throw Error('Card review date required.');number(c.rating,30,100);number(c.slope,55,155,true);const seen=new Set();for(const h of c.holes){if(!object(h)||!Number.isInteger(h.number)||h.number<1||h.number>Number(c.holeCount)||seen.has(h.number))throw Error('Invalid card hole.');seen.add(h.number);number(h.par,3,6,true);number(h.yardage,1,1500,true);number(h.strokeIndex,1,18,true);}return c;}
function validateCourse(c){text(c.name,300);if(!Array.isArray(c.holes)||c.holes.length>36)throw Error('Invalid course holes.');text(c.source,1000);if(c.verified!==true)throw Error('Only explicitly reviewed course data can be used.');if(!/^\d{4}-\d{2}-\d{2}$/.test(c.verifiedAt||''))throw Error('Course verification date required.');const seen=new Set();for(const h of c.holes){number(h.number,1,36,true);if(optional(h.number)||seen.has(h.number))throw Error('Duplicate/invalid course hole.');seen.add(h.number);number(h.par,3,6,true);for(const k of ['tee','center'])if(h[k]!=null&&!coordinate(h[k]))throw Error('Invalid course coordinates.');for(const k of ['green','fairway','line'])if(h[k]!=null&&(!Array.isArray(h[k])||h[k].length>10000||h[k].some(p=>!coordinate(p))))throw Error('Invalid course geometry.');if(h.green&&h.green.length<3)throw Error('Green polygon needs at least 3 points.');for(const f of h.features||[]){text(f.name,100);if(!Array.isArray(f.polygon)||f.polygon.length<3||f.polygon.some(p=>!coordinate(p)))throw Error('Invalid hazard polygon.');}}return c;}
function distance(a,b){if(!coordinate(a)||!coordinate(b))throw Error('Valid [longitude, latitude] coordinates required.');const rad=Math.PI/180,lat1=a[1]*rad,lat2=b[1]*rad,dlat=lat2-lat1,dlon=(b[0]-a[0])*rad;const h=Math.sin(dlat/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin(dlon/2)**2;return 6371008.8*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)))/0.9144;}
function localXY(p,origin){const r=Math.PI/180;return [(p[0]-origin[0])*r*Math.cos(origin[1]*r)*6371008.8/0.9144,(p[1]-origin[1])*r*6371008.8/0.9144];}
function rayPolygon(origin,target,polygon){if(!coordinate(origin)||!coordinate(target)||polygon.length<3||polygon.some(p=>!coordinate(p)))throw Error('Invalid geometry.');let v=localXY(target,origin),len=Math.hypot(...v);if(len<.01)return null;v=v.map(x=>x/len);const pts=polygon.map(p=>localXY(p,origin)),cross=(a,b)=>a[0]*b[1]-a[1]*b[0],hits=[];let inside=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[j],b=pts[i];if((a[1]>0)!==(b[1]>0)&&0<(b[0]-a[0])*(-a[1])/(b[1]-a[1])+a[0])inside=!inside;const w=[b[0]-a[0],b[1]-a[1]],den=cross(v,w);if(Math.abs(den)<1e-10)continue;const t=cross(a,w)/den,u=cross(a,v)/den;if(t>=0&&u>=0&&u<=1)hits.push(t);}hits.sort((a,b)=>a-b);const distinct=hits.filter((x,i)=>i===0||Math.abs(x-hits[i-1])>.01);if(!distinct.length)return null;return {near:inside?0:distinct[0],far:distinct.at(-1),inside};}
function quantile(xs,p){const a=xs.filter(finite).sort((a,b)=>a-b);if(!a.length)return null;const i=(a.length-1)*p,j=Math.floor(i);return a[j]+(a[Math.ceil(i)]-a[j])*(i-j);}
function clubProfile(records,club){const a=records.filter(r=>r.club===club&&Number(r.shots)===1&&['SC4 Pro','Launch monitor','Measured'].includes(r.source)&&(!r.swing||r.swing==='Full')&&!optional(r.carry)).map(r=>Number(r.carry)).filter(x=>finite(x)&&x>0);const avg=a.length?a.reduce((x,y)=>x+y,0)/a.length:null;return {n:a.length,mean:avg,median:quantile(a,.5),reliable:quantile(a,.2),sd:a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-avg)**2,0)/(a.length-1)):null};}
// Product readiness rule, not a statistical accuracy guarantee. Use measured full-shot carry only.
const ADVICE_MIN_SHOTS=20,ADVICE_MIN_DATES=3,ADVICE_WINDOW_DAYS=180;
function adviceProfile(state,club,now=Date.now()){
 const isPutter=club.trim().toLowerCase()==='putter',config=(state.clubs||[]).find(c=>c.name===club),cutoff=new Date(now-ADVICE_WINDOW_DAYS*86400000).toISOString().slice(0,10),today=new Date(now).toISOString().slice(0,10);
 const records=(state.practice||[]).filter(r=>r.club===club&&r.date>=cutoff&&r.date<=today&&(!config?.updatedAt||r.date>config.updatedAt||r.date===config.updatedAt&&r.equipmentId===config.equipmentId));
 const measured=records.filter(r=>Number(r.shots)===1&&['SC4 Pro','Launch monitor','Measured'].includes(r.source)&&r.swing==='Full'&&!optional(r.carry)&&finite(Number(r.carry))&&Number(r.carry)>0);
 const p=clubProfile(measured,club),dates=new Set(measured.map(r=>r.date)).size;
 const ready=!isPutter&&!!config&&p.n>=ADVICE_MIN_SHOTS&&dates>=ADVICE_MIN_DATES&&p.mean>0&&p.sd/p.mean<=.25;
 const reason=isPutter?'Putting uses putt counts and distances, not a full-swing carry baseline.':!config?'Add this club in My Bag.':p.n<ADVICE_MIN_SHOTS||dates<ADVICE_MIN_DATES?`Building a baseline: ${p.n}/${ADVICE_MIN_SHOTS} measured full shots, ${dates}/${ADVICE_MIN_DATES} practice dates.`:!ready?'Carry varies too widely for a club recommendation.':'Enough data for a cautious carry comparison; no accuracy guarantee.';
 const mid=Math.floor(measured.length/2),ordered=[...measured].sort((a,b)=>a.date.localeCompare(b.date));
 const earlier=clubProfile(ordered.slice(0,mid),club),recent=clubProfile(ordered.slice(mid),club);
 return {...p,dates,ready,reason,change:ready&&earlier.n>=10&&recent.n>=10?recent.median-earlier.median:null};
}
function isGolfQuestion(raw){raw=raw.replace(/[’‘]/g,"'");return /\?|\b(?:ready to (?:hit|play)|(?:i am|i'm|im)\s+\d+(?:\.\d+)?\s*(?:yards?|yd)?\s+(?:from|to)|what (?:club|should|was|is)|how (?:far|should|did|can)|where (?:am|should)|can i|should i|give me advice|recommend|advice|best way|lay up|cut the corner)\b/i.test(raw);}
function golfReply(raw,state,context={},now=Date.now()){
 raw=raw.replace(/[’‘]/g,"'");
 const active=(state.rounds||[]).find(r=>r.id===state.active?.roundId),hole=Number(context.hole||state.active?.hole),prefix=active?`${active.course}${active.tees?' · '+active.tees+' tees':''} · hole ${hole}. `:'';
 if(/where am i|what (?:hole|course) (?:am|is)/i.test(raw))return prefix||'Tell me your course, tees and hole first.';
 if(/last hole|last score/i.test(raw)){const h=active?.holeData?.find(h=>+h.hole===hole-1);return h?.score!=null?`Hole ${hole-1}: ${h.score} strokes.`:'No score is recorded for the previous hole.';}
 const strategic=!/how far|distance to|yardage/i.test(raw);
 if(/cut the corner|best way|lay up|where should/i.test(raw))return prefix+'I cannot establish a safe line, landing zone or tree clearance from the available mapping. Ask for a measured carry comparison instead.';
 const explicit=raw.match(/\b(\d+(?:\.\d+)?)\s*(?:yards?|yd)\b/i)||raw.match(/\b(?:i am|i'm|im)\s+(\d+(?:\.\d+)?)\s+(?:from|to)\s+(?:the\s+)?(?:flag|pin|green)\b/i);let target=explicit?Number(explicit[1]):null,geometry=false;
 const course=(state.courses||[]).find(c=>c.id===(context.courseId||active?.courseMapId))||(state.courses||[]).find(c=>c.name.toLowerCase()===active?.course?.toLowerCase());
 if(target==null&&course&&context.location){try{validateCourse(course);const h=course.holes.find(h=>+h.number===hole),l=context.location,point=[l.longitude,l.latitude];if(h?.center&&coordinate(point)&&finite(l.accuracy)&&l.accuracy>=0&&l.accuracy<=30&&finite(l.timestamp)&&now-l.timestamp<=60000&&l.timestamp<=now+5000){target=distance(point,h.center);if(target>3000)return prefix+'Your location is too far from the selected green. Check the course and hole.';geometry=true;if(/water|bunker|hazard/i.test(raw)){const edges=(h.features||[]).filter(f=>/bunker/i.test(raw)?f.kind==='bunker':/water/i.test(raw)?f.kind==='water':true).map(f=>({name:f.name,edges:rayPolygon(point,h.center,f.polygon)})).filter(x=>x.edges).sort((a,b)=>a.edges.near-b.edges.near)[0];return edges?`${prefix}${edges.name}: ${Math.round(edges.edges.near)} yards near, ${Math.round(edges.edges.far)} far along the line to green center. Horizontal distance only.`:prefix+'No verified hazard crosses the mapped line; other hazards may be unmapped.';}}}catch{}}
 const yardage=target!=null?`${Math.round(target)} yards ${geometry?'to the mapped green center (not the flag)':'as you reported'}. `:'';
 if(!strategic)return target!=null?`${prefix}${yardage}Horizontal distance only.`:prefix+'A recent GPS position and reviewed hole geometry are needed. Tell me a measured target distance instead; I will not invent yardages.';
 if(context.competition!==false)return prefix+yardage+'Club and strategy advice is disabled in competition mode. Logging and basic distances are available.';
 if(target==null&&/ready to (?:hit|play)/i.test(raw))return prefix+'I need a recent GPS fix and a mapped center for this hole. Enable GPS and select your course and hole, or tell me your measured distance to the flag. No shot has been logged.';
 const profiles=(state.clubs||[]).filter(c=>c.name.trim().toLowerCase()!=='putter').map(c=>({club:c.name,...adviceProfile(state,c.name,now)})),ready=profiles.filter(p=>p.ready);
 if(!ready.length)return prefix+yardage+`Not enough measured club data for personalized advice. Add your clubs in My Bag, then record at least ${ADVICE_MIN_SHOTS} full measured shots per club across ${ADVICE_MIN_DATES} dates in the last ${ADVICE_WINDOW_DAYS} days. Estimates and group averages do not qualify.`;
 if(target==null)return prefix+'Tell me your measured target distance, or enable GPS with reviewed course mapping. '+ready.map(p=>`${p.club}: median ${Math.round(p.median)} yd, 20th-percentile ${Math.round(p.reliable)} yd (${p.n} shots / ${p.dates} dates)${p.change==null?'':`, recent half median ${p.change>=0?'+':''}${Math.round(p.change)} yd`}`).join('; ')+'. This is range carry evidence, not a guaranteed on-course result.';
 const p=ready.filter(p=>p.reliable>=target).sort((a,b)=>a.reliable-b.reliable)[0];
 return prefix+(p?`For ${Math.round(target)} yards ${geometry?'to mapped green center':'you reported'}, compare ${p.club}: median ${Math.round(p.median)} yd, 20th-percentile carry ${Math.round(p.reliable)} yd from ${p.n} shots across ${p.dates} dates.`:`No qualified club has a 20th-percentile carry covering ${Math.round(target)} yards.`)+' Range carry comparison only; wind, lie, elevation and a clear line are not established. Never infer tree clearance from horizontal distance.';
}
const TYPES=['start_round','move_hole','hole','shot','correct_shot','start_practice','range','drill','correct_drill','note','end'];
const fields={start_round:['course','tees','holes','hole'],move_hole:['hole'],hole:['hole','par','score','relativeScore','putts','chips','penalties','fir','gir'],shot:['hole','club','carry','total','target','proximity','lie','result','swing'],correct_shot:['hole','shotId','club','carry','total','target','proximity','result'],start_practice:['title'],range:['total','club','count','additional'],drill:['kind','attempts','success','distance','unit','radius'],correct_drill:['drillId','kind','attempts','success','distance','unit','radius'],note:['text'],end:[]};
function validatePlan(plan){if(!object(plan)||!Array.isArray(plan.operations)||plan.operations.length>30||typeof plan.needsReview!=='boolean')throw Error('Invalid AI response.');text(plan.message,2000);for(const op of plan.operations){if(!object(op)||!TYPES.includes(op.type))throw Error('Unknown action.');for(const k of Object.keys(op))if(k!=='type'&&!fields[op.type].includes(k))throw Error('Unsupported action field: '+k);for(const k of ['hole','holes','par','score','putts','chips','penalties','total','count','attempts','success'])number(op[k],0,100000,k!=='total'||op.type==='range');for(const k of ['carry','target','proximity','distance','radius'])number(op[k]);if(op.type==='hole'&&op.score!=null)number(op.score,1,30,true);number(op.relativeScore,-3,4,true);if(op.hole!=null)number(op.hole,1,18,true);if(op.holes!=null&&![9,18].includes(op.holes))throw Error('Invalid round length.');if(op.par!=null)number(op.par,3,6,true);for(const k of ['course','tees','title','club','lie','result','swing','text','shotId','drillId'])if(op[k]!=null)text(op[k],k==='text'?4000:300);if(op.fir!=null&&!['yes','no','left','right','short','long','na'].includes(op.fir))throw Error('Invalid fairway result.');if(op.gir!=null&&!['yes','no'].includes(op.gir))throw Error('Invalid GIR.');if(op.unit!=null&&!['yd','ft'].includes(op.unit))throw Error('Invalid units.');if(op.kind!=null&&!['Putting','Chipping','Bunker'].includes(op.kind))throw Error('Invalid drill.');if(op.additional!=null&&typeof op.additional!=='boolean')throw Error('Invalid addition flag.');}return plan;}
// Reject score writes unsupported by this utterance; schema validity alone is insufficient.
// Only a complete, bounded recap grammar can supply an arithmetic score without
// the score number itself being spoken. Distances never contribute to strokes.
// Use one club vocabulary for single shots, shot lists and spoken recaps.
const clubPattern='(?:(?:mini )?driver|(?:[1-9]|1[01])[ -]?(?:iron|wood|hybrid)|(?:(?:pitching|approach|gap|sand|lob|[4-6][0-9][ -]degree) )?wedge)';
const listedShot=new RegExp('^('+clubPattern+')(?: (\\d+(?:\\.\\d+)?)(?: (?:yards?|yds?))?)?$');
// Only a complete assertion can supply a one-stroke score.
function aceResult(raw){
 const s=String(raw).toLowerCase().trim().replace(/[.!]+$/,'').replace(/[‐‑–—-]/g,' ').replace(/\s+/g,' ');
 const m=s.match(/^(?:(?:on )?hole (\w+)[, ]+)?i (?:just )?(?:made|got|had|scored|shot|hit) (?:an? )?(?:ace|hole in (?:one|1))(?: on hole (\w+))?$/);
 if(!m||m[1]&&m[2])return null;
 const name=m[1]||m[2];
 const hole=name?Number(name)||'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen'.split(' ').indexOf(name):null;
 return name&&!(hole>=1&&hole<=18)?null:{hole};
}
function mentionsAce(raw){
 return /\b(?:aces?|aced|hole[ ‐‑–—-]+in[ ‐‑–—-]+(?:one|1))\b/i.test(raw);
}
// Accept only fully accounted components, in order, from this utterance.
// The green/fringe count already includes the tee stroke. Never count it twice.
function strokeComponents(raw){
 const words='zero one two three four five six seven eight nine ten'.split(' ');
 const text=String(raw).toLowerCase().trim().replace(/[.!]+$/,'')
  .replace(/\b[a-z]+\b/g,w=>words.includes(w)?String(words.indexOf(w)):w)
  .replace(/[,;.]|\band\b/g,' ').replace(/\s+/g,' ').trim();
 const m=text.match(/^(?:(?:i )?(?:reached|hit|got to) (?:the )?|from (?:the )?tee to (?:the )?)(?:green|fringe|apron) in ([1-9]|10) (?:((?:i )?chipped(?: (?:on|close))?|[1-9] chips?) )?(?:i )?(?:(?:finished|ended) (?:after|with) )?([1-9]|10)[ -]putt(?:s|ed)?$/);
 if(!m)return null;
 return {shots:Number(m[1]),chips:m[2]?parseInt(m[2],10)||1:0,putts:Number(m[3])};
}
function narratedHole(raw){
 const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
 let s=String(raw).toLowerCase().replace(new RegExp('\\b('+words.join('|')+')\\b','g'),w=>String(words.indexOf(w))).replace(/\b([1-9])[- ](wood|iron|hybrid)\b/g,'$1 $2').replace(/(\d)-putted/g,'$1 putted').replace(/\bperiod\b/g,'').replace(/[,;]+|\.(?!\d)/g,' and ').replace(/!/g,' ').replace(/\s+/g,' ').trim().replace(/\b(?:and |then ){2,}/g,'and ').replace(/(?: and)+$/,'');
 if(/\?|\b(?:if|maybe|not|missed|penalty|penalties|provisional|practice|mulligan|another)\b/.test(s))return null;
 s=s.replace(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/,'').replace(/^(?:recap (?:of )?(?:the |my )?(?:whole )?hole|(?:this is |on )?hole \d+)\s*/,'');
 // Completion language changes no stroke counts. Keep unrecognized clauses.
 s=s.replace(/(\d+ (?:putted|putts?)) (?:on )?to (?:finish|end|complete|close out) (?:the |this )?hole$/,'$1');
 const parts=s.replace(/^(?:and )+/,'').split(/\s+(?:and then|and|then)\s+|\s+(?=i (?:hit|chipped|putted|\d+ putted))/)
  .map(x=>x.replace(/^(?:and |then )*(?:i )?(?:hit |had |have )?(?:my |the |a |an )?/,'').trim()).filter(Boolean);
 if(parts.length<2||!listedShot.test(parts[0]))return null;
 const shots=[];let chips=0,putts=null;
 for(let i=0;i<parts.length;i++){
  const p=parts[i];let m=p.match(listedShot);
  if(m&&putts==null){shots.push({club:m[1].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),...(m[2]?{total:Number(m[2])}:{})});continue;}
  m=p.match(/^(\d+) chips?$/);
  if(m&&putts==null&&!chips&&Number(m[1])>=1&&Number(m[1])<=10){chips=Number(m[1]);continue;}
  if(/^(?:chipped|chip)(?: it)?(?: on(?: (?:the|to the) green)?)?$/.test(p)&&putts==null){chips++;continue;}
  m=p.match(/^(\d+) (?:putted|putts?)$/);if(m&&i===parts.length-1&&Number(m[1])>=1&&Number(m[1])<=10){putts=Number(m[1]);continue;}
  if(/^(?:chipped|chip)(?: it)? in$/.test(p)&&i===parts.length-1){chips++;putts=0;continue;}
  return null;
 }
 if(putts==null||!shots.length)return null;
 const partial=shots.length===1&&!chips&&!/\b(?:whole hole|full hole|recap|tee shot|for (?:a |an )?(?:par|bogey|birdie|eagle|double bogey|triple bogey))\b/i.test(raw);
 return {shots,chips,putts,...(partial?{partial:true}:{score:shots.length+chips+putts})};
}
// Validate relative golf vocabulary independently of sentence structure.
// A doubled distance or tripled practice volume is not a hole result.
function relativeWords(raw){
 return String(raw).toLowerCase().replace(/\b(doubl|tripl|quadrupl)ed(?=\s+(?:(?:that|this|the)\s+(?:one|hole)|hole\b)|\s*[.!]?\s*$)/g,'$1e bogey')
  .replace(/\bparred\b/g,'par').replace(/\bbogeyed\b/g,'bogey').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle');
}
const holeNames='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen'.split(' ');
const ordinalNames='first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth'.split(' ');
const ordinalToken=ordinalNames.join('|')+'|\\d+(?:st|nd|rd|th)';
const alias=new RegExp('(?<![a-z0-9])(?:(?:hole )?(?:number |#\\s*)('+holeNames.join('|')+'|\\d+)|(?:the )?('+ordinalToken+') hole|(?:the |on |at |for )('+ordinalToken+')(?=[,.!?;]|$| (?:was|is|with|for|and|after|before|using|despite|because|by|thanks|par|birdie|bogey|double|triple|quadruple|eagle|albatross)\\b))\\b','g');
const cardinalToken=holeNames.join('|')+'|\\d+';
const equipment=new RegExp('(?:\\bnumber |#\\s*)('+cardinalToken+')(?=[ -]?(?:iron|wood|hybrid|wedge|putter|club|driver)\\b)','g');
const streak=new RegExp('\\b(?:(?:for|on) )?(?:the )?(?:'+ordinalToken+')(?: hole)? (?:in a row|in succession|straight|running)\\b','g');
const quantity=/\b\d+(?:\.\d+)?[ -]?(?:irons?|woods?|hybrids?|wedges?|clubs?|putters?|yards?|yds?|feet|ft|foot|putts?|strokes?|chips?|shots?|penalties|times?|holes?(?= (?:ago|back|earlier|previously)))\b/g;
function numericWords(text){
 return text.replace(/\b[a-z]+\b/g,w=>holeNames.includes(w)?String(holeNames.indexOf(w)):w);
}
// Recognize a complete result plus one non-scoring modifier. Never discard
// an arbitrary suffix, a second result, a negation or a hole label.
const outcome=/^(?:i )?(?:(?:made|got|had|scored|shot) )?(?:a |an )?(?:(?:double |triple |quadruple )?bogey|par|birdie|eagle|albatross)$/;
const action=/^(?:i )?(?:hit|missed|holed|sank|drained|used|picked|chose|played) /;
const objectOfAction=new RegExp('^(?:my |a |the )?(?:(?:last|first|next|wrong|right|another) )?(?:club|fairway|green|putt|ball|shot|'+clubPattern+')$');
const instrument=new RegExp('^with (?:my |a |the )?'+clubPattern+'(?: off the tee)?$');
function isDetail(clause){
 if(instrument.test(clause))return true;
 // An infinitive of purpose with a quantified gain describes the result.
 if(/^to [a-z]+ (?:a |the )?\d+(?: strokes?| shots?)? back$/.test(clause))return true;
 if(!action.test(clause))return false;
 const object=clause.replace(action,'').replace(/ though$/,'').replace(/ from \d+ (?:yards?|feet|ft)$/,'');
 // A pronoun following an action refers to its object, not to the hole.
 return objectOfAction.test(object)||/^(?:the |my )?(?:last|first|next) 1$/.test(object);
}
function resultClause(text,hasStreak){
 const body=numericWords(relativeWords(text)).replace(/[.!]+$/,'').trim();
 if(hasStreak&&outcome.test(body))return body;
 const clauses=body.split(/\s*(?:[.,;]|\band\b|(?=\bwith\b)|(?=\bto\b))\s*/).filter(Boolean);
 if(clauses.length!==2)return;
 const [left,right]=clauses;
 if(outcome.test(left)&&isDetail(right))return left;
 if(outcome.test(right)&&isDetail(left))return right;
}
// Identify the head of a location phrase and inspect its modifiers. In
// "the par four we just played", four describes par, not a hole number.
function locationContext(text){
 let pointing=false,history=false;
 const locations=/\b(?:holes?|one|greens?|fairway|tee|par[ -](?:\d+|three|four|five|six))\b/g;
 for(const m of text.matchAll(locations)){
  const before=text.slice(0,m.index).trimEnd();
  const after=text.slice(m.index+m[0].length).trimStart();
  // Bare 'one' is normally a quantity (one back, one from the rough).
  if(m[0]==='one'&&!/\b(?:the|that|this|last|previous|prior|earlier|next|following)$/.test(before))continue;
  // A subject after the noun opens a relative clause, regardless of its verb.
  if(/^(?:(?:that|which) )?(?:i|we|you|they|he|she|just)\b/.test(after))history=true;
  if(/^(?:ago|earlier|previously|behind|before|back|from|where)\b/.test(after))history=true;
  if(/\b(?:previous|prior|earlier|next|following|last)$/.test(before))history=true;
  if(/\bbefore (?:this|that|the last)$/.test(before))history=true;
  if(/\bthat$/.test(before))pointing=true;
 }
 // Location adverbs can also be used without a noun.
 if(/\b(?:over|back|from|out) there\b|\bback (?:then|on|at|to|and)\b|\b(?:went|go|going|came|come|looking|look) back\b/.test(text))history=true;
 return {pointing,history};
}
// A correction has a target slot followed by a result slot. Consume the
// entire command so a unit, question or second number cannot become a target.
const relativeLabel='(?:(?:double |triple |quadruple )?bogey|par|birdie|eagle|albatross)';
const editCommand=new RegExp('^(?:please )?(?:correction|change|correct|make|mark|set|update|record|fix)[:,]? (?:the )?(?:hole )?(?:number |#\\s*)?('+cardinalToken+'|'+ordinalToken+')(?: hole)?(?: was| is| to| as|:)? (?:a |an )?('+relativeLabel+')[.!]?$');
function scoreEdit(source){
 const edit=source.match(editCommand);
 if(!edit)return;
 const n=ordinalNames.includes(edit[1])?ordinalNames.indexOf(edit[1])+1:parseInt(numericWords(edit[1]),10);
 return 'hole '+n+' '+edit[2];
}
// Positive authorization for a provider result without an explicit target.
// Each production consumes the whole report, including any quantities.
// Unknown modifiers must never be stripped to find a score buried inside.
const appraisal=/,\s*which (?:was|is|felt|seemed) (?:great|good|excellent|my best)$/;
function withoutAppraisal(text){return text.replace(appraisal,'');}
const currentResult=new RegExp('^(?:(?:i )?(?:just )?(?:made|got|had|scored|shot|finished with|walked (?:away|off) with|ended up with|am in for)|i|in for|that was(?: my)?|it was)? ?(?:a |an )?'+relativeLabel+'(?: (?:for me|was the (?:end |final )?result|on (?:this|the current) hole|this hole|that hole|it))?$');
function currentReport(text){
 if(aceResult(text)||narratedHole(text)?.score)return true;
 const body=numericWords(relativeWords(text)).replace(/[.!]+$/,'').trim();
 const statement=withoutAppraisal(body).replace(/^(?:(?:well|okay|ok|somehow|what a (?:hole|round)|that wraps it up|after that scramble)[, ]+)?(?:\d+ putts? later )?/,'');
 if(currentResult.test(statement))return true;
 return /^(?:(?:i )?(?:made|got|scored|shot|finished(?: it| the hole)? with)|(?:my )?(?:final )?score(?: is| was)?|(?:please )?record my) (?:a )?\d+(?: strokes?)?(?:(?:, | and )\d+ putts?)?(?: on this hole)?$/.test(body)||
  /^\d+(?: strokes?)?[,;] \d+ putts?$/.test(body);
}
function resolveHoleReference(raw,context={}){
 const source=String(raw).toLowerCase().trim().replace(/\s+/g,' ');
 const equipmentText=source.replace(equipment,'$1');
 const edit=scoreEdit(source);
 const base=edit||equipmentText.replace(streak,'').trim();
 const result=resultClause(base,!edit&&base!==equipmentText);
 const canonical=(result||base).replace(alias,(match,cardinal,ordinal,short,offset,text)=>{
  const before=text.slice(0,offset),after=text.slice(offset+match.length);
  // A standalone shorthand needs a score/location slot, never a following unit.
  if(cardinal&&!match.startsWith('hole ')&&
     (!/^(?:$|.*\b(?:on|at|for|to|from|played|bogeyed|birdied|parred|eagled) )$/.test(before)||
      !/^(?:$|[.,;:!?]| (?:was|is|with|and|after|before|using|despite|because|by|thanks|i|we|a|an|par|birdie|bogey|eagle|double|triple|on)\b)/.test(after)))return match;
  const word=ordinal||short;
  const n=cardinal?Number(numericWords(cardinal)):
   (ordinalNames.includes(word)?ordinalNames.indexOf(word)+1:parseInt(word,10));
  return (short&&/^(on|at|for) /.test(match)?match.split(' ')[0]+' ':'')+'hole '+n;
 });
 const named=new Set();
 // A count modifies plural holes, even with intervening adjectives.
 const counted=numericWords(canonical);
 const group=/\b(?:on|at|for) (?:the )?(?:number |#\s*)?\d+ (?:[a-z]+ ){0,2}holes\b/.test(counted);
 const scope=counted.replace(/\b\d+(?::\d+)?\s*(?:[ap]\.?m\.?|o'clock|hours?|minutes?)\b/g,'time').replace(quantity,'quantity');
 const addRange=(a,b,list)=>{
  named.add(a);named.add(b);
  if(a>=1&&b<=18)for(let n=a+1;n<b;n++)named.add(n);
  for(const n of list.match(/\d+/g)||[])named.add(Number(n));
 };
 for(const m of scope.matchAll(/\b(?:holes?|on|at) (\d+)\b(?: (?:through|to|-) (\d+))?((?: and \d+\b)*)/g))
  addRange(Number(m[1]),Number(m[2]||m[1]),m[3]);
 if(group)named.clear();
 const explicit=named.size>0;
 // Preserve compact multi-hole scorecards only when whole clauses form a list.
 const clauses=relativeWords(scope).replace(/[.!]+$/,'').split(/\s*[,;]\s*|\s+and (?=[a-z])/);
 if(!explicit&&clauses.length>1){
  const pairs=clauses.map(c=>c.replace(/^(?:and )?(?:i )?/,'').match(/^(?:(?:double |triple )?(?:par|bogey|birdie|eagle) (\d+(?: and \d+)*)|(\d+) (?:double |triple )?(?:par|bogey|birdie|eagle))$/));
  if(pairs.every(Boolean))for(const pair of pairs)for(const n of (pair[1]||pair[2]).split(' and '))named.add(Number(n));
 }
 const active=Number(context.active?.hole),last=scope.match(/^(?:i )?parred (?:the )?last (\d+) holes[.!]?$/);
 if(last&&active>=1&&Number(last[1])<active)for(let n=active-Number(last[1]);n<active;n++)named.add(n);
 const round=context.round||context.rounds?.find(r=>r.id===context.active?.roundId);
 const limit=Number(round?.holes||round?.courseCard?.holeCount||18);
 const invalid=[...named].some(n=>n<1||n>limit);
 const referent=result||base;
 const {pointing,history}=locationContext(referent);
 const correction=/\b(?:miscount\w*|recount\w*|wrong|mistake|revis\w*|fixed|corrected|changed)\b/.test(referent);
 const hasPrior=active>1||!!round?.holeData?.some(h=>Number(h.hole)!==active&&h.score!=null);
 // Unsupported numbered location syntax cannot fall through to the active hole.
 const unparsed=/\b(?:on|at|for) (?:the )?(?:number |#\s*)\d+\b/.test(scope);
 const unresolved=invalid||group||unparsed||!explicit&&(history||hasPrior&&(pointing||correction));
 // Numbers left after consuming a target and known scoring roles are
 // candidates for another hole. Never let the provider resolve that tie.
 const residue=scope.replace(/^hole \d+[,;] \d+[,;] quantity[.!]?$/,' ')
  .replace(/\b(?:holes?|on|at|par) \d+\b/g,' ')
  .replace(/\b(?:score[d]?|made|got|shot|finished with|was|is) (?:a )?\d+\b/g,' ')
  .replace(/\b\d+ (?:putted|chipped|penalty|strokes?)\b/g,' ');
 const leftover=named.size===1&&!edit&&!narratedHole(canonical)&&!aceResult(canonical)&&
  /(?:^|[ ,;:])(?:[1-9]|1[0-8])(?:st|nd|rd|th)?\b/.test(residue);
 const authorized=!unresolved&&(named.size?!leftover:currentReport(canonical));
 // Use a cue only to offer clarification. It never authorizes a write.
 const needsTarget=!authorized&&(/\b(?:scored|finished with|bogey|birdie|par|eagle|albatross)\b/.test(relativeWords(source))||
  /\b(?:got|made|had|shot) (?:a )?\d+\b(?![ -](?:iron|wood|hybrid|putt|chip|yard))/.test(counted));
 return {canonical,named,unresolved,pointing,correction,invalid,result,authorized,needsTarget};
}
function unresolvedHole(raw,context){return resolveHoleReference(raw,context).unresolved;}
function uncertainScore(raw){
 raw=raw.replace(/\bneeded (?=(?:\d+|one|two|three|four|five) putts?\b(?! to ))/gi,'had ');
 const text=raw.toLowerCase().replace(/[’‘]/g,"'");
 if(/\bmissed\b/.test(text)&&!/\bin for (?:a |an )?(?:bogey|par|birdie|eagle|double bogey)[.! ]*$/.test(text))return true;
 if(/\b(?:wanted|hoped|expected|planned|aimed|needed|wanna|gotta|pretty\s+sure|seems|i'd\s+say|roughly|hoping|hopefully|tried|try|will|gonna|going\s+to|want|believe|aiming|planning|expect|wish|might|would|could|should)\b|'ll\b/.test(text))return true;
 return /n't\b|\b(?:didnt|couldnt|wasnt|havent|dont|isnt|not|no|never|think|probably|possibly|perhaps|guess|about|around|unsure|maybe|if|almost|trying|need|hope|practice|yesterday)\b/.test(text);
}
// Transcripts often omit punctuation and include a name or filler before the question.
function scoreQuestionText(raw){
 const s=raw.trim().replace(/[’‘]/g,"'");
 // Weak auxiliaries only start questions after a conversational lead-in.
 // Never slice an ordinary subject and verb such as "that was my".
 const lead=/^(?:(?:so|um+|uh+|and|now|ok(?:ay)?|quick question|cadd?ie|hey)[, :.!-]+)/i;
 let clause=s;
 while(lead.test(clause)){
  const addressed=clause.match(/^hey\s+[a-z]+[, :.!-]+(?=(?:what|how|why|where|which|did|do|is|are|was|were|have|has|can|could|would|should|remind|show|tell|give)\b)/i);
  clause=clause.slice((addressed||clause.match(lead))[0].length);
 }
 // A trailing relative clause describes the result, not a new question.
 const relative=clause.match(/^(.+\b(?:par|birdie|bogey|eagle|albatross)|(?:par|birdie|bogey|eagle|albatross)),?\s+which\s+(?:is|was|felt|seemed)\b/i);
 if(relative&&!/\b(?:what|how|where|why|did i|can i)\b/i.test(clause))return clause;
 // Strong question forms can follow an unrecognized name or explicit target.
 const start=clause.search(/\b(?:(?:what|how|which|why|where)\s+(?:did|do|does|was|were|is|are|am|can|could|would|should|have|has)\b|what'?s\b|(?:tell|show|remind|give)\s+me\b)/i);
 return start<0?clause:clause.slice(start);
}
function scoreQuestionIntent(raw){
 return isGolfQuestion(raw)||/^(?:(?:hey|okay|ok)[, ]+)?(?:did|do|does|was|were|is|are|what(?!\s+an?\s)|whats|how|why|where|which|can|could|would|should|tell me|show me|remind me|give me|have|has|am)\b/i.test(scoreQuestionText(raw));
}
function validateTranscriptIntent(raw,plan,context={},provider=false){
 const numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'];
 const scoring=plan.operations.some(o=>o.type==='hole');
 // Keep explicit corrections only when the plan selects the affirmative result.
 const correction=raw.toLowerCase().match(/^(?:actually|correction)[, ]+hole (\w+) was (?:a |an )?(par|birdie|bogey|eagle|double bogey),? not (?:a |an )?(?:par|birdie|bogey|eagle|double bogey)[.!]?$/);
 const target=correction&&(/^\d+$/.test(correction[1])?Number(correction[1]):numbers.indexOf(correction[1]));
 const round=context.round||context.rounds?.find(r=>r.id===context.active?.roundId);
 const limit=Number(round?.holes||round?.courseCard?.holeCount||18);
 const confirmed=correction&&target>=1&&target<=Math.min(18,limit)&&plan.operations.length===1&&
  Number(plan.operations[0].hole)===target&&plan.operations[0].score==null&&
  plan.operations[0].relativeScore===({par:0,birdie:-1,bogey:1,eagle:-2,'double bogey':2})[correction[2]];
 if(scoring&&!confirmed&&(uncertainScore(raw)||scoreQuestionIntent(raw)))
  throw Object.assign(Error('Please confirm the final score.'),{code:'AI_INTENT_MISMATCH'});
 const verb=relativeWords(raw);
 if(/\b(?:doubled|tripled|quadrupled)\b/i.test(raw)&&/\b(?:double|triple|quadruple) bogey\b/.test(verb)){
  const delta=verb.includes('quadruple bogey')?4:verb.includes('triple bogey')?3:2;
  if(plan.operations.some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!==delta)))throw Object.assign(Error('Confirm the relative score.'),{code:'AI_INTENT_MISMATCH'});
  raw=verb;
 }
 const text=String(raw).toLowerCase().replace(/\bbogeyed\b/g,'bogey').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+numbers.join('|')+')\\b','g'),s=>String(numbers.indexOf(s)));
 // An explicit stroke count followed by an ordinal hole is also a final score.
 // Keep both numbers bound to their roles so the hole number cannot become the score.
 const ordinalScore=text.trim().match(/^(?:(?:okay|ok|all right|alright)[, ]+)?(?:(?:and then|then|and)[, ]+)?(?:i )?(?:got|scored|made|finished with) (?:a |an )?(\d+) on (?:the )?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth) hole[.!]*$/);
 const reference=resolveHoleReference(raw,context);
 const ace=aceResult(reference.canonical);
 const direct=text.match(/^(?:(?:on )?hole \d+[, ]+)?(?:i )?finished (?:it|the hole) with (?:a )?(\d+)(?: strokes?)?[.! ]*$/);
 const scoreIntent=!!ace||!!direct||!!ordinalScore||/\bfinished (?:the hole )?with (?:a )?\d+\b/.test(text)||/\b(?:score|scored|strokes?|par|parred|bogey|birdie|eagle|albatross)\b/.test(text)||/\bi shot (?:a )?(?:\d+|all)\b/.test(text)||/\bi (?:got|made) (?:a )?\d+(?: strokes)?[.!]?\s*$/.test(text)||/\bhole\s+\d+\s+(?:was|is)\s+\d+\b/.test(text)||/\ball (?:fours|fives|sixes)\b/.test(text)||/^\s*(?:hole\s+\d+[,; ]+)?\d+\s*[,;]\s*(?:and\s+)?\d+\s+putt/.test(text);
 const mismatch=message=>Object.assign(Error(message+' Your words are kept for review.'),{code:'AI_INTENT_MISMATCH'});
 const tally=narratedHole(raw);
 if(mentionsAce(raw)&&!ace&&plan.operations.length)throw mismatch('Please identify your own result.');
 if(ace&&scoring&&plan.operations.filter(op=>provider||op.type!=='move_hole').some(op=>op.type!=='hole'||op.score!==1||op.relativeScore!=null||Number(op.hole??context.active?.hole)!==Number(ace.hole??context.active?.hole)||op.putts||op.chips||op.penalties))throw mismatch('Please confirm the ace.');
 if(provider){
  const resultsToWrite=plan.operations.filter(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
  if(resultsToWrite.length&&(!reference.authorized||reference.named.size>1&&
     ![...reference.named].every(hole=>resultsToWrite.some(o=>o.hole===hole))))
   throw mismatch('Which hole and result should I record?');
  const norm=x=>x.toLowerCase().replace(/[ -]/g,'');
  const shotText=text.replace(/\bdrive\b/g,'driver').replace(/\bputt\b/g,'putter').replace(/,\s*(?=\d+\s+yards)/g,' ');
  const clubs=[...shotText.matchAll(new RegExp('\\b('+clubPattern+'|putter)\\b','g'))];
  const shots=plan.operations.filter(o=>o.type==='shot');
  for(const [i,shot] of shots.entries()){
   const club=clubs[i];
   if(shot.club&&(!club||norm(shot.club)!==norm(club[0])))throw mismatch('Please confirm the club.');
   if(club){
    const clause=shotText.slice(club.index+club[0].length,clubs[i+1]?.index).split(/[,;]|\band\b/)[0];
    const distance=clause.match(/^\s*(?:(?:went|about|for|carried|total|carry|was|it)\s+)*(\d+(?:\.\d+)?)\b(?!\s*(?:putt|chip|stroke))/);
    if(shot.total!=null&&Number(distance?.[1])!==shot.total)throw mismatch('Please confirm the distance for that club.');
   }
  }
  const results=relativeWords(raw).match(/\b(?:albatross|eagle|birdie|par|(?:double |triple |quadruple )?bogey)\b/g)||[];
  if(!confirmed&&results.length===1){
   const expected={albatross:-3,eagle:-2,birdie:-1,par:0,bogey:1,'double bogey':2,'triple bogey':3,'quadruple bogey':4}[results[0]];
   if(plan.operations.some(o=>o.relativeScore!=null&&o.relativeScore!==expected))throw mismatch('Please confirm the result.');
  }
  // A count, club or distance cannot also be evidence for a total.
  const scoreEvidence=text.replace(/(?:\bnumber\s+|#\s*)\d+\b/g,' ').replace(/\b\d+(?:\.\d+)?[ -]*(?:putt(?:s|ed)?|chip(?:s|ped)?|penalt(?:y|ies)|iron|wood|hybrid|yards?|yds?|feet|ft)\b/g,' ')
   .replace(/\b(?:hole|par|on|at)\s+\d+\b/g,' ');
  for(const op of plan.operations){
   if(op.type==='hole'&&op.score!=null&&!ace&&!tally&&scoreEvidence!==text&&
      !new RegExp('\\b'+op.score+'\\b').test(scoreEvidence))throw mismatch('Please state the final score separately.');
  }
  const evidence=text.replace(/\b(?:a couple of|a couple|couple of)\b/g,'2').replace(/\b(?:a|an|single) (?=putt|chip|penalty)/g,'1 ');
  for(const op of plan.operations){
   if(op.type==='hole'){
    for(const [key,noun] of Object.entries({putts:'putt(?:s|ed)?',chips:'chip(?:s|ped)?',penalties:'penalt(?:y|ies)'})){
     if(op[key]==null||ace&&key==='putts'&&op[key]===0||tally?.[key]===op[key])continue;
     if(!new RegExp('\\b'+op[key]+'[ -]+'+noun+'\\b').test(evidence))throw mismatch('Please confirm the stroke counts.');
    }
    if(op.score!=null&&(op.putts||0)+(op.chips||0)+(op.penalties||0)>op.score)throw mismatch('Details exceed the score.');
   }
   if(['shot','correct_shot'].includes(op.type))for(const key of ['carry','total','proximity','target']){
    if(op[key]!=null&&!evidence.match(/\d+(?:\.\d+)?/g)?.some(n=>Number(n)===op[key]))throw mismatch('Please confirm the shot distance.');
   }
  }
 }
 if(tally?.partial&&plan.operations.some(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null)))throw mismatch('Please confirm the final score.');
 if(plan.operations.some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!=null))&&!scoreIntent&&!tally)throw mismatch('The interpreted score changes are not supported by this entry.');
 // Bind every structured write to the active hole or holes explicitly named in
 // this utterance. A score word or matching digit cannot authorize other holes.
 const {named,unresolved}=reference;
 if(unresolved&&plan.operations.some(o=>['hole','shot','correct_shot','move_hole'].includes(o.type)))throw mismatch('Which hole did you mean?');
 const active=Number(context.active?.hole);
 // Mutations without their own hole inherit the cursor left by preceding operations.
 let cursor=active,firstTarget;
 for(const op of plan.operations){
  if(provider&&op.type==='move_hole'&&!named.has(Number(op.hole)))throw mismatch('Please specify the destination hole.');
  if(['move_hole','start_round','note'].includes(op.type))cursor=Number(op.hole??cursor);
  if(!['hole','shot','correct_shot'].includes(op.type))continue;
  cursor=Number(op.hole??cursor);
  if(!named.size&&Number.isFinite(cursor)){
   firstTarget??=cursor;
   if(cursor!==firstTarget)throw mismatch("This entry did not identify multiple holes.");
  }
  if(cursor>limit||(named.size?!named.has(cursor):active>=1&&cursor!==active))throw mismatch('The interpreted hole was not identified in this entry.');
 }
 for(const op of plan.operations){
  if(op.type!=='hole'||op.score==null)continue;
  if((direct&&Number(op.score)!==Number(direct[1]))||(tally?.score!=null&&op.score!==tally.score))throw mismatch('Score differs from the stroke count.');
  if(ace)continue;
  if(ordinalScore&&Number(op.score)!==Number(ordinalScore[1]))throw mismatch('Score differs from the stated strokes.');
  const hasNumber=new RegExp('\\b'+Number(op.score)+'\\b').test(text);
  const plural={4:/\ball fours\b/,5:/\ball fives\b/,6:/\ball sixes\b/}[Number(op.score)];
  if(!hasNumber&&!plural?.test(text)&&Number(op.score)!==tally?.score)throw mismatch('The interpreted score was not stated in this entry.');
 }
}

// A captured roundId is immutable routing context, never selected by model output.
// A start_round action creates a fresh ID; explicit resume is handled by the UI.
function applyPlan(state,plan,{requestId,makeId,date,roundId}={}){validatePlan(plan);if(!id(requestId)||typeof makeId!=='function'||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Missing request metadata.');const d=validateState(state),originalActive=clone(d.active||null);if(roundId!=null&&(!id(roundId)||d.active?.mode!=='round'||d.active.roundId!==roundId||plan.operations.some(o=>['start_round','start_practice'].includes(o.type))))throw Error('This entry belongs to a different round. Resume its original round.');if(d.appliedRequests.includes(requestId))return d;const round=()=>{const r=d.rounds.find(r=>r.id===d.active?.roundId);if(d.active?.mode!=='round'||!r)throw Error('Start a round first.');return r;};const practice=()=>{const p=d.practiceSessions.find(p=>p.id===d.active?.practiceId);if(d.active?.mode!=='practice'||!p)throw Error('Start a practice session first.');return p;};const hole=op=>{const r=round(),n=op.hole??d.active.hole;if(!Number.isInteger(n)||n<1||n>+r.holes)throw Error('Invalid hole for this round.');let h=(r.holeData??=[]).find(h=>+h.hole===n);if(!h){h={hole:String(n),notes:''};r.holeData.push(h);}d.active.hole=n;return h;};
 for(const op of plan.operations){const supplied=Object.fromEntries(Object.entries(op).filter(([k,v])=>v!=null&&k!=='type'));
  switch(op.type){
   case 'start_round':{text(op.course,300);const capturedStart=new Date().toISOString(),r={id:makeId(),date,course:op.course,tees:op.tees||'',holes:String(op.holes||18),holeData:[],timing:{version:1,startedAt:capturedStart,lastActivityAt:capturedStart,confirmed:false}};d.rounds.push(r);d.active={mode:'round',roundId:r.id,hole:op.hole||1};if(d.active.hole>+r.holes)throw Error('Invalid starting hole.');break;}
   case 'move_hole':{const r=round();if(!Number.isInteger(op.hole)||op.hole<1||op.hole>+r.holes)throw Error('Invalid hole.');d.active.hole=op.hole;break;}
   case 'hole':{const h=hole(op);if(op.relativeScore!=null){if(h.score!=null)h.previousScore=h.score;const {par,score,...safe}=supplied;Object.assign(h,safe,{hole:h.hole,reportedScore:score??null});delete h.score;resolveRoundScores(round());}else{if(op.score!=null){for(const k of ['relativeScore','reportedScore','scorePending','scoreConflict','previousScore'])delete h[k];}Object.assign(h,supplied,{hole:h.hole});if(op.par!=null&&+h.par===3&&h.fir==null)h.fir='na';resolveRoundScores(round());}if(h.score!=null&&+h.putts>+h.score)throw Error('Putts exceed strokes.');break;}
   case 'shot':{const h=hole(op);(h.shots??=[]).push({...supplied,id:makeId(),source:'Voice estimate'});break;}
   case 'correct_shot':{const h=hole(op),shots=h.shots||[],s=op.shotId?shots.find(s=>s.id===op.shotId):shots.at(-1);if(!s)throw Error('No matching shot to correct.');const {shotId,...values}=supplied;Object.assign(s,values);break;}
   case 'start_practice':{let p=d.active?.mode==='practice'?d.practiceSessions.find(p=>p.id===d.active.practiceId&&!p.closed):null;if(!p){p={id:makeId(),date,title:op.title||'Practice session',rangeTotal:null,clubReps:{},drills:[],notes:[]};d.practiceSessions.push(p);}d.active={mode:'practice',practiceId:p.id};break;}
   case 'range':{const p=practice();if(op.total!=null)p.rangeTotal=op.additional?(p.rangeTotal||0)+op.total:op.total;if(op.club!=null){if(op.count==null)throw Error('Club count required.');p.clubReps[op.club]=op.additional?(p.clubReps[op.club]||0)+op.count:op.count;}break;}
   case 'drill':{const p=practice();if(!op.kind||!op.attempts)throw Error('Drill kind and attempts required.');if(op.success>op.attempts)throw Error('Successes exceed attempts.');p.drills.push({...supplied,id:makeId(),unit:op.unit||'ft'});break;}
   case 'correct_drill':{const p=practice(),drill=op.drillId?p.drills.find(d=>d.id===op.drillId):[...p.drills].reverse().find(d=>d.kind===op.kind);if(!drill)throw Error('No matching drill.');const {drillId,...values}=supplied;Object.assign(drill,values);break;}
   case 'note':{text(op.text);if(d.active?.mode==='practice')practice().notes.push(op.text);else if(d.active?.mode==='round'){const h=hole(op);h.notes+=(h.notes?'\n':'')+op.text;}break;}
   case 'end':{if(d.active?.mode==='round')round().closed=true;else if(d.active?.mode==='practice')practice().closed=true;d.active=null;break;}
  }
 }
 if(originalActive?.mode==='round'&&d.active?.roundId===originalActive.roundId&&plan.operations.every(op=>['hole','note'].includes(op.type))||originalActive?.mode==='round'&&d.active?.roundId===originalActive.roundId&&plan.operations.some(op=>op.type==='hole')&&plan.operations.every(op=>['hole','shot','note'].includes(op.type)))d.active.hole=originalActive.hole;d.appliedRequests.push(requestId);return validateState(d);
}
root.ScratchCore={withoutAppraisal,resolveHoleReference,mentionsAce,strokeComponents,aceResult,unresolvedHole,clubPattern,scoreQuestionText,uncertainScore,scoreQuestionIntent,relativeWords,clone,validateState,validatePlan,applyPlan,validateTranscriptIntent,narratedHole,resolveRoundScores,validateCourse,validateCourseCard,coordinate,distance,rayPolygon,quantile,clubProfile,adviceProfile,isGolfQuestion,golfReply,ADVICE_MIN_SHOTS,ADVICE_MIN_DATES};
if(typeof module!=='undefined')module.exports=root.ScratchCore;
})(globalThis);
