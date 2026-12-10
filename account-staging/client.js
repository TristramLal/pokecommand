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
  const response=await fetch('/state',{cache:'no-store',redirect:'error',
    headers:{'x-stage-account':stageAccount},signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Could not read saved test photos. Reload staging before trying again.');
  const {revision,snapshot}=await response.json();
  stageAssertActive();
  if(revision!==stageRevision)throw Error('Another session saved newer data. Reload staging before trying again.');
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
function stageDirty(){
  stageDraft++;
  document.getElementById('stage-status').textContent = 'Unsaved staging changes.';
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
      map.set(key,String(value));
      if(isAccountStore&&stageIsAccountKey(key))stageDirty();
    },
    removeItem(key){
      key=String(key);
      if(isAccountStore&&stageIsAccountKey(key))stageAssertActive();
      if(map.delete(key)&&isAccountStore&&stageIsAccountKey(key))stageDirty();
    }
  };
}
const localStorage = stageMemory(true);
const sessionStorage = stageMemory(false);
stageBoot.snapshot = null;

function stageCover(message = 'Checking this staging sign-in…'){
  stageValid=false;
  document.dispatchEvent(new Event('stage-cover'));
  document.documentElement.removeAttribute('data-stage-open');
  document.getElementById('stage-gate-text').textContent=message;
}
function stageForget(){
  stageClosed=true; stageCheck++;
  stageCover('This staging session ended. Reopen staging to continue.');
  stagePhotos.clear();stageRemoteIds.clear();stageRemoteCache.clear();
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
    stageValid=true;
    document.documentElement.dataset.stageOpen='';
  } catch {
    if(check===stageCheck&&!stageClosed)stageCover('Staging is locked while offline or signed out. Reopen staging or try again.');
  }
}
function stageHide(){stageCheck++;stageCover()}
document.addEventListener('visibilitychange',()=>document.hidden?stageHide():stageRecheck());
addEventListener('blur',stageHide);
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
document.getElementById('stage-save').addEventListener('click',async()=>{
  const indicator=document.getElementById('stage-status'), button=document.getElementById('stage-save');
  if(stageSaving)return;
  let draft;
  try {
    stageAssertActive();
    stageSaving=true; button.disabled=true;
    draft=stageDraft;
    indicator.textContent='Saving the test snapshot…';
    const collection=JSON.parse(localStorage.getItem(stageCollectionKey)||'null');
    const ids=new Set(collection?.pokemon.map(p=>p.id)??[]);
    const profile=JSON.parse(localStorage.getItem(stageProfileKey)||'null');
    const teams=RaidParties.list(localStorage,stageTeamPrefix);
    const localPhotos=new Map([...stagePhotos].filter(([id])=>ids.has(id)));
    let combined, body, resized=false;
    if(stageBoot.chunked){
      if(stagePhotos.size||[...stageRemoteIds].some(id=>!ids.has(id)))throw Error('Saved photos cannot be replaced or detached in this staging copy.');
      combined=new Map([...stageRemoteIds].map(id=>[id,null]));
      body=JSON.stringify({revision:stageRevision,snapshot:{collection,profile,teams,photos:[]}});
    }else{
      const previous=await stageSavedPhotos(ids);
      combined=new Map([...previous,...localPhotos]);
      ({body,resized}=await stagePhotoSnapshot(stageRevision,{collection,profile,teams},[...combined],new Set(previous.keys())));
    }
    stageAssertActive();
    const response=await fetch(stageBoot.chunked?'/metadata':'/state',{
      method:'PUT',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'content-type':'application/json','x-stage-account':stageAccount},
      body
    });
    if(stageClosed)return;
    const reply=await response.json();
    if(!response.ok)throw Error(response.status===413?'Test snapshot is too large. Try fewer or smaller synthetic images.':reply.error);
    stageRevision=reply.revision; stageSaved=draft;
    stageRemoteIds=new Set(combined.keys());stageRemoteCache.clear();
    for(const [id,blob] of localPhotos)if(stagePhotos.get(id)===blob)stagePhotos.delete(id);
    indicator.textContent=stageDraft===draft?(resized?'Test snapshot saved. Large test photos were resized.':'Test snapshot saved.'):'Saved. New changes are still unsaved.';
  }catch(error) {
    if(!stageClosed)indicator.textContent='Not saved: '+error.message;
  }finally{stageSaving=false;button.disabled=false}
});
