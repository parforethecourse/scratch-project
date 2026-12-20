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
 for(const q of ['And then I two-putted for par?','Okay, maybe I got four on the first hole.'])assert.equal(L.parse(q,d),null);
 const denied=L.parse('I did not two-putt for bogey.',d);
 assert.equal(denied.needsReview,true);assert.deepEqual(denied.operations,[]);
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
 for(const s of ['I think I finished with a par.','Maybe I two-putted for bogey.','I did not finish with par.']){
  const p=L.parse(s,fresh());assert.equal(p.needsReview,true,s);assert.deepEqual(p.operations,[],s);
 }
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
test('putts alone stay partial and duplicate full recap asks without adding duplicate shots',()=>{const d=fresh();assert.deepEqual(L.parse('Three putted.',d).operations,[{type:'hole',hole:1,putts:3}]);d.rounds[0].holeData[0].shots=[{id:'existing',club:'Driver',total:235}];const p=L.parse('I hit driver 235 and seven iron 150 and chipped on and three putted.',d);assert.equal(p.needsReview,true);assert.equal(p.operations.length,0);assert.equal(C.narratedHole('I hit driver 235 and maybe chipped on and three putted.'),null);});
test('missing par does not prevent numeric completion, but pending relative results do not advance',()=>{const d=fresh();delete d.rounds[0].holeData[0].par;assert.equal(apply(d,L.complete('I shot five.',d,L.parse('I shot five.',d)).plan).active.hole,2);const p=L.complete('In for bogey.',d,L.parse('In for bogey.',d));assert.equal(p.completion,undefined);assert.equal(apply(d,p.plan).active.hole,1);});
test('last hole stays in round and completed next holes are never silently overwritten',()=>{const d=fresh();d.active.hole=18;d.rounds[0].holeData.push({hole:'18',par:4});const done=L.complete('I shot five.',d,L.parse('I shot five.',d)),a=apply(d,done.plan);assert.equal(a.active.hole,18);assert.equal(a.rounds[0].closed,undefined);assert.match(done.completion.message,/Last hole/);d.active.hole=1;d.rounds[0].holeData[1].score=4;assert.equal(apply(d,L.complete('I shot five.',d,L.parse('I shot five.',d)).plan).active.hole,1);});
test('scope rejects multiple inferred holes even with a valid score word and matching numbers',()=>{const d=fresh();for(const raw of ['I shot a five.','In for bogey.','On hole one I scored five.'])assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:1,score:5},{type:'hole',hole:3,score:5}]},d),/holes|hole/);assert.doesNotThrow(()=>C.validateTranscriptIntent('Holes one through three were bogey, par and bogey.',{operations:[1,2,3].map(hole=>({type:'hole',hole,relativeScore:1}))},d));});
test('named shorthand, spoken bogey and differently worded resubmissions keep explicit score intent',()=>{const d=fresh();assert.doesNotThrow(()=>C.validateTranscriptIntent('Hole one, eight, three putts.',{operations:[{type:'hole',hole:1,score:8,putts:3}]},d));assert.equal(apply(d,L.parse('I shot a bogey.',d)).rounds[0].holeData[0].score,5);d.active.hole=2;d.notes=[{id:'done',roundId:'r',kind:'saved',notes:'I finished with five.',completedHole:1,nextHole:2}];assert.equal(L.turnState('I shot a bogey.',d,2).active.hole,2);assert.equal(L.parse('I shot a bogey.',d).operations[0].hole,2);assert.equal(L.turnState('My final score for hole two is five.',d,2).active.hole,2);});
test('next shot follows advancement, retries retain capture and ambiguous corrections ask',()=>{const d=fresh();d.active.hole=2;d.notes=[{id:'done',kind:'saved',roundId:'r',notes:'I finished with five.',completedHole:1,nextHole:2}];assert.equal(L.turnState('I hit driver 230.',d,1).active.hole,2);assert.equal(L.turnState('I hit driver 230.',d,1,{retry:true}).active.hole,1);assert.equal(L.turnState('Actually, three putts.',d,2).active.hole,2);assert.equal(L.parse('Actually, three putts.',d).needsReview,true);assert.equal(L.turnState('I finished with five.',d,2).active.hole,2);assert.deepEqual(L.parse('I finished with five.',d).operations,[]);d.notes.push({id:'new',kind:'saved',roundId:'r',notes:'I hit driver 230.'});assert.equal(L.turnState('Actually, three putts.',d,2).active.hole,2);});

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

