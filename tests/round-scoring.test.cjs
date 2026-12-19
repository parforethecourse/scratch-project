const test=require('node:test'),assert=require('assert/strict'),C=require('../web/core.js'),L=require('../web/score-language.js');
test('conversational score finishes use only the intended hole',()=>{
 const d=fresh();
 for(const [hole,score] of [[2,4],[1,1]])assert.throws(()=>C.validateTranscriptIntent('Okay, I got a four on the first hole.',{operations:[{type:'hole',hole,score}]},d),/hole|strokes/);
 for(const [hole,score] of [[2,4],[1,1]])assert.throws(()=>C.validateTranscriptIntent('Okay, I got a four on the first hole.',{operations:[{type:'hole',hole,score}]},d),/hole|strokes/);
 for(const [raw,n] of [['And then I two-putted for par.',4],['2 putt for bogey',5],['Okay, I got a four on the first hole.',4],['Then, I two putted for bogey.',5]]){
  const p=L.parse(raw,d);assert.ok(p,raw);C.validateTranscriptIntent(raw,p,d);
  const a=apply(d,L.complete(raw,d,p).plan);assert.equal(a.rounds[0].holeData[0].score,n);assert.equal(a.active.hole,2);assert.equal(a.rounds[0].holeData[1].score,undefined);
 }
 d.active.hole=2;const raw='Okay, I got a four on the first hole.',p=L.parse(raw,d);C.validateTranscriptIntent(raw,p,d);assert.equal(apply(d,L.complete(raw,d,p).plan).active.hole,2);
 for(const q of ['And then I two-putted for par?','Okay, maybe I got four on the first hole.','I did not two-putt for bogey.'])assert.equal(L.parse(q,d),null);
});
test('spoken relative finishes work after separate shots, with pronouns and dictation hyphens',()=>{
 for(const [raw,delta,putts] of [['I two-putted for par.',0,2],['I two putted for a bogey.',1,2],['I three-putted for double bogey.',2,3],['I finished with a par.',0,null],['I finished with a bogey.',1,null],['I putted for a par.',0,null],['I finished the hole with a birdie.',-1,null]]){
  const d=fresh();d.rounds[0].holeData[0].shots=[{id:'tee',club:'Driver',total:240},{id:'approach',club:'7 Iron',total:150}];
  const p=L.parse(raw,d);assert.ok(p,raw);assert.equal(p.needsReview,false,raw);C.validateTranscriptIntent(raw,p,d);
  const completed=L.complete(raw,d,p),after=apply(d,completed.plan),h=after.rounds[0].holeData[0];assert.equal(h.score,4+delta,raw);assert.equal(h.putts,putts??undefined,raw);assert.equal(h.shots.length,2);assert.equal(after.active.hole,2);assert.equal(after.rounds[0].holeData[1].score,undefined);
 }
});
test('relative finishes preserve pending unknown par and questions or uncertainty never create scores',()=>{
 const d=fresh();delete d.rounds[0].holeData[0].par;const raw='I two-putted for par.',p=L.parse(raw,d);assert.ok(p);C.validateTranscriptIntent(raw,p,d);const out=apply(d,L.complete(raw,d,p).plan);assert.equal(out.active.hole,1);assert.equal(out.rounds[0].holeData[0].score,undefined);assert.equal(out.rounds[0].holeData[0].relativeScore,0);assert.equal(out.rounds[0].holeData[0].putts,2);assert.equal(out.rounds[0].holeData[0].scorePending,'course');
 assert.deepEqual(L.parse('Did I two-putt for par?',fresh()).operations,[]);
 for(const s of ['I think I finished with a par.','Maybe I two-putted for bogey.','I did not finish with par.'])assert.equal(L.parse(s,fresh()),null,s);
});
const text='I scored a bogey on four, par on five, double bogey on six, birdie on seven, bogey on eight, and par on nine.';
const state=()=>({rounds:[{id:'r',date:'2026-12-11',course:'Hypothetical course only',tees:'Green',holes:18,holeData:[4,3,5,4,3,4].map((par,i)=>({hole:i+4,par,...(i===0?{putts:2,fir:'yes',shots:[{id:'shot',club:'Driver',total:230}]}:{})}))}],practice:[],notes:[],active:{mode:'round',roundId:'r',hole:10}});
function apply(d,plan,id='request'){return C.applyPlan(d,plan,{requestId:id,makeId:()=>crypto.randomUUID(),date:'2026-12-11'});}
test('six relative results use only each stored par, total 26 and preserve the playing hole',()=>{const d=state(),after=apply(d,L.parse(text,d));assert.deepEqual(after.rounds[0].holeData.map(h=>h.score),[5,3,7,3,4,4]);assert.equal(after.rounds[0].holeData.reduce((n,h)=>n+h.score,0),26);assert.equal(after.active.hole,10);assert.equal(d.rounds[0].holeData[0].score,undefined);});
test('range wording, grouped verbs, numerical scores and last-hole references are parsed conservatively',()=>{for(const [raw,count] of [['Holes four through nine were bogey, par, double bogey, birdie, bogey and par.',6],['I bogeyed four and five, parred six, and birdied seven.',4],['On four I got a five, on five I got a four, and on six I got a six.',3],['I parred the last three holes.',3]]){const d=state(),p=L.parse(raw,d);assert.equal(p.operations.length,count,raw);assert.equal(apply(d,p).active.hole,10);}});
test('bogey par 3, birdie par 5 and double bogey par 4 are deterministic',()=>{for(const [par,relative,score] of [[3,1,4],[5,-1,4],[4,2,6]]){const d=state();d.rounds[0].holeData[0].par=par;assert.equal(apply(d,{message:'test',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:relative}]}).rounds[0].holeData[0].score,score);}});
test('all eight named relative outcomes convert using stored par five',()=>{for(const [term,score] of [['albatross',2],['eagle',3],['birdie',4],['par',5],['bogey',6],['double bogey',7],['triple bogey',8],['quadruple bogey',9]]){const d=state();d.rounds[0].holeData[0].par=5;assert.equal(apply(d,L.parse(term+' on four',d)).rounds[0].holeData[0].score,score,term);}});
test('missing pars preserve relative results and resolve when reviewed par arrives',()=>{let d=state();delete d.rounds[0].holeData[0].par;d=apply(d,{message:'test',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:1,par:5}]});let h=d.rounds[0].holeData[0];assert.equal(h.score,undefined);assert.equal(h.par,undefined);assert.equal(h.relativeScore,1);assert.equal(h.scorePending,'course');h.par=3;d=C.validateState(d);assert.equal(d.rounds[0].holeData[0].score,4);assert.equal(d.rounds[0].holeData[0].scorePending,undefined);});
test('mixed scores retain shot and non-score statistics without invention',()=>{const d=state(),p=L.parse('Bogey on four, on five I got a four, birdie on six.',d),out=apply(d,p);assert.deepEqual(out.rounds[0].holeData.slice(0,3).map(h=>h.score),[5,4,4]);assert.deepEqual(out.rounds[0].holeData[0].shots,d.rounds[0].holeData[0].shots);assert.equal(out.rounds[0].holeData[0].fir,'yes');assert.equal(out.rounds[0].holeData[1].putts,undefined);assert.equal(out.rounds[0].holeData[1].gir,undefined);});
test('numeric-relative conflicts are flagged and totals remain incomplete',()=>{const fixture=state(),d=apply(fixture,L.parse('On four I got a six for par',fixture));const h=d.rounds[0].holeData[0];assert.equal(h.score,undefined);assert.equal(h.scorePending,'review');assert.deepEqual(h.scoreConflict,{reported:6,calculated:4});const fixed=apply(d,{message:'test',needsReview:false,operations:[{type:'hole',hole:4,score:6}]},'correction');assert.equal(fixed.rounds[0].holeData[0].score,6);assert.equal(fixed.rounds[0].holeData[0].relativeScore,undefined);});
test('corrections replace an existing hole and retries are idempotent',()=>{const d=state(),p=L.parse(text,d),a=apply(d,p),b=apply(a,p);assert.deepEqual(a,b);const corrected=apply(a,L.parse('Actually, hole seven was a par, not a birdie.',a),'correction');assert.equal(corrected.rounds[0].holeData.length,6);assert.equal(corrected.rounds[0].holeData.find(h=>h.hole===7).score,4);assert.equal(corrected.active.hole,10);});
test('missing results, ambiguous ranges, hypothetical questions and impossible scoring are not guessed',()=>{assert.equal(L.parse('I forgot to log the last five holes.',state()).needsReview,true);assert.equal(L.parse('Holes four through nine were par and bogey.',state()).needsReview,true);assert.equal(L.parse('What if I birdie hole four?',state()),null);assert.throws(()=>apply(state(),{message:'bad',needsReview:false,operations:[{type:'hole',hole:4,relativeScore:5}]}));});

