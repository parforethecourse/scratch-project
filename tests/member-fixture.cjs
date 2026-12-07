const user={id:'11111111-1111-4111-8111-111111111111',email:'member@example.test'};
async function memberFixture(context,{signedIn=true}={}){
 await context.route('https://*.supabase.co/**',async route=>{const req=route.request(),url=req.url();if(url.includes('/auth/v1/user'))return route.fulfill({json:user});if(url.includes('/auth/v1/token'))return route.fulfill({json:{user,access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800}});if(url.includes('/auth/v1/logout'))return route.fulfill({status:204});if(url.includes('/rest/v1/scratch_state'))return route.fulfill({json:[]});if(url.includes('/auth/v1/recover'))return route.fulfill({json:{}});return route.fulfill({status:404,json:{message:'Unexpected synthetic request'}});});
 if(signedIn)await context.addInitScript(({user})=>{sessionStorage.setItem('scratch-project-v1-member-session',JSON.stringify({user,access_token:'synthetic-access',refresh_token:'synthetic-refresh',expires_at:4102444800}));},{user});
}
module.exports={memberFixture,user};