test('T1–T8 recap references never mutate state or silently switch holes',()=>{
 const d=fresh(),r=d.rounds[0];
 Object.assign(r.holeData[0],{score:6});
 function check(ref,expected){
  const before=structuredClone(d),p=L.parse('What did I score on '+ref+'?',d);
  assert.deepEqual(d,before);assert.deepEqual(p.operations,[]);assert.match(p.message,expected,ref);
 }
 const ask=/Which hole/;
 d.active.hole=2;
 check('the first hole',/Hole 1.*double bogey/);
 check('the third hole',/hole 3\./);check('the eighteenth hole',/hole 18\./);
 for(const ref of ['7th hole','number 7','#7','the seventh hole'])check(ref,/no shots or score recorded for hole 7/);
 for(const ref of ['the hole before','the next hole','holes 1 and 2','hole 0','hole 19','hole zebra'])check(ref,ask);
 check('the last hole',/Hole 1.*double bogey/);
 const note={roundId:'r',kind:'saved',completedHole:4,nextHole:5};
 d.notes=[note];d.active.hole=5;check('the second hole',/Hole 2/);
 note.completedHole=3;note.nextHole=d.active.hole=4;check('the last hole',/hole 3\./);
 note.undone=true;check('the last hole',ask);
 note.undone=false;note.roundId='old';check('the last hole',ask);
 r.holes=9;check('the eighteenth',ask);
});
test('local uncertain finishes ask without applying the provider guess',()=>{
 const d=fresh();
 for(const raw of ['I didn’t make par','I think that was a bogey','Probably a par']){
  const p=L.parse(raw,d);
  assert.deepEqual(p.operations,[]);assert.equal(p.needsReview,true);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',relativeScore:0}]},d),/confirm/);
 }
});
test('T14 explicit correction binds both hole and result, preserving active 9',()=>{
 const d=state(),raw='Actually, hole seven was a par, not a birdie';
 d.active.hole=9;
 const plan=(hole,relativeScore=0)=>({message:'Correction',needsReview:false,operations:[{type:'hole',hole,relativeScore}]});
 for(const bad of [plan(3),plan(9),plan(7,-1),plan(undefined)])
  assert.throws(()=>C.validateTranscriptIntent(raw,bad,d),{code:'AI_INTENT_MISMATCH'});
 C.validateTranscriptIntent(raw,plan(7),d);
 const after=apply(d,plan(7));
 assert.equal(after.active.hole,9);
 assert.deepEqual(after.rounds[0].holeData.map(h=>h.score),[undefined,undefined,undefined,4,undefined,undefined]);
});
test('T17 returning to 4 with an unchanged completion note names hole 3',()=>{
 const d=fresh();d.active.hole=4;
 d.notes=[{roundId:'r',kind:'saved',completedHole:3,nextHole:4}];
 d.rounds[0].holeData.push({hole:3,score:5,par:4});
 d.active.hole=6;d.active.hole=4;
 const before=structuredClone(d),p=L.parse('What did I get on the last hole?',d);
 assert.match(L.parse('What did I get?',d).message,/hole 4/i);
 assert.match(p.message,/Hole 3.*5 on a par 4/);assert.deepEqual(p.operations,[]);assert.deepEqual(d,before);
});
test('T22/T23 local recaps and uncertain finishes preserve the card',()=>{
 const d=state();d.rounds[0].holeData.push({hole:3,par:4,score:6},{hole:10,par:4,score:5});
 const before=structuredClone(d);
 for(const raw of ['So what did I score on three','Hey Claude, what did I score on three']){
  const p=L.parse(raw,d);assert.match(p.message,/Hole 3.*6 on a par 4/);assert.deepEqual(p.operations,[]);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:3,score:3}]},d),{code:'AI_INTENT_MISMATCH'});
 }
 for(const raw of ['whats my score','remind me what I made','give me my score']){
  const p=L.parse(raw,d);assert.match(p.message,/Hole 10.*5 on a par 4/);assert.deepEqual(p.operations,[]);
 }
 for(const prefix of ['wanted','hoped','expected','planned','aimed','needed','wanna','gotta','pretty sure','seems','I’d say','roughly']){
  const p=L.parse(prefix+' par',d);assert.equal(p.needsReview,true);assert.deepEqual(p.operations,[]);
 }
 assert.deepEqual(d,before);
});
test('T26 nine-hole correction rejects hole fifteen on client and server',()=>{
 const d=state();d.rounds[0].holes=9;d.active.hole=9;
 const plan={operations:[{type:'hole',hole:15,relativeScore:0}]};
 for(const ctx of [d,{round:d.rounds[0],active:d.active}])
  assert.throws(()=>C.validateTranscriptIntent('Actually, hole fifteen was a par, not a birdie',plan,ctx),{code:'AI_INTENT_MISMATCH'});
});
test('R1 achieved results are score proposals, never recaps',()=>{
 const d=fresh(),before=structuredClone(d);
 for(const [raw,delta] of [['That was my par',0],['That was my first birdie of the day',-1],['I did it, birdie',-1]]){
  const p=L.parse(raw,d);
  assert.deepEqual(p.operations,[{type:'hole',hole:1,relativeScore:delta}],raw);
  C.validateTranscriptIntent(raw,p,d);
  assert.equal(apply(d,L.complete(raw,d,p).plan).rounds[0].holeData[0].score,4+delta);
  assert.deepEqual(d,before);
 }
});
test('T28–T30 ordinary scores target the playing hole after advancement',()=>{
 const d=fresh();d.active.hole=2;
 const [one,two]=d.rounds[0].holeData;
 Object.assign(one,{par:5,score:8,relativeScore:3});
 d.notes=[{id:'done',kind:'saved',roundId:'r',date:'2026-12-11',createdAt:'2026-12-11T10:00:00Z',completedHole:1,nextHole:2,notes:'I tripled that hole.'}];
 const before=structuredClone(d);
 for(const raw of ['That was my par','I made par','I finished with five.','I shot a bogey.']){
  const turn=L.turnState(raw,d,2),p=L.parse(raw,turn);
  assert.equal(turn.active.hole,2);assert.equal(p.needsReview,false,raw);
  assert.equal(p.operations[0].hole,2);
 }
 assert.equal(L.clarifyFinish('tripled it again',d,{operations:[{type:'hole',hole:2,relativeScore:3}]}).operations[0].hole,2);
 assert.deepEqual(d,before);
 for(const n of [1,2]){
  const p=L.parse('Hole '+n+' was par',d);
  assert.deepEqual(p.operations,[{type:'hole',hole:n,relativeScore:0}]);
 }
 two.shots=[{id:'tee',club:'Driver'}];
 assert.equal(L.parse('I made par',d).operations[0].hole,2);
});

