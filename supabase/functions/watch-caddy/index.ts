import './core.js';
const Core=(globalThis as any).ScratchCore;
function watchMessage(transcript:string,state:any,context:any,now:number):string {
 const question=Core.isGolfQuestion(transcript);
 if(!question)return 'Saved to your inbox. Review on the website.';
 if(!state)return 'Push your website backup first. Your question is saved for review.';
 if(!/how far|distance to|yardage/i.test(transcript))return Core.golfReply(transcript,state,context,now);
 const active=state.rounds?.find((r:any)=>r.id===state.active?.roundId),course=state.courses?.find((c:any)=>c.id===(context.courseId||active?.courseMapId))||state.courses?.find((c:any)=>c.name.toLowerCase()===active?.course?.toLowerCase()),hole=Number(context.hole||state.active?.hole);
 if(!course)return 'No reviewed course mapping is available. Your question is saved.';
 try{Core.validateCourse(course)}catch{return 'Course mapping needs review. No yardage available.';}
 const h=course.holes.find((h:any)=>h.number===hole),location=context.location;
 if(!h||!h.center)return 'No reviewed geometry for this hole. No yardage available.';
 const position=location&&[location.longitude,location.latitude];
 if(!Core.coordinate(position)||typeof location.accuracy!=='number'||location.accuracy<0||location.accuracy>30||typeof location.timestamp!=='number'||now-location.timestamp>60000||location.timestamp>now+5000)return 'A recent, accurate GPS position is needed. No yardage available.';
 if(/best way|cut the corner|lay up|where should/i.test(transcript))return context.competition!==false?'Strategic advice is disabled in competition mode.':'This map cannot verify a safe line or tree clearance. Review the course map on your phone.';
 if(/what club/i.test(transcript)){
  if(context.competition!==false)return 'Club recommendations are disabled in competition mode.';
  const target=Core.distance(position,h.center),profiles=[...new Set(state.practice.map((p:any)=>p.club))].filter(Boolean).map(club=>({club,...Core.adviceProfile(state,club,now)})).filter(p=>p.ready&&p.reliable>=target).sort((a,b)=>a.reliable-b.reliable),p=profiles[0];
  return p?`${p.club} has a reliable carry of ${Math.round(p.reliable)} yards across ${p.n} measured full shots. The mapped green center is ${Math.round(target)} yards. This does not establish a clear line.`:'Not enough measured club data for a reliable carry comparison.';
 }
 if(/bunker|water|hazard/i.test(transcript)){
  const candidates=(h.features||[]).filter((f:any)=>/bunker/i.test(transcript)?f.kind==='bunker':/water/i.test(transcript)?f.kind==='water':true).map((f:any)=>({f,edges:Core.rayPolygon(position,h.center,f.polygon)})).filter((x:any)=>x.edges).sort((a:any,b:any)=>a.edges.near-b.edges.near);
  if(!candidates.length)return 'No verified hazard crosses the line to the mapped green center. Other hazards may be unmapped.';
  const {f,edges}=candidates[0];return `${f.name}: ${Math.round(edges.near)} yards to the near edge, ${Math.round(edges.far)} to the far edge, along the line to the mapped green center. Horizontal distance only.`;
 }
 const edges=h.green?Core.rayPolygon(position,h.center,h.green):null;
 return edges?`${Math.round(edges.near)} front, ${Math.round(Core.distance(position,h.center))} center, ${Math.round(edges.far)} back. Mapped green, not today's pin.`:`${Math.round(Core.distance(position,h.center))} yards to mapped green center. Front and back are unverified.`;
}
export function createWatchHandler({env=(k:string)=>Deno.env.get(k),fetcher=fetch,now=()=>Date.now()}:{env?:(k:string)=>string|undefined,fetcher?:typeof fetch,now?:()=>number}={}){
 return async(req:Request)=>{
  const headers={'Content-Type':'application/json'},reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method!=='POST')return reply({error:'POST required.'},405);
  const url=env('SUPABASE_URL'),secret=env('SUPABASE_SERVICE_ROLE_KEY');if(!url||!secret)return reply({error:'Device backend not configured.'},503);
  const token=req.headers.get('x-device-token');if(!/^[a-f0-9]{64}$/.test(token||''))return reply({error:'Device token required.'},401);
  let b:any;try{const raw=await req.text();if(raw.length>10000)return reply({error:'Request too large.'},413);b=JSON.parse(raw);}catch{return reply({error:'Invalid JSON.'},400);}
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.requestId||'')||typeof b.transcript!=='string'||b.transcript.length<1||b.transcript.length>4000||b.context!=null&&(typeof b.context!=='object'||Array.isArray(b.context)))return reply({error:'Invalid entry.'},400);
  const rpc=async(name:string,args:unknown)=>{const res=await fetcher(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error('Invalid device, retry conflict or rate limit.');return await res.json();};
  try{const snapshot=await rpc('scratch_watch_snapshot',{p_token:token});const message=watchMessage(b.transcript,snapshot.state,b.context||{},now());const result=await rpc('scratch_store_watch_reply',{p_token:token,p_note:b.transcript,p_request_id:b.requestId,p_context:b.context||{},p_reply:{message}});return reply(result);}catch{return reply({error:'Device request failed. Check token, connection and retry ID; no success is confirmed.'},400);}
 };
}
if(import.meta.main)Deno.serve(createWatchHandler());
