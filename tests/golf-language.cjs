const test=require('node:test'),assert=require('node:assert/strict');
const rows=require('./golf-phrases.json'),L=require('../web/score-language.js');
const engines=['../web/core.js','../supabase/functions/data-caddy/core.js','../supabase/functions/watch-caddy/core.js'];
function fixture(advanced){
 const date='2026-12-11';
 return {rounds:[{id:'r',date,course:'Synthetic',holes:9,holeData:[{hole:1,par:4,...(advanced?{score:5}:{})},{hole:2,par:4}]}],
  active:{mode:'round',roundId:'r',hole:advanced?2:1},practice:[],
  notes:advanced?[{id:'done',notes:'Bogey',roundId:'r',date,kind:'saved',completedHole:1,nextHole:2}]:[]};
}
for(const path of engines)test(rows.length+' labelled utterances with '+path,()=>{
 require(path);const C=globalThis.ScratchCore;assert.equal(typeof C.validatePlan,'function');
 for(const {say,context,expect,...fields} of rows){
  const d=fixture(context!=='playing');
  if(context==='fifth'){
   d.active.hole=5;
   d.rounds[0].holeData=Array.from({length:9},(_,i)=>({hole:i+1,par:4,...(i<4?{score:4}:{})}));
   Object.assign(d.notes[0],{completedHole:4,nextHole:5,createdAt:new Date().toISOString()});
  }else if(fields.hole>2)d.rounds[0].holeData.push({hole:fields.hole,par:4});
  if(context==='recent triple'){
   Object.assign(d.notes[0],{createdAt:new Date().toISOString(),notes:'I tripled it'});
   d.rounds[0].holeData[0].score=7;
  }
  const before=structuredClone(d);
  const p=L.parse(say,d);assert.ok(p,say);
  assert.deepEqual(d,before,say);
  C.validatePlan(p);C.validateTranscriptIntent(say,p,d);
  if(expect==='answer'||expect==='ask'){
   assert.deepEqual(p.operations,[],say);assert.equal(p.needsReview,expect==='ask',say);
   if(expect==='ask'&&context==='advanced')assert.match(p.message,/hole 1 or hole 2/i,say);
   continue;
  }
  const hole=fields.hole??d.active.hole;
  assert.deepEqual(p.operations,[{type:expect==='shot'?'shot':'hole',hole,...fields}],say);
  const next=C.applyPlan(d,L.complete(say,d,p).plan,{date:'2026-12-11',requestId:'sample',makeId:()=>crypto.randomUUID()});
  const h=next.rounds[0].holeData[hole-1];
  const total=fields.score??(fields.relativeScore==null?undefined:4+fields.relativeScore);
  assert.equal(h.score,total,say);assert.equal(next.active.hole,total==null||hole!==d.active.hole?d.active.hole:hole+1,say);
  for(const k of ['putts','chips','penalties'])assert.equal(h[k],fields[k],say);
  if(expect==='shot')assert.equal(h.shots.length,1,say);
 }
});
test('T32–36 correction ambiguity covers hole writes and respects context',()=>{
 const d=fixture(true);
 for(const field of ['putts','chips','penalties','score','relativeScore','fir','gir']){
  for(const raw of ['Actually, two putts','Correction, two putts']){
   const p=L.clarifyFinish(raw,d,{operations:[{type:'hole',hole:2,[field]:1},{type:'move_hole',hole:3}]});
   assert.deepEqual(p.operations,[]);assert.equal(p.needsReview,true);
  }
 }
 for(const change of [s=>s.notes[0].undone=true,s=>s.notes[0].roundId='other',s=>s.rounds[0].holeData[1].score=5]){
  const state=fixture(true);change(state);
  assert.deepEqual(L.parse('I two-putted',state).operations,[{type:'hole',hole:2,putts:2}]);
 }
 assert.deepEqual(L.parse('Hole one, two putts',d).operations,[{type:'hole',hole:1,putts:2}]);
});
test('Previous-hole recap distinguishes missing shots, never writes, and rejects stale choices',()=>{
 const d=fixture(true),raw='Actually, I made par',before=structuredClone(d);
 const p=L.parse(raw,d);
 assert.match(p.message,/No shot details recorded.*5 on a par 4.*I heard par/);
 const pending={...p.clarification,raw,sourceId:'done',roundId:'r'};
 assert.equal(L.holeReply('two',pending,d).plan.operations[0].hole,2);
 assert.deepEqual(L.holeReply('three',pending,d).plan.operations,[]);
 assert.equal(L.holeReply('What was my score?',pending,d),null);
 assert.deepEqual(d,before);
 d.rounds[0].holeData[0].shots=[{club:'Driver',total:235}];
 const q=L.parse('What shots did I log on the previous hole?',d);
 assert.match(q.message,/driver 235 yards/);assert.deepEqual(q.operations,[]);
 d.notes[0].undone=true;
 assert.deepEqual(L.holeReply('one',pending,d).plan.operations,[]);
});
