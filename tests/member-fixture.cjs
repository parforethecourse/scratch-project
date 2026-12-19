const user={id:'11111111-1111-4111-8111-111111111111',email:'member@example.test'};
// Clock response fixture for unrelated browser suites. Expiry acceptance uses
// actual local PostgreSQL/RLS, not this stub, to test server-side behavior.
const clockCopies=new WeakMap();
function clockSaveReply(context,body,revision,owner='Bearer synthetic-access'){
 if(!clockCopies.has(context))clockCopies.set(context,new Map());const cache=clockCopies.get(context),old=cache.get(owner),now=new Date().toISOString(),content={};
 const rounds=body.p_payload.rounds.filter(r=>r.timing?.version===1).map(r=>{const shape=structuredClone(r);delete shape.timing;content[r.id]=JSON.stringify([shape,body.p_payload.notes.filter(n=>n.roundId===r.id)]);const previous=old?.rounds.find(x=>x.id===r.id);return {id:r.id,timing:{...r.timing,startedAt:previous?.timing.startedAt||r.timing.startedAt,confirmed:true,lastActivityAt:old?.content?.[r.id]===content[r.id]?previous.timing.lastActivityAt:now,...(r.closed?{closedAt:previous?.timing.closedAt||r.finishedAt||now,closeReason:r.closeReason||'manual'}:{})}};});
 cache.set(owner,{revision,rounds,content});return {previousRevision:body.p_expected,revision,serverNow:now,rounds};
}
async function memberFixture(context,{signedIn=true}={}){
 await context.route('https://*.supabase.co/**',async route=>{const req=route.request(),url=req.url();if(url.includes('/rpc/scratch_save_round_state')){const body=req.postDataJSON();return route.fulfill({json:clockSaveReply(context,body,body.p_expected+1,req.headers().authorization)});}if(url.includes('/rpc/scratch_round_access')){const saved=clockCopies.get(context)?.get(req.headers().authorization)||{revision:0,rounds:[]};return route.fulfill({json:{previousRevision:saved.revision,revision:saved.revision,serverNow:new Date().toISOString(),rounds:saved.rounds}});}if(url.includes('/auth/v1/user'))return route.fulfill({json:user});if(url.includes('/auth/v1/token'))return route.fulfill({json:{user,access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800}});if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});if(url.includes('/rest/v1/scratch_state'))return route.fulfill({json:[]});if(url.includes('/auth/v1/recover'))return route.fulfill({json:{}});return route.fulfill({status:404,json:{message:'Unexpected synthetic request'}});});
 if(signedIn)await context.addInitScript(({user})=>{if(!localStorage.getItem('scratch-project-v1-ai-'+user.id))localStorage.setItem('scratch-project-v1-ai-'+user.id,JSON.stringify({enabled:false,audio:false,liveMic:false}));sessionStorage.setItem('scratch-project-v1-member-session',JSON.stringify({user,access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800}));},{user});
}
async function setupRound(page,course='Charwood Golf Course',tees='green'){await page.evaluate(()=>{conversationMode='round';roundSetupOpen=true;setupPlanId='';go('Voice Log');});await page.getByLabel('Saved course',{exact:true}).selectOption('');await page.locator('form[onsubmit="startConfiguredRound(event)"] input[name=course]').fill(course);await page.locator('form[onsubmit="startConfiguredRound(event)"] input[name=tees]').fill(tees);await page.getByRole('button',{name:'Start round',exact:true}).click();
 const skip=page.getByRole('button',{name:'Start without a scorecard',exact:true});
 if(await skip.isVisible())await skip.click();
}
module.exports={memberFixture,user,setupRound,clockSaveReply};
