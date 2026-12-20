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