test('whole-hole recap captures explicit shots and putts using saved par without moving the playing hole',()=>{const d=state();d.rounds[0].holeData.push({hole:'2',par:4});const raw='Describing my shots on hole two, Hit my driver 245 yards. My six iron 165 and two putted for par. Period.';const plan=L.parse(raw,d);assert.ok(plan);const after=apply(d,plan),h=after.rounds[0].holeData.find(h=>h.hole==='2');assert.equal(h.score,4);assert.equal(h.putts,2);assert.deepEqual(h.shots.map(s=>[s.club,s.total]),[['Driver',245],['6 Iron',165]]);assert.equal(h.fir,undefined);assert.equal(h.gir,undefined);assert.equal(after.active.hole,10);});

test('individual shot and final result update the same hole without clearing prior shots',()=>{let d=state();d.active.hole=1;d.rounds[0].holeData.push({hole:'1',par:4});for(const raw of ['I hit my seven iron 152 just right of the flag.','In for bogey.'])d=apply(d,L.parse(raw,d),crypto.randomUUID());const h=d.rounds[0].holeData.find(h=>Number(h.hole)===1);assert.equal(h.shots.at(-1).total,152);assert.equal(h.score,5);assert.equal(h.putts,undefined);assert.equal(d.active.hole,1);});
test('putting narrative saves explicit bogey but does not confuse feet with strokes or invent putts',()=>{const d=state();d.active.hole=1;d.rounds[0].holeData.push({hole:'1',par:4});const p=L.parse('A 24 foot putt, missed it right, missed my tap-in, and in for bogey.',d),a=apply(d,p),h=a.rounds[0].holeData.find(h=>Number(h.hole)===1);assert.equal(h.score,5);assert.equal(h.putts,undefined);});
test('unsupported score additions in a shot interpretation are rejected',()=>{assert.throws(()=>C.validateTranscriptIntent('I hit my seven iron 152 just right of the flag.',{operations:[{type:'shot',hole:1,club:'7 Iron',total:152},{type:'hole',hole:3,score:4}]}),/not supported/);});

