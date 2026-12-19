const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict'),{memberFixture}=require('./member-fixture.cjs');
const root=path.resolve(__dirname,'../web'),server=http.createServer((req,res)=>{const p=path.resolve(root,'.'+new URL(req.url,'http://local').pathname),f=p===root?path.join(root,'index.html'):p;if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.writeHead(404).end();return;}res.setHeader('Content-Type',f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(f));});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');

(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 let release;
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await memberFixture(context);
  const errors=[],storage=new Map(),uploads=[],reads=[];
  let fail=false,hold=false,holdStorage=false;
  await context.route('**/storage/v1/object/**',async route=>{
    const req=route.request(),url=new URL(req.url()),id=url.pathname.split('/').at(-1);
    if(!url.pathname.includes('/scorecards/11111111-1111-4111-8111-111111111111/')||
       req.headers().authorization!=='Bearer synthetic-access')return route.fulfill({status:403});
    if(req.method()==='POST'){
      uploads.push(id);
      if(holdStorage)await new Promise(ok=>release=ok);
      if(fail)return route.fulfill({status:503});
      storage.set(id,req.postDataBuffer());
      return route.fulfill({json:{Key:id}});
    }
    if(!storage.has(id)||!url.pathname.includes('/authenticated/'))return route.fulfill({status:404});
    return route.fulfill({body:storage.get(id),contentType:'image/jpeg'});
  });
  await context.route('**/functions/v1/data-caddy',async route=>{
    reads.push(route.request().postDataJSON().mode);
    if(hold)await new Promise(ok=>release=ok);
    return route.fulfill({json:{courseName:'Unrelated name',courseCards:['Blue','Green'].map((teeName,i)=>({
      id:'printed-'+teeName,teeName,units:'yd',holeCount:18,source:'Synthetic card',
      reviewedAt:'2026-12-18',holes:[{number:1,par:4,yardage:i?400:425,strokeIndex:5}]}))}});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.waitForFunction(()=>memberVerified);
  const button=name=>page.getByRole('button',{name,exact:true});
  const start=()=>button('Start round').click();
  const setup=async (name,tee='Green')=>{
    await page.evaluate(()=>{setupPlanId='';roundSetupOpen=true;conversationMode='round';go('Voice Log');});
    await page.getByLabel('Saved course',{exact:true}).selectOption('');
    await page.locator('input[name=course]').fill(name);
    await page.locator('input[name=tees]').fill(tee);
  };
  const prompt=page.getByRole('heading',{name:'Add a scorecard',exact:true});
  const photo=async(name='Upload photo')=>{
    await page.getByLabel(name,{exact:true}).setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:png});
    await page.locator('img.card-preview').waitFor();
  };
  const check=async(label,fn)=>{
    try{await fn();assert.deepEqual(errors,[]);console.log('PASS '+label);}
    catch(e){console.log(errors,(await page.locator('main').innerText()).slice(0,680),await page.locator('#toast').textContent());throw e;}
  };
  await check('missing card pauses before creating a course, round, clock or provider request',async()=>{
    await setup('Pine Ridge');
    await page.locator('input[name=hole]').fill('10');
    await start();await prompt.waitFor();
    assert.deepEqual(await page.evaluate(()=>[data.courses.length,data.rounds.length,data.active]),[0,0,null]);
    assert.equal(await page.getByLabel('Take photo',{exact:true}).getAttribute('capture'),'environment');
    assert.equal(await page.getByLabel('Upload photo',{exact:true}).getAttribute('capture'),null);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual([reads.length,uploads.length],[0,0]);
  });
  await check('back keeps the starting hole and tees, and planning waits until the actual start',async()=>{
    await button('Back to setup').click();
    assert.equal(await page.locator('input[name=hole]').inputValue(),'10');
    assert.equal(await page.locator('input[name=tees]').inputValue(),'Green');
    assert.equal(await page.locator('input[name=course]').inputValue(),'Pine Ridge');
    await button('Plan round').click();
    await page.evaluate(()=>openRoundPlan(data.roundPlans[0].id));await start();await prompt.waitFor();
    assert.equal(await page.evaluate(()=>data.roundPlans[0].startedRoundId),undefined);
  });
  await check('reading is optional and a selected photo alone changes no records',async()=>{
    await page.evaluate(()=>aiSettings.enabled=true);
    await photo('Take photo');
    assert.deepEqual([reads.length,uploads.length],[0,0]);
    await button('Read printed numbers').click();
    await page.waitForFunction(()=>courseCardDraft?.teeChosen&&!courseCardBusy);
    assert.deepEqual(reads,['course_card']);
    assert.equal(await page.locator('input[name=yards_1]').inputValue(),'400');
    assert.equal(await page.evaluate(()=>data.rounds.length),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await button('Save scorecard & start round').click();
    assert.equal(uploads.length,0);
    assert.equal(await page.evaluate(()=>data.rounds.length),0);
  });
  await check('reviewed numbers and private photo save to the intended course and start one planned round',async()=>{
    await page.locator('input[name=confirm]').check();
    await button('Save scorecard & start round').click();
    await page.waitForFunction(()=>!!currentRound());
    assert.deepEqual(await page.evaluate(()=>{
      const c=data.courses[0],r=currentRound();
      return [c.name,c.cards.length,c.cardCandidates[0].teeName,c.scorecardPhotos.length,r.courseCard.holes[0].yardage,
        r.holeData[0].par,r.holeData[0].score??null,data.active.hole,data.rounds.length,r.id===data.roundPlans[0].startedRoundId,
        JSON.stringify(data).includes('base64'),courseCardImage];
    }),['Pine Ridge',1,'Blue',1,400,4,null,10,1,true,false,null]);
    assert.equal(uploads.length,1);
    assert.equal(storage.get(uploads[0]).subarray(0,2).toString('hex'),'ffd8');
    await button('View scorecard photo').click();await page.locator('dialog img').waitFor();
    await button('Close').click();
  });
  await check('a later typed course match loads the card after reload, with no upload or AI reread',async()=>{
    await page.reload();await page.waitForFunction(()=>memberVerified&&!expiryBusy);
    await setup('  PINE   RIDGE ','green');await start();
    assert.equal(await prompt.count(),0);
    assert.deepEqual(await page.evaluate(()=>[data.courses.length,data.rounds.length,currentRound().courseCard.holes[0].yardage]),[1,2,400]);
    assert.deepEqual([uploads.length,reads.length],[1,1]);
    await page.evaluate(()=>go('Course Library'));
    await button('View scorecard photo').click();await page.locator('dialog img').waitFor();
    await button('Close').click();
  });
  await check('different tees use the saved photo and unreviewed row without borrowing Green yardages',async()=>{
    await setup('Pine Ridge','Blue');await start();await prompt.waitFor();
    await button('Use saved photo · Green').click();await page.locator('.card-preview').waitFor();
    await page.locator('input[name=confirm]').check();
    await button('Save scorecard & start round').click();
    await page.waitForFunction(()=>data.rounds.length===3);
    assert.deepEqual(await page.evaluate(()=>[currentRound().courseCard.holes[0].yardage,data.rounds[0].courseCard.holes[0].yardage]),[425,400]);
    assert.deepEqual([uploads.length,reads.length],[1,1]);
  });
  await check('invalid image and failed upload keep the previous round intact, retry saves just the photo',async()=>{
    await setup('Photo Only');await start();
    await page.getByLabel('Upload photo',{exact:true}).setInputFiles({name:'test.txt',mimeType:'text/plain',buffer:Buffer.from('text')});
    assert.match(await page.locator('.card-read-status').innerText(),/JPEG/);
    await page.evaluate(()=>aiSettings.enabled=false);await photo();
    fail=true;await button('Save photo only & start').click();
    await page.waitForFunction(()=>courseCardDraft?.readStatus.includes('Photo not saved'));
    assert.deepEqual(await page.evaluate(()=>[data.courses.length,data.rounds.length,currentRound().course]),[1,3,'Pine Ridge']);
    fail=false;await button('Save photo only & start').click();await page.waitForFunction(()=>data.rounds.length===4);
    assert.equal(await page.evaluate(()=>currentRound().courseCard),undefined);
    assert.equal(reads.length,1);
    await page.evaluate(()=>useSavedCourse(data.courses.at(-1).id));await start();
    assert.equal(await prompt.count(),0);assert.equal(await button('View scorecard photo').count(),1);
    assert.doesNotMatch(await page.locator('main').innerText(),/No saved tee card|No matching saved tee card/);
  });
  await check('a photo saved without AI can populate the current round later without a second upload',async()=>{
    const count=uploads.length;
    await button('Complete tee card').click();
    await page.getByAltText('Uploaded scorecard').waitFor();
    await button('Enter numbers manually').click();
    await page.locator('input[name=par_1]').fill('4');
    await page.locator('input[name=yards_1]').fill('411');
    await page.locator('input[name=confirm]').check();
    await button('Save course card').click();
    assert.equal(await page.evaluate(()=>currentRound().courseCard.holes[0].yardage),411);
    assert.deepEqual([uploads.length,reads.length],[count,1]);
  });
  await check('manual numbers work without an image, and skip never makes a fake card',async()=>{
    await setup('No scanner');await start();
    await button('Enter numbers manually').click();await page.locator('input[name=par_1]').fill('3');
    await page.locator('input[name=confirm]').check();await button('Save scorecard & start round').click();
    assert.equal(await page.evaluate(()=>currentRound().holeData[0].par),3);
    await setup('New course');await start();await button('Start without a scorecard').click();
    assert.equal(await page.evaluate(()=>currentRound().course),'New course');
    await setup('New course');await start();await prompt.waitFor();
    assert.equal(await page.evaluate(()=>data.courses.at(-1).cards.length),0);
  });
  await check('leaving during a scan discards the draft and late reply without starting a round',async()=>{
    const n=await page.evaluate(()=>data.rounds.length);
    await page.evaluate(()=>aiSettings.enabled=true);hold=true;await photo();
    await button('Read printed numbers').click();await page.waitForFunction(()=>courseCardBusy);
    await page.evaluate(()=>go('Dashboard'));release?.();hold=false;
    await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(()=>[courseCardDraft,courseCardImage,courseCardBusy,data.rounds.length]),[null,null,false,n]);
  });
  await check('signing out during a private upload clears the pending image and never starts a round for a new account',async()=>{
    await setup('Owner A course');await start();await photo();
    holdStorage=true;release=null;
    const requested=page.waitForRequest(req=>req.url().includes('/storage/v1/object/')&&req.method()==='POST');
    await button('Save photo only & start').click();await requested;
    await page.evaluate(()=>activateMember({access_token:'synthetic-b',user:{id:'22222222-2222-4222-8222-222222222222',email:'member2@example.test'}}));
    release?.();holdStorage=false;
    await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(()=>[courseCardDraft,courseCardImage,data.courses.length,data.rounds.length,document.querySelectorAll('dialog').length]),[null,null,0,0,0]);
  });
 }finally{release?.();await browser.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;server.close();});
