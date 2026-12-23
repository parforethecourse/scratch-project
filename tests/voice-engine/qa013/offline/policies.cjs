// QA-013, offline only. What would each save rule have stopped, and what would it have asked? node policies.cjs fresh holes ...
// A turn that writes while a word is unaccounted for is held: with a score that is one question, without one it waits.
const Q=require('../run.cjs'),{read}=require('./accounted.cjs');
const P={now:()=>[],meaning:t=>read(t),strict:t=>read(t,true)};
(async()=>{for(const n of process.argv.slice(2)){const rows=await Q.run(n);
 for(const [p,rd] of Object.entries(P)){let wrong=[],q=0,qAll=0,turns=0,asks={R:0,T:0,M:0};
  for(const r of rows){turns+=r.turns.length;let prev='{}',held=false,anyHeld=false,left=false;
   r.out.forEach((o,i)=>{const now=JSON.stringify(o.card.holeData),wrote=now!==prev;prev=now;const u=wrote&&rd(r.turns[i]).length>0;if(u)anyHeld=true;const score=wrote&&Object.values(o.card.holeData).some(h=>h.score!=null);
    let ask=o.asked||u&&score,ask2=ask||score&&held;if(u&&!score)held=true;if(ask)q++;if(ask2){qAll++;if(r.mode)asks[r.mode]++}});
   const w=r.flags?r.flags.includes('W'):r.wrong;if(w&&!anyHeld)wrong.push(r.id)}
  console.log(n.padEnd(15),p.padEnd(8),'wrong left',String(wrong.length).padStart(2),'of',rows.length,'| question turns',q+'/'+turns,(100*q/turns).toFixed(1)+'%','| also asking for held strokes at the score',qAll,(100*qAll/turns).toFixed(1)+'%',JSON.stringify(asks),wrong.join(' '))}}})()
