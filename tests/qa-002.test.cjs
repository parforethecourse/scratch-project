const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../web/core.js'),L=require('../web/score-language.js');
// Keep the independent suite executable and unchanged.
require('../docs/qa-002-followup/regress.test.cjs');
const state=()=>({active:{mode:'round',roundId:'r',hole:3},notes:[],rounds:[{id:'r',holes:18,holeData:[{hole:1,score:4},{hole:2,score:4},{hole:3,par:4}]}]});
test('a confirmation must repeat the number in a later capture, on the same hole',()=>{
 const d=state(),now=Date.now(),pending={proposal:true,hole:3,score:6,at:now-100};
 for(const [raw,time] of [['Yes',now],['Yeah, five',now],['Yes, six',now-500],['Yes, six',pending.at],['Yes, six',now+60000],['Yes, six',undefined]]){
  assert.deepEqual(L.holeReply(raw,pending,d,time)?.plan.operations,[],raw);
 }
 assert.deepEqual(L.holeReply('Yes, six',{...pending,at:now-95000},d,now)?.plan.operations,[]);
 assert.deepEqual(L.holeReply('Yes, six',{...pending,hole:1},d,now)?.plan.operations,[]);
 assert.equal(L.holeReply('Yes, six',pending,d,now).plan.operations[0].score,6);
});
test('reject ambiguous aces and unbound references in both local and provider paths',()=>{
 for(const raw of ['That was an ace','Hole in one','My partner got a hole in one','Two holes back I got a bogey','Back on the previous green I two putted for bogey','The par 3 before this one was a bogey']){
  const d=state(),plan={operations:[{type:'hole',hole:3,...(C.mentionsAce(raw)?{score:1}:{relativeScore:1})}]};
  assert.deepEqual(L.parse(raw,d).operations,[],raw);
  assert.deepEqual(L.clarifyFinish(raw,d,L.parse(raw,d)).operations,[]);
  assert.throws(()=>C.validateTranscriptIntent(raw,plan,d,true));
 }
});
test('verified counts are independent of the provider total or a numeric club',()=>{
 for(let shots=1;shots<=5;shots++)for(let putts=1;putts<=5;putts++){
  assert.deepEqual(C.strokeComponents('Reached the green in '+shots+' and '+putts+' putts'),{shots,chips:0,putts});
 }
 for(const raw of ['Lots of putts','6 iron, two putts','My partner reached the green in two and three putts','I got to the green in two, maybe three putts'])assert.equal(C.strokeComponents(raw),null);
});
test('spoken targets beat active-hole guesses across all playing positions',()=>{
 const ordinals='first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth'.split(' ');
 for(const [i,word] of ordinals.entries()){
  const d=state(),n=i+1;
  for(const raw of ['I made bogey on number '+n,'I bogeyed the '+word,'I made bogey on the '+word+' hole','I made bogey on #'+n]){
   const plan=L.parse(raw,d);
   assert.equal(plan?.operations[0]?.hole,n,raw);
   C.validateTranscriptIntent(raw,plan,d,true);
   const wrong={operations:[{type:'hole',hole:n===4?3:4,relativeScore:1}]};
   assert.throws(()=>C.validateTranscriptIntent(raw,wrong,d,true),raw);
   assert.deepEqual(L.clarifyFinish(raw,d,wrong).operations,[],raw);
  }
 }
});
test('earlier-hole and correction intent wins over first-person wording even after timeout',()=>{
 const d=state(),provider={operations:[{type:'hole',hole:3,relativeScore:1}]};
 d.notes=[{roundId:'r',kind:'saved',completedHole:2,nextHole:3,createdAt:new Date(Date.now()-120000).toISOString()}];
 for(const raw of ['I made bogey on that hole','I had a bogey, I miscounted','The hole I just finished was a bogey','I got par on the one we just played']){
  assert.deepEqual(L.parse(raw,d).operations,[],raw);
  assert.deepEqual(L.clarifyFinish(raw,d,provider).operations,[],raw);
  assert.throws(()=>C.validateTranscriptIntent(raw,provider,d,true));
 }
});
test('course par and intervening cursor changes cannot redirect a score',()=>{
 const d=state(),raw='I made bogey on number three on a par four';
 assert.deepEqual([...C.resolveHoleReference(raw,d).named],[3]);
 for(const operations of [
  [{type:'hole',hole:4,relativeScore:1}],
  [{type:'move_hole',hole:4},{type:'hole',relativeScore:1}]
 ])assert.throws(()=>C.validateTranscriptIntent(raw,{operations},d,true),/hole/);
});
test('equipment and repetitions never authorize a different score, shot or cursor',()=>{
 const d=state();d.active.hole=5;
 const check=(raw,n)=>{
  assert.deepEqual([...C.resolveHoleReference(raw,d).named],[],raw);
  for(const op of [{type:'hole',hole:n,relativeScore:1},{type:'shot',hole:n,club:n+' Iron',total:150},{type:'move_hole',hole:n}]){
   assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[op]},d,true),raw);
  }
 };
 for(const n of [2,3,4,6,7,8,9])for(const label of ['number '+n,'#'+n]){
  check('I hit my '+label+' iron 150',n);
  for(const club of ['wood','hybrid','iron'])check('I made bogey with my '+label+' '+club,n);
  const raw='I hit my '+label+' iron 150 on hole 4';
  assert.deepEqual([...C.resolveHoleReference(raw,d).named],[4],raw);
 }
 for(const [raw,n] of [['Bogey for the second hole in a row',2],['Par for the fourth hole in succession',4],['I made bogey with my number three wood off the tee',3],['I made bogey on 3 putts',3]])check(raw,n);
});
test('relative clauses ask across unseen verbs, while side comments leave the result intact',()=>{
 const d=state();d.active.hole=5;
 for(const noun of ['the hole','the par four','the green'])for(const clause of ['we came from','I just walked off','that we rushed through','they finished before us']){
  const raw='I made bogey on '+noun+' '+clause;
  assert.deepEqual(L.parse(raw,d).operations,[],raw);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:5,relativeScore:1}]},d,true),raw);
 }
 for(const raw of ['I made par, holed the first putt from nine feet','I chose the wrong club and made par','Par. Missed the next green','I made par to claw two strokes back']){
  assert.deepEqual(L.parse(raw,d).operations,[{type:'hole',hole:5,relativeScore:0}],raw);
 }
});
test('a count of holes differs from a single target followed by a description',()=>{
 const d=state();d.active.hole=5;
 for(const raw of ['I made bogey on number three after a weak drive','I bogeyed the third after losing a ball','I made bogey on number three using my 5 iron']){
  assert.deepEqual([...C.resolveHoleReference(raw,d).named],[3]);
  C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:3,relativeScore:1}]},d,true);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:5,relativeScore:1}]},d,true));
 }
 for(const raw of ['Bogey on three holes in a row','I made bogey on 3 consecutive holes']){
  assert.deepEqual([...C.resolveHoleReference(raw,d).named],[]);
  for(const hole of [3,5])assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole,relativeScore:1}]},d,true));
 }
});
test('unknown modifiers cannot authorize the active hole even with matching AI output',()=>{
 const d=state();d.active.hole=5;
 for(const qualifier of ['Earlier','Before this','During the warmup','Near the clubhouse','Anywhere else','Unparsed modifier']){
  for(const raw of [qualifier+', I made a bogey','I made a bogey '+qualifier]){
   assert.deepEqual(L.parse(raw,d).operations,[],raw);
   for(const hole of [undefined,3,5])assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole,relativeScore:1}]},d,true),raw);
  }
 }
 for(let n=1;n<=18;n++){
  for(const raw of ['I made bogey, '+n,'I made bogey on hole 5, correction '+n]){
   assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:5,relativeScore:1}]},d,true),raw);
  }
  const raw='Change '+n+' to a birdie';
  assert.deepEqual(L.parse(raw,d).operations,[{type:'hole',hole:n,relativeScore:-1}],raw);
  C.validateTranscriptIntent(raw,L.parse(raw,d),d,true);
  assert.throws(()=>C.validateTranscriptIntent(raw,{operations:[{type:'hole',hole:n===5?3:5,relativeScore:-1}]},d,true));
 }
});
