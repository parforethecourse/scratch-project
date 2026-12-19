'use strict';
// Round setup owns a temporary card draft. The course and the round are
// committed together, only after confirmation or an explicit skip.
const validCardPhoto = photo => typeof photo?.id==='string' &&
  /^[a-z0-9-]{12,64}$/i.test(photo.id) && typeof photo.teeName==='string';
function coursePhotos(course){
  return Array.isArray(course?.scorecardPhotos)?course.scorecardPhotos.filter(validCardPhoto):[];
}
function savedCardPhoto(course,tees){
  return coursePhotos(course).find(p=>courseNameKey(p.teeName)===courseNameKey(tees));
}
function setupPhotoHint(form){
  const course=data.courses.find(c=>c.id===form.elements.courseId.value);
  return savedCardPhoto(course,form.elements.tees.value)
    ? 'Saved scorecard photo available. You can view it during the round.'
    : 'You can add a scorecard before your first shot.';
}
function offerRoundCard(x){
  if(x.card?.holes?.some(h=>h.par!=null||h.yardage!=null)||savedCardPhoto(x.course,x.f.tees))return false;
  if(courseCardBusy||courseCardDraft?.beforeRound)return true;
  const teeName=x.f.tees.trim();
  const choices=Core.clone(x.course?.cardCandidates||[]);
  const candidate=choices.find(c=>courseNameKey(c.teeName)===courseNameKey(teeName));
  coursePhotoGeneration++;
  courseCardImage=null;
  courseCardDraft={
    courseName:x.name,courseId:x.course?.id||'',choices,teeChosen:!!candidate,
    beforeRound:{x,epoch:accountEpoch,owner:localOwner,planId:setupPlanId},
    card:candidate?Core.clone(candidate):{
      id:uid(),teeName,units:'yd',holeCount:x.holes,reviewedAt:today(),
      source:'Personal course card',holes:[]
    }
  };
  roundSetupOpen=true;
  $('toast')?.classList.add('hidden');
  render();
  window.scrollTo(0,0);
  return true;
}
function clearRoundCardDraft(){
  if(!courseCardDraft?.beforeRound)return;
  coursePhotoGeneration++;
  courseCardDraft.controller?.abort();
  courseCardDraft=null;
  courseCardImage=null;
  courseCardBusy=false;
}
function roundCardCurrent(d){
  const p=d?.beforeRound;
  return !!p&&courseCardDraft===d&&memberVerified&&page==='Voice Log'&&
    p.epoch===accountEpoch&&p.owner===localOwner&&p.owner===session?.user?.id&&
    p.planId===setupPlanId;
}
function backToRoundSetup(){
  const d=courseCardDraft;
  if(!roundCardCurrent(d)||d.saving)return;
  const {f}=d.beforeRound.x;
  clearRoundCardDraft();
  render();
  const form=document.querySelector('form[onsubmit="startConfiguredRound(event)"]');
  if(!form)return;
  for(const key of ['courseId','course','tees','holes','hole','date'])form.elements[key].value=f[key]||'';
  form.elements.course.required=!f.courseId;
  populateSetupTees(form);
  updateSetupCard(form);
  window.scrollTo(0,0);
}
function roundCardPage(d){
  const {x}=d.beforeRound,ready=d.manual||d.teeChosen;
  const busy=courseCardBusy||d.decoding||d.saving;
  const photos=coursePhotos(x.course);
  const picker=(camera,label)=>`<label class="card-picker ${camera?'primary':''}">
    <input type="file" accept="image/*" ${camera?'capture="environment"':''}
      aria-label="${label}" onchange="readCourseCardPhoto(this)">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
      ${camera?'<path d="M3 6h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>':'<path d="M3 15v6h18v-6M12 16V3M5 10l7-7 7 7"/>'}
    </svg>${label}</label>`;
  return heading('Before the first tee','Add a scorecard',
    esc(x.name)+' · '+esc(x.f.tees.trim())+' · '+x.holes+' holes · Starting on '+x.hole)+
    `<section class="card course-upload before-round">
      <form onsubmit="event.preventDefault();saveRoundCard(this,'numbers')">
        <fieldset ${busy?'disabled':''}>
          <input type="hidden" name="courseName" value="${esc(x.name)}">
          <h2>${ready?'Check your tee card':'Save it for next time'}</h2>
          <p>Use the printed side with pars and yardages. Leave out player names and scores. Your photo is saved privately with this course.</p>
          ${photos.map((p,i)=>button('Use saved photo · '+esc(p.teeName),'reuseRoundPhoto('+i+')','subtle')).join('')}
          <div class="card-pickers">${picker(true,'Take photo')}${picker(false,'Upload photo')}</div>
          ${courseCardImage?`<img class="card-preview" src="${courseCardImage}" alt="Selected scorecard">`:''}
          <p role="status" class="card-read-status">${esc(d.readStatus||'')}</p>
          ${courseCardImage?`<div class="actions">
            ${aiSettings.enabled?button(d.readError?'Retry reading':'Read printed numbers','extractPrintedCourseCard(this.form)',ready?'subtle':'primary'):''}
            ${button('Save photo only &amp; start',"saveRoundCard(this.form,'photo')",ready||aiSettings.enabled?'subtle':'primary')}
          </div><p class="member-small">${aiSettings.enabled?'Reading sends this photo to Google and uses one AI request. Check the numbers before saving.':'Photo reading is off in Settings.'} A photo alone won’t fill in pars or yardages.</p>`:''}
          ${printedTeeReview(d,'Save scorecard & start round')}
          ${ready?'':button('Enter numbers manually','manualCourseCard(this.form)','subtle')}
        </fieldset>
        <div class="actions card-exit">
          ${d.saving?'':button('Back to setup','backToRoundSetup()','subtle')+button('Start without a scorecard',"saveRoundCard(this.form,'skip')",'subtle')}
        </div>
      </form>
    </section>`;
}
const beforeCardVoice=voicePage;
voicePage=function(){
  return courseCardDraft?.beforeRound?roundCardPage(courseCardDraft):beforeCardVoice();
};