// Both npm test and the existing Pages verification run this suite.
require('./golf-language.cjs');

test('Every playing position in 9 and 18 holes routes shots, details and scores within its round',()=>{
 const clubs=['Driver','Mini Driver','3 Wood','4 Hybrid','6 Iron','Pitching Wedge','Gap Wedge','Sand Wedge','Lob Wedge','56 Degree Wedge'];
 for(const holes of [9,18])for(let n=1;n<=holes;n++)for(const par of [3,4,5]){
  const d=fresh(),r=d.rounds[0],club=clubs[(n+par)%clubs.length];
  r.course='Course '+holes+' '+par;r.holes=holes;d.active.hole=n;
  r.holeData=Array.from({length:holes},(_,i)=>({hole:i+1,par,...(i+1<n?{score:par+1,putts:2}:{})}));
  d.rounds.unshift({...structuredClone(r),id:'old',course:'Other course'});
  if(n>1)d.notes.push({id:'done',date:r.date,kind:'saved',roundId:r.id,completedHole:n-1,nextHole:n,notes:'Bogey',createdAt:new Date().toISOString()});
  d.notes.push({id:'old-entry',date:r.date,kind:'saved',roundId:'old',completedHole:n-1,nextHole:n,notes:'I made par',createdAt:new Date().toISOString()});
  for(const raw of ['I hit my '+club+' 125 yards','Two putts','One chip','Two penalty strokes','I made par',club+' 125 yards, 1 chip, 2 putts']){
   const p=L.parse(raw,d);assert.ok(p?.operations.length,raw);
   C.validateTranscriptIntent(raw,p,d);
   assert.ok(p.operations.every(o=>o.hole===n),raw);
   const first=L.complete(raw,d,p);
   if(raw.includes(',')&&par>4){
    assert.deepEqual(first.plan.operations,[]);
    assert.match(first.plan.message,/birdie/);
   }
   const next=apply(d,L.complete(raw,d,p,true).plan);
   assert.deepEqual(next.rounds[0],d.rounds[0]);
   const h=next.rounds[1].holeData[n-1];
   assert.equal(next.active.hole,h.score==null?n:Math.min(n+1,holes));
   if(raw==='I made par')assert.equal(h.score,par);
   if(raw.includes(','))assert.equal(h.score,4);
   if(raw.includes(club))assert.equal(h.shots[0].club,club);
   if(n>1)assert.deepEqual(next.rounds[1].holeData[n-2],r.holeData[n-2]);
  }
  const back=L.previousTurn('Actually, one putt on the previous hole',d);
  assert.deepEqual(back.plan.operations,[]);
  if(n>1){
   const text='Hole '+(n-1)+', one putt',plan=L.parse(text,d);
   C.validateTranscriptIntent(text,plan,d);
   const next=apply(d,plan);
   assert.equal(next.active.hole,n);
   assert.equal(next.rounds[1].holeData[n-2].putts,1);
   assert.deepEqual(next.rounds[1].holeData[n-1],r.holeData[n-1]);
  }
 }
});
test('Repeat detection respects elapsed time, actual hole activity, par and explicit scope',()=>{
 for(const [label,delta] of [['birdie',-1],['par',0],['bogey',1],['double bogey',2],['triple bogey',3],['quadruple bogey',4]]){
  const d=fresh();d.active.hole=2;
  const [prev,current]=d.rounds[0].holeData;prev.par=5;prev.score=5+delta;
  const last={roundId:'r',kind:'saved',completedHole:1,nextHole:2,notes:'I scored '+prev.score,createdAt:new Date().toISOString()};
  d.notes=[last];const raw='I made '+label;
  assert.deepEqual(L.parse(raw,d).operations,[],raw);
  assert.equal(L.parse(raw+' on this hole',d).operations[0].hole,2);
  current.shots=[{id:'new',club:'3 Wood'}];assert.equal(L.parse(raw,d).operations[0].hole,2);
  delete current.shots;last.createdAt=new Date(Date.now()-16000).toISOString();
  assert.equal(L.parse(raw,d).operations[0].hole,2);
  assert.equal(L.parse(last.notes,d).operations[0].hole,2);
 }
});
test('QA-023/024 delayed provider and matching detailed repeats use capture time',()=>{
 const d=fresh();d.active.hole=2;
 Object.assign(d.rounds[0].holeData[0],{score:5,putts:2});
 const t=Date.now()-60000;
 d.notes=[{kind:'saved',roundId:'r',completedHole:1,nextHole:2,createdAt:new Date(t-5000).toISOString(),completedAt:new Date(t).toISOString(),notes:'Two putts and bogeyed that hole'}];
 const provider={operations:[{type:'hole',hole:2,relativeScore:1}]};
 for(const ms of [-1000,2000,8000]){
  d.turnCapturedAt=new Date(t+ms).toISOString();
  assert.deepEqual(L.clarifyFinish('Yeah that one was a bogey',d,provider).operations,[]);
  assert.deepEqual(L.parse('I two-putted and made bogey',d).operations,[]);
  assert.equal(L.parse('I one-putted and made bogey',d).operations[0].hole,2);
 }
 d.turnCapturedAt=new Date(t+16000).toISOString();
 assert.equal(L.parse('I two-putted and made bogey',d).operations[0].hole,2);
});
test('QA-025/026 final-hole ambiguity and unscoped corrections',()=>{
 for(const n of [9,18]){
  const d=fresh();d.active.hole=n;d.rounds[0].holes=n;
  d.rounds[0].holeData=[{hole:n-1,par:4,score:5},{hole:n,par:3}];
  d.notes=[{kind:'saved',roundId:'r',completedHole:n-1,nextHole:n}];
  assert.equal(L.parse('I made par on the last hole',d).needsReview,true);
  assert.equal(L.parse('I made par on the previous hole',d).needsReview,true);
  for(const raw of ['Wait, I three-putted','No, three putts','I meant three putts','Make that three putts','It was actually three putts']){
   assert.deepEqual(L.parse(raw,d).operations,[],raw);
   assert.deepEqual(L.clarifyFinish(raw,d,{operations:[{type:'hole',hole:n,putts:3}]}).operations,[],raw);
  }
 }
});
test('QA-027 reject invented provider details and distances',()=>{
 for(const op of [{type:'hole',putts:4},{type:'hole',chips:2},{type:'shot',club:'Driver',total:300}]){
  assert.throws(()=>C.validateTranscriptIntent('I hit driver 205 yards',{operations:[op]},fresh(),true),/confirm/);
 }
});
test('QA-028/029 preserve partial lists and pending relative outcomes',()=>{
 const d=fresh(),raw='9 iron 120 yards and 2 putts',p=L.parse(raw,d);
 assert.equal(L.complete(raw,d,p).completion,undefined);
 const h=apply(d,p).rounds[0].holeData[0];
 assert.deepEqual([h.shots[0].total,h.putts,h.score],[120,2,undefined]);
 delete d.rounds[0].holeData[0].par;
 const stated=raw+' for par',q=L.parse(stated,d);
 C.validateTranscriptIntent(stated,q,d);
 const pending=apply(d,q).rounds[0].holeData[0];
 assert.deepEqual([pending.scorePending,pending.relativeScore,pending.reportedScore],['course',0,3]);
});
test('QA-034–039 protect relative targets, corrections, and provider bindings',()=>{
 const d=fresh();d.active.hole=2;d.rounds[0].holeData[0].score=5;
 d.notes=[{kind:'saved',roundId:'r',completedHole:1,nextHole:2,notes:'bogey',createdAt:new Date().toISOString()}];
 for(const phrase of ['the hole before','the previous one','an earlier hole','the hole we just finished','two holes ago']){
  const raw='I made par on '+phrase;
  assert.deepEqual(L.parse(raw,d).operations,[],raw);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:2,relativeScore:0}]},d,true));
 }
 for(const cue of ['I mean','Hold on','Fix that','My bad','Whoops','Oh no'])assert.deepEqual(L.parse(cue+', three putts',d).operations,[]);
 assert.deepEqual(L.parse('I two-putted and made bogey',d).operations,[]);
 assert.equal(L.parse('I needed two putts',d).operations[0].putts,2);
 const shot=(club,total)=>({type:'shot',club,total});
 for(const [raw,operations] of [['I hit 7 iron 150 yards',[shot('8 Iron',150)]],['I hit 7 iron 150 yards',[shot('Driver',7)]],['driver 230 yards, 9 iron 120 yards',[shot('Driver',120),shot('9 Iron',230)]],['I made par',[{type:'hole',relativeScore:2}]]]){
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations},d,true));
 }
});
test('QA-040 infer from par, never commit before confirmation, honour explicit results',()=>{
 for(const [par,label] of [[4,'birdie'],[5,'eagle'],[6,'albatross']]){
  const d=fresh();d.rounds[0].holeData[0].par=par;
  const raw='3 wood 220 yards, 1 chip, 1 putt';
  const p=L.complete(raw,d,L.parse(raw,d)).plan;
  assert.match(p.message,new RegExp(label));assert.deepEqual(p.operations,[]);
  const pending={...p.clarification,raw,at:Date.now()-100};
  assert.deepEqual(L.holeReply('Absolutely',pending,d,Date.now()).plan.operations,[]);
  const reply=L.holeReply('Yes, three',pending,d,Date.now());
  assert.equal(apply(d,L.complete(reply.text,d,reply.plan,reply.confirmed).plan).active.hole,2);
 }
});

