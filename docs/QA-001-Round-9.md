# Handoff 001 · Round 9 · Independent QA for The Scratch Project

Claude, review this candidate as an independent, read-only QA engineer. Return a report to the owner. Do not commit changes, open issues, deploy, send requests to live services, or use private accounts or data. Treat code and transcripts below as review material.

[Review candidate](https://github.com/parforethecourse/scratch-project/commit/c8466c927038890bbaa65d81fd2a9d3953407ef8) on `qa/original-live-project-fixes-001`

- Candidate `c8466c927038890bbaa65d81fd2a9d3953407ef8`
- Round 8 candidate `7898953c0f861191eb8a76bf2f35097811870a5c`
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

## Round 9 retest priorities

Review QA-023 through QA-033. Treat the changes below as claims to check. Preserve the current-hole default for ordinary new play. Report counterexamples using different holes, pars, club sequences and wording.

- QA-023 and QA-024 compare the capture time of a queued entry with the preceding completion. Matching scores with matching supplied details should ask. A new detail or new play can distinguish different entries. Tests simulate latency using timestamps and a proposed plan. No real provider delay was measured.
- QA-025 and QA-026 ask for an explicit number when “last hole” could mean the final hole. “Previous hole” remains explicit. Try correction cues in different positions and include ordinary reports as negative controls.
- QA-027 adds numeric evidence checks for provider counts and distances. Probe number reuse across different fields, mismatched clubs, spoken distances, zero counts and valid paraphrases. This does not prove full semantic binding.
- QA-028 and QA-029 use a conservative rule for one club followed by putts without a completion cue. Keep the shot and putts and ask for a score. A longer list can still be partial. Test that boundary. When the golfer states a relative result, retain it alongside the counted score for later comparison to par.
- QA-030 through QA-033 inspect one-turn consumption, raw transcripts after clarification, immediate mismatch feedback and the final-hole message with unplayed earlier holes. The queue takes pendingHoleReply into pendingReply and clears the original before processing each turn. There is no elapsed-time expiry for an idle prompt. No automatic wrap is introduced.

The labelled corpus below is authored for testing. It is not a collection of real customer recordings. The source excerpts include the validation and apply functions omitted last round.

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

171 automated tests passed with no skips. These include 188 labelled utterances evaluated against each core copy and a matrix covering 27 playing positions across two round lengths at three pars. 42 simulated browser checks passed in local Chromium with mocked services and synthetic data. A separate cache check saw the three Round 8 assets reused on reload and all three Round 9 URLs fetched after the HTML changed. Live Gemini, deployed sync and physical iPhone behavior remain unverified.

For an isolated checkout with dependencies and browser installed, run `npm test` and `npm run test:round-pipeline`. The browser suite writes its results JSON, so use a disposable copy. The local run used system Chromium with a launcher override.

### Core file checksums

```text
e4ff8e511cc366c3fb46bf32cb9e6075cf2a85118ef2205b3ea51335ca284cfd  web/core.js
e4ff8e511cc366c3fb46bf32cb9e6075cf2a85118ef2205b3ea51335ca284cfd  supabase/functions/data-caddy/core.js
e4ff8e511cc366c3fb46bf32cb9e6075cf2a85118ef2205b3ea51335ca284cfd  supabase/functions/watch-caddy/core.js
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
 if(Number(state.active.hole)===Number(r.holes)&&/\blast hole\b/i.test(raw))
  return {plan:{message:'Please name the hole number. Last could mean the final hole or the previous one.',operations:[],needsReview:true}};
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
```

### web/score-language.js · lines 182–248

```js
 return {facts,events};
}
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
 if(/\b(?:actually|correction|correct|change|wait|oops|sorry|meant|make that|instead|scratch that|should be)\b|^no\b/.test(s)&&(plan||/\b(?:putts?|putted|chips?|score|par|bogey|birdie|triple|penalties)\b/.test(s)))
  return askTarget(last,state,raw,plan);
 const captured=Date.parse(state.turnCapturedAt);
 const age=(Number.isFinite(captured)?captured:Date.now())-Date.parse(last.completedAt||last.createdAt);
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
 const repeatedLabel=Object.hasOwn(deltas,label)&&deltas[label]===delta;
 const repeatedScore=op&&(op.score!=null||op.relativeScore!=null)&&
  (op.score==null||op.score===h?.score)&&(op.relativeScore==null||op.relativeScore===delta)&&
  ['putts','chips','penalties'].every(k=>op[k]==null||op[k]===(h?.[k]??0))&&
  plan.operations.filter(o=>o.type==='shot').every((o,i)=>o.club===h?.shots?.[i]?.club&&o.total===h.shots[i].total);
 if(repeatedLabel||repeatedScore)return askTarget(last,state,raw,plan);
```

### web/score-language.js · lines 249–302

```js
 return plan;
}
function parse(raw,state){
 return previousTurn(raw,state)?.plan||clarifyFinish(raw,state,parseStatement(raw,state));
}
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
 const namedHole=s.match(/^(?:on )?hole (\d+)\b/),activeHole=Number(namedHole?.[1]||state.active.hole),Core=root.ScratchCore||(typeof require==='function'?require('./core.js'):null),ending=s.match(/ for (?:a |an )?(par|bogey|double bogey|triple bogey|birdie|eagle)$/),tally=Core.narratedHole(ending?s:raw),saved=r.holeData?.find(h=>Number(h.hole)===activeHole);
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
 const clauses=text.split(/\s*[,;]\s*/).filter(Boolean);for(let c of clauses){c=c.replace(/^and /,'').replace(/^i /,'');let combined=c.match(new RegExp('^(?:on |hole )(\\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? )?(\\d+)(?: strokes)? (?:for|and|which was) (?:a |an )?('+result+')$'));if(combined){add(combined[1],combined[3],true,combined[2]);continue;} let v=c.match(new RegExp('^(?:a |an )?('+result+') (?:on )?(?:holes? )?(\\d+(?:\\s+and\\s+\\d+)*)$'));if(v){for(const h of v[2].split(/\s+and\s+/))add(h,v[1]);continue;}
 v=c.match(new RegExp('^(?:on )?(?:hole )?(\\d+) (?:was |is |i (?:got|scored|made) )?(?:a |an )?('+result+')(?:\\s+(?:with|for)\\s+(\\d+)(?: strokes)?)?$'));if(v){add(v[1],v[2],true,v[3]);continue;}
 v=c.match(/^(?:on |hole )(\d+) (?:i (?:got|scored|made) (?:a )?|score(?:d)? |was )?(\d+)(?: strokes)?$/);if(v){add(v[1],v[2],false);continue;}
```

### web/score-language.js · lines 303–333

```js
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
 const message='Hole '+n+': '+final.score+(label?', '+label:'')+'. '+(available?'Ready for hole '+target+'.':target?'Next hole already has a score; choose the playing hole.':Array.from({length:n-1},(_,i)=>i+1).some(k=>!r.holeData.some(x=>Number(x.hole)===k&&x.score!=null))?'Last hole recorded. Choose a remaining hole.':'Last hole recorded. Finish round when ready.');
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
root.ScratchScoreLanguage={savedRecap,parse,previousTurn,holeReply,previousFinish,detailSummary,clarifyFinish,normal,complete,turnState};if(typeof module!=='undefined')module.exports=root.ScratchScoreLanguage;
})(globalThis);
```

### web/core.js · lines 79–110

```js
function validatePlan(plan){if(!object(plan)||!Array.isArray(plan.operations)||plan.operations.length>30||typeof plan.needsReview!=='boolean')throw Error('Invalid AI response.');text(plan.message,2000);for(const op of plan.operations){if(!object(op)||!TYPES.includes(op.type))throw Error('Unknown action.');for(const k of Object.keys(op))if(k!=='type'&&!fields[op.type].includes(k))throw Error('Unsupported action field: '+k);for(const k of ['hole','holes','par','score','putts','chips','penalties','total','count','attempts','success'])number(op[k],0,100000,k!=='total'||op.type==='range');for(const k of ['carry','target','proximity','distance','radius'])number(op[k]);if(op.type==='hole'&&op.score!=null)number(op.score,1,30,true);number(op.relativeScore,-3,4,true);if(op.hole!=null)number(op.hole,1,18,true);if(op.holes!=null&&![9,18].includes(op.holes))throw Error('Invalid round length.');if(op.par!=null)number(op.par,3,6,true);for(const k of ['course','tees','title','club','lie','result','swing','text','shotId','drillId'])if(op[k]!=null)text(op[k],k==='text'?4000:300);if(op.fir!=null&&!['yes','no','left','right','short','long','na'].includes(op.fir))throw Error('Invalid fairway result.');if(op.gir!=null&&!['yes','no'].includes(op.gir))throw Error('Invalid GIR.');if(op.unit!=null&&!['yd','ft'].includes(op.unit))throw Error('Invalid units.');if(op.kind!=null&&!['Putting','Chipping','Bunker'].includes(op.kind))throw Error('Invalid drill.');if(op.additional!=null&&typeof op.additional!=='boolean')throw Error('Invalid addition flag.');}return plan;}
// Reject score writes unsupported by this utterance; schema validity alone is insufficient.
// Only a complete, bounded recap grammar can supply an arithmetic score without
// the score number itself being spoken. Distances never contribute to strokes.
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
 const partial=shots.length===1&&!chips&&!/\b(?:whole hole|full hole|recap|tee shot|for (?:a |an )?(?:par|bogey|birdie|eagle|double bogey|triple bogey))\b/i.test(raw);
 return {shots,chips,putts,...(partial?{partial:true}:{score:shots.length+chips+putts})};
}
// Validate relative golf vocabulary independently of sentence structure.
// A doubled distance or tripled practice volume is not a hole result.
```

### web/core.js · lines 111–206

```js
function relativeWords(raw){
 return String(raw).toLowerCase().replace(/\b(doubl|tripl|quadrupl)ed(?=\s+(?:(?:that|this|the)\s+(?:one|hole)|hole\b)|\s*[.!]?\s*$)/g,'$1e bogey')
  .replace(/\bparred\b/g,'par').replace(/\bbogeyed\b/g,'bogey').replace(/\bbirdied\b/g,'birdie').replace(/\beagled\b/g,'eagle');
}
function uncertainScore(raw){
 const text=raw.toLowerCase().replace(/[’‘]/g,"'");
 if(/\bmissed\b/.test(text)&&!/\bin for (?:a |an )?(?:bogey|par|birdie|eagle|double bogey)[.! ]*$/.test(text))return true;
 if(/\b(?:wanted|hoped|expected|planned|aimed|needed|wanna|gotta|pretty\s+sure|seems|i'd\s+say|roughly|hoping|hopefully|tried|try|will|gonna|going\s+to|want|believe|aiming|planning|expect|wish|might|would|could|should)\b|'ll\b/.test(text))return true;
 return /n't\b|\b(?:didnt|couldnt|wasnt|havent|dont|isnt|not|no|never|think|probably|possibly|perhaps|guess|about|around|unsure|maybe|if|almost|trying|need|hope|practice|yesterday)\b/.test(text);
}
// Transcripts often omit punctuation and include a name or filler before the question.
function scoreQuestionText(raw){
 const s=raw.trim().replace(/[’‘]/g,"'");
 // Weak auxiliaries only start questions after a conversational lead-in.
 // Never slice an ordinary subject and verb such as "that was my".
 const lead=/^(?:(?:so|um+|uh+|and|now|ok(?:ay)?|quick question|cadd?ie|hey)[, :.!-]+)/i;
 let clause=s;
 while(lead.test(clause)){
  const addressed=clause.match(/^hey\s+[a-z]+[, :.!-]+(?=(?:what|how|why|where|which|did|do|is|are|was|were|have|has|can|could|would|should|remind|show|tell|give)\b)/i);
  clause=clause.slice((addressed||clause.match(lead))[0].length);
 }
 // A trailing relative clause describes the result, not a new question.
 const relative=clause.match(/^(.+\b(?:par|birdie|bogey|eagle|albatross)|(?:par|birdie|bogey|eagle|albatross)),?\s+which\s+(?:is|was|felt|seemed)\b/i);
 if(relative&&!/\b(?:what|how|where|why|did i|can i)\b/i.test(clause))return clause;
 // Strong question forms can follow an unrecognized name or explicit target.
 const start=clause.search(/\b(?:(?:what|how|which|why|where)\s+(?:did|do|does|was|were|is|are|am|can|could|would|should|have|has)\b|what'?s\b|(?:tell|show|remind|give)\s+me\b)/i);
 return start<0?clause:clause.slice(start);
}
function scoreQuestionIntent(raw){
 return isGolfQuestion(raw)||/^(?:(?:hey|okay|ok)[, ]+)?(?:did|do|does|was|were|is|are|what(?!\s+an?\s)|whats|how|why|where|which|can|could|would|should|tell me|show me|remind me|give me|have|has|am)\b/i.test(scoreQuestionText(raw));
}
function validateTranscriptIntent(raw,plan,context={},provider=false){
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
 if(provider){
  const evidence=text.replace(/\b(?:a couple of|a couple|couple of)\b/g,'2').replace(/\b(?:a|an|single) (?=putt|chip|penalty)/g,'1 ');
  for(const op of plan.operations){
   if(op.type==='hole'){
    for(const [key,noun] of Object.entries({putts:'putt(?:s|ed)?',chips:'chip(?:s|ped)?',penalties:'penalt(?:y|ies)'})){
     if(op[key]==null||tally?.[key]===op[key])continue;
     if(!new RegExp('\\b'+op[key]+'[ -]+'+noun+'\\b').test(evidence))throw mismatch('Please confirm the stroke counts.');
    }
    if(op.score!=null&&(op.putts||0)+(op.chips||0)+(op.penalties||0)>op.score)throw mismatch('Details exceed the score.');
   }
   if(['shot','correct_shot'].includes(op.type))for(const key of ['carry','total','proximity','target']){
    if(op[key]!=null&&!evidence.match(/\d+(?:\.\d+)?/g)?.some(n=>Number(n)===op[key]))throw mismatch('Please confirm the shot distance.');
   }
  }
 }
 if(tally?.partial&&plan.operations.some(o=>o.type==='hole'&&(o.score!=null||o.relativeScore!=null)))throw mismatch('Please confirm the final score.');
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

// A captured roundId is immutable routing context, never selected by model output.
// A start_round action creates a fresh ID; explicit resume is handled by the UI.
```

### web/core.js · lines 207–226

```js
function applyPlan(state,plan,{requestId,makeId,date,roundId}={}){validatePlan(plan);if(!id(requestId)||typeof makeId!=='function'||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Missing request metadata.');const d=validateState(state),originalActive=clone(d.active||null);if(roundId!=null&&(!id(roundId)||d.active?.mode!=='round'||d.active.roundId!==roundId||plan.operations.some(o=>['start_round','start_practice'].includes(o.type))))throw Error('This entry belongs to a different round. Resume its original round.');if(d.appliedRequests.includes(requestId))return d;const round=()=>{const r=d.rounds.find(r=>r.id===d.active?.roundId);if(d.active?.mode!=='round'||!r)throw Error('Start a round first.');return r;};const practice=()=>{const p=d.practiceSessions.find(p=>p.id===d.active?.practiceId);if(d.active?.mode!=='practice'||!p)throw Error('Start a practice session first.');return p;};const hole=op=>{const r=round(),n=op.hole??d.active.hole;if(!Number.isInteger(n)||n<1||n>+r.holes)throw Error('Invalid hole for this round.');let h=(r.holeData??=[]).find(h=>+h.hole===n);if(!h){h={hole:String(n),notes:''};r.holeData.push(h);}d.active.hole=n;return h;};
 for(const op of plan.operations){const supplied=Object.fromEntries(Object.entries(op).filter(([k,v])=>v!=null&&k!=='type'));
  switch(op.type){
   case 'start_round':{text(op.course,300);const capturedStart=new Date().toISOString(),r={id:makeId(),date,course:op.course,tees:op.tees||'',holes:String(op.holes||18),holeData:[],timing:{version:1,startedAt:capturedStart,lastActivityAt:capturedStart,confirmed:false}};d.rounds.push(r);d.active={mode:'round',roundId:r.id,hole:op.hole||1};if(d.active.hole>+r.holes)throw Error('Invalid starting hole.');break;}
   case 'move_hole':{const r=round();if(!Number.isInteger(op.hole)||op.hole<1||op.hole>+r.holes)throw Error('Invalid hole.');d.active.hole=op.hole;break;}
   case 'hole':{const h=hole(op);if(op.relativeScore!=null){if(h.score!=null)h.previousScore=h.score;const {par,score,...safe}=supplied;Object.assign(h,safe,{hole:h.hole,reportedScore:score??null});delete h.score;resolveRoundScores(round());}else{if(op.score!=null){for(const k of ['relativeScore','reportedScore','scorePending','scoreConflict','previousScore'])delete h[k];}Object.assign(h,supplied,{hole:h.hole});if(op.par!=null&&+h.par===3&&h.fir==null)h.fir='na';resolveRoundScores(round());}if(h.score!=null&&+h.putts>+h.score)throw Error('Putts exceed strokes.');break;}
   case 'shot':{const h=hole(op);(h.shots??=[]).push({...supplied,id:makeId(),source:'Voice estimate'});break;}
   case 'correct_shot':{const h=hole(op),shots=h.shots||[],s=op.shotId?shots.find(s=>s.id===op.shotId):shots.at(-1);if(!s)throw Error('No matching shot to correct.');const {shotId,...values}=supplied;Object.assign(s,values);break;}
   case 'start_practice':{let p=d.active?.mode==='practice'?d.practiceSessions.find(p=>p.id===d.active.practiceId&&!p.closed):null;if(!p){p={id:makeId(),date,title:op.title||'Practice session',rangeTotal:null,clubReps:{},drills:[],notes:[]};d.practiceSessions.push(p);}d.active={mode:'practice',practiceId:p.id};break;}
   case 'range':{const p=practice();if(op.total!=null)p.rangeTotal=op.additional?(p.rangeTotal||0)+op.total:op.total;if(op.club!=null){if(op.count==null)throw Error('Club count required.');p.clubReps[op.club]=op.additional?(p.clubReps[op.club]||0)+op.count:op.count;}break;}
   case 'drill':{const p=practice();if(!op.kind||!op.attempts)throw Error('Drill kind and attempts required.');if(op.success>op.attempts)throw Error('Successes exceed attempts.');p.drills.push({...supplied,id:makeId(),unit:op.unit||'ft'});break;}
   case 'correct_drill':{const p=practice(),drill=op.drillId?p.drills.find(d=>d.id===op.drillId):[...p.drills].reverse().find(d=>d.kind===op.kind);if(!drill)throw Error('No matching drill.');const {drillId,...values}=supplied;Object.assign(drill,values);break;}
   case 'note':{text(op.text);if(d.active?.mode==='practice')practice().notes.push(op.text);else if(d.active?.mode==='round'){const h=hole(op);h.notes+=(h.notes?'\n':'')+op.text;}break;}
   case 'end':{if(d.active?.mode==='round')round().closed=true;else if(d.active?.mode==='practice')practice().closed=true;d.active=null;break;}
  }
 }
 if(originalActive?.mode==='round'&&d.active?.roundId===originalActive.roundId&&plan.operations.every(op=>['hole','note'].includes(op.type))||originalActive?.mode==='round'&&d.active?.roundId===originalActive.roundId&&plan.operations.some(op=>op.type==='hole')&&plan.operations.every(op=>['hole','shot','note'].includes(op.type)))d.active.hole=originalActive.hole;d.appliedRequests.push(requestId);return validateState(d);
}
root.ScratchCore={clubPattern,scoreQuestionText,uncertainScore,scoreQuestionIntent,relativeWords,clone,validateState,validatePlan,applyPlan,validateTranscriptIntent,narratedHole,resolveRoundScores,validateCourse,validateCourseCard,coordinate,distance,rayPolygon,quantile,clubProfile,adviceProfile,isGolfQuestion,golfReply,ADVICE_MIN_SHOTS,ADVICE_MIN_DATES};
if(typeof module!=='undefined')module.exports=root.ScratchCore;
```

### web/round-pipeline.js · lines 1–19

```js
'use strict';
// Durable transcript queue is independent of microphone/socket lifetime.
let pendingHoleReply=null;
let roundTargetHoles=new Set(),roundLiveJob=false,roundWork=[],roundWorker=false,roundWorkOwner=null,roundProcessStatus='',roundCloudStatus='',roundCloudTimer=null,roundCloudFlight=null,roundCloudBlocked=false;
const drainingRounds=new Set(),roundPromises=new Map(),pipelineConverse=liveConverse,pipelineMic=startMic,pipelineStopLive=stopLiveCaddie,pipelineClear=clearMemberTransient,pipelinePersist=persist,pipelineState=updateConversationState,pipelineQuick=ScratchConversation.quickTurn;
ScratchConversation.quickTurn=function(raw,state){return ScratchScoreLanguage.parse(raw,state)||pipelineQuick(raw,state);};
// Clock acknowledgements may arrive while inference is pending; only actual
// golf/closure changes invalidate its snapshot, not metadata normalization.
function comparableRound(r){if(!r)return null;const x=Core.clone(r);delete x.timing;return JSON.stringify(x);}
function roundQueueView(){const status=$('roundProcessing');if(status)status.textContent=roundProcessStatus;const cloud=$('conversationConnection');if(cloud)cloud.textContent=roundCloudStatus||conversationStatus();}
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

### web/round-pipeline.js · lines 27–54

```js
function rememberRoundTranscript(s,input){if(s.epoch!==accountEpoch||s.owner!==localOwner||!memberVerified)return;const id=transcriptId(s,input);let n=data.notes.find(n=>n.id===id);if(n&&n.kind!=='capturing')return;if(!n){n={id,date:today(),createdAt:new Date().toISOString(),mode:'Conversation',notes:'',kind:'capturing',result:'Listening…',roundId:input.roundId,hole:input.hole,engine:'Gemini Live',undo:[]};data.notes.push(n);}n.notes=input.text;n.result='Transcript captured; waiting to process.';persist();}
function submitLiveTranscript(s,input){if(!input?.text?.trim()||s.epoch!==accountEpoch||s.owner!==localOwner||!memberVerified)return Promise.resolve(null);const id=transcriptId(s,input);s.submissions??=new Map();if(s.submissions.has(id))return s.submissions.get(id).then(()=>data.notes.find(n=>n.id===id)||null);const pending=enqueueRoundTurn(input.text,{id,roundId:input.roundId,hole:input.hole,engine:'Gemini Live'});s.submissions.set(id,pending);return pending;}
function enqueueRoundTurn(raw,{id=uid(),roundId=currentRound()?.id,hole=data.active?.hole,engine='Voice',providedPlan=null,...options}={}){raw=String(raw||'').trim();if(!raw||raw.length>4000||!memberVerified)return Promise.resolve(null);let note=data.notes.find(n=>n.id===id);if(note?.roundId&&note.roundId!==roundId){roundProcessStatus='Entry ID belongs to another round. Resume the original round.';roundQueueView();return Promise.resolve(null);}if(roundPromises.has(id))return roundPromises.get(id);if(note&&!['waiting','capturing','queued'].includes(note.kind))return Promise.resolve(note);const retry=note?.kind==='waiting';if(!note){note={id,date:today(),createdAt:new Date().toISOString(),mode:'Conversation',notes:raw,result:'Queued for processing.',kind:'queued',roundId,hole,engine,undo:[]};data.notes.push(note);}else{note.notes=raw;note.kind='queued';note.result='Queued for processing.';}if(options.audioReady)note.transcriptionPending=true;clearEntryFeedback();persist();let done;const promise=new Promise(ok=>done=ok);roundPromises.set(id,promise);roundWork.push({id,raw,roundId,hole,retry,engine,providedPlan,options,audioReady:options.audioReady,epoch:accountEpoch,owner:localOwner,done});roundProcessStatus=`Processing… ${roundWork.length+(roundWorker?1:0)} ${roundWork.length+(roundWorker?1:0)===1?'entry':'entries'}`;roundQueueView();runRoundQueue();return promise;}
async function runRoundQueue(){if(roundWorker)return;roundWorker=true;try{while(roundWork.length){const job=roundWork.shift();if(job.epoch!==accountEpoch||job.owner!==localOwner||!memberVerified){job.done(null);continue;}roundWorkOwner=job.owner;try{if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Resume the original round to retry this entry.');const pendingReply=pendingHoleReply;pendingHoleReply=null;
const note=data.notes.find(n=>n.id===job.id);if(/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&!data.notes.some(n=>n.id!==job.id&&n.mode==='Conversation'&&(job.roundId?n.roundId===job.roundId:!data.active&&n.undo?.some(p=>p.path[0]==='active'))&&!n.undone&&n.kind==='saved'&&n.undo?.length)){if(note){note.kind='note';note.result='There is nothing to undo.';}roundProcessStatus='There is nothing to undo.';conversationMessage=roundProcessStatus;persist();job.done(note);continue;}if(!note){job.done(null);continue;}note.kind='waiting';roundProcessStatus='Processing…';roundQueueView();if(job.audioReady){const audio=await job.audioReady;if(audio.error)throw Error(audio.error);if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Resume the original round before processing this recording.');const x=await caddyRequest({mode:'audio',requestId:(note.aiRequestId??=uid()),audio:audio.audio,mimeType:'audio/wav',context:{...limitedContext(),competition}});if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}if(typeof x.transcript!=='string'||!x.transcript.trim())throw Error('No clear transcript was received. Record the entry again.');job.raw=x.transcript;job.providedPlan=x.plan;const audioNote=data.notes.find(n=>n.id===job.id);audioNote.notes=job.raw;audioNote.transcriptionPending=false;persist();if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Resume the original round before retrying this captured entry.');}let reply=pendingReply&&pendingReply.epoch===accountEpoch&&pendingReply.owner===localOwner&&
 pendingReply.roundId===job.roundId&&pendingReply.snapshot===comparableRound(currentRound())&&
 data.notes.some(n=>n.id===pendingReply.noteId&&!n.undone)&&!job.retry?
 ScratchScoreLanguage.holeReply(job.raw,pendingReply,data):null;
reply??=ScratchScoreLanguage.previousTurn(job.raw,data);
const spoken=job.raw;
if(reply?.text)job.raw=reply.text;
const contextState=ScratchScoreLanguage.turnState(job.raw,data,job.hole,{retry:job.retry});contextState.turnCapturedAt=note.createdAt;contextState.notes=contextState.notes.filter(n=>(job.roundId?n.roundId===job.roundId:contextState.active?.practiceId&&n.practiceId===contextState.active.practiceId)&&!n.undone&&!['waiting','queued','capturing'].includes(n.kind));const localPlan=reply?.plan||ScratchScoreLanguage.parse(job.raw,contextState);let plan=localPlan||job.providedPlan||(aiSettings.quickCommands!==false?ScratchConversation.quickTurn(normalized(job.raw),contextState):null);if(!plan&&aiAllowance?.remaining===0)plan={message:requestedCaddieReply(job.raw)?conciseGolfReply(job.raw):'Your words are kept. Use a clear score recap or enter the score; AI interpretation is unavailable until the allowance resets.',needsReview:!requestedCaddieReply(job.raw),operations:[]};if(!plan&&job.engine==='Gemini Live'&&requestedCaddieReply(job.raw))plan={message:golfQuestionNeedsMath(job.raw)?conciseGolfReply(job.raw):'Question captured. The Live caddie will answer from the saved context.',needsReview:false,operations:[]};if(!plan&&aiSettings.enabled&&navigator.onLine&&!/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&!requestedCaddieReply(job.raw)&&!(/\b(?:maybe|perhaps|not sure|i think)\b/i.test(job.raw))){note.aiRequestId??=uid();persist();const expected=comparableRound(data.rounds.find(r=>r.id===job.roundId));const x=await caddyRequest({mode:'voice',requestId:note.aiRequestId,transcript:job.raw,context:{...limitedContext(),active:contextState.active,round:contextState.rounds.find(r=>r.id===job.roundId),conversation:contextState.notes.slice(-4).map(n=>({said:n.notes,result:n.result}))}});if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}if(job.roundId&&data.active?.roundId!==job.roundId)throw Error('Round changed while processing. Resume the original round to retry.');if(expected!==comparableRound(data.rounds.find(r=>r.id===job.roundId)))throw Error('This round changed while processing. Review the entry before retrying.');plan=x.plan;}if(plan){plan=ScratchScoreLanguage.clarifyFinish(job.raw,contextState,Core.clone(plan));Core.validateTranscriptIntent(job.raw,plan,contextState,!localPlan);if(plan.operations.some(op=>op.type==='start_round')&&job.roundId)plan={message:'Choose the course in round setup before changing rounds.',needsReview:true,operations:[]};for(const op of plan.operations)if(['hole','shot','correct_shot'].includes(op.type)&&op.hole==null)op.hole=Number(contextState.active?.hole||job.hole);if(/\b(?:bogey|birdie|eagle|albatross|parred|par)\b/i.test(job.raw)&&!ScratchScoreLanguage.parse(job.raw,contextState)&&plan.operations.some(op=>op.type==='hole'&&op.score!=null&&op.relativeScore==null)&&!/\b(?:score(?:d)?|got|strokes?)\s+(?:a\s+)?\d/i.test(normalized(job.raw)))plan={message:'Which relative results should I record? I need your results, not an assumed par.',needsReview:true,operations:[]};}const finished=ScratchScoreLanguage.complete(job.raw,contextState,plan);plan=finished.plan;roundTargetHoles=new Set((plan?.operations||[]).filter(op=>op.type==='hole').map(op=>Number(op.hole)));roundLiveJob=job.engine==='Gemini Live';const executing=roundLiveJob?liveTrial:null;if(executing)executing.executing=true;if(plan?.operations?.length){roundProcessStatus='Updating scorecard…';roundQueueView();}const beforeRecord=Core.clone(data);try{await pipelineConverse(job.raw,{...job.options,existingId:job.id,providedPlan:plan,intentHole:contextState.active?.hole,...(plan?.clarification?{replyHint:plan.message}:finished.completion?{replyHint:finished.completion.message}:requestedCaddieReply(job.raw)&&plan&&!plan.operations.length&&!plan.needsReview?{replyHint:plan.message}:{}),engine:job.engine});}finally{if(executing)executing.executing=false;}if(job.epoch!==accountEpoch||job.owner!==localOwner){job.done(null);continue;}const result=data.notes.find(n=>n.id===job.id);
if(result&&reply?.text){result.notes=spoken;result.resolvedText=job.raw;}
if(result?.kind==='note'&&plan?.clarification){
 const last=ScratchScoreLanguage.previousFinish(data);
 if(last)pendingHoleReply={...plan.clarification,raw:job.raw,sourceId:last.id,noteId:result.id,roundId:job.roundId,epoch:accountEpoch,owner:localOwner,snapshot:comparableRound(currentRound())};
}
if(result?.kind==='waiting'&&/^(?:undo(?: that)?|scratch that)[.!]?$/i.test(job.raw)&&data.notes.some(n=>n.id!==job.id&&n.undone&&!beforeRecord.notes.find(old=>old.id===n.id)?.undone)){result.kind='saved';result.result='Undone.';result.quiet=true;result.undo=ScratchJournal.changes(beforeRecord,data);}const r=data.rounds.find(r=>r.id===job.roundId),pending=r?.holeData?.filter(h=>h.scorePending)||[];if(result?.kind==='saved'){result.recordKind=(plan?.operations||[]).some(op=>op.type==='hole'&&(op.score!=null||op.relativeScore!=null))?'score':(plan?.operations||[]).some(op=>op.type==='shot')?'shot':'details';if(entryFeedback?.entryId===job.id)entryFeedback.recordKind=result.recordKind;const count=(plan?.operations||[]).filter(op=>op.type==='hole').length,shots=(plan?.operations||[]).filter(op=>op.type==='shot').length;if(count===1)result.hole=Number(plan.operations.find(op=>op.type==='hole').hole);if(pending.length){result.result=`Recorded results. ${pending.length} ${pending.length===1?'hole needs':'holes need'} ${pending.some(h=>h.scorePending==='review')?'score review':'stored par information'}.`;result.awaitingCourse=true;roundProcessStatus=result.result;}else{roundProcessStatus=count?`Successfully updated ${count} ${count===1?'hole':'holes'}.`:shots?`Shot recorded on hole ${job.hole}. No final score was added.`:'Successfully updated.';if(shots&&!count)result.result=roundProcessStatus;if(count)result.result=roundProcessStatus+' '+plan.operations.filter(op=>op.type==='hole').map(op=>{const h=r?.holeData?.find(h=>Number(h.hole)===Number(op.hole));const detail=ScratchScoreLanguage.detailSummary(op);return 'Hole '+op.hole+': '+(h?.score??(detail?'no final score':'pending'))+(detail?' — '+detail:'');}).join('; ');}
 if(!finished.completion&&count===1&&ScratchScoreLanguage.detailSummary(plan.operations.find(o=>o.type==='hole'))){
  const target=plan.operations.find(o=>o.type==='hole').hole;
  const recap=ScratchScoreLanguage.savedRecap(r,Number(target));
  if(recap.includes('don’t add up'))result.result=recap;
  else if(plan.message==='Shots saved. What was your final score?')result.result=plan.message;
  result.quiet=false;roundProcessStatus=result.result;
  if(entryFeedback?.entryId===result.id)entryFeedback.message=result.result;
 }
 retainRoundCompletion(result,plan,beforeRecord);if(finished.completion){result.completedAt=new Date().toISOString();result.completedHole=finished.completion.hole;result.nextHole=finished.completion.next;result.result=storageOK?finished.completion.message:'Kept in memory only. Device storage is unavailable; keep this page open.';roundProcessStatus=result.result;if(entryFeedback?.entryId===job.id)entryFeedback.message=result.result;}persist();}else roundProcessStatus=result?.kind==='waiting'?'Processing failed — retry available.':result?.result||'Entry needs clarification.';job.done(result);if(result?.kind==='waiting')roundPromises.delete(job.id);}catch(e){if(job.epoch===accountEpoch&&job.owner===localOwner){const n=data.notes.find(n=>n.id===job.id);if(n){n.kind='waiting';n.result='Not processed — no scores changed by this entry. '+e.message;}roundProcessStatus='Processing failed — retry available.';entryResponse('Entry not processed.',{kind:'waiting',entryId:job.id});persist();}roundPromises.delete(job.id);job.done(null);}finally{roundLiveJob=false;roundTargetHoles.clear();roundQueueView();}}}finally{roundWorker=false;roundWorkOwner=null;updateConversationState();}}
