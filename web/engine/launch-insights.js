'use strict';
// Reads a launch monitor CSV (built for the SC4 Pro export) and explains it with fixed rules.
// No network, no storage, no AI. Everything here is pure so it can be tested in Node.
(function(root){
// Launch windows (degrees) and strike quality (smash = ball speed / club speed) for a full swing.
// 4 iron to PW: published ranges for 75-90 mph swings (golflink.com ideal iron launch monitor numbers).
// Woods: smash from TrackMan tour averages. GW, SW and LW continue the same steps by loft and are estimates.
// cap = a smash so high for that club that the club speed was probably read too low.
const REF={
 DR:{name:'Driver',order:1,launch:[10,15],smash:1.47,cap:1.54},
 '2W':{name:'2 wood',order:2,smash:1.46,cap:1.53},'3W':{name:'3 wood',order:3,smash:1.46,cap:1.53},'4W':{name:'4 wood',order:4,smash:1.45,cap:1.53},
 '5W':{name:'5 wood',order:5,smash:1.45,cap:1.53},'7W':{name:'7 wood',order:6,smash:1.44,cap:1.52},'9W':{name:'9 wood',order:7,smash:1.43,cap:1.52},
 '1i':{name:'1 iron',order:20,smash:1.44,cap:1.52},'2i':{name:'2 iron',order:21,smash:1.44,cap:1.52},'3i':{name:'3 iron',order:22,launch:[11,14],smash:1.43,cap:1.51},
 '4i':{name:'4 iron',order:23,launch:[12,15],smash:1.42,cap:1.5},'5i':{name:'5 iron',order:24,launch:[13,16],smash:1.4,cap:1.48},
 '6i':{name:'6 iron',order:25,launch:[14,17],smash:1.37,cap:1.45},'7i':{name:'7 iron',order:26,launch:[15,18],smash:1.32,cap:1.41},
 '8i':{name:'8 iron',order:27,launch:[17,20],smash:1.28,cap:1.39},'9i':{name:'9 iron',order:28,launch:[18,21],smash:1.26,cap:1.38},
 PW:{name:'Pitching wedge',order:29,launch:[19,22],smash:1.22,cap:1.36},GW:{name:'Gap wedge',order:30,launch:[23,28],cap:1.36},
 SW:{name:'Sand wedge',order:31,launch:[26,32],cap:1.35},LW:{name:'Lob wedge',order:32,launch:[28,36],cap:1.35}};
const RULES={minShots:5,shortCarry:.75,slowSwing:.85,longCarry:1.35,scatterCarry:.25,scatterLaunch:15,launchMiss:6,lowLaunch:2.5,smashLoss:.08,barelyHit:.6,overlap:7,steady:.08,cleanStrike:.03,
 // Chips, putts and bunker shots. A set needs 10 recorded tries before it is judged.
 minSet:10,puttGap:.2,chipGood:.5,chipWork:.34,bunkerGood:.8,bunkerWork:.6,tourPutts:[[3,.96],[5,.77],[8,.5],[10,.4],[15,.23],[20,.15],[30,.07],[60,.02]]};

const quantile=(a,p)=>{const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*p,l=Math.floor(i);return s[l]+(s[Math.ceil(i)]-s[l])*(i-l);};
const known=a=>a.filter(x=>x!=null);
const median=a=>{const k=known(a);return k.length?quantile(k,.5):null;};
const mean=a=>{const k=known(a);return k.length?k.reduce((x,y)=>x+y,0)/k.length:null;};
const spread=a=>{const k=known(a);return k.length?quantile(k,.75)-quantile(k,.25):0;};
const r0=x=>Math.round(x),r1=x=>Math.round(x*10)/10;
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const plural=(n,w)=>n+' '+w+(n===1?'':'s');

function parseRows(text){
 const first=text.slice(0,text.search(/[\r\n]|$/)),sep=['\t',';',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[];let row=[],cell='',quoted=false;
 const endRow=()=>{row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';};
 for(let i=0;i<text.length;i++){const c=text[i];
  if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(c===sep&&!quoted){row.push(cell);cell='';}
  else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;endRow();}
  else cell+=c;}
 if(quoted)throw Error('This file looks cut off. Export it again and retry.');
 endRow();return rows;
}
// Left is negative, right is positive. "--" and blanks are "not measured", never zero.
function number(v){const m=String(v??'').trim().replace(/,(?=\d{3}\b)/g,'').match(/^([RL])?\s*([+-]?\d*\.?\d+)\s*(?:°)?\s*([RL])?$/i);if(!m)return null;const n=Number(m[2]),side=(m[1]||m[3]||'').toUpperCase();return side==='L'?-Math.abs(n):n;}
function club(v){
 const label=String(v??'').trim().replace(/\s+-(\s.*)?$/,'').trim(),s=label.toLowerCase().replace(/[°.]/g,'').replace(/\bdeg(rees?)?\b/,'').trim();let m,key=null;
 if(!label)return null;
 if(/^(dr|d|1w|driver)$/.test(s))key='DR';
 else if(m=s.match(/^(\d)\s*-?\s*(w|wood|fw)$/))key=m[1]+'W';
 else if(m=s.match(/^(\d)\s*-?\s*(i|iron)$/)||s.match(/^(?:i|iron)\s*(\d)$/))key=m[1]+'i';
 else if(m=s.match(/^(\d)\s*-?\s*(h|hy|hybrid|u|ut|utility)$/))return {key:m[1]+'H',name:m[1]+' hybrid',order:10+Number(m[1]),smash:1.44,cap:1.52};
 else if(m=s.match(/^(pw|gw|aw|uw|sw|lw|pitching|gap|approach|sand|lob)(\s*wedge)?$/))key={p:'PW',g:'GW',a:'GW',u:'GW',s:'SW',l:'LW'}[m[1][0]];
 else if(m=s.match(/^(\d{2})\s*(w|wedge)?$/)){const loft=Number(m[1]);const like=loft<43||loft>66?null:loft<49?'PW':loft<54?'GW':loft<58?'SW':'LW';if(like)return {...REF[like],key:loft+'°',name:loft+'° wedge',order:28+(loft-40)/10};}
 return key&&REF[key]?{key,...REF[key]}:{key:label.toUpperCase(),name:label,order:50};
}
const COLUMNS={no:/^(no|#|shot|shot no|shot number)$/,club:/^club( type| name)?$/,date:/^(date|date time|timestamp)$/,carry:/^carry( distance| dist)?$/,total:/^total( distance| dist)?$/,side:/^(side carry|offline|carry side)$/,
 clubSpeed:/^(club|swing|club head|clubhead) speed$/,ballSpeed:/^ball speed$/,launch:/^(launch angle|vertical launch|launch angle v)$/,direction:/^(launch direction|horizontal launch|launch angle h)$/,apex:/^(apex|height|max height)$/,spin:/^(spin|spin rate|total spin)$/,axis:/^spin axis$/};
const UNIT=/\s*[\[(]?\b(yds?|yards?|m|meters?|metres?|mph|km\/?h|kph|m\/s|mps|deg|degrees?|rpm|ft|feet)\b[\])]?\s*$/;
function columns(header){
 const found={};header.forEach((h,i)=>{const raw=h.toLowerCase().replace(/[_]/g,' ').trim(),unit=(raw.match(UNIT)||[])[1]||'',name=raw.replace(UNIT,'').replace(/[.]/g,'').trim();
  for(const k in COLUMNS)if(!found[k]&&COLUMNS[k].test(name)){let scale=1;if(['carry','total','side'].includes(k)&&/^(m|met)/.test(unit))scale=1/.9144;if(/Speed$/.test(k))scale=/^k/.test(unit)?1/1.609344:/^m(\/s|ps)$/.test(unit)?2.2369362921:1;found[k]={i,scale};break;}});
 return found;
}
function read(text){
 text=String(text??'').replace(/^\uFEFF/,'');
 if(!text.trim())throw Error('This file is empty.');
 if(text.startsWith('PK')||text.includes('\u0000'))throw Error('This is not a CSV file. In the launch monitor app, choose the CSV export.');
 const rows=parseRows(text),col=columns(rows[0]),missing=['club','carry'].filter(k=>!col[k]);
 if(missing.length)throw Error(`I can't find a ${list(missing)} column in this file, so I can't read it as a launch monitor export.`);
 const shots=[];let skipped=0;
 rows.slice(1).forEach((row,n)=>{
  const cell=k=>col[k]?(row[col[k].i]??'').trim():'',val=k=>{const v=number(cell(k));return v==null?null:v*col[k].scale;};
  if(/^(avg|average|mean|median|min|max|std|dev|total|sum)/i.test(cell('no'))||/^(avg|average|mean)$/i.test(cell('club')))return; // the monitor's own summary row
  const c=club(cell('club')),carry=val('carry');if(!c||carry==null||carry<0){skipped++;return;}
  const s={no:cell('no')||String(n+1),club:c,date:cell('date'),carry};for(const k of ['total','side','clubSpeed','ballSpeed','launch','direction','apex','spin','axis'])s[k]=val(k);
  s.smash=s.clubSpeed>0&&s.ballSpeed!=null?s.ballSpeed/s.clubSpeed:null;shots.push(s);
 });
 if(!shots.length)throw Error('There are no shots in this file.');
 return {shots,skipped,has:Object.fromEntries(Object.keys(COLUMNS).map(k=>[k,!!col[k]]))};
}

// A reading to check is a number that contradicts another number. A bad swing alone is never one.
function findMisreads(shots){
 const same=['carry','total','clubSpeed','ballSpeed','launch','direction','spin'];
 shots.forEach((s,i)=>{const p=shots[i-1],ref=s.club;let why='';
  if(p&&p.club.key===s.club.key&&s.ballSpeed!=null&&same.every(k=>p[k]===s[k]))why='Identical to the shot before it, so it was probably recorded twice.';
  else if(s.carry===0)why='No carry was recorded.';
  else if(s.total!=null&&s.total<s.carry-1)why=`The total (${r0(s.total)}) is shorter than the carry (${r0(s.carry)}).`;
  else if(ref.cap&&s.smash>ref.cap)why=`Ball speed ${r0(s.ballSpeed)} mph from a ${r0(s.clubSpeed)} mph swing is more than this club can give. The club speed was probably read too low.`;
  else if(s.smash!=null&&s.smash<RULES.barelyHit)why=`Ball speed ${r0(s.ballSpeed)} mph from a ${r0(s.clubSpeed)} mph swing. Either you barely caught it or the ball was misread.`;
  if(why){s.kind='misread';s.why=why;}
 });
}
function longOnes(shots){const m=median(shots.map(s=>s.carry));if(shots.length<RULES.minShots)return;for(const s of shots)if(s.carry>m*RULES.longCarry){s.kind='misread';s.why=`Carried ${r0(s.carry)}, far past your usual ${r0(m)}. Check that the right club was selected.`;}}

function analyzeClub(shots){
 const c=shots[0].club;let good=shots.filter(s=>s.kind!=='misread');
 const enough=good.length>=RULES.minShots,mid=median(good.map(s=>s.carry)),speed=median(good.map(s=>s.clubSpeed));
 const scattered=enough&&(spread(good.map(s=>s.carry))/mid>RULES.scatterCarry||spread(good.map(s=>s.launch))>RULES.scatterLaunch);
 if(!scattered){longOnes(good);good=good.filter(s=>s.kind!=='misread');}
 for(const s of good){
  const slow=enough&&speed&&s.clubSpeed!=null&&s.clubSpeed<speed*RULES.slowSwing;s.kind='counted';
  if(scattered){
   if(slow)s.kind='slow';
   else if(c.launch&&s.launch!=null&&s.launch<c.launch[0]-RULES.launchMiss)s.kind='low';
   else if(c.launch&&s.launch!=null&&s.launch>c.launch[1]+RULES.launchMiss)s.kind='high';
  }else if(enough&&s.carry<mid*RULES.shortCarry)s.kind=slow?'slow':'short';
  if(s.kind==='slow')s.why=`${r0(s.clubSpeed)} mph swing against your usual ${r0(speed)}. A part swing, a mishit, or a low club speed reading.`;
  if(s.kind==='short')s.why=`Normal swing speed, but it carried ${r0(s.carry)} against your usual ${r0(mid)}. Looks like a mishit.`;
 }
 const counted=scattered?good:good.filter(s=>s.kind==='counted'),carries=counted.map(s=>s.carry),pick=k=>median(counted.map(s=>s[k]));
 return {key:c.key,name:c.name,ref:c,shots,good,counted,scattered,enough:counted.length>=RULES.minShots,
  carry:scattered?null:pick('carry'),total:scattered?null:pick('total'),average:mean(shots.map(s=>s.carry)),
  best:good.length?good.reduce((a,b)=>b.carry>a.carry?b:a):null,worst:good.length?good.reduce((a,b)=>b.carry<a.carry?b:a):null,
  launch:pick('launch'),launchCount:known(counted.map(s=>s.launch)).length,smash:pick('smash'),clubSpeed:pick('clubSpeed'),ballSpeed:pick('ballSpeed'),
  steady:carries.length?spread(carries)/median(carries):null};
}

function checkDirection(shots){
 const d=known(shots.map(s=>s.direction));if(d.length<10)return {trusted:false,few:true,notes:[]};
 const notes=[],max=Math.max(...d.map(Math.abs)),atMax=d.filter(x=>Math.abs(x)===max).length,right=d.filter(x=>x>0).length,left=d.filter(x=>x<0).length,side=right>=left?'right':'left',most=Math.max(right,left);
 if(max>0&&atMax>=5&&atMax/d.length>=.1)notes.push(`${atMax} of ${d.length} shots read exactly ${r1(max)}° off line and none read more. Real shots don't all stop at one number, so the monitor probably hit its limit.`);
 if(most/d.length>=.9)notes.push(`${most} of ${d.length} shots read ${side}. The unit may have been aimed ${side==='right'?'left':'right'} of your target. Line it up with the ball and target before your next session.`);
 return {trusted:!notes.length,notes,side,share:most/d.length,mid:median(d)};
}

function workOn(clubs,direction){
 const out=[],ready=clubs.filter(c=>c.enough&&!c.scattered);
 const scattered=clubs.filter(c=>c.scattered);
 if(scattered.length){
  const facts=scattered.map(c=>{const low=c.good.filter(s=>s.kind==='low').length,high=c.good.filter(s=>s.kind==='high').length;return `${c.name}: carries from ${r0(c.worst.carry)} to ${r0(c.best.carry)} yards`+(low+high?`. ${low} came out very low and ${high} very high, out of ${c.good.length}`:'')+'.';});
  const both=scattered.some(c=>c.good.some(s=>s.kind==='low'))&&scattered.some(c=>c.good.some(s=>s.kind==='high'));
  out.push({id:'contact',title:`Clean contact with your ${list(scattered.map(c=>c.name.toLowerCase()))}`,facts,
   means:both?'Very low, long shots are usually thin. Very high, short ones are usually chunked or slid under. Both often come from the club bottoming out behind the ball.':'The distances vary too much to trust a yardage yet.',
   tryThis:'Put a towel about 4 inches behind the ball and miss it. Start with 10 half swings, keep a little more weight on your front foot, and go to full swings once most are clean.',
   unless:'If you were mixing full and part swings on purpose, ignore this one.'});
 }
 const weak=ready.filter(c=>c.ref.smash&&c.smash!=null&&c.smash<=c.ref.smash-RULES.smashLoss);
 if(weak.length)out.push({id:'strike',title:`Ball speed with your ${list(weak.map(c=>c.name.toLowerCase()))}`,
  facts:weak.map(c=>`${c.name}: club speed ${r0(c.clubSpeed)}, ball speed ${r0(c.ballSpeed)} mph. A centered strike gives about ${r0(c.clubSpeed*c.ref.smash)}.`),
  means:'Speed is being lost at contact, most often by missing the middle of the face.',tryThis:'Spray foot powder on the face, hit 10, and see where the marks are. Aim to move them to the middle before swinging harder.',unless:'This depends on the club speed reading, which is less certain than ball speed.'});
 const low=ready.filter(c=>c.ref.launch&&c.ref.order>=20&&c.launchCount>=RULES.minShots&&c.launch<=c.ref.launch[0]-RULES.lowLaunch);
 if(low.length){
  const higher=low.filter(c=>c.best.launch!=null&&c.best.launch>=c.launch+3);
  out.push({id:'launch',title:`Low launch with your ${list(low.map(c=>c.name.toLowerCase()))}`,facts:low.map(c=>`${c.name}: usually ${r0(c.launch)}°. A full swing is normally ${c.ref.launch[0]}–${c.ref.launch[1]}°.`).concat(higher.length?[`Your longest ${list(higher.map(c=>c.name.toLowerCase()))} launched higher, at ${list(higher.map(c=>r0(c.best.launch)+'°'))}.`]:[]),
   means:'Low launch often comes from thin contact, the ball too far back, or hands too far ahead at impact.',tryThis:'Move the ball up about one ball width and hit 10. Watch whether launch and carry rise together.',unless:'Newer irons with strong lofts launch a few degrees lower, so check yours.'});
 }
 const bag=ready.filter(c=>c.ref.order<50).sort((a,b)=>a.ref.order-b.ref.order);
 const close=bag.slice(1).map((c,i)=>[bag[i],c]).filter(([a,b])=>a.carry-b.carry<RULES.overlap);
 if(close.length)out.push({id:'gaps',title:'Clubs that go the same distance',facts:close.map(([a,b])=>`${a.name} carries ${r0(a.carry)} and ${b.name.toLowerCase()} carries ${r0(b.carry)}.`),
  means:'The longer club is not earning its place yet.',tryThis:'Hit 10 of each, switching every shot, and compare again. If they still match, a different club may fill that spot better.',unless:''});
 if(direction.trusted&&direction.share>=.75&&Math.abs(direction.mid)>=3)out.push({id:'direction',title:`Shots starting ${direction.side}`,facts:[`${r0(direction.share*100)}% started ${direction.side} of target, typically ${r1(Math.abs(direction.mid))}°.`],
  means:`The face is usually pointing ${direction.side} at impact, or you are aimed there.`,tryThis:'Lay a club on the ground along your toes and check it points at the target.',unless:'Make sure the monitor itself is aimed at the target.'});
 return out;
}

function analyze(text,{date=null}={}){
 const all=read(text),{skipped,has}=all;
 // A file can hold more than one day. With a date, only that day's shots count.
 const shots=date&&all.shots.some(s=>isoDay(s.date))?all.shots.filter(s=>isoDay(s.date)===date):all.shots;
 if(!shots.length)throw Error(`This file has no shots from ${date}.`);
 findMisreads(shots);
 const groups=new Map();for(const s of shots){if(!groups.has(s.club.key))groups.set(s.club.key,[]);groups.get(s.club.key).push(s);}
 const clubs=[...groups.values()].map(analyzeClub).sort((a,b)=>a.ref.order-b.ref.order||a.name.localeCompare(b.name));
 const good=shots.filter(s=>s.kind!=='misread'),ready=clubs.filter(c=>c.enough&&!c.scattered),top=(k)=>good.filter(s=>s[k]!=null).reduce((a,b)=>!a||b[k]>a[k]?b:a,null);
 const direction=checkDirection(shots),notes=[...direction.notes];
 const noLaunch=has.launch?shots.filter(s=>s.launch==null):[];
 if(noLaunch.length)notes.push(`${plural(noLaunch.length,'shot')} had no launch angle. The distances still count. Set the unit about 5 feet behind the ball, level with the mat.`);
 if(skipped)notes.push(`${plural(skipped,'row')} had no club or no carry and could not be used.`);
 const dates=[...new Set(shots.map(s=>s.date).filter(Boolean))].sort();
 return {count:shots.length,skipped,clubs,dates,direction,notes,noLaunch:noLaunch.map(s=>s.no),
  misreads:shots.filter(s=>s.kind==='misread'),setAside:shots.filter(s=>s.kind==='short'||(s.kind==='slow'&&!clubs.find(c=>c.key===s.club.key).scattered)),
  highs:{longest:top('carry'),fastest:top('ballSpeed'),steadiest:ready.length>1?ready.reduce((a,b)=>b.steady<a.steady?b:a):null,loosest:ready.length>1?ready.reduce((a,b)=>b.steady>a.steady?b:a):null},
  workOn:workOn(clubs,direction)};
}
// What went well, from the same rules turned round.
function wentWell(clubs){
 const out=[],ready=clubs.filter(c=>c.enough&&!c.scattered);
 const steady=ready.filter(c=>c.steady<=RULES.steady).sort((a,b)=>a.steady-b.steady).slice(0,3);
 if(steady.length)out.push({id:'steady',title:`Steady distance with your ${list(steady.map(c=>c.name.toLowerCase()))}`,facts:steady.map(c=>{const k=c.counted.map(s=>s.carry);return `${c.name}: ${c.counted.length} of ${c.shots.length} shots counted, and the middle half of them carried ${r0(quantile(k,.25))} to ${r0(quantile(k,.75))} yards.`;})});
 const clean=ready.filter(c=>c.ref.smash&&c.smash!=null&&c.smash>=c.ref.smash-RULES.cleanStrike);
 if(clean.length)out.push({id:'clean',title:`Good strike with your ${list(clean.map(c=>c.name.toLowerCase()))}`,facts:clean.map(c=>`${c.name}: ${r0(c.ballSpeed)} mph of ball speed from ${r0(c.clubSpeed)} mph of club speed, close to a centered strike.`)});
 return out;
}

// Chip, putt and bunker sets: the records web/engine/practice.js saves (practiceSessions[].drills plus optional fields).
// Putts: success = holed when radius is null; with a radius it is lag putting, success = finished inside it, holed apart.
// Chips and bunker shots: success = finished inside radius. holed, onGreen, upDown and out are their own counts.
const NOUN={Putting:'putts',Chipping:'chips',Bunker:'bunker shots'};
// PGA Tour make rates on the course, as published by golf.com ("PGA Tour putting make percentages by distance",
// read 2026-12-30; the article names no season). Ranges are placed at their middle. Practice-green putts are easier
// than putts on the course, so this is a reference point, not a pass mark.
const TOUR=[[3,.994],[4,.914],[5,.807],[6,.702],[7,.606],[8,.529],[9,.464],[10,.413],[13,.301],[17.5,.183],[22.5,.125],[30,.055]];
RULES.tourPutts=TOUR;
// Lag putting and short-game marks are this app's own estimates, not published numbers: a lag inside 3 feet,
// a chip inside 6 feet and a bunker shot out of the sand.
Object.assign(RULES,{lagGood:.7,lagWork:.5,lagRadius:3,chipRadius:6,bunkerRadius:10});
function tourMake(ft){const t=TOUR;if(ft<=t[0][0])return t[0][1];for(let i=1;i<t.length;i++)if(ft<=t[i][0]){const [a,x]=t[i-1],[b,y]=t[i];return x+(y-x)*(ft-a)/(b-a);}return t[t.length-1][1];}
const count=n=>Number.isInteger(n)&&n>=0;
function validSet(d){const maybe=n=>n==null||Number.isFinite(n)&&n>=0,upTo=n=>n==null||count(n)&&n<=d.attempts;
 return !!d&&typeof d==='object'&&Object.hasOwn(NOUN,d.kind)&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&count(d.attempts)&&d.attempts>0&&upTo(d.success)&&upTo(d.holed)&&upTo(d.onGreen)&&upTo(d.upDown)&&upTo(d.out)&&maybe(d.distance)&&maybe(d.radius)&&(d.unit==null||['ft','yd'].includes(d.unit));}
const ftWord=(n,u)=>`${r1(n)} ${u==='yd'?'yd':'ft'}`;
function groupSets(sets){
 const groups=new Map();
 for(const d of sets){const unit=d.unit||'ft',c=d.club&&d.kind!=='Putting'?club(d.club):null,flight=['high','low'].includes(d.flight)?d.flight:null,dist=d.distance??(Array.isArray(d.distances)&&d.distances.length?d.distances.join('-'):null),lag=d.kind==='Putting'&&d.radius!=null;
  const key=JSON.stringify([d.kind,dist,unit,d.radius??null,c&&c.key,flight]);
  let g=groups.get(key);if(!g){g={kind:d.kind,lag,distance:d.distance??null,distances:d.distance==null&&Array.isArray(d.distances)?d.distances:null,unit,radius:d.radius??null,club:c?c.name:null,flight,style:d.style||null,attempts:0,scored:0,success:0,sets:0,extra:{}};groups.set(key,g);}
  g.attempts+=d.attempts;g.sets++;if(d.success!=null){g.scored+=d.attempts;g.success+=d.success;}
  for(const k of ['holed','onGreen','upDown','out'])if(d[k]!=null){const e=g.extra[k]??={n:0,of:0};e.n+=d[k];e.of+=d.attempts;}
  for(const c2 of (d.close||[]).slice(1))if(c2&&c2.radius!=null&&c2.count!=null){const e=g.extra['close'+c2.radius]??={n:0,of:0,radius:c2.radius};e.n+=c2.count;e.of+=d.attempts;}}
 return [...groups.values()].map(g=>{
  const from=g.distance!=null?` from ${ftWord(g.distance,g.unit)}`:g.distances?` from ${g.distances.join(' to ')} ${g.unit}`:'',ft=g.distance==null?null:g.unit==='yd'?g.distance*3:g.distance;
  const name=g.lag?'Lag putts':g.flight==='high'?'High '+NOUN[g.kind]:g.flight==='low'?'Low '+NOUN[g.kind]:NOUN[g.kind][0].toUpperCase()+NOUN[g.kind].slice(1);
  g.label=`${name}${from}${g.club?', '+g.club.toLowerCase():''}`;
  g.rate=g.scored?g.success/g.scored:null;
  const did=g.kind==='Putting'&&!g.lag?'made':`inside ${ftWord(g.radius,'ft')}`;
  const parts=[];
  if(g.rate!=null&&(g.kind==='Putting'&&!g.lag||g.radius!=null))parts.push(`${g.success} of ${g.scored} ${did} (${r0(g.rate*100)}%)`);
  const word={holed:'holed',onGreen:'on the green',upDown:'up and down',out:'out of the sand'};
  for(const [k,e] of Object.entries(g.extra))parts.push(k.startsWith('close')?`${e.n} of ${e.of} inside ${ftWord(e.radius,'ft')}`:`${e.n} of ${e.of} ${word[k]}`);
  if(!parts.length)parts.push(`${g.attempts} hit, result not recorded`);else if(g.attempts>g.scored&&g.rate!=null)parts.push(`${g.attempts-g.scored} more with no result`);
  g.result=parts.join(', ');
  g.verdict=null;g.mark=null;
  const judged=n=>n>=RULES.minSet;
  if(g.kind==='Putting'&&!g.lag&&ft!=null&&g.rate!=null&&judged(g.scored)){const t=tourMake(ft);g.mark=`Tour players make about ${r0(t*100)}% from there on the course.`;g.verdict=g.rate>=t?'good':g.rate<t-RULES.puttGap?'work':null;}
  if(g.lag&&g.rate!=null&&judged(g.scored)&&g.radius<=RULES.lagRadius&&(ft==null||ft>=15))g.verdict=g.rate>=RULES.lagGood?'good':g.rate<RULES.lagWork?'work':null;
  if(g.kind==='Chipping'&&g.rate!=null&&judged(g.scored)&&g.radius!=null&&g.radius<=RULES.chipRadius)g.verdict=g.rate>=RULES.chipGood?'good':g.rate<RULES.chipWork?'work':null;
  if(g.kind==='Bunker'){const out=g.extra.out;if(out&&judged(out.of))g.verdict=out.n/out.of>=RULES.bunkerGood?'good':out.n/out.of<RULES.bunkerWork?'work':null;else if(g.rate!=null&&judged(g.scored)&&g.radius<=RULES.bunkerRadius)g.verdict=g.rate>=RULES.chipGood?'good':g.rate<RULES.chipWork?'work':null;}
  if(!g.verdict&&g.scored&&!judged(g.scored))g.note=`Only ${g.scored} with a result, so not judged yet. Ten or more makes a fair read.`;
  return g;});
}
const SET_TIPS={Putting:'Stay at this distance and putt in sets of 10. Move back only after you make 7.',Lag:'Put a tee 3 feet past the hole and try to finish every putt between the hole and the tee. Count how many stop in that zone.',Chipping:'Pick a landing spot and mark it with a tee. Hit 10 trying only to land on it, then check how close they finish.',Bunker:'Draw a line in the sand 2 inches behind the ball. Hit 10 with the club entering on the line.'};
function setPoints(groups,verdict){
 const kinds=[['Putting',g=>g.kind==='Putting'&&!g.lag],['Lag',g=>g.lag],['Chipping',g=>g.kind==='Chipping'],['Bunker',g=>g.kind==='Bunker']];
 return kinds.map(([kind,f])=>({kind,hit:groups.filter(g=>f(g)&&g.verdict===verdict)})).filter(x=>x.hit.length).map(({kind,hit})=>({id:kind.toLowerCase(),
  title:verdict==='good'?{Putting:'Good putting',Lag:'Good lag putting',Chipping:'Good chips',Bunker:'Good bunker play'}[kind]:{Putting:'Making more putts',Lag:'Lag putting closer',Chipping:'Chipping it closer',Bunker:'Getting out of the bunker'}[kind],
  facts:hit.map(g=>`${g.label}: ${g.result}.${g.mark?' '+g.mark:''}`),...(verdict==='good'?{}:{means:'',tryThis:SET_TIPS[kind],unless:''})}));}

// Highs and lows of a launch monitor file, in words.
function highsLows(launch){
 if(!launch)return {highs:[],lows:[]};
 const h=launch.highs,highs=[],lows=[];
 if(h.longest)highs.push(`Longest carry: ${r0(h.longest.carry)} yards with your ${h.longest.club.name.toLowerCase()} (shot ${h.longest.no}).`);
 if(h.fastest&&h.fastest!==h.longest)highs.push(`Fastest ball: ${r0(h.fastest.ballSpeed)} mph with your ${h.fastest.club.name.toLowerCase()} (shot ${h.fastest.no}).`);
 const mid=c=>{const k=c.counted.map(s=>s.carry);return `the middle half carried ${r0(quantile(k,.25))} to ${r0(quantile(k,.75))} yards`;};
 if(h.steadiest)highs.push(`Steadiest distance: your ${h.steadiest.name.toLowerCase()}, ${mid(h.steadiest)}.`);
 if(h.loosest)lows.push(`Least steady: your ${h.loosest.name.toLowerCase()}, ${mid(h.loosest)}.`);
 for(const c of launch.clubs.filter(c=>c.scattered))lows.push(`Your ${c.name.toLowerCase()} was too scattered for a yardage: ${r0(c.worst.carry)} to ${r0(c.best.carry)} yards.`);
 if(launch.setAside.length)lows.push(`${plural(launch.setAside.length,'shot')} looked like mishits and were left out of your yardages.`);
 if(launch.misreads.length)lows.push(`${plural(launch.misreads.length,'reading')} looked wrong and were left out.`);
 return {highs,lows};
}

// One practice session: launch monitor shots, chip/putt/bunker sets, or both. A session is one day.
// With a file and no date, the file's days are used. Good, bad and what to improve come out of the same rules.
function session({csv=null,sets=[],date=null}={}){
 const launch=csv==null?null:analyze(csv,{date}),usable=(Array.isArray(sets)?sets:[]).filter(validSet);
 const days=date?[date]:launch?launch.dates.map(isoDay).filter(Boolean):[usable.map(d=>d.date).sort().pop()].filter(Boolean);
 const groups=groupSets(usable.filter(d=>days.includes(d.date)));
 if(!launch&&!groups.length)throw Error('There is nothing recorded for that practice yet.');
 const good=[...(launch?wentWell(launch.clubs):[]),...setPoints(groups,'good')],workOn=[...(launch?launch.workOn:[]),...setPoints(groups,'work')];
 const {highs,lows}=highsLows(launch);
 return {days,launch,sets:groups,good,workOn,highs,lows,
  bad:workOn.map(w=>({title:w.title,facts:w.facts})),improve:workOn.map(w=>({title:w.title,tryThis:w.tryThis,unless:w.unless||''})),
  spoken:spoken({good,workOn,launch,groups})};
}
// A short version to read out: the best thing, the main thing to work on, and the first drill.
function spoken({good,workOn,launch,groups}){
 const n=(launch?launch.count:0),k=groups.reduce((a,g)=>a+g.attempts,0),parts=[];
 parts.push(`Practice summary. ${[n?plural(n,'launch monitor shot'):'',k?`${k} chips, putts and bunker shots`:''].filter(Boolean).join(' and ')}.`);
 if(good[0])parts.push(`Went well: ${good[0].title.toLowerCase()}.`);else parts.push('Nothing stood out as good enough to call yet.');
 if(workOn[0])parts.push(`Work on: ${workOn[0].title.toLowerCase()}. ${workOn[0].tryThis}`);else parts.push('Nothing needs work from this session.');
 if(workOn.length>1)parts.push(`${plural(workOn.length-1,'more thing')} on the screen.`);
 return parts.join(' ');
}
function isoDay(v){let m=String(v).match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);if(m)return [m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');m=String(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);return m?[m[3],m[1].padStart(2,'0'),m[2].padStart(2,'0')].join('-'):null;}
const fileDays=text=>[...new Set(read(text).shots.map(s=>isoDay(s.date)).filter(Boolean))].sort();
const api={session,analyze,read,club,number,validSet,groupSets,highsLows,tourMake,fileDays,isoDay,RULES,REF};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.LaunchInsights=api;
})(typeof globalThis!=='undefined'?globalThis:this);
