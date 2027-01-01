// Use memory, not browser-persistent storage, for all account data.
const stageBoot = JSON.parse(document.getElementById('stage-boot').textContent);
document.getElementById('stage-boot').remove();
const stageAccount = stageBoot.account;
let stageRevision = stageBoot.revision, stageDraft = 0, stageSaved = 0;
let stageClosed = false, stageCheck = 0, stageValid = false, stageSaving = false, stageImportPending = false;
const stageCollectionKey = 'pokecommand:data:v1';
const stageProfileKey = 'pokecommand:trainer-profile:v1';
const stageTeamPrefix = 'pokecommand:raid-party:v1:';
const stagePhotos = new Map();
let stageRemoteIds = new Set(stageBoot.snapshot.photos.map(p=>p.id));
const stageRemoteTypes=new Map(stageBoot.snapshot.photos.map(p=>[p.id,p.type]));
let stagePendingPhotoSave=null,stageReadingPhoto=0;
const stageRemoteCache = new Map();
const stageDecodePhoto = p => new Blob([Uint8Array.from(atob(p.data), c=>c.charCodeAt(0))], {type:p.type});
async function stageLoadPhoto(id){
  if(!stageValid||stageClosed||document.hidden)return;
  if(stagePhotos.has(id)){
    const original=stagePhotos.get(id);
    const mime=StagePhotoFormat.inspect(original.type,new Uint8Array(await original.slice(0,StagePhotoFormat.headerBytes).arrayBuffer()));
    if(!stageValid||stageClosed||document.hidden||stagePhotos.get(id)!==original)return;
    return mime&&mime!==original.type?original.slice(0,original.size,mime):original;
  }
  if(!stageRemoteIds.has(id) || !stageValid || stageClosed || document.hidden)return;
  const revision=stageRevision;
  if(!stageRemoteCache.has(id)){
    const url='/photo?'+new URLSearchParams({id,revision});
    const request=fetch(url,{cache:'no-store',redirect:'error',
      headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)}
    ).then(r=>{if(!r.ok)throw Error('Saved photo unavailable.');return r.blob()});
    stageRemoteCache.set(id,request);
    request.catch(()=>{if(stageRemoteCache.get(id)===request)stageRemoteCache.delete(id)});
  }
  const photo=await stageRemoteCache.get(id);
  if(!stageValid||stageClosed||document.hidden||revision!==stageRevision)return;
  return stagePhotos.get(id)??photo;
}
async function stageSavedPhotos(ids){
  const needed = new Set([...stageRemoteIds].filter(id=>ids.has(id)&&!stagePhotos.has(id)));
  if(!needed.size)return new Map();
  if(stageBoot.chunked){
    const revision=stageRevision, photos=new Map();
    for(const id of needed){
      stageAssertActive();
      const response=await fetch('/photo?'+new URLSearchParams({id,revision}),{
        cache:'no-store',redirect:'error',headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error('A saved appraisal could not be read. Reload staging and retry.');
      const photo=await response.blob(), type=stageRemoteTypes.get(id);
      stageAssertActive();
      if(stageRevision!==revision||!photo.size||typeof type!=='string')
        throw Error('Staging changed. Reload and prepare a fresh backup.');
      photos.set(id,photo.slice(0,photo.size,type));
    }
    return photos;
  }
  const response=await fetch('/state',{cache:'no-store',redirect:'error',
    headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Could not read saved test photos. Reload staging before trying again.');
  const {revision,snapshot}=await response.json();
  stageAssertActive();
  if(revision!==stageRevision)throw Object.assign(Error('Another session saved newer data. Reload staging before trying again.'),{status:409});
  const photos=new Map(snapshot.photos.filter(p=>needed.has(p.id)).map(p=>[p.id,stageDecodePhoto(p)]));
  if(photos.size!==needed.size)throw Error('Some saved test photos could not be read. Nothing was saved.');
  return photos;
}
function stageIsAccountKey(key) {
  return key === stageCollectionKey || key === stageProfileKey || key.startsWith(stageTeamPrefix);
}
function stageAssertActive(){
  if (stageClosed || !stageValid || document.hidden || stageImportPending) throw Error('Staging session is locked. Resume it before editing.');
}
const stageAccountToggle=document.getElementById('stage-account-toggle');
let stageLastSaveAt=null,stageSaveUnconfirmed=false,stageNewerSave=false;
let stageMetadataReceipt=null,stageCheckingReceipt=false;
let stageAutoDispatch=false,stageAutoReceiptPending=null;
function stageIsNewerSave(error){
  return error.status===409&&/^(?:Another session saved newer data|A newer staging copy was saved)\./.test(error.message);
}
// Real account drafts save after three quiet seconds. The private staging
// fixture retains its manual boundary. Unconfirmed destructive collection
// changes still require review; explicit confirmed deletions can autosave.
let stageAutoIntent=false,stageAutoTimer=null,stageAutoPokemon=0,stageAutoManual=0,stageAutoFailed=false;
function stageWithPokemonEdit(action){
 const before=stageAutoIntent;stageAutoIntent=true;
 try{return action()}finally{stageAutoIntent=before}
}
function stageCollectionAutoChange(beforeJSON,afterJSON){
 try{
  const before=beforeJSON===null?{version:1,trainer:'Trainer',hunts:[],pokemon:[],community:[]}:JSON.parse(beforeJSON);
  const after=JSON.parse(afterJSON);
  if(!before||!after||!['pokemon','hunts','community'].every(k=>Array.isArray(before[k])&&Array.isArray(after[k])))return false;
  const old=before.pokemon,next=after.pokemon,nextIDs=new Set(next.map(p=>p?.id));
  if(nextIDs.size!==next.length||next.some(p=>typeof p?.id!=='string'||!p.id))return false;
  if(old.some(p=>!p?.id||(!nextIDs.has(p.id)&&!stageConfirmedPhotoDeletions.has(p.id))))return false;
  return JSON.stringify(before)!==JSON.stringify(after);
 }catch{return false}
}
function stageAutoEligible(){
 return Boolean(stageAccountToggle&&stageBoot.chunked&&!stageClosed&&!stageAutoFailed&&!stageNewerSave&&!stageSaveUnconfirmed&&
  stageAutoPokemon>stageSaved&&stageAutoManual<=stageSaved);
}
function stageCancelAutoSave(){
 if(stageAutoTimer!==null)clearTimeout(stageAutoTimer);
 stageAutoTimer=null;
}
function stageQueueAutoSave(){
 stageCancelAutoSave();
 if(!stageAutoEligible()||!stageValid||document.hidden||!navigator.onLine||stageSaving||stageCheckingReceipt||document.getElementById('stage-check-saved')?.disabled||stageImportPending||stagePendingPhotoSave)return;
 const draft=stageDraft;
 stageAutoTimer=setTimeout(()=>{
  stageAutoTimer=null;
  if(!stageAutoEligible()||stageDraft!==draft||!stageValid||document.hidden||!navigator.onLine||stageSaving||stageCheckingReceipt||document.getElementById('stage-check-saved')?.disabled||stageImportPending||stagePendingPhotoSave)return;
  // A selected appraisal may still be undergoing local validation. Wait
  // until it finishes; never publish just metadata ahead of a pending photo.
  if(stageReadingPhoto){stageQueueAutoSave();return}
  const button=document.getElementById('stage-save');
  if(button&&!button.disabled){stageAutoDispatch=true;try{button.click()}finally{stageAutoDispatch=false}}
 },3000);
}
function stagePaintCollectionSync(){
  const status=document.getElementById('myPokemonSyncStatus');
  if(!stageAccountToggle||!stageValid||stageClosed)return;
  const dirty=stageDraft!==stageSaved;
  const text=!navigator.onLine ? (dirty?'Offline · Unsaved changes in this tab':'Offline')
    : stageSaving ? 'Saving to account…'
    : stageNewerSave ? 'A newer account save exists · Your edits are still in this tab'
    : stageCheckingReceipt ? 'Checking your last save…'
    : stageSaveUnconfirmed ? 'Save not confirmed · Check your saved account before retrying'
    : dirty&&stageAutoFailed ? 'Not saved · Open Account for details'
    : dirty&&stageAutoEligible() ? 'Automatic save pending · Keep the app open'
    : dirty ? 'Unsaved in this tab · Not synced to your other devices'
    : stageRevision>0 ? 'Saved to account'
    : 'No account save yet';
  const last=stageLastSaveAt===null?'':' · Last confirmed save from this tab: '+new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(stageLastSaveAt);
  if(status){if(status.textContent!==text+last)status.textContent=text+last;status.parentElement.hidden=false;}
  const globalStatus=document.getElementById('stage-sync-status');
  if(globalStatus){
    const short=stageSaving?'Saving changes…':stageNewerSave?'Newer account save · Open Account':
      stageCheckingReceipt?'Checking last save…':stageSaveUnconfirmed?'Save not confirmed · Open Account':dirty&&stageAutoFailed?'Not saved · Open Account':
      dirty&&stageAutoEligible()?'Saving automatically…':dirty?'Unsaved changes · Open Account':stageRevision>0?'Saved to account':'No account save yet';
    if(globalStatus.textContent!==short)globalStatus.textContent=short;
    globalStatus.hidden=false;
  }
}
function stageOpenCollectionSync(){
  if(!stageValid||stageClosed)return;
  stageSetPanel(true);
  if(stageMetadataReceipt&&stageSaveUnconfirmed&&!stageNewerSave){stageCheckSaved.focus();return}
  if((stageNewerSave||stageSaveUnconfirmed)&&stageDraft!==stageSaved){
    stageDraftReview(true);
    document.querySelector('#stage-draft-review a')?.focus();
    return;
  }
  document.getElementById(stageDraft!==stageSaved?'stage-save':'stage-check-saved')?.focus();
}
function stageSetPanel(open){
  if(!stageAccountToggle)return;
  document.getElementById('stage-panel').hidden=!open;
  stageAccountToggle.setAttribute('aria-expanded',String(open));
}
stageAccountToggle?.addEventListener('click',()=>stageSetPanel(stageAccountToggle.getAttribute('aria-expanded')!=='true'));
function stageDirty(kind='manual'){
  stageClearExport();
  stageDraft++;
  if(kind==='pokemon')stageAutoPokemon=stageDraft;else stageAutoManual=stageDraft;
  stageQueueAutoSave();
  stagePaintCollectionSync();
  document.getElementById('stage-status').textContent = stageAccountToggle
    ? stageAutoEligible()?'Saving automatically after three seconds. Keep this app open until saved.':
      'Changes aren’t synced yet. Closing this tab discards unsaved edits. Tap Save to account and wait for confirmation.'
    : 'Unsaved staging changes.';
}
function stageMemory(isAccountStore){
  const map = new Map();
  if (isAccountStore) {
    for (const [key, value] of [[stageCollectionKey,stageBoot.snapshot.collection],[stageProfileKey,stageBoot.snapshot.profile]])
      if (value !== null) map.set(key,JSON.stringify(value));
    for (const party of stageBoot.snapshot.teams) {
      const key=RaidParties.keyFor(stageTeamPrefix,party.boss,party.lineupName);
      map.set(key,JSON.stringify(party));
    }
  }
  return {
    getItem: key => map.get(String(key)) ?? null,
    get length(){return map.size},
    key: index => [...map.keys()][index] ?? null,
    setItem(key,value){
      key=String(key);
      if(isAccountStore&&stageIsAccountKey(key))stageAssertActive();
      const previous=map.get(key)??null,next=String(value);
      map.set(key,next);
      if(isAccountStore&&stageIsAccountKey(key)){
        if(previous===next)return;
        const eligible=key===stageCollectionKey?stageCollectionAutoChange(previous,next):
          key===stageProfileKey||key.startsWith(stageTeamPrefix);
        stageDirty(eligible?'pokemon':'manual');
      }
    },
    removeItem(key){
      key=String(key);
      if(isAccountStore&&stageIsAccountKey(key))stageAssertActive();
      if(map.delete(key)&&isAccountStore&&stageIsAccountKey(key))stageDirty(key.startsWith(stageTeamPrefix)?'pokemon':'manual');
    }
  };
}
const localStorage = stageMemory(true);
const sessionStorage = stageMemory(false);
stageBoot.snapshot = null;

function stageCover(message = 'Checking this staging sign-in…'){
  stageCancelAutoSave();
  stageValid=false;
  globalThis.CollectionBackup?.cancelBackupPassword();
  document.dispatchEvent(new Event('stage-cover'));
  document.documentElement.removeAttribute('data-stage-open');
  const reopen=document.getElementById('account-beta-reopen');
  if(reopen){
    const offline=!navigator.onLine&&!stageClosed;
    reopen.hidden=offline;
    if(offline)message=stageDraft!==stageSaved
      ? 'You’re offline. Keep this tab open so you don’t lose your unsaved edits. '+(stageAutoReceiptPending&&stageMetadataReceipt===stageAutoReceiptPending&&!stageNewerSave
        ? 'After reconnecting, the app will check whether your last save succeeded.'
        : stageAutoEligible()?'Your changes will save automatically after reconnecting and verifying your sign-in.'
        : 'After reconnecting, open Account to review your unsaved changes.')
      : 'You’re offline. Reconnect and try again to open your account collection.';
  }
  document.getElementById('stage-gate-text').textContent=message;
}
function stageForget(){
  stageClosed=true; stageCheck++;
  stageClearExport();
  stageCover('This staging session ended. Reopen staging to continue.');
  stagePhotos.clear();stageRemoteIds.clear();stageRemoteTypes.clear();stageRemoteCache.clear();stagePendingPhotoSave=null;stageMetadataReceipt=null;stageAutoReceiptPending=null;
  for(const id of ['view','modal','nav','headerTrainer','stage-sample-dialog','stage-destination-dialog'])document.getElementById(id)?.replaceChildren();
}
async function stageRecheck(){
  if(stageClosed||document.hidden)return;
  const check=++stageCheck;
  try {
    const response=await fetch('/session',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
    if(check!==stageCheck||stageClosed||document.hidden)return;
    if(response.status===403){stageForget();return}
    if(!response.ok)throw Error('Could not check session.');
    const {account}=await response.json();
    if(check!==stageCheck||stageClosed||document.hidden)return;
    if(account!==stageAccount){stageForget();return}
    const reopening=!stageValid;
    stageValid=true;
    document.documentElement.dataset.stageOpen='';
    stagePaintCollectionSync();
    if(reopening){document.dispatchEvent(new Event('stage-open'));stageQueueAutoSave();}
    stageMaybeConfirmAutomaticReceipt();
    if(reopening&&document.getElementById('account-beta-reopen')&&typeof showPokemonPhotos==='function')showPokemonPhotos();
  } catch {
    if(check===stageCheck&&!stageClosed)stageCover('Staging is locked while offline or signed out. Reopen staging or try again.');
  }
}
function stageHide(){stageCheck++;stageCover()}
let stageInfographicSharing=false,stageInfographicReturnedAt=-Infinity;
document.addEventListener('pokecommand:infographic-share-open',()=>{
  stageInfographicSharing=stageValid&&!stageClosed&&!document.hidden;
  stageInfographicReturnedAt=-Infinity;
});
document.addEventListener('pokecommand:infographic-share-close',()=>{
  if(!stageInfographicSharing)return;
  stageInfographicSharing=false;
  stageInfographicReturnedAt=performance.now();
  // iOS may dismiss the native share sheet without a page focus event.
  // A fresh account check, not the share result, is what can reopen the app.
  if(!stageClosed&&!document.hidden&&!stageValid)void stageRecheck();
});
document.addEventListener('visibilitychange',()=>document.hidden?stageHide():stageRecheck());
addEventListener('blur',()=>{
  stageHide();
  // Some devices deliver the sheet's final blur after its promise settles.
  if(!stageClosed&&!document.hidden&&performance.now()-stageInfographicReturnedAt<600){
    stageInfographicReturnedAt=-Infinity;
    void stageRecheck();
  }
});
addEventListener('focus',stageRecheck);
addEventListener('pagehide',stageHide);
addEventListener('offline',stageHide);
addEventListener('online',stageRecheck);
addEventListener('pageshow',stageRecheck);
setInterval(stageRecheck,15000);
const stageChannel = typeof BroadcastChannel==='function' ? new BroadcastChannel('pokecommand-staging-session') : null;
if(stageChannel)stageChannel.onmessage=e=>{if(e.data==='signed-out')stageForget()};
document.getElementById('stage-signout').addEventListener('click',event=>{
  if(stageDraft!==stageSaved&&!confirm('Leave staging without saving your test changes?')){event.preventDefault();return}
  stageDraft=stageSaved;
  stageChannel?.postMessage('signed-out');stageForget();
});
addEventListener('beforeunload',event=>{
  if(!stageClosed&&stageDraft!==stageSaved){event.preventDefault();event.returnValue=''}
});
document.getElementById('stage-retry').addEventListener('click',stageRecheck);
document.querySelector('#account-beta-reopen[data-pc-same-app]')?.addEventListener('click',event=>{
  if(stageClosed||(!stageSaving&&!stageReadingPhoto&&!stagePendingPhotoSave&&!stageImportPending&&!stageSaveUnconfirmed&&stageDraft===stageSaved))return;
  event.preventDefault();
  document.getElementById('stage-gate-text').textContent='Keep this app open. Tap Try again to reconnect, then save your changes before reopening.';
});
const stageCheckSaved = document.getElementById('stage-check-saved');
function stageDraftReview(show) {
  const review=document.getElementById('stage-draft-review');
  if(review)review.hidden=!show; // Only the isolated account beta renders this link.
}
// Verify only an ambiguous metadata-only save. Never execute the returned
// shell, merge an account snapshot, reload a dirty draft or resend a write.
function stageCreateMetadataReceipt(draft,snapshot,ids){
 // The caller has already checked every missing saved appraisal was explicitly
 // confirmed for deletion. The receipt expects exactly the remaining originals.
 return {account:stageAccount,revision:stageRevision,draft,snapshot:JSON.stringify(snapshot),
   photos:[...stageRemoteIds].filter(id=>ids.has(id)).map(id=>({id,type:stageRemoteTypes.get(id)})),
   confirmedRemoved:[...stageConfirmedPhotoDeletions].filter(id=>!ids.has(id))};
}
function stageMatchMetadataReceipt(receipt,boot){
 if(!receipt||!boot||boot.account!==receipt.account||boot.chunked!==true||boot.revision!==receipt.revision+1)return false;
 const snapshot=boot.snapshot;
 if(!snapshot||!Array.isArray(snapshot.photos)||snapshot.photos.length!==receipt.photos.length)return false;
 const expected=new Map(receipt.photos.map(p=>[p.id,p.type])),seen=new Set();
 for(const p of snapshot.photos){
  if(!p||typeof p.id!=='string'||typeof p.type!=='string'||seen.has(p.id)||expected.get(p.id)!==p.type)return false;
  seen.add(p.id);
 }
 return JSON.stringify({collection:snapshot.collection,profile:snapshot.profile,teams:snapshot.teams,photos:[]})===receipt.snapshot;
}
// One read-only confirmation per interrupted automatic metadata save. Do not
// resend a write: only the exact existing receipt can clear uncertainty.
// If offline/covered, defer until the same account is verified active again.
function stageMaybeConfirmAutomaticReceipt(){
 const pending=stageAutoReceiptPending;
 if(!pending)return false;
 if(stageClosed||stageMetadataReceipt!==pending||!stageSaveUnconfirmed||stageNewerSave){stageAutoReceiptPending=null;return false}
 if(!stageValid||document.hidden||!navigator.onLine||stageSaving||stageCheckingReceipt||stageCheckSaved.disabled||stageReadingPhoto||stagePendingPhotoSave||stageImportPending)return false;
 stageAutoReceiptPending=null;
 void stageCheckMetadataReceipt(document.getElementById('stage-status'));
 return true;
}
async function stageCheckMetadataReceipt(indicator){
 const receipt=stageMetadataReceipt,check=stageCheck,revision=stageRevision;
 const active=()=>{stageAssertActive();if(stageMetadataReceipt!==receipt||stageCheck!==check||stageRevision!==revision||stageSaving||stageReadingPhoto||stagePendingPhotoSave)throw Error('Your account or save changed during the check. Try again.')};
 if(stageAutoReceiptPending===receipt)stageAutoReceiptPending=null;
 stageCheckingReceipt=true;stageCheckSaved.disabled=true;stagePaintCollectionSync();
 try{
  active();
  indicator.textContent='Checking your last save without changing this draft…';
  const options={cache:'no-store',redirect:'error',headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)};
  const response=await fetch('/saved-revision',options);
  if(!response.ok)throw Error('Could not verify the last save. Your unsaved edits are still here.');
  const latest=(await response.json()).revision;active();
  if(latest!==revision+1){
   if(Number.isSafeInteger(latest)&&latest>revision+1)stageNewerSave=true;
   throw Error(latest===revision?'The expected save is not present yet. Your edits are still here. Check again or try Save to account.':'A different saved revision exists. Your edits are still here. Compare before retrying.');
  }
  // The same signed-in app already renders this account summary for the
  // trainer; read only its inert JSON boot marker. No images are fetched.
  const shell=await fetch('/?collection=1',{...options,signal:AbortSignal.timeout(6000)});
  if(!shell.ok||!String(shell.headers.get('content-type')||'').startsWith('text/html'))throw Error('Could not read the saved account. Your edits are still here.');
  const text=await shell.text();active();
  if(text.length>3*1024*1024)throw Error('Could not verify the saved account. Your edits are still here.');
  const marks=[...text.matchAll(/<script id="stage-boot" type="application\/json">([^<]*)<\/script>/g)];
  if(marks.length!==1)throw Error('Could not verify the saved account. Your edits are still here.');
  const boot=JSON.parse(marks[0][1]);
  if(!stageMatchMetadataReceipt(receipt,boot)){stageNewerSave=boot?.account===stageAccount&&Number.isSafeInteger(boot.revision)&&boot.revision>revision;throw Error('The saved account does not match this edit. Your edits are still here. Compare before retrying.')}
  active();
  stageRevision=boot.revision;stageSaved=receipt.draft;stageMetadataReceipt=null;
  stageSaveUnconfirmed=false;stageNewerSave=false;stageAutoFailed=false;stageLastSaveAt=Date.now();
  // Reconcile only the already-proven saved photo identities, not this tab's
  // later draft or local photo blobs. A confirmed photo deletion must stop
  // being treated as a still-linked original on the next save.
  stageRemoteIds=new Set(boot.snapshot.photos.map(p=>p.id));
  stageRemoteTypes.clear();for(const photo of boot.snapshot.photos)stageRemoteTypes.set(photo.id,photo.type);
  for(const id of receipt.confirmedRemoved??[])stageConfirmedPhotoDeletions.delete(id);
  stageRemoteCache.clear();stageExport.hidden=false;stageDraftReview(stageDraft!==stageSaved);
  indicator.textContent=stageDraft===stageSaved?'Last save confirmed. Your collection is saved to account.':'Last save confirmed. Newer edits are still in this tab.';
 }catch(error){if(!stageClosed)indicator.textContent=error.message;}
 finally{stageCheckingReceipt=false;stageCheckSaved.disabled=false;stageQueueAutoSave();stagePaintCollectionSync()}
}
stageCheckSaved.addEventListener('click',async()=>{
  const indicator=document.getElementById('stage-status');
  if(stageCheckingReceipt)return;
  if(stageAccountToggle&&stageMetadataReceipt&&stageSaveUnconfirmed&&!stageNewerSave)return stageCheckMetadataReceipt(indicator);
  const ensureClean=()=>{
    stageAssertActive();
    if(stageSaving||stageReadingPhoto||stagePendingPhotoSave||stageDraft!==stageSaved){
      stageDraftReview(stageDraft!==stageSaved);
      throw Error('Unsaved staging changes are still here. Save or finish them before checking for another device’s changes.');
    }
  };
  try{
    ensureClean();
    stageCheckSaved.disabled=true;
    const revision=stageRevision,draft=stageDraft;
    indicator.textContent='Checking for saved staging changes…';
    const response=await fetch('/saved-revision',{cache:'no-store',redirect:'error',
      headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw Error('Could not check the saved staging copy. Nothing was changed.');
    const latest=(await response.json()).revision;
    ensureClean();
    if(stageRevision!==revision||stageDraft!==draft)throw Error('Staging changed during the check. Try again.');
    if(!Number.isSafeInteger(latest)||latest<revision)throw Error('Could not verify the saved staging copy. Nothing was changed.');
    if(latest===revision){indicator.textContent='You have the latest saved staging copy.';return;}
    indicator.textContent='Opening the newer saved staging copy…';
    location.reload();
  }catch(error){if(!stageClosed)indicator.textContent=error.message;}
  finally{stageCheckSaved.disabled=false;stageQueueAutoSave();stagePaintCollectionSync();}
});

const stageConfirmedPhotoDeletions=new Set();
function stagePokemonDeletePrompt(p){
  return 'Delete '+p.name+' from your collection'+(stageRemoteIds.has(p.id)?' along with its saved appraisal photo':'')+'? This cannot be undone.';
}
function stageMarkConfirmedDelete(id){
  if(stageBoot.chunked)stageConfirmedPhotoDeletions.add(id);
}
const stageSnapshotLimit = 1024*1024;
const stageBytes = value => new TextEncoder().encode(value).byteLength;

async function stageFitImage(blob,limit) {
  if(blob.size<=limit)return blob;
  const url=URL.createObjectURL(blob), img=new Image();
  try {
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=()=>reject(Error('A test photo could not be opened.'));img.src=url;
    });
    const canvas=document.createElement('canvas'), largest=Math.max(img.naturalWidth,img.naturalHeight);
    const context=canvas.getContext('2d',{alpha:false});
    if(!context || !largest)throw Error('A test photo could not be resized.');
    for(const edge of [1280,1024,800,600,450,320]){
      const scale=Math.min(1,edge/largest);
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(img,0,0,canvas.width,canvas.height);
      for(const quality of [0.85,0.7,0.55]){
        const result=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(result?.size && result.type==='image/jpeg' && result.size<=limit)return result;
      }
    }
    throw Error('The test photos do not fit in one staging snapshot. Nothing was saved.');
  }finally{URL.revokeObjectURL(url)}
}
async function stagePhotoSnapshot(revision,snapshot,entries,preserve){
  const envelope={revision,snapshot:{...snapshot,photos:entries.map(([id,blob])=>({id,type:blob.type,data:''}))}};
  const overhead=stageBytes(JSON.stringify(envelope));
  const encodedLength=size=>4*Math.ceil(size/3);
  const budget=stageSnapshotLimit-overhead;
  const total=entries.reduce((sum,[,blob])=>sum+encodedLength(blob.size),0);
  if(budget<0)throw Error('The test records exceed the staging size limit. Nothing was saved.');
  // Keep original bytes when they already fit, and only resize larger photos if needed.
  let resized=false, share=0;
  if(total>budget){
    const fixed=entries.filter(([id])=>preserve.has(id)).reduce((n,[,blob])=>n+encodedLength(blob.size),0);
    const mutable=entries.filter(([id])=>!preserve.has(id));
    let remaining=budget-fixed-16*mutable.length, count=mutable.length;
    for(const size of mutable.map(([,blob])=>encodedLength(blob.size)).sort((a,b)=>a-b)){
      if(size>Math.floor(remaining/count))break;
      remaining-=size;count--;
    }
    share=Math.floor(remaining/Math.max(1,count)/4)*3;
    if(share<1024)throw Error('Too many photos for one test snapshot. Nothing was saved.');
  }
  for(const [i,[id,original]] of entries.entries()){
    const resize=total>budget&&!preserve.has(id);
    if(resize&&!['image/png','image/jpeg','image/webp'].includes(original.type)&&original.size>share)
      throw Error('The original test photos do not fit without conversion. Nothing was saved.');
    const selected=resize?await stageFitImage(original,share):original;
    if(selected!==original)resized=true;
    const saved=envelope.snapshot.photos[i];
    saved.type=selected.type;saved.data=await encodeBackupPhoto(selected);
  }
  const body=JSON.stringify(envelope);
  if(stageBytes(body)>stageSnapshotLimit)throw Error('The test snapshot is too large. Nothing was saved.');
  return {body,resized};
}
const stagePartSize=256*1024;
const stageDigest=async buffer=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),v=>v.toString(16).padStart(2,'0')).join('');
async function stageMakePhotoSave(revision,draft,snapshot,localPhotos){
  const photos=[];
  for(const [id,blob] of localPhotos){
    if(!blob.size||blob.size>8*1024*1024)throw Error('An appraisal exceeds the 8 MiB per-photo limit.');
    const chunks=[];
    for(let offset=0;offset<blob.size;offset+=stagePartSize){
      stageAssertActive();
      chunks.push(await stageDigest(await blob.slice(offset,offset+stagePartSize).arrayBuffer()));
    }
    photos.push({id,type:blob.type,size:blob.size,sha:await stageDigest(await blob.arrayBuffer()),chunks});
  }
  return {body:JSON.stringify({revision,snapshot,photos}),draft,localPhotos};
}
async function stageSendPhotoSave(run,indicator){
  const request=async (path,type,body)=>{
    stageAssertActive();
    const response=await fetch('/photo-save/'+path,{method:'POST',cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(18000),headers:{'x-stage-account':stageAccount,...(type?{'content-type':type}:{})},body});
    const reply=await response.json();
    if(!response.ok)throw Object.assign(Error(reply.error),{status:response.status});
    stageAssertActive();
    return reply;
  };
  if(!run.token){
    const start=await request('begin','application/json',run.body);
    if(start.revision!==undefined)return start;
    run.token=start.token;
  }
  if(!run.uploaded){
    let i=0;
    for(const [id,blob] of run.localPhotos){
      indicator.textContent='Saving original appraisal '+(++i)+' of '+run.localPhotos.size+'…';
      for(let offset=0;offset<blob.size;offset+=stagePartSize){
        const query=new URLSearchParams({id,n:offset/stagePartSize});
        await request('batch/'+run.token+'/part?'+query,'application/octet-stream',blob.slice(offset,offset+stagePartSize));
      }
    }
    run.uploaded=true;
  }
  return request('batch/'+run.token+'/publish');
}
const stageExport=document.getElementById('stage-export'), stageExportLink=document.getElementById('stage-export-link');
let stageExportUrl=null;
function stageClearExport(){
 if(stageExportUrl)URL.revokeObjectURL(stageExportUrl);
 stageExportUrl=null;stageExportLink.hidden=true;stageExportLink.removeAttribute('href');
}
stageExport.hidden=stageRevision===0;
stageExportLink.addEventListener('click',e=>{try{stageAssertActive()}catch{e.preventDefault();stageClearExport()}});
if(stageBoot.chunked)for(const id of ['stage-sample-preview','stage-batch-preview','stage-mixed-preview'])
 document.getElementById(id).hidden=true;
stageExport.addEventListener('click',async()=>{
  const indicator=document.getElementById('stage-status');
  try{
    stageAssertActive();
    if(stageSaving||stageDraft!==stageSaved)throw Error('Save your staging changes before making a backup.');
    stageClearExport();stageExport.disabled=true;
    const accountMode=Boolean(document.getElementById('account-beta-reopen'));
    const choice=accountMode?await CollectionBackup.askBackupPassword(true):{password:null};
    if(!choice){if(stageValid)indicator.textContent='No backup was downloaded.';return}
    stageAssertActive();
    const revision=stageRevision, draft=stageSaved;
    indicator.textContent='Preparing a backup of the saved staging copy…';
    const records=JSON.parse(localStorage.getItem(stageCollectionKey)||'null')??
      {version:1,trainer:'Trainer',pokemon:[],hunts:[],community:[]};
    const rawProfile=localStorage.getItem(stageProfileKey);
    const sharedEnvelope=typeof portableBackupWithProfile==='function'&&typeof portableBackupProfile==='function';
    const profile=sharedEnvelope?portableBackupProfile(rawProfile):JSON.parse(rawProfile||'null');
    const {file,photoCount}=await CollectionBackup.build(records,async ids=>{
      const saved=await stageSavedPhotos(new Set(ids));return ids.map(id=>saved.get(id));
    },encodeBackupPhoto,RaidParties.list(localStorage,stageTeamPrefix),sharedEnvelope?undefined:(profile??undefined));
    const completeFile=sharedEnvelope?portableBackupWithProfile(file,profile):file;
    stageAssertActive();
    const download=await CollectionBackup.formatDownload(completeFile,choice,(accountMode?'pokecommand-account-r':'pokecommand-private-staging-r')+revision);
    stageAssertActive();
    // The final check happens after encryption, too, in case another device saved while preparing the file.
    const check=await fetch('/saved-revision',{cache:'no-store',redirect:'error',headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(6000)});
    if(!check.ok||(await check.json()).revision!==revision)throw Error('A newer staging copy exists. Reload before making a backup.');
    stageAssertActive();
    if(stageDraft!==draft||stageRevision!==revision||photoCount!==stageRemoteIds.size)
      throw Error('Staging changed. Save and try again.');
    const url=URL.createObjectURL(download.file);stageExportUrl=url;
    stageExportLink.href=url;stageExportLink.download=download.name;
    stageExportLink.textContent=choice.password===null?(accountMode?'Download account JSON':'Download staging JSON'):'Download protected account backup';
    stageExportLink.hidden=false;
    setTimeout(()=>{if(stageExportUrl===url)stageClearExport()},5*60*1000);
    indicator.textContent='Staging backup ready: '+(accountMode?(choice.password===null?'Plain JSON. ':'Password-protected. '):'')+photoCount+' original appraisals, '+records.community.length+' meetups. '+(profile?'Trainer profile included.':'No trainer profile was saved.');
  }catch(e){if(!stageClosed)indicator.textContent='No backup downloaded: '+e.message;}
  finally{stageExport.disabled=false;}
});
document.getElementById('stage-save').addEventListener('click',async()=>{
  const indicator=document.getElementById('stage-status'), button=document.getElementById('stage-save');
  if(stageSaving||stageCheckingReceipt)return;
  const automatic=stageAutoDispatch;
  stageCancelAutoSave();
  let draft, metadataUnconfirmed=false, photoDeletes=[],metadataReceipt=null;
  try {
    stageAssertActive();
    if(stageReadingPhoto)throw Error('Wait for the appraisal to finish loading, then use Save test snapshot again.');
    stageSaving=true; button.disabled=true;
    stagePaintCollectionSync();
    draft=stageDraft;
    indicator.textContent='Saving the test snapshot…';
    const collection=JSON.parse(localStorage.getItem(stageCollectionKey)||'null');
    const ids=new Set(collection?.pokemon.map(p=>p.id)??[]);
    const profile=JSON.parse(localStorage.getItem(stageProfileKey)||'null');
    const teams=RaidParties.list(localStorage,stageTeamPrefix);
    let localPhotos=new Map([...stagePhotos].filter(([id])=>ids.has(id)));
    let combined, body, reply, resized=false;
    if(stageBoot.chunked){
      photoDeletes=[...stageRemoteIds].filter(id=>!ids.has(id));
      if(photoDeletes.some(id=>!stageConfirmedPhotoDeletions.has(id)))throw Error('This edit would detach a saved appraisal. Nothing was saved.');
      if(photoDeletes.length&&(stagePendingPhotoSave||localPhotos.size))throw Error('This save includes both a photo upload and a Pokémon deletion. Nothing was saved.');
      if(photoDeletes.length&&encodeURIComponent(JSON.stringify(photoDeletes)).length>6000)throw Error('Save fewer Pokémon deletions at a time. Nothing was saved.');
      const snapshot={collection,profile,teams,photos:[]};
      combined=new Map([...stageRemoteIds].filter(id=>ids.has(id)).map(id=>[id,null]));
      if(stagePendingPhotoSave||localPhotos.size){
        if(!stagePendingPhotoSave)stagePendingPhotoSave=await stageMakePhotoSave(stageRevision,draft,snapshot,localPhotos);
        const run=stagePendingPhotoSave;
        draft=run.draft; localPhotos=run.localPhotos;
        for(const [id,blob] of localPhotos)combined.set(id,blob);
        reply=await stageSendPhotoSave(run,indicator);
        stagePendingPhotoSave=null;
        for(const [id,blob] of localPhotos)stageRemoteTypes.set(id,blob.type);
      }else {
        body=JSON.stringify({revision:stageRevision,snapshot});
        if(stageAccountToggle)metadataReceipt=stageCreateMetadataReceipt(draft,snapshot,ids);
      }
    }else{
      const previous=await stageSavedPhotos(ids);
      combined=new Map([...previous,...localPhotos]);
      ({body,resized}=await stagePhotoSnapshot(stageRevision,{collection,profile,teams},[...combined],new Set(previous.keys())));
    }
    if(!reply){
    stageAssertActive();
    // A dropped response is not proof that the Worker rejected the write.
    metadataUnconfirmed=stageBoot.chunked;
    const response=await fetch(stageBoot.chunked?'/metadata':'/state',{
      method:'PUT',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'content-type':'application/json','x-stage-account':stageAccount,
        ...(photoDeletes.length?{'x-pc-confirmed-delete':encodeURIComponent(JSON.stringify(photoDeletes))}:{})},
      body
    });
    if(stageClosed)return;
    if(response.status>=400&&response.status<500&&response.status!==408)metadataUnconfirmed=false;
    reply=await response.json();
    if(!response.ok)throw Object.assign(Error(response.status===413?'Test snapshot is too large. Try fewer or smaller synthetic images.':reply.error),{status:response.status});
    if(metadataUnconfirmed&&reply?.revision!==stageRevision+1)throw Error('The save confirmation did not include the expected revision.');
    metadataUnconfirmed=false;
    }
    stageRevision=reply.revision; stageSaved=draft;stageExport.hidden=false;
    stageLastSaveAt=Date.now();stageSaveUnconfirmed=false;stageNewerSave=false;stageAutoFailed=false;stageMetadataReceipt=null;
    if(stageDraft===stageSaved)stageDraftReview(false);
    stageRemoteIds=new Set(combined.keys());stageRemoteCache.clear();
    for(const id of photoDeletes)stageRemoteTypes.delete(id);
    for(const id of stageConfirmedPhotoDeletions)if(!ids.has(id))stageConfirmedPhotoDeletions.delete(id);
    for(const [id,blob] of localPhotos)if(stagePhotos.get(id)===blob)stagePhotos.delete(id);
    indicator.textContent=stageDraft===draft?(resized?'Test snapshot saved. Large test photos were resized.':'Test snapshot saved.'):'Saved. New changes are still unsaved.';
  }catch(error) {
    stageAutoFailed=true;
    if(stagePendingPhotoSave&&!stagePendingPhotoSave.token&&error.status>=400&&error.status<500)stagePendingPhotoSave=null;
    if(!stageClosed){
      stageDraftReview(stageDraft!==stageSaved);
      stageNewerSave=stageNewerSave||(stageDraft!==stageSaved&&stageIsNewerSave(error));
      stageSaveUnconfirmed=stageSaveUnconfirmed||metadataUnconfirmed||Boolean(stagePendingPhotoSave);
      if(metadataUnconfirmed&&metadataReceipt&&!stageMetadataReceipt){stageMetadataReceipt=metadataReceipt;if(automatic&&!stageNewerSave)stageAutoReceiptPending=metadataReceipt;}
      indicator.textContent=metadataUnconfirmed?
        'Save not confirmed. The server may have saved this edit. Check the saved copy before retrying.':
        (stagePendingPhotoSave?'Save not confirmed. Retry Save test snapshot: ':'Not saved: ')+error.message;
    }
  }finally{stageSaving=false;button.disabled=false;stageQueueAutoSave();stagePaintCollectionSync();stageMaybeConfirmAutomaticReceipt()}
});
