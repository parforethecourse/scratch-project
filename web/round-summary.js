/* Deterministic recap of recorded data. No inference, network calls or inferred misses. */
(function(root){'use strict';
const known=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x)),sum=xs=>xs.reduce((a,b)=>a+Number(b),0);
function summarize(r){const holes=r.holeData||[],scored=holes.filter(h=>known(h.score)&&!h.scorePending),putting=holes.filter(h=>known(h.putts)),legacy=!scored.length&&known(r.score),parFor=h=>h.par??r.courseCard?.holes?.find(p=>Number(p.number)===Number(h.hole))?.par,parKnown=scored.length>0&&scored.every(h=>known(parFor(h))),score=scored.length?sum(scored.map(h=>h.score)):legacy?Number(r.score):null,par=parKnown?sum(scored.map(parFor)):legacy&&known(r.par)?Number(r.par):null;
 const opportunities=key=>{const recorded=holes.filter(h=>['yes','no','left','right','short','long'].includes(h[key]));return {hit:recorded.filter(h=>h[key]==='yes').length,recorded:recorded.length};};
 const drives=holes.flatMap(h=>h.shots||[]).filter(s=>/^(?:mini )?driver$/i.test(s.club||'')),totals=drives.filter(s=>known(s.total)),carries=drives.filter(s=>known(s.carry)),field=totals.length?'total':'carry',pool=totals.length?totals:carries,drive=pool.length?{distance:Math.max(...pool.map(s=>Number(s[field]))),kind:field}:null;
 return {score,par,difference:score!=null&&par!=null?score-par:null,holesScored:legacy?Number(r.holes):scored.length,holes:Number(r.holes),complete:legacy||scored.length===Number(r.holes),putts:putting.length?sum(putting.map(h=>h.putts)):known(r.putts)?Number(r.putts):null,puttingHoles:putting.length,fir:opportunities('fir'),gir:opportunities('gir'),drive,pending:holes.filter(h=>h.scorePending).length};
}
root.ScratchRoundSummary={summarize};if(typeof module!=='undefined')module.exports=root.ScratchRoundSummary;
})(globalThis);