test('explicit aces bind one stroke to one hole and never replace existing strokes',()=>{
 for(const raw of ['I made an ace','I got a hole-in-one!','I scored a hole in one','I just hit a hole in 1 on hole one']){
  const d=fresh(),p=L.parse(raw,d),out=L.complete(raw,d,p);
  C.validateTranscriptIntent(raw,out.plan,d);
  const after=apply(d,out.plan);
  assert.equal(after.active.hole,2);
  assert.equal(after.rounds[0].holeData[0].score,1);
  assert.equal(after.rounds[0].holeData[0].putts,0);
  assert.match(out.completion.message,/hole in one/i);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:1,score:2}]},d,true));
 }
 const d=fresh();d.rounds[0].holeData[0].score=4;
 assert.deepEqual(L.parse('I made an ace',d).operations,[]);
 for(const raw of ['Hole in one','That was an ace','Did I make an ace?','I almost made a hole in one','I wish I got an ace','I did not make an ace'])
  assert.equal(L.parse(raw,fresh())?.operations.length||0,0);
});
test('a complete recap counts strokes, never club numbers, and a subtotal stays partial',()=>{
 for(const club of ['three wood','5-wood','driver'])for(const putts of [1,2,3,4]){
  const raw='This is hole two. I hit my '+club+' and then I hit a six iron and then I chipped and '+putts+' putted on to end the hole.';
  const d=fresh();d.active.hole=2;
  const p=L.parse(raw,d);C.validateTranscriptIntent(raw,p,d);
  const a=apply(d,L.complete(raw,d,p).plan),h=a.rounds[0].holeData[1];
  assert.deepEqual([h.score,h.chips,h.putts,h.shots.length],[3+putts,1,putts,2]);
  assert.equal(a.active.hole,3);
  assert.match(L.parse('What did I finish that hole with?',a).message,new RegExp('shows '+h.score));
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:2,score:putts}]},d,true));
 }
 const d=fresh();d.active.hole=2;d.rounds[0].holeData[0].score=1;
 const partial=apply(d,L.parse('I three putted',d));
 assert.match(L.parse('What did I finish that hole with?',partial).message,/Hole 2.*3 putts.*confirmed final score/);
 const raw='I finished it with a six.',p=L.parse(raw,partial);
 C.validateTranscriptIntent(raw,p,partial);assert.equal(apply(partial,p,'finish').rounds[0].holeData[1].score,6);
});
test('a self-correction can retract only a single unmeasured club in the same recap',()=>{
 const tail='I hit my three wood, six iron, chipped and three putted.';
 const corrected=L.correctedRecap('I hit my driver and then, no, '+tail);
 assert.equal(C.narratedHole(corrected.text).score,6);
 for(const start of ['I hit my driver 210 yards','I hit my driver and a hybrid','Maybe I hit driver','On hole one I hit driver'])
  assert.equal(L.correctedRecap(start+', no, '+tail),null);
});