converse=function(raw,options={}){return enqueueRoundTurn(raw,{...options,id:options.existingId||options.id||uid()});};
```

### tests/round-scoring.test.cjs · lines 175–265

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
  assert.equal(L.parse('I made par on the previous hole',d).operations[0].hole,n-1);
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

### tests/golf-phrases.json · lines 1–190

```js
[
 {"say": "I one-putted", "context": "playing", "expect": "record", "putts": 1},
 {"say": "I one-putted for par", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 0},
 {"say": "I one-putted and bogeyed that hole", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 1},
 {"say": "I one-putted and I made a double bogey", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 2},
 {"say": "I one-putted and finished with a 5", "context": "playing", "expect": "record", "putts": 1, "score": 5},
 {"say": "I hit 1 putt", "context": "playing", "expect": "record", "putts": 1},
 {"say": "I hit 1 putt for par", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 0},
 {"say": "I hit 1 putt and bogeyed that hole", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 1},
 {"say": "I hit 1 putt and I made a double bogey", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 2},
 {"say": "I hit 1 putt and finished with a 5", "context": "playing", "expect": "record", "putts": 1, "score": 5},
 {"say": "one putts", "context": "playing", "expect": "record", "putts": 1},
 {"say": "one putts for par", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 0},
 {"say": "one putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 1},
 {"say": "one putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 2},
 {"say": "one putts and finished with a 5", "context": "playing", "expect": "record", "putts": 1, "score": 5},
 {"say": "I took 1 putts", "context": "playing", "expect": "record", "putts": 1},
 {"say": "I took 1 putts for par", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 0},
 {"say": "I took 1 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 1},
 {"say": "I took 1 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 1, "relativeScore": 2},
 {"say": "I took 1 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 1, "score": 5},
 {"say": "I two-putted", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I two-putted for par", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 0},
 {"say": "I two-putted and bogeyed that hole", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 1},
 {"say": "I two-putted and I made a double bogey", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 2},
 {"say": "I two-putted and finished with a 5", "context": "playing", "expect": "record", "putts": 2, "score": 5},
 {"say": "I hit 2 putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I hit 2 putts for par", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 0},
 {"say": "I hit 2 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 1},
 {"say": "I hit 2 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 2},
 {"say": "I hit 2 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 2, "score": 5},
 {"say": "two putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "two putts for par", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 0},
 {"say": "two putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 1},
 {"say": "two putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 2},
 {"say": "two putts and finished with a 5", "context": "playing", "expect": "record", "putts": 2, "score": 5},
 {"say": "I took 2 putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I took 2 putts for par", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 0},
 {"say": "I took 2 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 1},
 {"say": "I took 2 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 2, "relativeScore": 2},
 {"say": "I took 2 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 2, "score": 5},
 {"say": "I three-putted", "context": "playing", "expect": "record", "putts": 3},
 {"say": "I three-putted for par", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 0},
 {"say": "I three-putted and bogeyed that hole", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 1},
 {"say": "I three-putted and I made a double bogey", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 2},
 {"say": "I three-putted and finished with a 5", "context": "playing", "expect": "record", "putts": 3, "score": 5},
 {"say": "I hit 3 putts", "context": "playing", "expect": "record", "putts": 3},
 {"say": "I hit 3 putts for par", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 0},
 {"say": "I hit 3 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 1},
 {"say": "I hit 3 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 2},
 {"say": "I hit 3 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 3, "score": 5},
 {"say": "three putts", "context": "playing", "expect": "record", "putts": 3},
 {"say": "three putts for par", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 0},
 {"say": "three putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 1},
 {"say": "three putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 2},
 {"say": "three putts and finished with a 5", "context": "playing", "expect": "record", "putts": 3, "score": 5},
 {"say": "I took 3 putts", "context": "playing", "expect": "record", "putts": 3},
 {"say": "I took 3 putts for par", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 0},
 {"say": "I took 3 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 1},
 {"say": "I took 3 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 3, "relativeScore": 2},
 {"say": "I took 3 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 3, "score": 5},
 {"say": "I four-putted", "context": "playing", "expect": "record", "putts": 4},
 {"say": "I four-putted for par", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 0},
 {"say": "I four-putted and bogeyed that hole", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 1},
 {"say": "I four-putted and I made a double bogey", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 2},
 {"say": "I four-putted and finished with a 5", "context": "playing", "expect": "record", "putts": 4, "score": 5},
 {"say": "I hit 4 putts", "context": "playing", "expect": "record", "putts": 4},
 {"say": "I hit 4 putts for par", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 0},
 {"say": "I hit 4 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 1},
 {"say": "I hit 4 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 2},
 {"say": "I hit 4 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 4, "score": 5},
 {"say": "four putts", "context": "playing", "expect": "record", "putts": 4},
 {"say": "four putts for par", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 0},
 {"say": "four putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 1},
 {"say": "four putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 2},
 {"say": "four putts and finished with a 5", "context": "playing", "expect": "record", "putts": 4, "score": 5},
 {"say": "I took 4 putts", "context": "playing", "expect": "record", "putts": 4},
 {"say": "I took 4 putts for par", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 0},
 {"say": "I took 4 putts and bogeyed that hole", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 1},
 {"say": "I took 4 putts and I made a double bogey", "context": "playing", "expect": "record", "putts": 4, "relativeScore": 2},
 {"say": "I took 4 putts and finished with a 5", "context": "playing", "expect": "record", "putts": 4, "score": 5},
 {"say": "I took a couple of putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I had a couple putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "Actually, two putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I hit two putts", "context": "playing", "expect": "record", "putts": 2},
 {"say": "I fatted my chip and had to chip again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I fatted my chip and chipped again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I fatted my chip and hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I fatted my chip and had to hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I duffed my chip and had to chip again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I duffed my chip and chipped again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I duffed my chip and hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I duffed my chip and had to hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I chunked my chip and had to chip again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I chunked my chip and chipped again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I chunked my chip and hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I chunked my chip and had to hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I thinned my chip and had to chip again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I thinned my chip and chipped again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I thinned my chip and hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I thinned my chip and had to hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I shanked my chip and had to chip again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I shanked my chip and chipped again", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I shanked my chip and hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I shanked my chip and had to hit another chip", "context": "playing", "expect": "record", "chips": 2},
 {"say": "I had 1 chips", "context": "playing", "expect": "record", "chips": 1},
 {"say": "1 penalty strokes", "context": "playing", "expect": "record", "penalties": 1},
 {"say": "Hole 1, 1 chips and two putts", "context": "playing", "expect": "record", "chips": 1, "putts": 2},
 {"say": "I had 2 chips", "context": "playing", "expect": "record", "chips": 2},
 {"say": "2 penalty strokes", "context": "playing", "expect": "record", "penalties": 2},
 {"say": "Hole 1, 2 chips and two putts", "context": "playing", "expect": "record", "chips": 2, "putts": 2},
 {"say": "I had 3 chips", "context": "playing", "expect": "record", "chips": 3},
 {"say": "3 penalty strokes", "context": "playing", "expect": "record", "penalties": 3},
 {"say": "Hole 1, 3 chips and two putts", "context": "playing", "expect": "record", "chips": 3, "putts": 2},
 {"say": "I made par", "context": "playing", "expect": "record", "relativeScore": 0},
 {"say": "Finished with a par", "context": "playing", "expect": "record", "relativeScore": 0},
 {"say": "That was my par", "context": "playing", "expect": "record", "relativeScore": 0},
 {"say": "I made birdie", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "Finished with a birdie", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "That was my birdie", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "I made eagle", "context": "playing", "expect": "record", "relativeScore": -2},
 {"say": "Finished with a eagle", "context": "playing", "expect": "record", "relativeScore": -2},
 {"say": "That was my eagle", "context": "playing", "expect": "record", "relativeScore": -2},
 {"say": "I made bogey", "context": "playing", "expect": "record", "relativeScore": 1},
 {"say": "Finished with a bogey", "context": "playing", "expect": "record", "relativeScore": 1},
 {"say": "That was my bogey", "context": "playing", "expect": "record", "relativeScore": 1},
 {"say": "I made double bogey", "context": "playing", "expect": "record", "relativeScore": 2},
 {"say": "Finished with a double bogey", "context": "playing", "expect": "record", "relativeScore": 2},
 {"say": "That was my double bogey", "context": "playing", "expect": "record", "relativeScore": 2},
 {"say": "I made triple bogey", "context": "playing", "expect": "record", "relativeScore": 3},
 {"say": "Finished with a triple bogey", "context": "playing", "expect": "record", "relativeScore": 3},
 {"say": "That was my triple bogey", "context": "playing", "expect": "record", "relativeScore": 3},
 {"say": "I two-putted", "context": "advanced", "expect": "record", "putts": 2},
 {"say": "I hit 2 putts and finished with a 5", "context": "advanced", "expect": "record", "putts": 2, "score": 5},
 {"say": "I made par on this hole", "context": "advanced", "expect": "record", "relativeScore": 0},
 {"say": "I made par on the current hole", "context": "advanced", "expect": "record", "relativeScore": 0},
 {"say": "It was a triple bogey", "context": "advanced", "expect": "record", "relativeScore": 3},
 {"say": "I fatted my chip and had to chip again", "context": "advanced", "expect": "record", "chips": 2},
 {"say": "Actually, 2 putts", "context": "advanced", "expect": "ask"},
 {"say": "That was my par", "context": "advanced", "expect": "record", "relativeScore": 0},
 {"say": "I made par", "context": "advanced", "expect": "record", "relativeScore": 0},
 {"say": "Two penalty strokes", "context": "advanced", "expect": "record", "penalties": 2},
 {"say": "I took a couple of putts", "context": "advanced", "expect": "record", "putts": 2},
 {"say": "I hit 2 putts and bogeyed that hole", "context": "advanced", "expect": "record", "putts": 2, "relativeScore": 1},
 {"say": "tripled it again", "context": "recent triple", "expect": "ask"},
 {"say": "I had two chips", "context": "advanced", "expect": "record", "chips": 2},
 {"say": "I finished with a five", "context": "advanced", "expect": "record", "score": 5},
 {"say": "I two-putted for par", "context": "advanced", "expect": "record", "putts": 2, "relativeScore": 0},
 {"say": "I made birdie", "context": "advanced", "expect": "record", "relativeScore": -1},
 {"say": "I scored 4", "context": "advanced", "expect": "record", "score": 4},
 {"say": "yeah, a triple", "context": "recent triple", "expect": "ask"},
 {"say": "Correction, two putts", "context": "advanced", "expect": "ask"},
 {"say": "What did I score", "context": "advanced", "expect": "answer"},
 {"say": "So what did I score on one", "context": "advanced", "expect": "answer"},
 {"say": "Hey Claude, what did I score on one", "context": "advanced", "expect": "answer"},
 {"say": "Did I make par?", "context": "advanced", "expect": "answer"},
 {"say": "Did I bogey that hole?", "context": "advanced", "expect": "answer"},
 {"say": "Give me my score", "context": "advanced", "expect": "answer"},
 {"say": "Remind me what I made", "context": "advanced", "expect": "answer"},
 {"say": "How did I do", "context": "advanced", "expect": "answer"},
 {"say": "What was my score", "context": "advanced", "expect": "answer"},
 {"say": "Whats my score", "context": "advanced", "expect": "answer"},
 {"say": "What did I shoot", "context": "advanced", "expect": "answer"},
 {"say": "Was that a birdie?", "context": "advanced", "expect": "answer"},
 {"say": "I think I made par", "context": "playing", "expect": "ask"},
 {"say": "probably a par", "context": "playing", "expect": "ask"},
 {"say": "I might have made birdie", "context": "playing", "expect": "ask"},
 {"say": "I almost made par", "context": "playing", "expect": "ask"},
 {"say": "I didn’t make par", "context": "playing", "expect": "ask"},
 {"say": "Hoping for birdie", "context": "playing", "expect": "ask"},
 {"say": "I believe that was a bogey", "context": "playing", "expect": "ask"},
 {"say": "I will make par", "context": "playing", "expect": "ask"},
 {"say": "I tried to make bogey", "context": "playing", "expect": "ask"},
 {"say": "pretty sure par", "context": "playing", "expect": "ask"},
 {"say": "I hit 3 putts and finished with a 2", "context": "playing", "expect": "ask"},
 {"say": "Two putts and three putts", "context": "playing", "expect": "ask"},
 {"say": "What a hole, birdie!", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "Birdie, which was great", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "Birdie, which was my best", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "I did it, birdie", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "That was my first birdie of the day", "context": "playing", "expect": "record", "relativeScore": -1},
 {"say": "I hit driver 230", "context": "advanced", "expect": "shot", "club": "Driver", "total": 230},
 {"say": "I hit my driver 230 yards", "context": "advanced", "expect": "shot", "club": "Driver", "total": 230},
 {"say": "I hit a 230 yard drive", "context": "advanced", "expect": "shot", "club": "Driver", "total": 230},
 {"say": "Wait, I three-putted", "context": "advanced", "expect": "ask"},
 {"say": "No, three putts", "context": "advanced", "expect": "ask"},
 {"say": "I meant three putts", "context": "advanced", "expect": "ask"},
 {"say": "Make that three putts", "context": "advanced", "expect": "ask"},
 {"say": "It was actually three putts", "context": "advanced", "expect": "ask"}
]
```

END QA 001 ROUND 9
