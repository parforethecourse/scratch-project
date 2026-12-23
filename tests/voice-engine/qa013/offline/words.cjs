// QA-013, offline only. Not part of the app and not used by the engine.
// What a common word usually means, from WordNet 3.1 sense counts, the VADER sentiment lexicon and SCOWL word sizes.
// Needs, outside the repo: mkdir -p /tmp/nlp && cd /tmp/nlp && npm i wordnet-db vader-sentiment wordlist-english
const fs=require('fs'),path=require('path'),NM=process.env.NLP_MODULES||'/tmp/nlp/node_modules',D=path.join(NM,'wordnet-db/dict/');
const LEX='adj.all adj.pert adv.all noun.Tops noun.act noun.animal noun.artifact noun.attribute noun.body noun.cognition noun.communication noun.event noun.feeling noun.food noun.group noun.location noun.motive noun.object noun.person noun.phenomenon noun.plant noun.possession noun.process noun.quantity noun.relation noun.shape noun.state noun.substance noun.time verb.body verb.change verb.cognition verb.communication verb.competition verb.consumption verb.contact verb.creation verb.emotion verb.motion verb.perception verb.possession verb.social verb.stative verb.weather adj.ppl'.split(' ');
const cat={},data={},senseWords={};
for(const p of ['noun','verb','adj','adv'])for(const l of fs.readFileSync(D+'data.'+p,'utf8').split('\n')){if(!/^\d/.test(l))continue;const f=l.split(' '),n=parseInt(f[3],16),ws=[];for(let i=0;i<n;i++)ws.push(f[4+2*i].toLowerCase().replace(/\(.*\)/,''));const pc=+f[4+2*n],ptr=[];for(let i=0;i<pc;i++){const k=5+2*n+4*i;ptr.push([f[k],f[k+1],f[k+2]])}data[p[0]==='a'?(p==='adj'?'a'+f[0]:'r'+f[0]):p[0]+f[0]]={c:LEX[+f[1]],w:ws,ptr}}
// index.sense: lemma%ss:lex:.. offset sensenum tagcount
const words=Object.create(null);for(const l of fs.readFileSync(D+'index.sense','utf8').split('\n')){const m=l.match(/^(\S+)%(\d):(\d+):\S* (\d+) (\d+) (\d+)/);if(!m||m[1].includes('_'))continue;const pos={1:'n',2:'v',3:'a',4:'r',5:'a'}[m[2]];(words[m[1]]=words[m[1]]||[]).push({pos,c:LEX[+m[3]],off:pos+m[4],n:+m[5],t:+m[6]})}
// ---- Is a common word safe as part of a remark, by its usual sense?
const W=require(path.join(NM,'wordlist-english'));
const VL=Object.assign(Object.create(null),(()=>{const m=fs.readFileSync(NM+'/vader-sentiment/src/vader_lexicon.js','utf8');const o={};for(const x of m.matchAll(/["']?([a-z']+)["']?\s*:\s*(-?[\d.]+)/g))o[x[1]]=+x[2];return o})());
const common=new Set(['english/10','english/20','english/35','english/40','english/50','english/american/10','english/american/20','english/american/35'].flatMap(k=>W[k]));
const SAFE=new Set('noun.plant noun.animal noun.food noun.phenomenon noun.feeling noun.body noun.substance noun.attribute noun.shape noun.state noun.event verb.weather verb.emotion verb.body verb.contact verb.motion verb.change verb.perception adj.all adj.ppl adv.all adj.pert'.split(' '));
const BAD=new Set('noun.person noun.time noun.cognition noun.communication noun.group noun.possession noun.location noun.motive noun.relation verb.cognition verb.communication verb.possession verb.social verb.creation'.split(' '));
// Meanings that make a report not a report: seeds, widened through WordNet's own links (similar, derived, pertains, hyponym).
const SEEDS='imaginary unreal hypothetical theoretical ideal potential possible uncertain unsure doubtful probable tentative approximate wrong incorrect false mistaken pretended virtual planned intended supposed alleged future next previous past former other different same practice unfinished incomplete void invalid temporary fake late early'.split(' ');
const closure=new Set(),offs=new Set();{let q=[];for(const s of SEEDS)for(const x of (words[s]||[]).filter(x=>/^[ar]/.test(x.pos)&&x.n<=3))q.push([x.off,0]);const seen=new Set();while(q.length){const [o,d]=q.shift();if(seen.has(o))continue;seen.add(o);offs.add(o);const y=data[o];if(!y)continue;for(const w of y.w)closure.add(w);if(d<1)for(const [k,off,p] of y.ptr)if(['&','+','\\'].includes(k)&&/^[ar]/.test(p))q.push([(p==='s'?'a':p)+off,d+1]);}}
const base=(w)=>{const c=[w];const add=(x)=>words[x]&&c.push(x);if(/ies$/.test(w))add(w.slice(0,-3)+'y');if(/es$/.test(w))add(w.slice(0,-2));if(/s$/.test(w)&&!/ss$/.test(w))add(w.slice(0,-1));for(const e of ['ed','ing','er','est'])if(w.endsWith(e)){const b=w.slice(0,-e.length);add(b);add(b+'e');if(b.at(-1)===b.at(-2))add(b.slice(0,-1));if(b.endsWith('i'))add(b.slice(0,-1)+'y')}return c};
const EXC=Object.create(null);for(const x of `caught:catch felt:feel thought:think bought:buy brought:bring sent:send stuck:stick struck:strike flew:fly blew:blow threw:throw drove:drive fell:fall held:hold spun:spin swung:swing slid:slide lay:lie sat:sit stood:stand ran:run came:come went:go saw:see seen:see heard:hear broke:break broken:break froze:freeze shook:shake woke:wake bit:bite dug:dig hid:hide lit:light rode:ride rose:rise shot:shoot shone:shine sank:sink sunk:sink sprang:spring stung:sting tore:tear wore:wear worn:wear bent:bend burnt:burn crept:creep dealt:deal fought:fight kept:keep left:leave lost:lose met:meet paid:pay said:say sold:sell slept:sleep spent:spend swept:sweep taught:teach told:tell won:win wrote:write chose:choose drew:draw drank:drink ate:eat forgot:forget gave:give grew:grow knew:know began:begin became:become swam:swim sang:sing better:good best:good worse:bad worst:bad feet:foot geese:goose people:person men:man women:woman children:child`.split(' ')){const [a,b]=x.split(':');EXC[a]=b}
function kind(w){ // 'safe' | 'verb' (safe only when inflected or used as a noun) | null + why
  if(!common.has(w))return ['unknown'];
  const forms=[...base(w),...(EXC[w]?[EXC[w]]:[])],ss=forms.flatMap(f=>(words[f]||[]).map(s=>({...s,f})));
  if(!ss.length)return ['nowordnet'];
  const tot=ss.reduce((n,s)=>n+s.t,0);{const c=ss.filter(s=>offs.has(s.off)).reduce((n,s)=>n+(tot?s.t/tot:s.n===1?1:0),0);if(SEEDS.includes(w)||c>=0.2)return ['closure'];}const share={};for(const s of ss)share[s.c]=(share[s.c]||0)+(tot?s.t/tot:s.n===1?1:0);
  const bad=Object.entries(share).filter(([c,v])=>BAD.has(c)&&v>=0.2),good=Object.entries(share).filter(([c])=>SAFE.has(c)).reduce((n,[,v])=>n+v,0);
  if(bad.length&&!(VL[w]!=null&&good>=0.5))return ['bad:'+bad.map(x=>x[0]).join()];
  if(good<0.5&&VL[w]==null)return ['neutral:'+Object.entries(share).sort((a,b)=>b[1]-a[1])[0]?.[0]];
  const v=ss.filter(s=>s.pos==='v'&&s.f===w).reduce((n,s)=>n+(tot?s.t/tot:s.n===1?1:0),0);
  return [v>=0.3?'verb':'safe'];
}
module.exports={VL,kind,common};