const fresh=()=>{const d=state();d.active.hole=1;d.rounds[0].holeData=[{hole:'1',par:4},{hole:'2',par:4}];return d;};
test('a complete recap counts clubs, chip and putts, then advances atomically without scoring other holes',()=>{const d=fresh(),raw='I hit a driver 235, I hit a seven iron 150, and then I chipped on and three putted.',p=L.parse(raw,d);C.validateTranscriptIntent(raw,p,d);const done=L.complete(raw,d,p),a=apply(d,done.plan),h=a.rounds[0].holeData[0];assert.equal(h.score,6);assert.equal(h.chips,1);assert.equal(h.putts,3);assert.equal(h.shots.length,2);assert.equal(a.active.hole,2);assert.match(done.completion.message,/6, double bogey.*hole 2/);assert.equal(a.rounds[0].holeData[1].score,undefined);assert.deepEqual(a,apply(a,done.plan));});
test('relative recap is checked against arithmetic rather than silently picking a result',()=>{const d=fresh(),raw='I hit the driver, I hit an eight iron, I chipped on, I two putted for bogey.',p=L.parse(raw,d);assert.ok(p);assert.equal(p.needsReview,false);C.validateTranscriptIntent(raw,p,d);assert.equal(apply(d,L.complete(raw,d,p).plan).rounds[0].holeData[0].score,5);const bad=L.parse(raw.replace('two putted','three putted'),d);assert.equal(bad.needsReview,true);assert.equal(bad.operations.length,0);});
test('final score advances once; corrections and catchup preserve the playing hole',()=>{let d=fresh();for(const raw of ['I finished with a five.','I shot a five.','In for bogey.']){const p=L.parse(raw,d);C.validateTranscriptIntent(raw,p,d);const a=apply(d,L.complete(raw,d,p).plan);assert.equal(a.active.hole,2);assert.equal(a.rounds[0].holeData[0].score,5);}d.active.hole=2;const p=L.parse('Actually, hole one was a par.',d);assert.equal(apply(d,L.complete('Actually, hole one was a par.',d,p).plan).active.hole,2);});
test('incomplete putting and duplicate full recap ask for final score without adding duplicate shots',()=>{const d=fresh();assert.equal(L.parse('Three putted.',d).needsReview,true);d.rounds[0].holeData[0].shots=[{id:'existing',club:'Driver',total:235}];const p=L.parse('I hit driver 235 and seven iron 150 and chipped on and three putted.',d);assert.equal(p.needsReview,true);assert.equal(p.operations.length,0);assert.equal(C.narratedHole('I hit driver 235 and maybe chipped on and three putted.'),null);});
test('missing par does not prevent numeric completion, but pending relative results do not advance',()=>{const d=fresh();delete d.rounds[0].holeData[0].par;assert.equal(apply(d,L.complete('I shot five.',d,L.parse('I shot five.',d)).plan).active.hole,2);const p=L.complete('In for bogey.',d,L.parse('In for bogey.',d));assert.equal(p.completion,undefined);assert.equal(apply(d,p.plan).active.hole,1);});
test('last hole stays in round and completed next holes are never silently overwritten',()=>{const d=fresh();d.active.hole=18;d.rounds[0].holeData.push({hole:'18',par:4});const done=L.complete('I shot five.',d,L.parse('I shot five.',d)),a=apply(d,done.plan);assert.equal(a.active.hole,18);assert.equal(a.rounds[0].closed,undefined);assert.match(done.completion.message,/Last hole/);d.active.hole=1;d.rounds[0].holeData[1].score=4;assert.equal(apply(d,L.complete('I shot five.',d,L.parse('I shot five.',d)).plan).active.hole,1);});
test('scope rejects multiple inferred holes even with a valid score word and matching numbers',()=>{const d=fresh();for(const raw of ['I shot a five.','In for bogey.','On hole one I scored five.'])assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:1,score:5},{type:'hole',hole:3,score:5}]},d),/holes|hole/);assert.doesNotThrow(()=>C.validateTranscriptIntent('Holes one through three were bogey, par and bogey.',{operations:[1,2,3].map(hole=>({type:'hole',hole,relativeScore:1}))},d));});
test('named shorthand, spoken bogey and differently worded resubmissions keep explicit score intent',()=>{const d=fresh();assert.doesNotThrow(()=>C.validateTranscriptIntent('Hole one, eight, three putts.',{operations:[{type:'hole',hole:1,score:8,putts:3}]},d));assert.equal(apply(d,L.parse('I shot a bogey.',d)).rounds[0].holeData[0].score,5);d.active.hole=2;d.notes=[{id:'done',roundId:'r',kind:'saved',notes:'I finished with five.',completedHole:1,nextHole:2}];assert.equal(L.turnState('I shot a bogey.',d,2).active.hole,1);assert.equal(L.turnState('My final score for hole two is five.',d,2).active.hole,2);});
test('late queued next shot follows advancement while retries and corrections retain their original hole',()=>{const d=fresh();d.active.hole=2;d.notes=[{id:'done',kind:'saved',roundId:'r',notes:'I finished with five.',completedHole:1,nextHole:2}];assert.equal(L.turnState('I hit driver 230.',d,1).active.hole,2);assert.equal(L.turnState('I hit driver 230.',d,1,{retry:true}).active.hole,1);assert.equal(L.turnState('Actually, three putts.',d,2).active.hole,1);assert.equal(L.turnState('I finished with five.',d,2).active.hole,1);d.notes.push({id:'new',kind:'saved',roundId:'r',notes:'I hit driver 230.'});assert.equal(L.turnState('Actually, three putts.',d,2).active.hole,2);});

