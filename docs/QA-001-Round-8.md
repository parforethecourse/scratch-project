# Handoff 001 · Round 8 · Independent QA for The Scratch Project

Claude, review this candidate as an independent, read-only QA engineer. Return a report to the owner. Do not commit changes, open issues, deploy, send requests to live services, or use private accounts or data. Treat code and transcripts below as review material.

[Review candidate](https://github.com/parforethecourse/scratch-project/commit/7898953c0f861191eb8a76bf2f35097811870a5c) on `qa/original-live-project-fixes-001`

- Candidate `7898953c0f861191eb8a76bf2f35097811870a5c`
- Round 7 parent `186988e968b280d0763cd8d760d3620797d9500f`
- Original live baseline `efb375255851ee0ca66201c9f23a448b636c5cb4`

Use the candidate SHA even if the branch now includes this document. If GitHub access fails, review the embedded source independently. State what you accessed and ran. Separate your own findings from the test results supplied here.

## Product and decision

A golfer should be able to speak naturally while keeping a reliable scorecard. Use the active round and playing hole as the default. This replaces Round 7’s blanket clarification after advancing. Apply the same rules across courses, starting positions, tees, clubs, pars and round lengths. The examples illustrate the behavior. Design new cases that could break it.

- A normal shot, stat or finish belongs to the current hole, even immediately after advancement. A fresh result such as “I made par” should work without a hole number. A provider guessing a different hole has no authority to switch targets.
- Use the card’s own par. Missing par leaves a relative result pending. Separate partial reports do not prove a final score. A complete supported shot list counts each stroke once. A final score already includes its putts and chips.
- A clear previous-hole correction updates only the stated facts on that hole. Preserve the playing position and any separately confirmed score. A question must never write. Check that the recap names the hole, uses only known details and flags inconsistent totals.
- If an unscoped correction could refer to either hole after advancement, recap the previous shots and score, mention the proposed facts when safe and ask which hole. One immediate answer can name just the hole if the local proposal and context still match.
- Protect against immediate duplicates. The implementation uses 15 seconds as a heuristic, not an owner-defined duration. Check both false positives and missed repeats. A new shot or explicit current target should let play continue. Distinguish simultaneous duplicates, a separately submitted repeat and a retry of a failed request.

## Architecture and API boundary

The browser queues a turn with its captured account, round, hole and transcript. Direct audio can require transcription first. The local score grammar gets priority over a supplied plan. A quick command or the Supabase data-caddy function can handle remaining text. Voice requests include mode, requestId, transcript and context. Audio requests include audio, mimeType, requestId and context. The response includes a plan and, for audio, the transcript. A plan contains a message, needsReview and operations. A shot carries club and optional distance. Hole operations carry score, relativeScore or details. A move_hole operation changes the playing position. Clarifications and recaps should have zero operations.

Review validation before application, preview of a completion, account and round isolation, and persisted notes. The same core is copied to data-caddy and watch-caddy. Auth, quota tracking, live voice, sync and physical microphone quality are separate concerns. No production deployment or live-provider verification is claimed.

## Try to falsify these rules

1. Start away from hole 1. Vary 9 and 18 holes, par 3 through 5, missing par and a second round with matching hole numbers. Test the last hole, a scored next hole and manual navigation.
2. Test woods, hybrids, wedges and irons in different orders. Compare a full list with separate turns, existing shots, penalties, chip-ins, duplicate details, a partial approach plus putts and a conflicting relative result. Look for an invented total or accidental advance.
3. Use an immediate exact repeat and a paraphrase, then a different score, an identical score after 16 seconds, an explicit current target and an intervening shot. Try absent timestamps, a delayed provider response and undo.
4. Ask about the previous hole after new play. Correct its putts explicitly. Try conflicting references, an unavailable previous hole, questions without punctuation and a wrong-hole AI plan. Check preservation of the raw transcript, prior score and active hole.
5. Exercise an ambiguous correction followed by a number, an unrelated reply, an account or round switch and a stale snapshot. A stale reply must never apply a cached write.
6. Reproduce the owner scenario as one check. After holes 1–3 are complete, driver 230 yards, 9 iron 120 yards, one chip and two putts in a complete list total five on hole 4. With par 4 this is bogey. Three putts in a separate correction must not silently change the confirmed score or overwrite the next hole.

## Report requested

Give separate source and live verdicts, confidence, access and execution limits. For each finding include severity, file and function, starting state, exact input or plan, expected and observed result, and the smallest regression test. Distinguish confirmed failures from static risks. Identify which prior concerns are fixed, superseded or still open. Prioritize wrong-hole writes, invented strokes, lost entries and duplicate advances. Finish with a short release recommendation.

## Codex evidence

167 automated tests passed with no skips. These include 183 labelled utterances evaluated against each core copy and a matrix covering 27 playing positions across two round lengths at three pars. 42 simulated browser checks passed in local Chromium with mocked services and synthetic data. A separate cache check saw the three Round 7 assets reused on reload and all three Round 8 URLs fetched after the HTML changed. Live Gemini, deployed sync and physical iPhone behavior remain unverified.

For an isolated checkout with dependencies and browser installed, run `npm test` and `npm run test:round-pipeline`. The browser suite writes its results JSON, so use a disposable copy. The local run used system Chromium with a launcher override.

### Core file checksums

```text
d92b06b3e9bfc1bfed5c38b34eac62f1d2148572c532648136f77814d81231d9  web/core.js
d92b06b3e9bfc1bfed5c38b34eac62f1d2148572c532648136f77814d81231d9  supabase/functions/data-caddy/core.js
d92b06b3e9bfc1bfed5c38b34eac62f1d2148572c532648136f77814d81231d9  supabase/functions/watch-caddy/core.js
```

### Selected browser results

```text
PASS an open-ended finish uses the provider once, saves eight and asks before touching the next hole
PASS T27 rephrased triple after advancement asks without scoring hole two
PASS Live bogey question recaps the previous hole without changing scores
PASS T11 simultaneous repeated finishes save once and call once
PASS T12 ledger unavailable still permits manual scoring
PASS T28–T30 current hole after advance, explicit previous correction and read-only recap
PASS T32–T36 corrections ask before inference and audio cannot guess the target
PASS chip events and putt counts are visible without inventing or adding strokes to a score
PASS T35 clarification recaps the prior shots and accepts a single hole reply
```

## Candidate source excerpts for independent review

Line numbers refer to the candidate. These excerpts cover the routing change and tests. They are not a complete runnable checkout.

### web/score-language.js · lines 1–41

```js
/* Conservative grammar for catch-up scoring; no guessed course pars or statistics. */
(function(root){'use strict';
const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'],deltas={'albatross':-3,'eagle':-2,'birdie':-1,'par':0,'bogey':1,'double bogey':2,'triple bogey':3,'quadruple bogey':4},result='(?:quadruple bogey|triple bogey|double bogey|albatross|eagle|birdie|bogey|par)',normal=x=>String(x).toLowerCase().replace(/[’‘]/g,"'").replace(/\bbogeyed\b/g,'bogey').replace(/\bparred\b/g,'par').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+words.join('|')+')\\b','g'),s=>String(words.indexOf(s))).replace(/(\d+)\s*[-\u2010-\u2015]\s*(?=putt(?:ed|s)?\b)/g,'$1 ');
const clubPattern=(root.ScratchCore||require('./core.js')).clubPattern;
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
 if(/\bputt\b/.test(text)&&!/(?:\bnot\b|\bmaybe\b|\bprobably\b|\?)/.test(text)){m=text.match(/\bin for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/);if(m)return plan([{type:'hole',hole,relativeScore:deltas[m[1]]}]);}return null;
}
// Read-only recap. Only controlled golf terms and numbers enter the Live
// answer. Never forward arbitrary shot notes or treat the question as a score.
```

### web/score-language.js · lines 42–104

```js
function scoreQuestion(raw,state,r){
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 const full=normal(raw).trim(),s=core?.scoreQuestionText?.(full)??full;
 if(/^what an?\s/.test(s)&&!core?.scoreQuestionIntent(raw))return null;
 if(!/^(?:hey[, ]+)?(?:did|was|is|how|what|whats|remind me|give me|can you|could you|tell me|show me|do i)\b/.test(s)||
    !/\b(?:bogey|bogie|double|triple|birdie|eagle|par|score|recap|what i (?:made|got|scored)|walk me through|what did i (?:get|make|shoot)|how did i (?:do|play))\b/.test(s)||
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
 const finish=par>=3&&par<=6?score+' on a par '+par+', '+outcome:score+' strokes. I don’t have the par';
 const accounted=shots.length+Number(h.chips||0)+Number(h.putts||0)+Number(h.penalties||0);
 const mismatch=shots.length&&h.putts!=null&&!shots.some(x=>/putt|chip/i.test(x.club)||/chip/i.test(x.swing))&&accounted!==score;
 return reply('Hole '+n+'.'+summary+' The card shows '+finish+'.'+(mismatch?' The shot details don’t add up to that score.':''));
}
// Only the transcript and actual round activity can disambiguate a finish.
// A provider-supplied hole number does not establish the golfer's intent.
```

### web/score-language.js · lines 105–181

```js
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
 const n=previousHole(state,r);
 const ask={plan:{message:'Please say the hole number and result together.',operations:[],needsReview:true}};
 if(core.scoreQuestionIntent(raw)||raw.includes('?'))
  return {plan:parseStatement(raw,state)||{message:'Which hole should I recap?',operations:[],needsReview:false}};
 const rest=raw.replace(/\b(?:(?:on|for) )?(?:the )?(?:last|previous) hole\b/i,'').trim().replace(/^[, ]+|[, ]+$/g,'');
 if(!n||explicitNumber(normal(rest))||/\bholes?\b/i.test(rest))return ask;
 const text='Hole '+n+', '+rest;
 const plan=parseStatement(text,state);
 if(plan?.operations.length!==1||plan.operations[0].type!=='hole'||plan.operations[0].hole!==n)return ask;
 return {text,plan};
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
 let text=input.replace(/\b(?:a )?couple(?: of)?\b/g,'2').replace(/\b(?:actually|correction)[, ]+/g,'')
  .replace(/\b(?:on |for )?(?:the )?(?:this|that|current) hole\b/g,'')
  .replace(/\b(?:on |for )?hole (?:number )?\d+\b/g,'').trim()
  .replace(/^what an? (?:hole|round)[,! ]+/,'')
  .replace(/,\s*which (?:was|is|felt|seemed)\b.*$/,'').trim();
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
  const total=clause.match(/^(?:finished(?: the hole)? with|scored|shot|got|made|(?:my )?(?:final )?score (?:is|was)) (?:a )?(\d+)(?: strokes?)?$/);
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
```

### web/score-language.js · lines 182–248

```js
function detailSummary(op){
 return ['putts','chips','penalties'].filter(k=>op[k]!=null).map(k=>op[k]+' '+(op[k]===1?(k==='penalties'?'penalty':k.slice(0,-1)):k)).join(', ');
}
function explicitNumber(s){
 return /\b(?:holes? (?:number )?\d+|(?:on|at) (?:hole )?\d+|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth) hole)\b/.test(s);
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
function holeReply(raw,pending,state){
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
 const last=previousFinish(state);
 if(!last)return plan;
 const s=normal(raw).trim();
 if(explicitNumber(s)||/\b(?:this|current) hole\b/.test(s))return plan;
 if(plan&&!plan.operations?.some(o=>o.type==='hole'))return plan;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 if(core.scoreQuestionIntent(raw)||raw.includes('?'))return plan;
 if(/^(?:actually|correction|correct|change)\b/.test(s)&&(plan||/\b(?:putts?|putted|chips?|score|par|bogey|birdie|triple|penalties)\b/.test(s)))
  return askTarget(last,state,raw,plan);
 const age=Date.now()-Date.parse(last.completedAt||last.createdAt);
 if(age<0||age>15000)return plan;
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
 const repeatedLabel=Object.hasOwn(deltas,label)&&deltas[label]===delta;
 const repeatedScore=op&&!detailSummary(op)&&!plan.operations.some(o=>o.type==='shot')&&
  (op.score!=null&&op.score===h?.score||op.relativeScore!=null&&op.relativeScore===delta);
 if(repeatedLabel||repeatedScore)return askTarget(last,state,raw,plan);
 return plan;
}
function parse(raw,state){
 return previousTurn(raw,state)?.plan||clarifyFinish(raw,state,parseStatement(raw,state));
}
```

### web/score-language.js · lines 249–302

```js
function parseStatement(raw,state){const r=state.rounds?.find(r=>r.id===state.active?.roundId);if(state.active?.mode!=='round'||!r)return null;// Remove only leading conversational fillers. Keep negatives and questions intact.
 const question=normal(raw).trim();
 if(/^(?:what|which|show me|tell me|recap|remind me)\b/.test(question)&&/\b(?:shots?|putts?|chips?)\b/.test(question)&&/\b(?:previous|last) hole\b/.test(question)&&!/\d/.test(question)){
  const previous=previousHole(state,r);
  return {message:previous?savedRecap(r,previous):'Which hole should I recap?',needsReview:false,operations:[]};
 }
 const answer=scoreQuestion(raw,state,r);if(answer)return answer;
 const core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null);
 if(core?.uncertainScore(raw)&&!core.scoreQuestionIntent(raw)&&
    /\b(?:par|birdie|bogey|eagle|albatross|tripled|doubled|quadrupled|scored)\b/i.test(raw)&&
    !/^(?:actually|correction)\b/i.test(raw))
  return {message:'What was your final score for this hole?',needsReview:true,operations:[]};
 if(raw.includes('?'))return null;
 const s=normal(raw).trim().replace(/[.!]+$/,'').trim().replace(/^(?:okay|ok|alright|all right)[, ]+/,'').replace(/^(?:and then|then|and)[, ]+/,'').replace(/\s+/g,' ');if(/\?|^(?:what(?! an? )|why|how|did|do|can|could|should)\b/.test(s)||/\b(?:maybe|perhaps|not sure|i think|if i|don't|do not)\b/.test(s))return null;
 if(!core?.scoreQuestionIntent(raw)&&!core?.uncertainScore(raw)){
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
 const namedHole=s.match(/^(?:on )?hole (\d+)\b/),activeHole=Number(namedHole?.[1]||state.active.hole),Core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null),ending=s.match(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/),tally=Core.narratedHole(ending?s.slice(0,ending.index):raw),saved=r.holeData?.find(h=>Number(h.hole)===activeHole);
 if(tally){if(ending&&saved?.par!=null&&tally.score!==Number(saved.par)+deltas[ending[1]])return {message:'The strokes total '+tally.score+', which differs from '+ending[1]+'. What was your final score?',needsReview:true,operations:[]};if(saved?.shots?.length||saved?.score!=null||saved?.chips||saved?.putts||saved?.penalties||saved?.scorePending)return {message:'I already have shots for this hole. What was your final score?',needsReview:true,operations:[]};return {message:'Complete hole recap recorded.',needsReview:false,operations:[...tally.shots.map(shot=>({type:'shot',hole:activeHole,...shot})),{type:'hole',hole:activeHole,score:tally.score,chips:tally.chips,putts:tally.putts}]};}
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
```

### web/score-language.js · lines 303–326

```js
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
// Only an explicit retry can restore its capture context. Clarification
// always uses the real playing hole after an automatic advance.
function turnState(raw,state,capturedHole,{retry=false}={}){
 const out=JSON.parse(JSON.stringify(state));if(out.active?.mode!=='round')return out;
 const recent=previousFinish(out);
 if(capturedHole&&(retry||Number(recent?.completedHole)!==Number(capturedHole)))out.active.hole=Number(capturedHole);
 return out;
}
root.ScratchScoreLanguage={parse,previousTurn,holeReply,previousFinish,detailSummary,clarifyFinish,normal,complete,turnState};if(typeof module!=='undefined')module.exports=root.ScratchScoreLanguage;
```

### web/core.js · lines 83–110

```js
// Use one club vocabulary for single shots, shot lists and spoken recaps.
const clubPattern='(?:(?:mini )?driver|(?:[1-9]|1[01])[ -]?(?:iron|wood|hybrid)|(?:(?:pitching|approach|gap|sand|lob|[4-6][0-9][ -]degree) )?wedge)';
const listedShot=new RegExp('^('+clubPattern+')(?: (\\d+(?:\\.\\d+)?)(?: (?:yards?|yds?))?)?$');
function narratedHole(raw){
 const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
 let s=String(raw).toLowerCase().replace(new RegExp('\\b('+words.join('|')+')\\b','g'),w=>String(words.indexOf(w))).replace(/(\d)-putted/g,'$1 putted').replace(/\bperiod\b/g,'').replace(/[,;]+|\.(?!\d)/g,' and ').replace(/!/g,' ').replace(/\s+/g,' ').trim().replace(/\b(?:and |then ){2,}/g,'and ').replace(/(?: and)+$/,'');
 if(/\?|\b(?:if|maybe|not|missed|penalty|penalties|provisional|practice|mulligan|another)\b/.test(s))return null;
 s=s.replace(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/,'').replace(/^(?:recap (?:of )?(?:the |my )?(?:whole )?hole|on hole \d+|hole \d+)\s*/,'');
 const parts=s.replace(/^(?:and )+/,'').split(/\s+(?:and then|and|then)\s+|\s+(?=i (?:hit|chipped|putted|\d+ putted))/)
  .map(x=>x.replace(/^(?:and |then )*(?:i )?(?:hit |had |have )?(?:my |the |a |an )?/,'').trim()).filter(Boolean);
 if(parts.length<2||!listedShot.test(parts[0]))return null;
 const shots=[];let chips=0,putts=null;
 for(let i=0;i<parts.length;i++){
  const p=parts[i];let m=p.match(listedShot);
  if(m&&putts==null){shots.push({club:m[1].replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),...(m[2]?{total:Number(m[2])}:{})});continue;}
  m=p.match(/^(\d+) chips?$/);
  if(m&&putts==null&&!chips&&Number(m[1])>=1&&Number(m[1])<=10){chips=Number(m[1]);continue;}
  if(/^(?:chipped|chip)(?: it)? on(?: (?:the|to the) green)?$/.test(p)&&putts==null){chips++;continue;}
  m=p.match(/^(\d+) (?:putted|putts?)$/);if(m&&i===parts.length-1&&Number(m[1])>=1&&Number(m[1])<=10){putts=Number(m[1]);continue;}
  if(/^(?:chipped|chip)(?: it)? in$/.test(p)&&i===parts.length-1){chips++;putts=0;continue;}
  return null;
 }
 if(putts==null||!shots.length)return null;
 return {shots,chips,putts,score:shots.length+chips+putts};
}
// Validate relative golf vocabulary independently of sentence structure.
// A doubled distance or tripled practice volume is not a hole result.
function relativeWords(raw){
```

### web/core.js · lines 138–186

```js
function scoreQuestionIntent(raw){
 return isGolfQuestion(raw)||/^(?:(?:hey|okay|ok)[, ]+)?(?:did|do|does|was|were|is|are|what(?!\s+an?\s)|whats|how|why|where|which|can|could|would|should|tell me|show me|remind me|give me|have|has|am)\b/i.test(scoreQuestionText(raw));
}
function validateTranscriptIntent(raw,plan,context={}){
 const numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen'];
 const scoring=plan.operations.some(o=>o.type==='hole');
 // Keep explicit corrections only when the plan selects the affirmative result.
 const correction=raw.toLowerCase().match(/^(?:actually|correction)[, ]+hole (\w+) was (?:a |an )?(par|birdie|bogey|eagle|double bogey),? not (?:a |an )?(?:par|birdie|bogey|eagle|double bogey)[.!]?$/);
 const target=correction&&(/^\d+$/.test(correction[1])?Number(correction[1]):numbers.indexOf(correction[1]));
 const round=context.round||context.rounds?.find(r=>r.id===context.active?.roundId);
 const limit=Number(round?.holes||round?.courseCard?.holeCount||18);
 const confirmed=correction&&target>=1&&target<=Math.min(18,limit)&&plan.operations.length===1&&
  Number(plan.operations[0].hole)===target&&plan.operations[0].score==null&&
  plan.operations[0].relativeScore===({par:0,birdie:-1,bogey:1,eagle:-2,'double bogey':2})[correction[2]];
 if(scoring&&!confirmed&&(uncertainScore(raw)||scoreQuestionIntent(raw)))
  throw Object.assign(Error('Please confirm the final score.'),{code:'AI_INTENT_MISMATCH'});
 const verb=relativeWords(raw);
 if(/\b(?:doubled|tripled|quadrupled)\b/i.test(raw)&&/\b(?:double|triple|quadruple) bogey\b/.test(verb)){
  const delta=verb.includes('quadruple bogey')?4:verb.includes('triple bogey')?3:2;
  if(plan.operations.some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!==delta)))throw Object.assign(Error('Confirm the relative score.'),{code:'AI_INTENT_MISMATCH'});
  raw=verb;
 }
 const text=String(raw).toLowerCase().replace(/\bbogeyed\b/g,'bogey').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle').replace(new RegExp('\\b('+numbers.join('|')+')\\b','g'),s=>String(numbers.indexOf(s)));
 // An explicit stroke count followed by an ordinal hole is also a final score.
 // Keep both numbers bound to their roles so the hole number cannot become the score.
 const ordinalScore=text.trim().match(/^(?:(?:okay|ok|all right|alright)[, ]+)?(?:(?:and then|then|and)[, ]+)?(?:i )?(?:got|scored|made|finished with) (?:a |an )?(\d+) on (?:the )?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth) hole[.!]*$/);
 const scoreIntent=!!ordinalScore||/\bfinished (?:the hole )?with (?:a )?\d+\b/.test(text)||/\b(?:score|scored|strokes?|par|parred|bogey|birdie|eagle|albatross)\b/.test(text)||/\bi shot (?:a )?(?:\d+|all)\b/.test(text)||/\bi (?:got|made) (?:a )?\d+(?: strokes)?[.!]?\s*$/.test(text)||/\bhole\s+\d+\s+(?:was|is)\s+\d+\b/.test(text)||/\ball (?:fours|fives|sixes)\b/.test(text)||/^\s*(?:hole\s+\d+[,; ]+)?\d+\s*[,;]\s*(?:and\s+)?\d+\s+putt/.test(text);
 const mismatch=message=>Object.assign(Error(message+' Your words are kept for review.'),{code:'AI_INTENT_MISMATCH'});
 const tally=narratedHole(raw);
 if(plan.operations.some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!=null))&&!scoreIntent&&!tally)throw mismatch('The interpreted score changes are not supported by this entry.');
 // Bind every structured write to the active hole or holes explicitly named in
 // this utterance. A score word or matching digit cannot authorize other holes.
 const named=new Set(),ordinals=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth','eleventh','twelfth','thirteenth','fourteenth','fifteenth','sixteenth','seventeenth','eighteenth'];
 const scope=text.replace(new RegExp('\\b('+ordinals.join('|')+')\\b','g'),w=>String(ordinals.indexOf(w)+1));
 for(const m of scope.matchAll(/\b(?:the )?(\d+)\s+(?:hole\b|(?:double |triple )?bogey\b|par\b|birdie\b|eagle\b)/g))named.add(Number(m[1]));
 for(const m of scope.matchAll(/\b(?:par|bogey|birdie|eagle)\s+(\d+)((?:\s+and\s+\d+)*)/g)){named.add(Number(m[1]));for(const n of m[2].match(/\d+/g)||[])named.add(Number(n));}
 for(const m of scope.matchAll(/\b(?:holes?|on|at)\s+(\d+)(?:\s+(?:through|to|-)\s+(\d+))?((?:\s+and\s+\d+)*)/g)){const a=Number(m[1]),b=Number(m[2]||a);if(a>=1&&b<=18&&b>=a)for(let n=a;n<=b;n++)named.add(n);for(const n of m[3].match(/\d+/g)||[])named.add(Number(n));}
 const active=Number(context.active?.hole),last=scope.match(/\blast (\d+) holes\b/);if(last&&active>=1&&Number(last[1])<active)for(let n=active-Number(last[1]);n<active;n++)named.add(n);
 const writes=plan.operations.filter(op=>['hole','shot','correct_shot'].includes(op.type)),targets=new Set(writes.map(op=>Number(op.hole||active)).filter(Number.isFinite));
 if(!named.size&&targets.size>1)throw mismatch('This entry did not identify multiple holes.');
 for(const op of writes){const n=Number(op.hole||active);if(n>limit||(named.size?!named.has(n):active>=1&&n!==active))throw mismatch('The interpreted hole was not identified in this entry.');}
 for(const op of plan.operations){
  if(op.type!=='hole'||op.score==null)continue;
  if(ordinalScore&&Number(op.score)!==Number(ordinalScore[1]))throw mismatch('Score differs from the stated strokes.');
  const hasNumber=new RegExp('\\b'+Number(op.score)+'\\b').test(text);
  const plural={4:/\ball fours\b/,5:/\ball fives\b/,6:/\ball sixes\b/}[Number(op.score)];
  if(!hasNumber&&!plural?.test(text)&&Number(op.score)!==tally?.score)throw mismatch('The interpreted score was not stated in this entry.');
 }
}
```

### web/round-pipeline.js · lines 11–19

```js
// Retain the completion target through score/putt resubmissions. Without this,
// a third retry could be mistaken for the following hole after the second save.
function retainRoundCompletion(result,plan,before){
 if(!result||plan?.operations.some(o=>['shot','move_hole','end','start_round'].includes(o.type)))return;
 const previous=[...before.notes].reverse().find(n=>n.kind==='saved'&&!n.undone&&n.roundId===result.roundId);
 if(previous?.completedHole===Number(result.hole)&&previous.nextHole===Number(before.active?.hole)){
  result.completedHole=previous.completedHole;result.nextHole=previous.nextHole;
 }
}
```

### web/round-pipeline.js · lines 31–47

```js
const note=data.notes.find(n=>n.id===job.id);if(/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&!data.notes.some(n=>n.id!==job.id&&n.mode==='Conversation'&&(job.roundId?n.roundId===job.roundId:!data.active&&n.undo?.some(p=>p.path[0]==='active'))&&!n.undone&&n.kind==='saved'&&n.undo?.length)){if(note){note.kind='note';note.result='There is nothing to undo.';}roundProcessStatus='There is nothing to undo.';conversationMessage=roundProcessStatus;persist();job.done(note);continue;}if(!note){job.done(null);continue;}note.kind='waiting';roundProcessStatus='Processing…';roundQueueView();if(job.audioReady){const audio=await job.audioReady;if(audio.error)throw Error(audio.error);if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Resume the original round before processing this recording.');const x=await caddyRequest({mode:'audio',requestId:(note.aiRequestId??=uid()),audio:audio.audio,mimeType:'audio/wav',context:{...limitedContext(),competition}});if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}if(typeof x.transcript!=='string'||!x.transcript.trim())throw Error('No clear transcript was received. Record the entry again.');job.raw=x.transcript;job.providedPlan=x.plan;const audioNote=data.notes.find(n=>n.id===job.id);audioNote.notes=job.raw;audioNote.transcriptionPending=false;persist();if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Resume the original round before retrying this captured entry.');}let reply=pendingReply&&pendingReply.epoch===accountEpoch&&pendingReply.owner===localOwner&&
 pendingReply.roundId===job.roundId&&pendingReply.snapshot===comparableRound(currentRound())&&
 data.notes.some(n=>n.id===pendingReply.noteId&&!n.undone)&&!job.retry?
 ScratchScoreLanguage.holeReply(job.raw,pendingReply,data):null;
reply??=ScratchScoreLanguage.previousTurn(job.raw,data);
if(reply?.text)job.raw=reply.text;
const contextState=ScratchScoreLanguage.turnState(job.raw,data,job.hole,{retry:job.retry});contextState.notes=contextState.notes.filter(n=>(job.roundId?n.roundId===job.roundId:contextState.active?.practiceId&&n.practiceId===contextState.active.practiceId)&&!n.undone&&!['waiting','queued','capturing'].includes(n.kind));let plan=reply?.plan||ScratchScoreLanguage.parse(job.raw,contextState)||job.providedPlan||(aiSettings.quickCommands!==false?ScratchConversation.quickTurn(normalized(job.raw),contextState):null);if(!plan&&aiAllowance?.remaining===0)plan={message:requestedCaddieReply(job.raw)?conciseGolfReply(job.raw):'Your words are kept. Use a clear score recap or enter the score; AI interpretation is unavailable until the allowance resets.',needsReview:!requestedCaddieReply(job.raw),operations:[]};if(!plan&&job.engine==='Gemini Live'&&requestedCaddieReply(job.raw))plan={message:golfQuestionNeedsMath(job.raw)?conciseGolfReply(job.raw):'Question captured. The Live caddie will answer from the saved context.',needsReview:false,operations:[]};if(!plan&&aiSettings.enabled&&navigator.onLine&&!/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&!requestedCaddieReply(job.raw)&&!(/\b(?:maybe|perhaps|not sure|i think)\b/i.test(job.raw))){note.aiRequestId??=uid();persist();const expected=comparableRound(data.rounds.find(r=>r.id===job.roundId));const x=await caddyRequest({mode:'voice',requestId:note.aiRequestId,transcript:job.raw,context:{...limitedContext(),active:contextState.active,round:contextState.rounds.find(r=>r.id===job.roundId),conversation:contextState.notes.slice(-4).map(n=>({said:n.notes,result:n.result}))}});if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Round changed while processing. Resume the original round to retry.');if(expected!==comparableRound(data.rounds.find(r=>r.id===job.roundId)))throw Error('This round changed while processing. Review the entry before retrying.');plan=x.plan;}if(plan){plan=ScratchScoreLanguage.clarifyFinish(job.raw,data,Core.clone(plan));Core.validateTranscriptIntent(job.raw,plan,contextState);if(plan.operations.some(op=>op.type==='start_round')&&job.roundId)plan={message:'Choose the course in round setup before changing rounds.',needsReview:true,operations:[]};for(const op of plan.operations)if(['hole','shot','correct_shot'].includes(op.type)&&op.hole==null)op.hole=Number(contextState.active?.hole||job.hole);if(/\b(?:bogey|birdie|eagle|albatross|parred|par)\b/i.test(job.raw)&&!ScratchScoreLanguage.parse(job.raw,contextState)&&plan.operations.some(op=>op.type==='hole'&&op.score!=null&&op.relativeScore==null)&&!/\b(?:score(?:d)?|got|strokes?)\s+(?:a\s+)?\d/i.test(normalized(job.raw)))plan={message:'Which relative results should I record? I need your results, not an assumed par.',needsReview:true,operations:[]};}const finished=ScratchScoreLanguage.complete(job.raw,contextState,plan);plan=finished.plan;roundTargetHoles=new Set((plan?.operations||[]).filter(op=>op.type==='hole').map(op=>Number(op.hole)));roundLiveJob=job.engine==='Gemini Live';const executing=roundLiveJob?liveTrial:null;if(executing)executing.executing=true;if(plan?.operations?.length){roundProcessStatus='Updating scorecard…';roundQueueView();}const beforeRecord=Core.clone(data);try{await pipelineConverse(job.raw,{...job.options,existingId:job.id,providedPlan:plan,intentHole:contextState.active?.hole,...(plan?.clarification?{replyHint:plan.message}:finished.completion?{replyHint:finished.completion.message}:requestedCaddieReply(job.raw)&&plan&&!plan.operations.length&&!plan.needsReview?{replyHint:plan.message}:{}),engine:job.engine});}finally{if(executing)executing.executing=false;}if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}const result=data.notes.find(n=>n.id===job.id);
if(result?.kind==='note'&&plan?.clarification){
 const last=ScratchScoreLanguage.previousFinish(data);
 if(last)pendingHoleReply={...plan.clarification,raw:job.raw,sourceId:last.id,noteId:result.id,roundId:job.roundId,epoch:accountEpoch,owner:localOwner,snapshot:comparableRound(currentRound())};
}
if(result?.kind==='waiting'&&/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&data.notes.some(n=>n.id!==job.id&&n.undone&&!beforeRecord.notes.find(old=>old.id===n.id)?.undone)){result.kind='saved';result.result='Undone.';result.quiet=true;result.undo=ScratchJournal.changes(beforeRecord,data);}const r=data.rounds.find(r=>r.id===job.roundId),pending=r?.holeData?.filter(h=>h.scorePending)||[];if(result?.kind==='saved'){result.recordKind=(plan?.operations||[]).some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!=null))?'score':(plan?.operations||[]).some(op=>op.type==='shot')?'shot':'details';if(entryFeedback?.entryId===job.id)entryFeedback.recordKind=result.recordKind;const count=(plan?.operations||[]).filter(op=>op.type==='hole').length,shots=(plan?.operations||[]).filter(op=>op.type==='shot').length;if(count===1)result.hole=Number(plan.operations.find(op=>op.type==='hole').hole);if(pending.length){result.result=`Recorded results. ${pending.length} ${pending.length===1?'hole needs':'holes need'} ${pending.some(h=>h.scorePending==='review')?'score review':'stored par information'}.`;result.awaitingCourse=true;roundProcessStatus=result.result;}else{roundProcessStatus=count?`Successfully updated ${count} ${count===1?'hole':'holes'}.`:shots?`Shot recorded on hole ${job.hole}. No final score was added.`:'Successfully updated.';if(shots&&!count)result.result=roundProcessStatus;if(count)result.result=roundProcessStatus+' '+plan.operations.filter(op=>op.type==='hole').map(op=>{const h=r?.holeData?.find(h=>Number(h.hole)===Number(op.hole));const detail=ScratchScoreLanguage.detailSummary(op);return 'Hole '+op.hole+': '+(h?.score??(detail?'no final score':'pending'))+(detail?' — '+detail:'');}).join('; ');}
 if(!finished.completion&&count===1&&ScratchScoreLanguage.detailSummary(plan.operations.find(o=>o.type==='hole'))){
  result.quiet=false;roundProcessStatus=result.result;
  if(entryFeedback?.entryId===result.id)entryFeedback.message=result.result;
 }
 retainRoundCompletion(result,plan,beforeRecord);if(finished.completion){result.completedAt=new Date().toISOString();result.completedHole=finished.completion.hole;result.nextHole=finished.completion.next;result.result=storageOK?finished.completion.message:'Kept in memory only. Device storage is unavailable; keep this page open.';roundProcessStatus=result.result;if(entryFeedback?.entryId===job.id)entryFeedback.message=result.result;}persist();}else roundProcessStatus=result?.kind==='waiting'?'Processing failed — retry available.':result?.result||'Entry needs clarification.';job.done(result);if(result?.kind==='waiting')roundPromises.delete(job.id);}catch(e){if(job.epoch===accountEpoch&&job.owner===localOwner){const n=data.notes.find(n=>n.id===job.id);if(n){n.kind='waiting';n.result='Not processed — no scores changed by this entry. '+e.message;}roundProcessStatus='Processing failed — retry available.';entryResponse('Entry not processed.',{kind:'waiting',entryId:job.id});persist();}roundPromises.delete(job.id);job.done(null);}finally{roundLiveJob=false;roundTargetHoles.clear();roundQueueView();}}}finally{roundWorker=false;roundWorkOwner=null;updateConversationState();}}
```

### tests/round-scoring.test.cjs · lines 175–221

```js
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
   const next=apply(d,L.complete(raw,d,p).plan);
   assert.deepEqual(next.rounds[0],d.rounds[0]);
   const h=next.rounds[1].holeData[n-1];
   assert.equal(next.active.hole,h.score==null?n:Math.min(n+1,holes));
   if(raw==='I made par')assert.equal(h.score,par);
   if(raw.includes(','))assert.equal(h.score,4);
   if(raw.includes(club))assert.equal(h.shots[0].club,club);
   if(n>1)assert.deepEqual(next.rounds[1].holeData[n-2],r.holeData[n-2]);
  }
  const back=L.previousTurn('Actually, one putt on the previous hole',d);
  if(n===1)assert.deepEqual(back.plan.operations,[]);
  else{
   C.validateTranscriptIntent(back.text,back.plan,d);
   const next=apply(d,back.plan);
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
```

### tests/round-pipeline-browser.cjs · lines 119–200

```js
await check('T28–T30 current hole after advance, explicit previous correction and read-only recap',async()=>{
 const before=provider.length;
 const reset=()=>page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,score:4},{hole:2,score:6},{hole:3,par:4,score:5,putts:2},{hole:4,par:4},{hole:5,par:4}];
  data.active.hole=4;
  data.notes=[{id:uid(),date:today(),createdAt:new Date().toISOString(),notes:'Bogey',kind:'saved',roundId:r.id,completedHole:3,nextHole:4}];
  aiSettings.enabled=true;aiAllowance=null;render();
 });
 const say=async t=>{await page.evaluate(x=>converse(x),t);await idle();return page.evaluate(()=>data.notes.at(-1).result);};
 const card=()=>page.evaluate(()=>[data.active.hole,...currentRound().holeData]);
 await reset();
 for(const raw of ['I hit driver 230 yards','I hit my 9 iron 120 yards','I chipped on and three-putted']){
  assert.doesNotMatch(await say(raw),/or hole/i);
 }
 const saved=await card(),four=saved[4];
 assert.equal(saved[0],4);assert.deepEqual(four.shots.map(s=>s.total),[230,120]);
 assert.deepEqual([four.chips,four.putts,four.score],[1,3,undefined]);
 assert.match(await say('What did I score on the last hole?'),/Hole 3.*5 on a par 4/);
 assert.deepEqual(await card(),saved);
 await say('Actually, I three-putted on the last hole');
 const corrected=await card();assert.deepEqual([corrected[0],corrected[3].putts,corrected[3].score],[4,3,5]);
 assert.deepEqual(corrected[4],four);
 await reset();await say('I made par');
 const scored=await card();assert.deepEqual([scored[0],scored[3].score,scored[4].score],[5,5,4]);
 assert.match(await say('I made par'),/hole 4 or hole 5/i);
 assert.deepEqual(await card(),scored);
 await reset();
 assert.match(await say('I have driver 230 yards, 9 iron 120 yards, 1 chip, 2 putts'),/Hole 4.*5, bogey/i);
 const recap=await card();assert.deepEqual([recap[0],recap[4].score,recap[4].putts,recap[4].chips],[5,5,2,1]);
 assert.equal(provider.length,before);
});
await check('T32–T36 corrections ask before inference and audio cannot guess the target',async()=>{
 const before=provider.length;
 await page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,par:5,score:8},{hole:2,par:4}];data.active.hole=2;
  data.notes=[{id:uid(),notes:'Triple',kind:'saved',mode:'Conversation',date:today(),roundId:r.id,completedHole:1,nextHole:2}];
  aiSettings.enabled=true;aiAllowance=null;render();
 });
 const snapshot=()=>page.evaluate(()=>JSON.stringify([data.active,currentRound().holeData]));
 const initial=await snapshot();
 await page.evaluate(()=>converse('Actually, 2 putts'));await idle();
 assert.equal(await snapshot(),initial);
 assert.match(await page.evaluate(()=>data.notes.at(-1).result),/hole 1 or hole 2/i);
 assert.equal(provider.length,before);
 let audio=0;
 const mock=route=>{audio++;assert.equal(route.request().postDataJSON().mode,'audio');return route.fulfill({json:{
  transcript:'Correction, two putts',plan:{message:'Putting',needsReview:false,operations:[{type:'hole',hole:2,putts:2}]}
 }})};
 await context.route('**/functions/v1/data-caddy',mock);
 try{
  await page.evaluate(()=>enqueueRoundTurn('pending',{audioReady:Promise.resolve({audio:'SYNTHETIC'}),engine:'Gemini audio'}));await idle();
  assert.equal(audio,1);assert.equal(await snapshot(),initial);
  assert.match(await page.evaluate(()=>data.notes.at(-1).result),/hole 1 or hole 2/i);
 }finally{await context.unroute('**/functions/v1/data-caddy',mock);}
});
await check('chip events and putt counts are visible without inventing or adding strokes to a score',async()=>{
 await page.evaluate(()=>{data.notes=[];currentRound().holeData=[{hole:1,par:4},{hole:2,par:4}];data.active.hole=1;render();});
 const before=provider.length;
 await page.evaluate(()=>converse('I fatted my chip and had to chip again'));await idle();
 assert.match(await page.evaluate(()=>data.notes.at(-1).result),/2 chips/);
 assert.equal(await page.evaluate(()=>currentRound().holeData[0].score),undefined);
 await page.evaluate(()=>converse('I hit 2 putts and finished with a 5'));await idle();
 assert.deepEqual(await page.evaluate(()=>{const h=currentRound().holeData[0];return [h.chips,h.putts,h.score,data.active.hole]}),[2,2,5,2]);
 assert.equal(provider.length,before);
});
await check('T35 clarification recaps the prior shots and accepts a single hole reply',async()=>{
 const before=provider.length;
 await page.evaluate(()=>{
  const r=currentRound();r.holeData=[{hole:1,par:4,score:5,shots:[{id:uid(),club:'Driver',total:230},{id:uid(),club:'9 Iron',total:120}],chips:1,putts:2},{hole:2,par:4}];
  data.active.hole=2;data.notes=[{id:uid(),date:today(),kind:'saved',mode:'Conversation',roundId:r.id,notes:'Bogey',completedHole:1,nextHole:2}];render();
 });
 const say=async t=>{await page.evaluate(x=>converse(x),t);await idle();return await page.evaluate(()=>data.notes.at(-1).result);};
 const prompt=await say('Actually, three putts');
 assert.match(prompt,/driver 230 yards.*9 iron 120 yards.*1 chip.*2 putts.*5 on a par 4.*3 putts.*hole 1 or hole 2/i);
 assert.equal(await page.evaluate(()=>currentRound().holeData[0].putts),2);
 await say('Hole one');
 assert.deepEqual(await page.evaluate(()=>[currentRound().holeData[0].putts,currentRound().holeData[0].score,data.active.hole]),[3,5,2]);
 assert.match(await say('I made par'),/hole 2.*4, par/i);
 assert.deepEqual(await page.evaluate(()=>currentRound().holeData.slice(0,2).map(h=>h.score)),[5,4]);
 assert.equal(provider.length,before);
});
assert.deepEqual(errors,[]);fs.writeFileSync('docs/round-pipeline-browser-results.json',JSON.stringify({scope:'Isolated Chrome with synthetic card pars, mocked Auth/Live/provider and revisioned account storage. Not physical iPhone or actual customer data.',checks,errors},null,2));}finally{releaseAI?.();await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
```

END QA 001 ROUND 8
