/* Conservative grammar for catch-up scoring; no guessed course pars or statistics. */
(function(root){'use strict';
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'],deltas={'albatross':-3,'eagle':-2,'birdie':-1,'par':0,'bogey':1,'double bogey':2,'triple bogey':3,'quadruple bogey':4},result='(?:quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)',normal=x=>String(x).toLowerCase().replace(/[’‘]/g,"'").replace(/\bbogeyed\b/g,'bogey').replace(/\bparred\b/g,'par').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+words.join('|')+')\\b','g'),s=>String(words.indexOf(s))).replace(/(\d+)\s*[-\u2010-\u2015]\s*(?=putt(?:ed|s)?\b)/g,'$1 ');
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
 // An ordinal identifies the hole, never the stroke count. Validate both.
 m=text.match(/^(?:i )?(?:got|scored|made|finished with) (?:a |an )?(\d+) on (?:the )?([a-z]+) hole$/);
 if(m){
  const n='first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth'.split(' ').indexOf(m[2])+1;
  if(!n||n>Number(r.holes)||Number(m[1])<1||Number(m[1])>30||prefix||/^(?:on )?hole /.test(s))return {message:'Which hole and score should I record?',needsReview:true,operations:[]};
  return plan([{type:'hole',hole:n,score:Number(m[1])}]);
 }
 m=text.match(/^(?:my )?final score (?:for|on) hole (\d+) (?:is|was) (\d+)$/);if(m)return plan([{type:'hole',hole:Number(m[1]),score:Number(m[2])}]);
 // Final relative outcomes are explicit scores; calculate only from stored course par.
 // A pronoun or a dictation hyphen must not route these routine finishes through AI.
 m=text.match(/^(?:i )?(?:am |was )?(?:in for|finished (?:for|with)|finished (?:the )?hole (?:for|with)|putted for) (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);
 m=text.match(/^(?:i )?(\d+) (?:putts?|putted) for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,putts:Number(m[1]),relativeScore:deltas[m[2]]}]);
 // A clear final relative result can be saved while the full putting narration stays a note.
 // Do not infer a putt count from a distance or an ambiguous sequence of misses.
 if(/\bputt\b/.test(text)&&!/(?:\bnot\b|\bmaybe\b|\bprobably\b|\?)/.test(text)){m=text.match(/\bin for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);}return null;
}
// Read-only recap. Only controlled golf terms and numbers enter the Live
// answer. Never forward arbitrary shot notes or treat the question as a score.
function scoreQuestion(raw,state,r){
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 const full=normal(raw).trim(),s=core?.scoreQuestionText?.(full)??full;
 if(!/^(?:hey[, ]+)?(?:did|was|is|how|what|whats|remind me|give me|can you|could you|tell me|show me|do i)\b/.test(s)||
    !/\b(?:bogey|bogie|double|triple|birdie|eagle|par|score|recap|what i (?:made|got|scored)|walk me through|what did i (?:get|make|shoot)|how did i (?:do|play))\b/.test(s)||
    /\b(?:should|would|if|need|round|average|handicap|record|log|save|change|update|club|recommend)\b/.test(s))return null;
 const reply=message=>({message,operations:[],needsReview:false});
 const active=Number(state.active.hole);
 const last=[...(state.notes||[])].reverse().find(x=>x.roundId===r.id&&x.kind==='saved'&&!x.undone);
 const ask=()=>reply('Which hole should I recap?');
 // Avoid discarding an explicit target before a question.
 if(s!==full&&/\d|\b(?:hole|holes|first|second|third|previous|last)\b/.test(full.slice(0,full.length-s.length)))return ask();
 const previous=last?.nextHole===active?Number(last.completedHole):null;
 // Normalize only recap references. Score statements have a separate grammar.
 const ordinals='first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth'.split(' ');
 const refs=s.replace(/\b[a-z]+\b/g,w=>ordinals.includes(w)?String(ordinals.indexOf(w)+1):w)
             .replace(/\b(\d+)(?:st|nd|rd|th)\b/g,'$1');
 const numbers=refs.match(/\d+/g)||[];
 let n;
 if(numbers.length){
  // Never silently drop a second target or an unknown qualifier.
  if(numbers.length!==1||/\b(?:next|previous|last|this|that|holes|before|after)\b|[-+]\s*\d/.test(refs))return ask();
  if(!/(?:\b(?:hole|number|on|the)\s+|#\s*)\d+\b|\b\d+\s+hole\b/.test(refs))return ask();
  n=Number(numbers[0]);
 }else{
  const rest=refs.replace(/\bthe (score|recap)\b/g,'$1').replace(/\b(?:on )?(?:the )?(?:this|that|previous|last|current) hole\b/,'');
  if(/\b(?:holes?|number|next|before|after|on|the|[a-z]+(?:teenth|tieth))\b|#/.test(rest))return ask();
  if(/\b(?:last|previous) hole\b/.test(refs)&&!previous)return ask();
  n=/\b(?:this|current) hole\b/.test(refs)?active:previous||active;
 }
 if(!Number.isInteger(n)||n<1||n>Math.min(18,Number(r.holes||r.courseCard?.holeCount||18)))return ask();
 const h=r.holeData?.find(x=>Number(x.hole)===n);
 if(!h)return reply('I have no shots or score recorded for hole '+n+'.');
 const parts=[],shots=h.shots||[];
 for(const shot of shots){
  const club=String(shot.club||'').toLowerCase();
  const label=/^(?:(?:mini )?driver|[1-9][ -]?(?:iron|wood|hybrid)|(?:pitching|sand|gap|lob|approach) wedge|chip|putter|putt)$/.test(club)?club:'shot';
  const yards=Number(shot.total),carry=Number(shot.carry);
  const result=/^(?:fat|fatted|heavy|chunked)$/i.test(shot.result||'')?' caught heavy':'';
  parts.push(label+(yards>0?' '+yards+' yards':carry>0?' carried '+carry+' yards':'')+result);
 }
 // Aggregate chips and putts may already be represented by individual shots.
 // Describe each category once and never manufacture a final score from a subtotal.
 const count=(amount,word)=>{if(Number(amount)>0)parts.push(Number(amount)+' '+word+(Number(amount)===1?'':'s'));};
 if(!shots.some(x=>/chip/i.test(x.club)||/chip/i.test(x.swing)))count(h.chips,'chip');
 if(!shots.some(x=>/putt/i.test(x.club)))count(h.putts,'putt');
 count(h.penalties,'penalty stroke');
 const summary=parts.length?' I have '+parts.slice(0,8).join(', ')+(parts.length>8?', and more':'')+'.':'';
 if(h.scorePending||!(Number(h.score)>0))return reply('Hole '+n+'.'+summary+' I don’t have a confirmed final score yet.');
 const score=Number(h.score),par=Number(h.par||r.courseCard?.holes?.find(x=>Number(x.number)===n)?.par);
 const delta=score-par;
 const outcome=Object.keys(deltas).find(k=>deltas[k]===delta)||Math.abs(delta)+(delta>0?' over par':' under par');
 const finish=par>=3&&par<=6?score+' on a par '+par+', '+outcome:score+' strokes. I don’t have the par';
 const accounted=shots.length+Number(h.chips||0)+Number(h.putts||0)+Number(h.penalties||0);
 const mismatch=shots.length&&h.putts!=null&&!shots.some(x=>/putt|chip/i.test(x.club)||/chip/i.test(x.swing))&&accounted!==score;
 return reply('Hole '+n+'.'+summary+' The card shows '+finish+'.'+(mismatch?' The shot details don’t add up to that score.':''));
}
// Only the transcript and actual round activity can disambiguate a finish.
// A provider-supplied hole number does not establish the golfer's intent.
function previousFinish(state){
 const active=state.active;
 if(active?.mode!=='round')return null;
 const last=[...(state.notes||[])].reverse().find(x=>x.roundId===active.roundId&&x.kind==='saved'&&!x.undone);
 if(!last?.completedHole||Number(last.nextHole)!==Number(active.hole))return null;
 const round=state.rounds?.find(r=>r.id===active.roundId);
 const h=round?.holeData?.find(h=>Number(h.hole)===Number(active.hole));
 if(!round||h?.shots?.length||h?.score!=null||h?.relativeScore!=null||h?.scorePending)return null;
 return last;
}
function clarifyFinish(raw,state,plan){
 const last=previousFinish(state);
 if(!last)return plan;
 const s=normal(raw).trim();
 if(/\b(?:holes? (?:number )?\d+|(?:on|at) (?:hole )?\d+|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth) hole|(?:this|current) hole)\b/.test(s))return plan;
 const scoring=plan?.operations?.some(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
 if(!scoring)return plan;
 return {message:'Did you mean hole '+last.completedHole+' or hole '+last.nextHole+'? Please include the hole and result.',needsReview:true,operations:[]};
}
function parse(raw,state){
 return clarifyFinish(raw,state,parseStatement(raw,state));
}
function parseStatement(raw,state){const r=state.rounds?.find(r=>r.id===state.active?.roundId);if(state.active?.mode!=='round'||!r)return null;// Remove only leading conversational fillers. Keep negatives and questions intact.
 const answer=scoreQuestion(raw,state,r);if(answer)return answer;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 if(core?.uncertainScore(raw)&&!core.scoreQuestionIntent(raw)&&
    /\b(?:par|birdie|bogey|eagle|albatross|tripled|doubled|quadrupled|scored)\b/i.test(raw)&&
    !/^(?:actually|correction)\b/i.test(raw))
  return {message:'What was your final score for this hole?',needsReview:true,operations:[]};
 if(raw.includes('?'))return null;
 const s=normal(raw).trim().replace(/[.!]+$/,'').trim().replace(/^(?:okay|ok|alright|all right)[, ]+/,'').replace(/^(?:and then|then|and)[, ]+/,'').replace(/\s+/g,' ');if(/\?|^(?:what|why|how|did|do|can|could|should)\b/.test(s)||/\b(?:maybe|perhaps|not sure|i think|if i|don't|do not)\b/.test(s))return null;
 // Immediately after automatic advancement, "that hole" has two plausible
 // targets. Ask before sending a write proposal for the newly active hole.
 const last=previousFinish(state);
 if(last&&!/\bhole \d+\b/.test(s)&&(/\bthat (?:hole|one)\b/.test(s)||/^(?:(?:yeah|yes|well)[, ]+)?(?:(?:i )?(?:doubled|tripled|quadrupled)(?: it)?(?: again)?|(?:a )?(?:double|triple|quadruple)(?: bogey)?)$/.test(s)))
  return {message:'Did you mean hole '+last.completedHole+' or hole '+last.nextHole+'? Please include the hole and result.',needsReview:true,operations:[]};
 const achieved=s.match(/^(?:that was my (?:first )?|i did it[, ]+)(par|birdie|eagle|bogey|double bogey|triple bogey)(?: of the day)?$/);
 if(achieved)return {message:'Hole result recorded.',needsReview:false,operations:[{type:'hole',hole:Number(state.active.hole),relativeScore:deltas[achieved[1]]}]};
 const namedHole=s.match(/^(?:on )?hole (\d+)\b/),activeHole=Number(namedHole?.[1]||state.active.hole),Core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null),ending=s.match(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/),tally=Core.narratedHole(ending?s.slice(0,ending.index):raw),saved=r.holeData?.find(h=>Number(h.hole)===activeHole);
 if(tally){if(ending&&saved?.par!=null&&tally.score!==Number(saved.par)+deltas[ending[1]])return {message:'The strokes total '+tally.score+', which differs from '+ending[1]+'. What was your final score?',needsReview:true,operations:[]};if(saved?.shots?.length||saved?.score!=null)return {message:'I already have shots for this hole. What was your final score?',needsReview:true,operations:[]};return {message:'Complete hole recap recorded.',needsReview:false,operations:[...tally.shots.map(shot=>({type:'shot',hole:activeHole,...shot})),{type:'hole',hole:activeHole,score:tally.score,chips:tally.chips,putts:tally.putts}]};}
 // This terminal phrase supplies a result, not the number of earlier strokes.
 const terminal=s.replace(/-/g,' ').replace(/[.,]/g,' ').replace(/\s+/g,' ').match(/^(?:then )?(?:i )?chipped on and (\d+) putted for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);
 if(terminal)return {message:'Hole result recorded.',needsReview:false,operations:[{type:'hole',hole:activeHole,chips:1,putts:Number(terminal[1]),relativeScore:deltas[terminal[2]]}]};
 if(/^(?:(?:then )?i )?(?:\d+[ -](?:putted|putts?)|chipped in)[.!]*$/.test(s))return {message:'What was your final score for this hole? I kept your words.',needsReview:true,operations:[]};
 const simple=simpleTurn(s.replace(/^(?:actually|correction)[, ]+/,'').replace(/^i shot (?:a |an )?(?=par|bogey|double bogey|triple bogey|birdie|eagle)/,'in for '),r,Number(state.active.hole));if(simple)return simple;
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
// Add the navigation to the same validated transaction as the final result, so
// Undo restores both. Corrections/catch-up scores never jump the playing hole.
function complete(raw,state,plan){
 const r=state.rounds?.find(r=>r.id===state.active?.roundId),n=Number(state.active?.hole);
 if(!r||!plan||plan.needsReview||/\b(?:actually|correction|correct|change|instead|previous|last)\b/i.test(raw)||plan.operations.some(o=>['move_hole','end','start_round'].includes(o.type)))return {plan};
 const results=plan.operations.filter(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
 if(results.length!==1||Number(results[0].hole||n)!==n)return {plan};
 const h=r.holeData?.find(h=>Number(h.hole)===n);if(h?.score!=null&&!h.scorePending)return {plan};
 const C=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 let next;try{next=C.applyPlan(state,plan,{requestId:'completion-preview',makeId:()=>crypto.randomUUID(),date:r.date});}catch{return {plan};}
 const final=next.rounds.find(x=>x.id===r.id).holeData.find(h=>Number(h.hole)===n);
 if(final?.score==null||final.scorePending)return {plan};
 const delta=final.par!=null?Number(final.score)-Number(final.par):null,label=delta===0?'par':delta===1?'bogey':delta===2?'double bogey':delta===-1?'birdie':delta===-2?'eagle':delta!=null?(delta>0?'+':'')+delta+' to par':null;
 const target=n<Number(r.holes)?n+1:null,available=target&&!r.holeData?.some(h=>Number(h.hole)===target&&h.score!=null);
 const message='Hole '+n+': '+final.score+(label?', '+label:'')+'. '+(available?'Ready for hole '+target+'.':target?'Next hole already has a score; choose the playing hole.':'Last hole recorded. Finish round when ready.');
 return {plan:{...plan,message,operations:[...plan.operations,...(available?[{type:'move_hole',hole:target}]:[])]},completion:{hole:n,next:available?target:null,message}};
}
// Do not infer a target from a repeated phrase. Keep non-score corrections
// (e.g. putt counts) associated with the completion until new activity.
function turnState(raw,state,capturedHole,{retry=false}={}){
 const out=JSON.parse(JSON.stringify(state));if(out.active?.mode!=='round')return out;
 const recent=previousFinish(out),s=normal(raw).trim();
 if(recent&&/^(?:actually|correction)[, ]+\d+ putts?\b/.test(s))out.active.hole=recent.completedHole;
 else if(retry&&capturedHole)out.active.hole=Number(capturedHole);
 else if(capturedHole&&Number(recent?.completedHole)!==Number(capturedHole))out.active.hole=Number(capturedHole);
 return out;
}
root.ScratchScoreLanguage={parse,clarifyFinish,normal,complete,turnState};if(typeof module!=='undefined')module.exports=root.ScratchScoreLanguage;
})(globalThis);