test('recaps use recorded detail only and flag inconsistent counts without scoring',()=>{
 const d=fresh(),h=d.rounds[0].holeData[0];
 Object.assign(h,{shots:[{club:'Driver',total:250},{club:'9 iron',total:145},{club:'Chip',result:'fat'},{club:'Chip',result:'private text'}],chips:2,putts:2,score:6});
 const before=JSON.stringify(d),answer=L.parse('Did I bogey that hole?',d);
 assert.deepEqual(answer.operations,[]);assert.match(answer.message,/chip caught heavy, chip, 2 putts.*double bogey/);
 assert.doesNotMatch(answer.message,/private|2 chips/);assert.equal(JSON.stringify(d),before);
 h.shots.length=2;h.score=5;
 const conflict=L.parse('What did I make on hole one?',d);
 assert.match(conflict.message,/don’t add up/);assert.doesNotMatch(conflict.message,/heavy/);
 delete h.score;assert.match(L.parse('Did I bogey that hole?',d).message,/confirmed final score/);
});

const G=require('../web/shot-tracking.js');
function player(yardage=400,units='yd'){
 let state=C.validateState({rounds:[{id:'round',course:'Test',holes:18,date:'2026-12-01',
   courseCard:{id:'card',teeName:'Green',holeCount:18,units,reviewedAt:'2026-12-01',source:'test',holes:[{number:1,par:4,yardage}]},
   holeData:[]}],practice:[],notes:[],active:{mode:'round',roundId:'round',hole:1}});
 const positions=new Map();
 function turn(raw,fix,id=crypto.randomUUID()){
   const p=G.parse(raw,state)||L.parse(raw,state);
   assert.ok(p&&!p.needsReview,raw);C.validateTranscriptIntent(raw,p,state);
   state=G.apply(state,p,{requestId:id,makeId:()=>crypto.randomUUID(),date:'2026-12-01',roundId:'round'},{positions,fix,now:20000});
   return state.rounds[0].holeData.at(-1);
 }
 return {turn,get state(){return state;}};
}
test('selection and confirmation are one stroke, remaining distance alone scores nothing',()=>{
 const p=player();
 assert.equal(G.tally(p.turn("I'm going to hit my driver")),0);
 assert.equal(p.turn('I hit my driver').shots[0].distanceSource,'pending');
 const h=p.turn('Okay, I have one hundred and eighty-seven yards to the flag.');
 assert.equal(G.tally(h),1);assert.equal(h.score,undefined);
 assert.equal(h.shots[0].estimatedYards,213);assert.equal(h.shots[0].total,undefined);
 assert.equal(h.shots[0].carry,undefined);
 assert.equal(p.turn('I hit my five iron').shots[1].fromYards,187);
 assert.equal(p.turn('27 yards left').shots[1].estimatedYards,160);
});
test('spoken selection alone resolves at the next position and supports switching clubs',()=>{
 const p=player(500);
 p.turn('Going to hit driver');p.turn("I'm going to hit my mini driver");
 const h=p.turn("I have 225 yards in, I'm going to hit my four iron.");
 assert.equal(h.shots[0].club,'Mini Driver');assert.equal(h.shots[0].estimatedYards,275);
 assert.equal(h.plannedClub.club,'4 Iron');
 assert.equal(p.turn('30 left').shots[1].estimatedYards,195);
});
test('manual yardages have priority, corrections replace an estimate, IDs are idempotent',()=>{
 const p=player();
 p.turn('I hit driver',null,'first');p.turn('I hit driver',null,'first');
 assert.equal(p.turn('187 to flag, I hit a 5-iron 175 yards').shots.length,2);
 const h=p.turn('My drive went 250 yards');assert.equal(h.shots[0].total,250);
 assert.equal(h.shots[0].estimatedYards,undefined);
 assert.equal(p.turn('10 left').shots[1].total,175);
});
test('doglegs, drops, backwards shots, missing cards and recovery shots do not create inflated yardages',()=>{
 const p=player();p.turn('Driver');p.turn('187 to the flag');
 assert.equal(p.turn('Dogleg right').shots[0].estimatedYards,undefined);
 const b=player();b.turn('I hit driver');b.turn('I took a penalty stroke');
 assert.equal(b.turn('100 yards left').shots[0].estimatedYards,undefined);
 const q=player();q.turn('Driver');assert.equal(q.turn('425 left').shots[0].distanceSource,'unknown');
 const d=player(null);d.turn('Driver');assert.equal(d.turn('90 remaining').shots[0].estimatedYards,undefined);
 d.turn('Punched out with my six iron');assert.equal(d.turn('70 left').shots[1].estimatedYards,undefined);
});
test('fresh GPS identifies a dogleg total while only yardage and accuracy leave memory',()=>{
 const p=player(),a={point:[0,0],accuracy:3,timestamp:19999};
 p.turn('Dogleg');p.turn('Driver',a);
 const h=p.turn('187 to the pin, 5 iron',{...a,point:[0.002,0]});
 assert.equal(h.shots[0].gpsYards,243);assert.equal(h.shots[0].estimatedYards,undefined);
 assert.deepEqual(h.shots[0].gpsAccuracy,[3,3]);assert.ok(!JSON.stringify(p.state).includes('0.002'));
 for(const fix of [{...a,accuracy:20},{...a,timestamp:5},{...a,point:[200,2]}]){
  const b=player();b.turn('Driver',fix);assert.equal(b.turn('187 in',a).shots[0].estimatedYards,213);
 }
});
test('meter card, chips, putts, bunker, pitches and penalties form a running tally only',()=>{
 const p=player(366,'m');p.turn('I hit driver');assert.equal(p.turn('187 to flag').shots[0].estimatedYards,213);
 p.turn('Pitch with my gap wedge');p.turn('Bunker shot with my sand wedge');p.turn('I chipped on');
 p.turn('I two-putted');p.turn('Two putts');const h=p.turn('Two stroke penalty');
 assert.equal(G.tally(h),8);assert.equal(h.score,undefined);
 assert.deepEqual(h.shots.map(s=>s.swing),['Full','Pitch','Bunker']);
});
test('club aliases are per account and questions or negations never add a stroke',()=>{
 const p=player(),q=player();p.state.shotAliases=[G.alias('Big stick','Driver')];
 assert.equal(p.turn('I hit my big stick').shots[0].club,'Driver');
 assert.equal(G.parse('I hit my big stick',q.state),null);
 assert.throws(()=>G.alias('driver','5 Iron'));
 for(const raw of ['Should I hit driver?', 'I did not hit driver','Maybe a 7 iron','I hit my driver?','I have 187 to the flag, what club should I hit?','I took a practice swing'])assert.equal(G.parse(raw,p.state),null);
});