// Only opaque image IDs enter account snapshots. Always derive the private
// object path from the signed-in account, never from imported URLs or paths.
async function privateCourseImage(photo,body,signal){
  const owner=localOwner,epoch=accountEpoch;
  const current=()=>memberVerified&&accountEpoch===epoch&&owner===localOwner&&owner===session?.user?.id;
  if(!current()||!validCardPhoto(photo))throw Error('Scorecard unavailable.');
  await ensureMemberSession();
  if(!current())throw Error('Account changed.');
  const path=encodeURIComponent(owner)+'/'+photo.id+'.jpg';
  const url=cloudConfig.url+'/storage/v1/object/'+(body?'':'authenticated/')+'scorecards/'+path;
  const headers={apikey:cloudConfig.key,Authorization:'Bearer '+session.access_token};
  if(body)headers['Content-Type']='image/jpeg';
  const res=await fetch(url,{method:body?'POST':'GET',headers,body,signal,cache:'no-store'});
  if(!res.ok||!current())throw Error('Photo storage is unavailable.');
  if(body)return;
  const blob=await res.blob();
  if(!current()||blob.type!=='image/jpeg'||blob.size>1000000)throw Error('Cannot open photo.');
  return blob;
}
async function reuseRoundPhoto(index){
  const d=courseCardDraft;
  if(!d||!memberVerified||courseCardBusy||d.saving||d.decoding)return;
  const epoch=accountEpoch;
  const current=()=>courseCardDraft===d&&memberVerified&&accountEpoch===epoch;
  const course=d.beforeRound?.x.course||data.courses.find(c=>c.id===d.courseId);
  const photo=coursePhotos(course)[index];
  if(!photo)return;
  if(!d.beforeRound)d.card.teeName=photo.teeName;
  d.controller=new AbortController();
  d.decoding=true;d.readStatus='Opening saved photo…';render();
  const timer=setTimeout(()=>d.controller.abort(),30000);
  try{
    const blob=await privateCourseImage(photo,null,d.controller.signal);
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
    });
    if(!current())return;
    courseCardImage=url;d.photoId=photo.id;d.readError=false;
    d.readStatus='Check that your tees are on this card.';
  }catch{
    d.readStatus='Could not open that photo. Try again or choose a new one.';
  }finally{
    clearTimeout(timer);
    if(current()){d.decoding=false;render();}
  }
}
function storedCoursePhotoControls(d){
  const course=data.courses.find(c=>c.id===d.courseId);
  const controls=coursePhotos(course).map((p,i)=>button('Use saved photo · '+esc(p.teeName),
    'captureCourseDraft(this.form);reuseRoundPhoto('+i+')','subtle')).join('');
  if(!d.photoId||!courseCardImage)return controls;
  return controls+'<p class="member-small">Using your private photo. Reading sends it to Google and uses one AI request. You can also enter the numbers manually.</p>'+
    (aiSettings.enabled&&!d.readError?button('Read printed numbers','extractPrintedCourseCard(this.form)','primary'):'');
}
function checkedRoundCard(d,form){
  captureCourseDraft(form);
  const {x}=d.beforeRound;
  if(!form.elements.confirm?.checked||(!d.manual&&!d.teeChosen))
    throw Error('Confirm your tees and the printed numbers first.');
  const card=Core.clone(d.card);
  if(courseNameKey(card.teeName)!==courseNameKey(x.f.tees))
    throw Error('Check the tee name against '+x.f.tees.trim()+' or go back to change your tees.');
  if(card.holeCount<x.holes)throw Error('Choose an 18-hole card or set up a nine-hole round.');
  if(!card.holes.some(h=>h.par!=null||h.yardage!=null))throw Error('Enter at least one printed par or yardage.');
  card.id=uid();card.reviewedAt=today();
  card.source=d.manual?'User-entered reviewed course card':'User-reviewed printed scorecard photo';
  delete card.unitsUncertain;
  Core.validateCourseCard(card);
  return card;
}
function prepareRoundCourse(d,card,photo){
  const {x}=d.beforeRound;
  if(roundWorker||roundWork.length)throw Error('Wait for the current entries to finish processing.');
  const next=Core.clone(data);
  if(x.course&&!next.courses.some(c=>c.id===x.course.id))throw Error('This course changed. Return to setup.');
  const course=ensurePersonalCourse(next,x.name,x.course);
  if(card){
    (course.cards??=[]).push(card);
    course.preferredCardId=card.id;
    keepTeeCandidates(course,d.choices);
  }
  if(photo){
    course.scorecardPhotos=[...coursePhotos(course).filter(p=>courseNameKey(p.teeName)!==courseNameKey(photo.teeName)),photo];
  }
  return {next,values:{...x,course,card}};
}
async function saveRoundCard(form,action){
  const d=courseCardDraft;
  if(!roundCardCurrent(d)||d.saving)return;
  if(action!=='skip'&&(courseCardBusy||d.decoding))return;
  const {x}=d.beforeRound;
  try{
    const card=action==='numbers'?checkedRoundCard(d,form):null;
    if(action==='photo'&&!courseCardImage)throw Error('Take or upload a scorecard first.');
    const photo=action!=='skip'&&courseCardImage?{id:d.photoId||uid(),teeName:x.f.tees.trim()}:null;
    if(photo&&!d.photoId){
      const body=new Blob([Uint8Array.from(atob(courseCardImage.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/jpeg'});
      d.saving=true;d.readStatus='Saving your private photo…';
      d.controller=new AbortController();
      render();
      const timer=setTimeout(()=>d.controller.abort(),30000);
      try{
        await privateCourseImage(photo,body,d.controller.signal);
      }catch{
        throw Error('Photo not saved. Check your connection and retry, or start without a scorecard.');
      }finally{clearTimeout(timer);}
      if(!roundCardCurrent(d))return;
      d.photoId=photo.id;
    }
    if(!roundCardCurrent(d))return;
    const {next,values}=prepareRoundCourse(d,card,photo);
    commitConfiguredRound(values,next);
    window.scrollTo(0,0);
    if(!storageOK)toast('Course and round are in memory only. Keep this page open.');
  }catch(err){
    if(!roundCardCurrent(d))return;
    d.saving=false;d.readStatus=err.message;
    render();
    document.querySelector('.before-round .card-read-status')?.scrollIntoView({block:'nearest'});
  }
}

let cardViewer=null;
function closeCardViewer(){
  const viewer=cardViewer;
  if(!viewer)return;
  cardViewer=null;
  viewer.controller.abort();
  viewer.dialog.remove();
  if(viewer.url)URL.revokeObjectURL(viewer.url);
}
function photoButtons(course,tees){
  const photos=tees?[savedCardPhoto(course,tees)].filter(Boolean):coursePhotos(course);
  return photos.map(p=>button('View scorecard photo'+(photos.length>1?' · '+esc(p.teeName):''),
    "viewCoursePhoto('"+p.id+"')",'subtle')).join('');
}
async function viewCoursePhoto(id){
  if(!memberVerified)return;
  const course=data.courses.find(c=>coursePhotos(c).some(p=>p.id===id));
  const photo=coursePhotos(course).find(p=>p.id===id);
  if(!photo)return;
  closeCardViewer();
  const dialog=document.createElement('dialog');
  const viewer={dialog,controller:new AbortController()};
  cardViewer=viewer;
  dialog.className='course-photo-dialog';
  dialog.setAttribute('aria-label','Saved scorecard');
  dialog.innerHTML=`<div class="actions"><h2>${esc(course.name)}</h2>
    ${button('Close','closeCardViewer()','subtle')}</div><div role="status">Opening scorecard…</div>`;
  dialog.onclose=()=>{if(cardViewer===viewer)closeCardViewer();};
  document.body.append(dialog);
  dialog.showModal();
  try{
    const blob=await privateCourseImage(photo,null,viewer.controller.signal);
    if(cardViewer!==viewer)return;
    const img=new Image();img.alt='Saved scorecard for '+course.name;
    img.src=viewer.url=URL.createObjectURL(blob);
    await img.decode();
    if(cardViewer===viewer)dialog.querySelector('[role=status]').replaceWith(img);
  }catch{
    if(cardViewer===viewer)dialog.querySelector('[role=status]').textContent='Could not open your saved photo. Check your connection and try again.';
  }
}
const roundCardClear=clearMemberTransient,roundCardGo=go;
clearMemberTransient=function(...args){
  clearRoundCardDraft();closeCardViewer();return roundCardClear(...args);
};
go=function(...args){
  clearRoundCardDraft();closeCardViewer();return roundCardGo(...args);
};
window.addEventListener('pagehide',closeCardViewer);
