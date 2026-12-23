// QA-013, offline only. Which words of a memo are not accounted for? An empty answer means every word has a role.
// read(text): golf words, closed-class words that point nowhere, and words whose usual meaning is a judgement, the
// weather, the course or a feeling are accounted for. read(text, true): only the first two.
const R='../../../../web/engine/',L=require(R+'lexicon.js'),SH=require(R+'shots.js'),{kind}=require('./words.cjs');
const S=(s)=>new Set(s.split(/\s+/).filter(Boolean));
const split=(it)=>[...it].flatMap(x=>String(x).split(' '));
const GOLF=new Set(split([...Object.keys(L.RESULT_NOUNS),...Object.keys(L.RESULT_VERBS),...L.ACE,...L.CLUB_KINDS,...Object.keys(L.NAMED_CLUBS),...Object.keys(L.DISTANCE_UNITS),...L.UNITS,...Object.keys(L.TENS),...L.ORDINALS,...L.REMARK_WORDS,...L.REMARK_PLACES,...L.DIRECTIONS,...L.OBJECT_NOUNS,...L.SHOT_VERBS,...L.CHIP_WORDS,...L.PUTT_WORDS,...L.PENALTY_WORDS,...L.MULLIGAN_WORDS,...SH.LIE.keys(),...(SH.STRIKE?SH.STRIKE.keys():[]),...SH.SWING,...SH.HOLED]));
for(const w of ['practice','day','way','number','score','other','try','attempt','round','lost','left','right','free','do','over','back','front','one'])GOLF.delete(w);
for(const w of 'club clubs ball balls shots strokes stroke greens fairways flagstick pin hole holed fairway flyer tailwind headwind downwind upwind divot yardage tee lag spin backspin roll break breaking cup hazard tester grain slope undulating mulligan pull push fade draw degree wedges irons woods hybrids links penalty par bogey bogeys pars birdies hosel shaft grip hill downhill uphill sidehill greenside beside front pins box smooth clean cleanly pipe comebacker stinger leaked bumped total'.split(' '))GOLF.add(w);
// Closed class. NEUTRAL words say nothing about whose, when or whether.
const NEUTRAL=S("a an the and then so in on at to of from with by up down out off into onto over under through across along past near around it its it's that that's thats this there there's here my me i i'm i've myself was is were are be been am had have has got get gets getting too very really just only again finally still even more most all both some any no enough as than but after before because while when well oh ah okay ok yes yeah also ago away back left right one today now both each lot bit little couple few much many another first second third last whole every everything something nothing made make makes took take takes taking went go goes going gone came come comes coming hit did do done put gave give left found saved save saving tapped knocked rolled finished ended needed used landed ran kept started turned stayed settled managed dropped held called pretty kind what a's o one's");
// Words that point at somebody else, somewhere else, or at something not (certainly) done.
const POINT=S("he she they his her hers him them their theirs he's she's they're they've you your yours you're us our ours we we're who whose who's someone somebody everyone everybody anyone nobody if unless or maybe might may could would should will shall can must i'll we'll he'll let let's lets gonna wanna gotta shoulda coulda woulda wish hope hoping hoped want wanted wants wanting need needs almost nearly instead otherwise not never don't dont didn't doesn't isn't wasn't weren't aren't won't can't cannot couldn't wouldn't shouldn't haven't hasn't ain't except pending assuming suppose supposed until than-if hopefully probably possibly perhaps supposedly allegedly reportedly apparently presumably theoretically hypothetically technically ideally roughly approximately about like as-if between for per according via versus yesterday tomorrow tonight earlier later ago last next other others else what which where how why whatever whichever myself-not wait hold stop cancel undo ignore scratch");
const EXCLAIM=S("ouch ugh oops whoops wow darn dang damn yikes phew yay woo whoa oof thanks thank hooray geez jeez gosh goodness heavens oh boy man hey please cheers alas yep yup nope hmm um uh"); // sounds and politeness
const COMPARE=S("better worse closer more less longer shorter");
const JUDGED=(w)=>kind(w)[0]==='safe'||GOLF.has(w);
const STROKE_WORD=(T,i)=>{const w=T[i];if(!(/ed$/.test(w)&&!POINT.has(w)&&!/^(borrow|order|want|need|hop|wish|plan|suggest|recommend|lik|lov|hat|own|pack|sold|clean|chang|switch|bagg|return|offer|ask|imagin|pictur|dream)/.test(w)))return false;let k=i+1;while(/^(a|an|the|my|that|another|down|out)$/.test(T[k]||''))k++;const c=T.slice(k,k+3).join(' ');if(/^(driver|\w+ (iron|wood|hybrid|wedge)|\d+ (iron|wood|hybrid))/.test(c)||/^(driver|putter|wedge|hybrid)/.test(T[k]||''))return true;return false;};
const V=require('./words.cjs').VL,VAL=(w)=>V[w]!=null&&kind(w)[0]==='safe';
function read(text,strict=false){
  const T=text.toLowerCase().replace(/[’]/g,"'").split(/[^a-z0-9'?-]+/).filter(Boolean).flatMap(x=>x.split('-')),out=[];
  const num=(w)=>/^\d/.test(w)||L.UNITS.includes(w)||L.TENS[w]!=null;
  const prevContent=(i)=>T[i-1];
  for(let i=0;i<T.length;i++){const w=T[i],p=T[i-1],q=T[i+1];
    if(num(w)){if(/^(19|20)\d\d$/.test(w))out.push([w,'year']);continue;}
    if(EXCLAIM.has(w)&&!(w==='man'&&/^(the|a|my|that|this|old)$/.test(p||''))&&!(w==='boy'&&p!=='oh')){if(/^thank/.test(w)&&q==='you'||/^thank/.test(w)&&JUDGED(q||''))i++;continue;}
    // "What a bounce", "what a great roll", "how about that": exclamations, about the thing named.
    if(strict&&w!=='for'&&!POINT.has(w)){if(!GOLF.has(w)&&!NEUTRAL.has(w)&&!(w==='next'&&/^(one|putt|shot|chip|swing)$/.test(q||''))&&!STROKE_WORD(T,i))out.push([w,'unplaced']);continue;}
    if(!strict&&w==='what'&&(q==='a'||q==='an')||w==='how'&&q==='about'&&T[i+2]==='that'){if(w==='how')i+=2;else{i++;}continue;}
    // "Could have been worse", "couldn't be better": a comparison is a judgement, not a wish.
    if(!strict){const m=/^(could|couldn't|would|might)$/.test(w)?T.slice(i+1).join(' ').match(/^((?:have|not|be|been|of|a|lot|little|much|bit|get|gotten|ask|for) )*(\w+)/):null;if(m&&COMPARE.has(m[2])){i+=m[0].split(' ').length;continue;}}
    // "Didn't need driver", "wasn't pretty", "not bad", "no drama": denies a judgement or a need, not a stroke.
    if(!strict&&/^(not|no|nothing|didn't|don't|wasn't|isn't|never|can't)$/.test(w)){let k=i+1;while(/^(a|an|the|my|too|so|very|that|even|really|much|any|all|exactly|quite|in|on)$/.test(T[k]||''))k++;const x=T[k]||'';
      if(x==='need'&&!/n't$/.test(T[k+1]||'')){i=k;continue;}
      if(x==='complain'||x==='complaints'||x==='complaining'){i=k;continue;}
      if(x&&!num(x)&&!(L.RESULT_NOUNS[x]!=null||L.RESULT_VERBS[x]!=null)&&(['bad','great','perfect','best','better','worst','ideal','drama','trouble','problem','problems'].includes(x)||kind(x)[0]==='safe'&&!SH.SWING.has(x)&&!SH.HOLED.has(x))){i=k;continue;}
    }
    if(w==='for'){ // "for par", "for me", "for two putts", "for one", "for a five", "for the birdie", "for 230"
      let k=i+1;while(['a','an','the','my','another','one','two'].includes(T[k])&&T[k+1]&&!num(T[k]))k++;
      if(num(T[k]||'')||GOLF.has(T[k])||['me','once','sure','now','today','change','myself','good'].includes(T[k])||k>=T.length||!strict&&kind(T[k])[0]==='safe')continue;
      out.push([w+' '+T[k],'for']);continue;}
    if(w==='next'&&/^(one|putt|shot|chip|swing)$/.test(q||'')||w==='about'&&num(q||''))continue;
    // "Bunted a seven iron", "nuked my driver": what was done with a club is a stroke, whatever the word.
    if(STROKE_WORD(T,i))continue;
    if(POINT.has(w)){out.push([w,'point']);continue;}
    if(GOLF.has(w)||NEUTRAL.has(w))continue;
    const k=kind(w.replace(/'s$/,''))[0];
    // "Nice view", "lucky bounce", "bad break": a judged thing. Not a person, a time or a thought.
    if(p&&VAL(p)&&!/noun\.(person|time|cognition|group)/.test(k)&&k!=='unknown'&&k!=='closure'&&!/^bad:verb/.test(k))continue;
    if(/^(felt|feels|looked|looks|caught|seemed)$/.test(w)&&(VAL(q||'')||/^(so|really|it|one|that|all|pretty)$/.test(q||'')))continue;
    if(w.endsWith("'s")&&k!=='safe'){out.push([w,'owner']);continue;}
    if(k==='safe')continue;
    if(k==='verb'){ // the bare form orders or plans something, unless it is used as a noun
      if(p&&(['a','an','the','my','that','this','what','no','some','of','with'].includes(p)||kind(p)[0]==='safe'&&/^(nice|good|great|bad|tough|poor|lovely|solid|terrible|awful|perfect)/.test(p)))continue;
      if(p==='i')continue;
      out.push([w,'bare verb']);continue;}
    out.push([w,k]);
  }
  return out;
}
module.exports={read};