test('announcing a tee yardage with the swing does not create a second driver shot',()=>{
 for(const printed of [null,400,405]){
   const p=player(printed);
   p.turn("I'm going to hit my driver");
   const h=p.turn('400 to the flag, I hit driver');
   assert.equal(G.tally(h),1);assert.equal(h.shots[0].fromYards,400);
   assert.equal(p.turn('187 to the flag').shots[0].estimatedYards,213);
 }
});
test('a measured drive consumes the selection and stays separate from the next yardage',()=>{
 const p=player();p.turn('Going to hit driver');p.turn('I hit a 250-yard drive');
 const h=p.turn('187 to the flag, going to hit my five iron');
 assert.equal(G.tally(h),1);assert.equal(h.shots[0].total,250);
 assert.equal(h.shots[0].estimatedYards,undefined);assert.equal(h.plannedClub.club,'5 Iron');
});
test('unconfirmed clubs require clarification before short-game counts or penalties',()=>{
 const p=player();p.turn('Going to hit driver');
 for(const text of ['Two putts','I chipped on','I took a penalty stroke']){
   const plan=G.parse(text,p.state);
   assert.equal(plan.needsReview,true);assert.equal(plan.operations.length,0);
 }
 assert.equal(G.tally(p.turn('I hit driver')),1);
});
test('full recaps and late shot descriptions cannot silently duplicate saved strokes',()=>{
 const p=player();p.turn('I hit driver 250');
 const recap=L.parse('I hit driver 250, seven iron 145, two putts for par.',p.state);
 assert.equal(recap.needsReview,true);assert.equal(recap.operations.length,0);
 p.turn('I scored five');assert.equal(G.parse('I hit driver 250',p.state).needsReview,true);
});
