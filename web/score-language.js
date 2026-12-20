/* Conservative grammar for catch-up scoring; no guessed course pars or statistics. */
(function(root){'use strict';
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'],deltas={'albatross':-3,'eagle':-2,'birdie':-1,'par':0,'bogey':1,'double bogey':2,'triple bogey':3,'quadruple bogey':4},result='(?:quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)',normal=x=>String(x).toLowerCase().replace(/[’‘]/g,"'").replace(/\bbogeyed\b/g,'bogey').replace(/\bparred\b/g,'par').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+words.join('|')+')\\b','g'),s=>String(words.indexOf(s))).replace(/(\d+)\s*[-\u2010-\u2015]\s*(?=putt(?:ed|s)?\b)/g,'$1 ');
const engine=root.ScratchCore||require('./core.js');
const clubPattern=engine.clubPattern;
const spokenClub=new RegExp('^'+clubPattern+'$');
const singleShot=new RegExp('^(?:i )?(?:just )?hit (?:my |a |an )?('+clubPattern+')(?: (\\d+)(?: yards?)?(?: (?:just )?(?:left|right|short|long) of (?:the )?(?:flag|green|pin))?)?$');
function recap(s,r,active){
 if(!/\b(?:hit|putted)\b/.test(s))return null;
 let hole=active,rest=s.replace(/\bperiod\b/g,'').replace(/[.,;:]/g,' ').replace(/\s+/g,' ').trim();
 const prefix=rest.match(/^(?:(?:recap|describing)(?: my shots)? (?:on |for )?)?(?:on )?hole (\d+)\s*/);if(prefix){hole=Number(prefix[1]);rest=rest.slice(prefix[0].length);}
 if(hole<1||hole>Number(r.holes))return null;
 const shots=[];
 const shotRe=new RegExp('^(?:(?:i )?hit |my )?(?:my )?('+clubPattern+') (\\d+(?:\\.\\d+)?)(?: (?:yards?|yds?))?\\b','i');
 while(rest){rest=rest.replace(/^(?:and |then |i )/,'');const m=rest.match(shotRe);if(!m)break;const club=m[1].replace(/\b\w/g,c=>c.toUpperCase());shots.push({type:'shot',hole,club,total:Number(m[2])});rest=rest.slice(m[0].length).trim();}
 const ending=rest.match(/^(?:and )?(\d+) (?:putted|putts?) for (?:a |an )?(quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)$/);
 if(!shots.length||!ending||Number(ending[1])>10)return null;
 return {message:'Hole recap recorded.',needsReview:false,operations:[...shots,{type:'hole',hole,putts:Number(ending[1]),relativeScore:deltas[ending[2]]}]};
}
function simpleTurn(s,r,active){let text=s.replace(/[.!]+$/,'').replace(/^(?:all right|alright)[, ]+/,'').trim(),hole=active;let prefix=text.match(/^hole (\d+) at ([^.!?]{1,100})[.!]\s*(.*)$/);if(prefix){if(!(' '+r.course.toLowerCase()+' ').includes(' '+prefix[2].trim()+' '))return {message:'Confirm the course in round setup before logging this shot.',needsReview:true,operations:[]};hole=Number(prefix[1]);text=prefix[3];}let m=text.match(/^(?:(?:on )?hole (\d+)[, ]+)(.*)$/);if(m){hole=Number(m[1]);text=m[2];}if(hole<1||hole>Number(r.holes))return null;const plan=operations=>({message:'Recorded on hole '+hole+'.',needsReview:false,operations});
 m=text.match(singleShot);
 if(m)return plan([{type:'shot',hole,club:m[1].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),...(m[2]?{total:Number(m[2])}:{})}]);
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
 const putting=text.split(/\s*(?:,|;|\band\b)\s*/).filter(Boolean);
 const finish=putting.pop();
 if(putting.length&&putting.every(c=>/^(?:(?:a |my |the )?(?:\d+[ -](?:foot|feet|ft|yard) )?putt|(?:i )?(?:missed|hit|made) (?:it|(?:my |the |a )?(?:tap[ -]in|putt))(?: left| right| short| long)?)$/.test(c))){m=finish.match(/^in for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);}return null;
}
// Read-only recap. Only controlled golf terms and numbers enter the Live
// answer. Never forward arbitrary shot notes or treat the question as a score.
function scoreQuestion(raw,state,r){
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 const full=normal(raw).trim(),s=core?.scoreQuestionText?.(full)??full;
 if(/^what an?\s/.test(s)&&!core?.scoreQuestionIntent(raw))return null;
 if(!/^(?:hey[, ]+)?(?:did|was|is|how|what|whats|remind me|give me|can you|could you|tell me|show me|do i)\b/.test(s)||
    !/\b(?:bogey|bogie|double|triple|birdie|eagle|par|score|recap|what i (?:made|got|scored)|walk me through|what did i (?:get|make|shoot|finish|end)|how did i (?:do|play))\b/.test(s)||
    /\b(?:should|would|if|need|round|average|handicap|record|log|save|change|update|club|recommend)\b/.test(s))return null;
 const reply=message=>({message,operations:[],needsReview:false});
 const active=Number(state.active.hole);
 const ask=()=>reply('Which hole should I recap?');
 // Avoid discarding an explicit target before a question.
 if(s!==full&&/\d|\b(?:hole|holes|first|second|third|previous|last)\b/.test(full.slice(0,full.length-s.length)))return ask();
 const previous=previousHole(state,r);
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
  const current=r.holeData?.find(h=>Number(h.hole)===active);
  if(/\bthat hole\b/.test(refs)&&/\b(?:finish|end)\b/.test(refs)&&
     (current?.shots?.length||current?.putts||current?.chips||current?.penalties||current?.scorePending))return reply(savedRecap(r,active));
  n=/\b(?:last|previous|that) hole\b/.test(refs)?previous||active:active;
 }
 if(!Number.isInteger(n)||n<1||n>Math.min(18,Number(r.holes||r.courseCard?.holeCount||18)))return ask();
 return reply(savedRecap(r,n));
}
function savedRecap(r,n){
 const reply=message=>message;
 const h=r.holeData?.find(x=>Number(x.hole)===n);
 if(!h)return reply('I have no shots or score recorded for hole '+n+'.');
 const parts=[],shots=h.shots||[];
 for(const shot of shots){
  const club=String(shot.club||'').toLowerCase();
  const label=spokenClub.test(club)||/^(?:chip|putter|putt)$/.test(club)?club:'shot';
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
 const summary=parts.length?' I have '+parts.slice(0,8).join(', ')+(parts.length>8?', and more':'')+'.':' No shot details recorded.';
 if(h.scorePending||!(Number(h.score)>0))return reply('Hole '+n+'.'+summary+' I don’t have a confirmed final score yet.');
 const score=Number(h.score),par=Number(h.par||r.courseCard?.holes?.find(x=>Number(x.number)===n)?.par);
 const delta=score-par;
 const outcome=Object.keys(deltas).find(k=>deltas[k]===delta)||Math.abs(delta)+(delta>0?' over par':' under par');
 const finish=score===1?'1, hole in one':par>=3&&par<=6?score+' on a par '+par+', '+outcome:score+' strokes. I don’t have the par';
 const accounted=shots.length+Number(h.chips||0)+Number(h.putts||0)+Number(h.penalties||0);
 const mismatch=(accounted>score||shots.length&&h.putts!=null)&&!shots.some(x=>/putt|chip/i.test(x.club)||/chip/i.test(x.swing))&&accounted!==score;
 return reply('Hole '+n+'.'+summary+' The card shows '+finish+'.'+(mismatch?' The shot details don’t add up to that score.':''));
}
// Only the transcript and actual round activity can disambiguate a finish.
// A provider-supplied hole number does not establish the golfer's intent.
function remaining(r,n){
 return Array.from({length:Number(r.holes)},(_,i)=>i+1).filter(k=>k!==n&&!r.holeData?.some(h=>Number(h.hole)===k&&h.score!=null)).length;
}
function previousHole(state,r){
 const active=Number(state.active.hole);
 const link=[...(state.notes||[])].reverse().find(n=>n.roundId===r.id&&n.kind==='saved'&&!n.undone&&n.completedHole&&Number(n.nextHole)===active);
 if(link&&Number(link.completedHole)===active-1)return active-1;
 return r.holeData?.some(h=>Number(h.hole)===active-1&&h.score!=null)?active-1:null;
}
// Resolve only local, explicit corrections. Never let an unresolved reference
// fall through to an inferred write on the playing hole.
function previousTurn(raw,state){
 if(state.active?.mode!=='round'||!/\b(?:last|previous) hole\b/i.test(raw))return null;
 const r=state.rounds.find(x=>x.id===state.active.roundId);
 if(!r)return null;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 const ask={plan:{message:'Which hole number and result should I record?',operations:[],needsReview:true}};
 if(core.scoreQuestionIntent(raw)||raw.includes('?'))
  return {plan:parseStatement(raw,state)||{message:'Which hole should I recap?',operations:[],needsReview:false}};
 // Do not infer a historical write from navigation or an earlier score.
 return ask;
}
function previousFinish(state){
 const active=state.active;
 if(active?.mode!=='round')return null;
 const last=[...(state.notes||[])].reverse().find(x=>x.roundId===active.roundId&&x.kind==='saved'&&!x.undone);
 if(!last?.completedHole||Number(last.nextHole)!==Number(active.hole))return null;
 const round=state.rounds?.find(r=>r.id===active.roundId);
 const h=round?.holeData?.find(h=>Number(h.hole)===Number(active.hole));
 if(!round||h?.shots?.length||h?.score!=null||h?.relativeScore!=null||h?.scorePending||h?.putts||h?.chips||h?.penalties)return null;
 return last;
}
// Extract a single hole's reported facts. The caller resolves the target.
// Counts are category totals. They never increase a reported final score.
function strokeFacts(input){
 let text=input.replace(/(\d+ putted) (?:on )?to (?:finish|end|complete|close out) (?:the |this )?hole$/,'$1').replace(/\b(?:a )?couple(?: of)?\b/g,'2').replace(/\b(?:actually|correction)[, ]+/g,'')
  .replace(/\b(?:on |for )?(?:the )?(?:this|that|current) hole\b/g,'')
  .replace(/\b(?:on |for )?hole (?:number )?\d+\b/g,'').trim()
  .replace(/^what an? (?:hole|round)[,! ]+/,'')
  .trim();
 text=engine.withoutAppraisal(text);
 const facts={};
 const ask=()=>({ask:true});
 let events=0;
 for(let clause of text.split(/\s*(?:,|;|\band then\b|\band\b|\bthen\b|\bfor\b)\s*/).filter(Boolean)){
  clause=clause.replace(/^(?:i |we )?(?:just )?/,'').trim();
  const count=clause.match(/^(?:(?:hit|took|had|needed|made|used|recorded) )?(\d+)[ -](putts?|putted|chips?|chipped|penalty strokes?|penalties|penalty)$/);
  if(count){
   const key=count[2].startsWith('putt')?'putts':count[2].startsWith('chip')?'chips':'penalties';
   if(facts[key]!=null||Number(count[1])>10)return ask();
   facts[key]=Number(count[1]);continue;
  }
  if(/^(?:(?:fat(?:ted)?|thin(?:ned)?|shanked|duffed|chunked|flubbed|hit) (?:my |the |a )?chip|chipped(?: it)?(?: on)?)$/.test(clause)){
   if(facts.chips!=null)return ask();
   facts.chips=1;events++;continue;
  }
  if(/^(?:(?:had to|went to) )?(?:chip(?:ped)?(?: it)? again|hit another chip|chip once more)$/.test(clause)){
   if(!events)return ask();
   facts.chips++;events++;continue;
  }
  const total=clause.match(/^(?:finished(?: it| the hole)? with|scored|shot|got|made|(?:my )?(?:final )?score (?:is|was)) (?:a )?(\d+)(?: strokes?)?$/);
  if(total){
   if(facts.score!=null||Number(total[1])<1||Number(total[1])>30)return ask();
   facts.score=Number(total[1]);continue;
  }
  const label=clause.replace(/^(?:made|got|shot|scored|finished with|ended with|it was|that was|was in|in) /,'').replace(/^(?:a|an|my) /,'').replace(/ it$/,'');
  if(Object.hasOwn(deltas,label)){
   if(facts.relativeScore!=null)return ask();
   facts.relativeScore=deltas[label];continue;
  }
  return null; // Leave unsupported clauses intact for the existing parser.
 }
 if(!Object.keys(facts).length)return null;
 if(facts.score!=null&&(facts.putts||0)+(facts.chips||0)+(facts.penalties||0)>facts.score)return ask();
 return {facts,events};
}
function detailSummary(op){
 return ['putts','chips','penalties'].filter(k=>op[k]!=null).map(k=>op[k]+' '+(op[k]===1?(k==='penalties'?'penalty':k.slice(0,-1)):k)).join(', ');
}
function askTarget(last,state,raw,plan){
 const round=state.rounds.find(r=>r.id===state.active.roundId);
 const previous=Number(last.completedHole),next=Number(last.nextHole);
 const recap=savedRecap(round,previous);
 // Only replay facts that can be extracted locally. Never cache an AI action.
 const facts=strokeFacts(normal(raw).trim().replace(/[.!]+$/,''));
 const canRepeat=facts?.facts&&!plan?.needsReview&&plan?.operations?.length===1&&
  plan.operations[0].type==='hole'&&Object.entries(facts.facts).every(([key,value])=>plan.operations[0][key]===value);
 const summary=canRepeat?Object.entries(facts.facts).map(([key,value])=>
  key==='relativeScore'?Object.keys(deltas).find(k=>deltas[k]===value):
  key==='score'?'score '+value:detailSummary({[key]:value})).join(', '):'';
 const message=recap+' '+(summary?'I heard '+summary+'. ':'')+'Did you mean hole '+previous+' or hole '+next+'?'+(summary?'':' Please include the hole and result.');
 return {message,needsReview:true,operations:[],clarification:{previous,next,repeat:!!summary}};
}
function holeReply(raw,pending,state,capturedAt=NaN){
 if(pending?.proposal||pending?.celebrate){
  const s=normal(raw).trim().replace(/[.!]+$/,'');
  const answer=s.match(/^(?:yes|yep|yeah|absolutely|correct|that'?s right|that is right|sure|yes please)(?:[, ]+(\d+)(?: strokes?)?)?$/);
  const fresh=Number.isFinite(capturedAt)&&capturedAt>pending.at&&capturedAt<=Date.now()&&Date.now()-pending.at<=90000;
  if(answer&&(!fresh||Number(state.active?.hole)!==pending.hole||Number(answer[1])!==pending.score))
   return {plan:{message:'No score changed. Which hole and final score should I record?',operations:[],needsReview:true}};
  if(!fresh)return null;
  if(answer){
   const text=pending.proposal?'Hole '+pending.hole+', I scored '+pending.score:pending.raw;
   const plan=parse(text,state);
   if(plan?.operations.some(o=>o.type==='hole'&&o.score===pending.score&&Number(o.hole)===pending.hole))
    return {text,plan,confirmed:true};
   return {plan:{message:'Please state the complete result.',operations:[],needsReview:true}};
  }
 }
 if(pending?.proposal){
  if(Number(state.active?.hole)!==pending.hole||Date.now()-pending.at>90000)return null;
  const s=normal(raw).trim().replace(/[.!]+$/,'');
  if(/^(?:no|nope|cancel)$/.test(s))return {plan:{message:'No score changed. What was the final score?',operations:[],needsReview:true}};
  return null;
 }
 if(pending?.celebrate){
  const s=normal(raw).trim().replace(/[.!]+$/,'');
  if(Number(state.active?.hole)!==pending.hole||Date.now()-pending.at>90000)return null;
  let text=pending.raw;
  if(/^(?:no[, ]+)?(?:i )?(?:forgot|missed) (?:a |1 )?chip$/.test(s)){
   text=text.replace(/(\d+|one|two|three|four|five)[ -]putt/i,'chipped on and $&');
   if(text===pending.raw)return {plan:{message:'Please repeat the complete hole with the chip.',operations:[],needsReview:true}};
  }else if(/^(?:no|nope|negative|cancel)\b/.test(s)){
   return {plan:{message:'Nothing saved. Please repeat the corrected result.',operations:[],needsReview:true}};
  }else return null;
  const plan=parse(text,state);
  if(!plan?.operations.some(o=>o.type==='hole'&&o.score===pending.score+(text===pending.raw?0:1)))return {plan:{message:'Please repeat the full result.',operations:[],needsReview:true}};
  return {text,plan,confirmed:text===pending.raw};
 }
 if(!pending)return null;
 const match=normal(raw).trim().match(/^(?:hole (?:number )?|number )?(\d+)[.!]?$/);
 if(!match)return null;
 const n=Number(match[1]),last=previousFinish(state);
 if(!pending.repeat||!last||last.id!==pending.sourceId||state.active.roundId!==pending.roundId||
    ![pending.previous,pending.next].includes(n)||Number(last.completedHole)!==pending.previous||
    Number(last.nextHole)!==pending.next)
  return {plan:{message:'Please say the hole and the result together.',needsReview:true,operations:[]}};
 const text='Hole '+n+', '+pending.raw;
 const plan=parse(text,state);
 if(!plan||plan.needsReview||plan.operations.length!==1||Number(plan.operations[0].hole)!==n)
  return {plan:{message:'Please say the hole and the result together.',needsReview:true,operations:[]}};
 return {text,plan};
}
function clarifyFinish(raw,state,plan){
 const ref=engine.resolveHoleReference(raw,state),last=previousFinish(state);
 const s=normal(raw).trim();
 if(state.active?.mode==='round'&&ref.unresolved&&(!plan||plan.operations?.length)){
  if(last&&!ref.invalid&&(ref.pointing||ref.correction))return askTarget(last,state,raw,plan);
  return {message:'Which hole did you mean? Please include the hole number and result.',needsReview:true,operations:[]};
 }
 if(plan?.operations?.some(op=>['hole','shot','correct_shot'].includes(op.type)&&ref.named.size&&!ref.named.has(Number(op.hole??state.active.hole))))
  return {message:'Which hole and result should I record?',needsReview:true,operations:[]};
 if(!last||ref.named.size||/\b(?:this|current) hole\b/.test(s))return plan;
 if(plan&&!plan.operations?.some(o=>o.type==='hole'))return plan;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 if(core.scoreQuestionIntent(raw)||raw.includes('?'))return plan;
 if(/\b(?:actually|correction|correct|change|wait|hold on|fix that|update that|my bad|oh no|whoops|oops|sorry|i mean|meant|make that|instead|scratch that|should be)\b|^no\b/.test(s)&&(plan||/\b(?:putts?|putted|chips?|score|par|bogey|birdie|triple|penalties)\b/.test(s)))
  return askTarget(last,state,raw,plan);
 const captured=Date.parse(state.turnCapturedAt);
 const age=(Number.isFinite(captured)?captured:Date.now())-Date.parse(last.completedAt||last.createdAt);
 // Until the new hole has activity, a bare outcome or an unexplained
 // lead-in is ambiguous. Preserve complete first-person reports.
 const resultOp=plan?.operations.find(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
 const facts=resultOp&&[resultOp.chips,resultOp.putts,resultOp.penalties].some(v=>v!=null);
 const asserted=/^(?:i (?:just )?(?:made|got|scored|shot|finished(?: (?:it|the hole))? with|had)|that was my|my (?:final )?score (?:is|was)) (?:a |an )?(?:\d+(?: strokes?)?|(?:double |triple |quadruple )?bogey|par|birdie|eagle|albatross|ace|hole in 1)[.!]*$/.test(s)||
  !!ref.result;
 if(Number.isFinite(age)&&age<=90000&&resultOp&&!facts&&!asserted&&!plan.operations.some(o=>o.type==='shot'))
  return askTarget(last,state,raw,plan);
 if(age>15000||age<0&&!(Number.isFinite(captured)&&captured>=Date.parse(last.createdAt)))return plan;
 const clean=x=>normal(x).replace(/[,.!]+/g,' ').trim().replace(/\s+/g,' ');
 if(clean(raw)===clean(last.notes))return askTarget(last,state,raw,plan);
 if(!Number.isFinite(age))return plan;
 const h=state.rounds.find(r=>r.id===state.active.roundId).holeData?.find(x=>Number(x.hole)===Number(last.completedHole));
 const delta=h?.relativeScore??(h?.score!=null&&h.par!=null?h.score-h.par:null);
 const op=plan?.operations.find(o=>o.type==='hole');
 // Compare the saved outcome with a proposed outcome in the same units.
 // Short restatements are evidence for a clarification only, never a write.
 const label=clean(s).replace(/^(?:yeah |yes )?(?:i )?(?:a |an )?/,'')
  .replace(/(?: (?:it|that hole))?(?: again)?$/,'')
  .replace(/^(doubl|tripl|quadrupl)(?:e|ed)$/,'$1e bogey');
 const repeatedLabel=Object.hasOwn(deltas,label)&&(delta==null||deltas[label]===delta);
 const repeatedScore=op&&(op.score!=null||op.relativeScore!=null)&&
  (op.score==null||op.score===h?.score)&&(op.relativeScore==null||op.relativeScore===delta)&&
  ['putts','chips','penalties'].every(k=>op[k]==null||h?.[k]==null||op[k]===h[k])&&
  plan.operations.filter(o=>o.type==='shot').every((o,i)=>o.club===h?.shots?.[i]?.club&&o.total===h.shots[i].total);
 if(repeatedLabel||repeatedScore&&!ref.result)return askTarget(last,state,raw,plan);
 return plan;
}
// Discard only an immediately retracted club, never a saved shot or
// distance. Require the replacement to start a complete, countable recap.
function correctedRecap(raw){
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 const pieces=normal(raw).split(/[, .–—]+(?:and then[, .–—]+)?(?:no|i mean|sorry)[, .–—]+/);
 if(pieces.length!==2)return null;
 const first=pieces[0].match(singleShot);
 const tally=core.narratedHole(pieces[1]);
 if(!first||first[2]||!tally?.score||core.uncertainScore(pieces[1]))return null;
 return {text:pieces[1]};
}
function parse(raw,state){
 const ref=engine.resolveHoleReference(raw,state);
 const text=engine.scoreQuestionIntent(raw)||raw.includes('?')?raw:ref.canonical;
 const plan=previousTurn(text,state)?.plan||clarifyFinish(raw,state,parseStatement(text,state));
 if(!plan&&state.active?.mode==='round'&&ref.needsTarget&&!engine.scoreQuestionIntent(raw)&&!raw.includes('?')){
  const last=previousFinish(state);
  if(last&&!ref.named.size)return askTarget(last,state,raw,null);
  return {message:'Which hole and result should I record?',needsReview:true,operations:[]};
 }
 return plan;
}
function parseStatement(raw,state){const r=state.rounds?.find(r=>r.id===state.active?.roundId);if(state.active?.mode!=='round'||!r)return null;// Remove only leading conversational fillers. Keep negatives and questions intact.
 const question=normal(raw).trim();
 if(/^(?:what|which|show me|tell me|recap|remind me)\b/.test(question)&&/\b(?:shots?|putts?|chips?)\b/.test(question)&&/\b(?:previous|last) hole\b/.test(question)&&!/\d/.test(question)){
  const previous=previousHole(state,r);
  return {message:previous?savedRecap(r,previous):'Which hole should I recap?',needsReview:false,operations:[]};
 }
 const answer=scoreQuestion(raw,state,r);if(answer)return answer;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 if(core.mentionsAce(raw)&&!core.aceResult(raw)&&!core.scoreQuestionIntent(raw))
  return {message:'Was that your ace? Please state your result and hole number.',needsReview:true,operations:[]};
 if(core?.uncertainScore(raw)&&!core.scoreQuestionIntent(raw)&&
    /\b(?:par|birdie|bogey|eagle|albatross|tripled|doubled|quadrupled|scored)\b/i.test(raw)&&
    !/^(?:actually|correction)\b/i.test(raw))
  return {message:'What was your final score for this hole?',needsReview:true,operations:[]};
 if(raw.includes('?'))return null;
 const s=normal(raw).trim().replace(/[.!]+$/,'').trim().replace(/^(?:okay|ok|alright|all right)[, ]+/,'').replace(/^(?:and then|then|and)[, ]+/,'').replace(/\s+/g,' ');if(/\?|^(?:what(?! an? )|why|how|did|do|can|could|should)\b/.test(s)||/\b(?:maybe|perhaps|not sure|i think|if i|don't|do not)\b/.test(s))return null;
 if(!core?.scoreQuestionIntent(raw)&&!core?.uncertainScore(raw)){
  const ace=core.aceResult(raw);
  if(ace){
   const hole=ace.hole??Number(state.active.hole),h=r.holeData?.find(x=>Number(x.hole)===hole);
   if(hole>Number(r.holes)||h?.score!=null||h?.scorePending||h?.shots?.length||h?.chips||h?.putts||h?.penalties)
    return {message:'Please check the existing strokes. Which hole and final score should I use?',operations:[],needsReview:true};
   return {message:'Hole in one on hole '+hole+'.',operations:[{type:'hole',hole,score:1,putts:0}],needsReview:false};
  }
  const parsed=strokeFacts(s);
  if(parsed?.ask)return {message:'Please confirm the stroke counts and final score.',needsReview:true,operations:[]};
  if(parsed?.facts){
   const targets=[...s.matchAll(/\bhole (?:number )?(\d+)\b/g)];
   const hole=Number(targets[0]?.[1]||state.active.hole);
   const h=r.holeData?.find(x=>Number(x.hole)===hole);
   const op={type:'hole',hole,...parsed.facts};
   const total=op.score??(op.relativeScore!=null&&h?.par!=null?Number(h.par)+op.relativeScore:null);
   if(targets.length>1||hole<1||hole>Number(r.holes)||total!=null&&((op.putts||0)+(op.chips||0)+(op.penalties||0)>total))
    return {message:'Please confirm the hole and stroke counts.',operations:[],needsReview:true};
   if(parsed.events&&(h?.chips||h?.shots?.some(x=>/chip/i.test(x.club)||/chip/i.test(x.swing))))
    return {message:'How many chips in total on this hole?',operations:[],needsReview:true};
   return {message:'Hole '+hole+'. '+(detailSummary(op)||'Result recorded')+'.',needsReview:false,operations:[op]};
  }
 }
 const achieved=s.match(/^(?:that was my (?:first )?|i did it[, ]+)(par|birdie|eagle|bogey|double bogey|triple bogey)(?: of the day)?$/);
 if(achieved)return {message:'Hole result recorded.',needsReview:false,operations:[{type:'hole',hole:Number(state.active.hole),relativeScore:deltas[achieved[1]]}]};
 const namedHole=s.match(/^(?:this is |on )?hole (\d+)\b/),activeHole=Number(namedHole?.[1]||state.active.hole),Core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null),ending=s.match(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/),tally=Core.narratedHole(ending?s:raw),saved=r.holeData?.find(h=>Number(h.hole)===activeHole);
 if(tally){if(ending&&saved?.par!=null&&tally.score!==Number(saved.par)+deltas[ending[1]])return {message:'The strokes total '+tally.score+', which differs from '+ending[1]+'. What was your final score?',needsReview:true,operations:[]};if(saved?.shots?.length||saved?.score!=null||saved?.chips||saved?.putts||saved?.penalties||saved?.scorePending)return {message:'I already have shots for this hole. What was your final score?',needsReview:true,operations:[]};if(tally.partial&&!ending)return {message:'Shots saved. What was your final score?',needsReview:false,operations:[...tally.shots.map(shot=>({type:'shot',hole:activeHole,...shot})),{type:'hole',hole:activeHole,putts:tally.putts}]};
 return {message:'Complete hole recap recorded.',needsReview:false,operations:[...tally.shots.map(shot=>({type:'shot',hole:activeHole,...shot})),{type:'hole',hole:activeHole,score:tally.score,...(ending?{relativeScore:deltas[ending[1]]}:{}),chips:tally.chips,putts:tally.putts}]};}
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
 const clauses=text.split(/\s*[,;]\s*/).filter(Boolean);for(let c of clauses){c=c.replace(/^and /,'').replace(/^i /,'');let combined=c.match(new RegExp('^(?:on |hole )(\\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? )?(\\d+)(?: strokes)? (?:for|and|which was) (?:a |an )?('+result+')$'));if(combined){add(combined[1],combined[3],true,combined[2]);continue;} let v=c.match(new RegExp('^(?:a |an )?('+result+') (?:on )?(?:holes? )?(\\d+(?:\\s+and\\s+\\d+)*)$'));if(v){
  if(clauses.length===1&&!/\b(?:on|holes?)\b/.test(c)&&!v[2].includes(' and '))throw Error('Unlabelled number.');
  for(const h of v[2].split(/\s+and\s+/))add(h,v[1]);continue;}
 v=c.match(new RegExp('^(?:on )?(?:hole )?(\\d+) (?:was |is |i (?:got|scored|made) )?(?:a |an )?('+result+')(?:\\s+(?:with|for)\\s+(\\d+)(?: strokes)?)?$'));if(v){
  if(clauses.length===1&&!/^(?:on|hole) /.test(c))throw Error('Unlabelled number.');
  add(v[1],v[2],true,v[3]);continue;}
 v=c.match(/^(?:on |hole )(\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? |was )?(\d+)(?: strokes)?$/);if(v){add(v[1],v[2],false);continue;}
 v=c.match(new RegExp('^(?:a |an )?('+result+')$'));if(v&&clauses.length===1){add(active,v[1]);continue;}
 return null;}
 return ops.length?plan():null;
 }catch{return {message:'Which holes and results should I record? I kept your words for review.',needsReview:true,operations:[]};}}
// Add the navigation to the same validated transaction as the final result, so
// Undo restores both. Corrections/catch-up scores never jump the playing hole.
function complete(raw,state,plan,confirmed=false){
 const r=state.rounds?.find(r=>r.id===state.active?.roundId),n=Number(state.active?.hole);
 if(!r||!plan||plan.needsReview||/\b(?:actually|correction|correct|change|instead|previous|last)\b/i.test(engine.resolveHoleReference(raw,state).canonical)||plan.operations.some(o=>['move_hole','end','start_round'].includes(o.type)))return {plan};
 const results=plan.operations.filter(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null));
 if(results.length!==1||Number(results[0].hole||n)!==n)return {plan};
 const h=r.holeData?.find(h=>Number(h.hole)===n);if(h?.score!=null&&!h.scorePending)return {plan};
 const C=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 let next;try{next=C.applyPlan(state,plan,{requestId:'completion-preview',makeId:()=>crypto.randomUUID(),date:r.date});}catch{return {plan};}
 const final=next.rounds.find(x=>x.id===r.id).holeData.find(h=>Number(h.hole)===n);
 if(final?.score==null||final.scorePending)return {plan};
 const delta=final.par!=null?Number(final.score)-Number(final.par):null,label=final.score===1?'hole in one':delta===0?'par':delta===1?'bogey':delta===2?'double bogey':delta===-1?'birdie':delta===-2?'eagle':delta!=null?(delta>0?'+':'')+delta+' to par':null;
 if(!confirmed&&delta<0&&final.par!=null&&results[0].relativeScore==null&&plan.operations.some(o=>o.type==='shot')&&C.narratedHole(raw)){
  const name=final.score===1?'a hole-in-one':delta===-1?'a birdie':delta===-2?'an eagle':delta===-3?'an albatross':(-delta)+' under par';
  const greeting=['What a hole!','Nice work!','Wow!'][n%3];
  return {plan:{message:greeting+' Did you just make '+name+' on hole '+n+'? I counted '+final.score+'. Say yes and the number to confirm.',operations:[],needsReview:true,clarification:{celebrate:true,hole:n,score:final.score,at:Date.now()}}};
 }
 const target=n<Number(r.holes)?n+1:null,available=target&&!r.holeData?.some(h=>Number(h.hole)===target&&h.score!=null);
 const message=(delta<0?'Great shot! ':'')+'Hole '+n+': '+final.score+(label?', '+label:'')+'. '+(available?'Ready for hole '+target+'.':remaining(r,n)===0?'Last hole recorded. Finish round when ready.':target?'Next hole already has a score; choose the playing hole.':'Last hole recorded. Choose a remaining hole.');
 return {plan:{...plan,message,operations:[...plan.operations,...(available?[{type:'move_hole',hole:target}]:[])]},completion:{hole:n,next:available?target:null,message}};
}
// Only an explicit retry can restore its capture context. Clarification
// always uses the real playing hole after an automatic advance.
function turnState(raw,state,capturedHole,{retry=false}={}){
 const out=JSON.parse(JSON.stringify(state));if(out.active?.mode!=='round')return out;
 const recent=previousFinish(out);
 if(capturedHole&&(retry||Number(recent?.completedHole)!==Number(capturedHole)))out.active.hole=Number(capturedHole);
 return out;
}
root.ScratchScoreLanguage={correctedRecap,savedRecap,parse,previousTurn,holeReply,previousFinish,detailSummary,clarifyFinish,normal,complete,turnState};if(typeof module!=='undefined')module.exports=root.ScratchScoreLanguage;
})(globalThis);
