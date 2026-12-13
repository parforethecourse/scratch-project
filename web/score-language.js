/* Conservative grammar for catch-up scoring; no guessed course pars or statistics. */
(function(root){'use strict';
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'],deltas={'albatross':-3,'eagle':-2,'birdie':-1,'par':0,'bogey':1,'double bogey':2,'triple bogey':3,'quadruple bogey':4},result='(?:quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)',normal=x=>String(x).toLowerCase().replace(/[’‘]/g,"'").replace(/\bbogeyed\b/g,'bogey').replace(/\bparred\b/g,'par').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+words.join('|')+')\\b','g'),s=>String(words.indexOf(s)));
function recap(s,r,active){
 if(!/\b(?:hit|putted)\b/.test(s))return null;
 let hole=active,rest=s.replace(/\bperiod\b/g,'').replace(/[.,;:]/g,' ').replace(/\s+/g,' ').trim();
 const prefix=rest.match(/^(?:(?:recap|describing)(?: my shots)? (?:on |for )?)?(?:on )?hole (\d+)\s*/);if(prefix){hole=Number(prefix[1]);rest=rest.slice(prefix[0].length);}
 if(hole<1||hole>Number(r.holes))return null;
 const shots=[],clubPattern='(?:mini driver|driver|[2-9] (?:iron|wood|hybrid)|pitching wedge|approach wedge|gap wedge|sand wedge|lob wedge)';
 const shotRe=new RegExp('^(?:(?:i )?hit |my )?(?:my )?('+clubPattern+') (\\d+(?:\\.\\d+)?)(?: (?:yards?|yds?))?\\b','i');
 while(rest){rest=rest.replace(/^(?:and |then |i )/,'');const m=rest.match(shotRe);if(!m)break;const club=m[1].replace(/\b\w/g,c=>c.toUpperCase());shots.push({type:'shot',hole,club,total:Number(m[2])});rest=rest.slice(m[0].length).trim();}
 const ending=rest.match(/^(?:and )?(\d+) (?:putted|putts?) for (?:a |an )?(quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)$/);
 if(!shots.length||!ending||Number(ending[1])>10)return null;
 return {message:'Hole recap recorded.',needsReview:false,operations:[...shots,{type:'hole',hole,putts:Number(ending[1]),relativeScore:deltas[ending[2]]}]};
}
function simpleTurn(s,r,active){let text=s.replace(/[.!]+$/,'').replace(/^(?:all right|alright)[, ]+/,'').trim(),hole=active;let prefix=text.match(/^hole (\d+) at ([^.!?]{1,100})[.!]\s*(.*)$/);if(prefix){if(!(' '+r.course.toLowerCase()+' ').includes(' '+prefix[2].trim()+' '))return {message:'Confirm the course in round setup before logging this shot.',needsReview:true,operations:[]};hole=Number(prefix[1]);text=prefix[3];}let m=text.match(/^(?:(?:on )?hole (\d+)[, ]+)(.*)$/);if(m){hole=Number(m[1]);text=m[2];}if(hole<1||hole>Number(r.holes))return null;const plan=operations=>({message:'Recorded on hole '+hole+'.',needsReview:false,operations});
 m=text.match(/^(?:i )?(?:just )?hit (?:my |a |an )?(mini driver|driver|[2-9][ -]?(?:iron|wood|hybrid)) (\d+)(?: yards?)?(?: (?:just )?(?:left|right|short|long) of (?:the )?(?:flag|green|pin))?$/);
 if(m)return plan([{type:'shot',hole,club:m[1].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),total:Number(m[2])}]);
 m=text.match(/^(?:i )?(?:just )?hit (?:my |a |an )?(mini driver|driver|[2-9][ -]?(?:iron|wood|hybrid))$/);if(m)return plan([{type:'shot',hole,club:m[1].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}]);
 m=text.match(/^(?:i )?(?:just )?hit (?:a |my )?(\d+)[ -]yards? drive$/);if(m)return plan([{type:'shot',hole,club:'Driver',total:Number(m[1])}]);
 m=text.match(/^(?:i )?(?:scored|shot|made|finished with|finished (?:the )?hole with|final score(?: is| was)?) (?:a )?(\d+)(?: strokes?)?(?: (?:on|for) hole (\d+))?$/);if(m)return plan([{type:'hole',hole:Number(m[2]||hole),score:Number(m[1])}]);
 m=text.match(/^(?:my )?final score (?:for|on) hole (\d+) (?:is|was) (\d+)$/);if(m)return plan([{type:'hole',hole:Number(m[1]),score:Number(m[2])}]);
 m=text.match(/^(?:i )?(?:am |was )?(?:in|finished) for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);
 m=text.match(/^(\d+) (?:putts?|putted) for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,putts:Number(m[1]),relativeScore:deltas[m[2]]}]);
 // A clear final relative result can be saved while the full putting narration stays a note.
 // Do not infer a putt count from a distance or an ambiguous sequence of misses.
 if(/\bputt\b/.test(text)&&!/(?:\bnot\b|\bmaybe\b|\bprobably\b|\?)/.test(text)){m=text.match(/\bin for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);}return null;
}
function parse(raw,state){const r=state.rounds?.find(r=>r.id===state.active?.roundId);if(state.active?.mode!=='round'||!r)return null;const s=normal(raw).replace(/[.!?]+$/,'').trim();if(/\?|^(?:what|why|how|did|do|can|could|should)\b/.test(s)||/\b(?:maybe|perhaps|not sure|i think|if i|don't|do not)\b/.test(s))return null;
 const simple=simpleTurn(s,r,Number(state.active.hole));if(simple)return simple;
 const summary=recap(s,r,Number(state.active.hole));if(summary)return summary;
 const active=Number(state.active.hole),ops=[],used=new Set(),add=(hole,value,relative=true,score=null)=>{hole=Number(hole);if(!relative&&(!Number.isInteger(Number(value))||Number(value)<1||Number(value)>30))throw Error('Invalid strokes.');if(!Number.isInteger(hole)||hole<1||hole>Number(r.holes)||used.has(hole))throw Error('Choose distinct valid holes.');used.add(hole);ops.push({type:'hole',hole,...(relative?{relativeScore:deltas[value]}:{score:Number(value)}),...(score!=null?{score:Number(score)}:{})});},plan=()=>({message:`Recorded results for ${ops.length} ${ops.length===1?'hole':'holes'}.`,needsReview:false,operations:ops});
 try{let m=s.match(new RegExp('^(?:i )?(?:par|parred) (?:the )?last (\\d+) holes$'));if(m){const count=Number(m[1]);if(r.holeData?.some(h=>Number(h.hole)===active&&h.score!=null))return {message:'Which holes do you mean by the last holes?',needsReview:true,operations:[]};if(count<1||active-count<1)throw Error();for(let n=active-count;n<active;n++)add(n,'par');return plan();}
 if(/\bforgot to log (?:the )?last \d+ holes\b/.test(s))return {message:'What results should I record for those holes?',needsReview:true,operations:[]};
 m=s.match(/^holes? (\d+) (?:through|to|-) (\d+) (?:were|was|are) (.+)$/);if(m){const values=m[3].split(/\s*,\s*|\s+and\s+/).filter(Boolean);if(values.length!==Number(m[2])-Number(m[1])+1)throw Error();for(let i=0;i<values.length;i++){if(!Object.prototype.hasOwnProperty.call(deltas,values[i]))throw Error();add(Number(m[1])+i,values[i]);}return plan();}
 let text=s.replace(/^(?:actually|correction)[, ]+/,'').replace(/\s*,?\s+not (?:a |an )?(?:birdie|bogey|par|eagle|double bogey).*$/,'').replace(/^i (?:scored|made|got) /,'').replace(/^i /,'').replace(/\s+and\s+(?=(?:i )?(?:on|hole|par|bogey|birdie|eagle|double|triple|quadruple|albatross))/g,', ');
 const clauses=text.split(/\s*[,;]\s*/).filter(Boolean);for(let c of clauses){c=c.replace(/^and /,'').replace(/^i /,'');let combined=c.match(new RegExp('^(?:on |hole )(\\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? )?(\\d+)(?: strokes)? (?:for|and|which was) (?:a |an )?('+result+')$'));if(combined){add(combined[1],combined[3],true,combined[2]);continue;} let v=c.match(new RegExp('^(?:a |an )?('+result+') (?:on )?(?:holes? )?(\\d+(?:\\s+and\\s+\\d+)*)$'));if(v){for(const h of v[2].split(/\s+and\s+/))add(h,v[1]);continue;}
 v=c.match(new RegExp('^(?:on )?(?:hole )?(\\d+) (?:was |is |i (?:got|scored|made) )?(?:a |an )?('+result+')(?:\\s+(?:with|for)\\s+(\\d+)(?: strokes)?)?$'));if(v){add(v[1],v[2],true,v[3]);continue;}
 v=c.match(/^(?:on |hole )(\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? |was )?(\d+)(?: strokes)?$/);if(v){add(v[1],v[2],false);continue;}
 v=c.match(new RegExp('^(?:a |an )?('+result+')$'));if(v&&clauses.length===1){add(active,v[1]);continue;}
 return null;}
 return ops.length?plan():null;
 }catch{return {message:'Which holes and results should I record? I kept your words for review.',needsReview:true,operations:[]};}}
root.ScratchScoreLanguage={parse,normal};if(typeof module!=='undefined')module.exports=root.ScratchScoreLanguage;
})(globalThis);
