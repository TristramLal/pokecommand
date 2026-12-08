// Use memory, not browser-persistent storage, for all account data.
const stageBoot = JSON.parse(document.getElementById('stage-boot').textContent);
document.getElementById('stage-boot').remove();
const stageAccount = stageBoot.account;
let stageRevision = stageBoot.revision, stageDraft = 0, stageSaved = 0;
let stageClosed = false, stageCheck = 0, stageValid = false, stageSaving = false;
const stageCollectionKey = 'pokecommand:data:v1';
const stageProfileKey = 'pokecommand:trainer-profile:v1';
const stageTeamPrefix = 'pokecommand:raid-party:v1:';
const stagePhotos = new Map(stageBoot.snapshot.photos.map(p => [p.id,
  new Blob([Uint8Array.from(atob(p.data), ch => ch.charCodeAt(0))], {type:p.type})]));
function stageIsAccountKey(key) {
  return key === stageCollectionKey || key === stageProfileKey || key.startsWith(stageTeamPrefix);
}
function stageAssertActive(){
  if (stageClosed || !stageValid || document.hidden) throw Error('Staging session is locked. Resume it before editing.');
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
  document.documentElement.removeAttribute('data-stage-open');
  document.getElementById('stage-gate-text').textContent=message;
}
function stageForget(){
  stageClosed=true; stageCheck++;
  stageCover('This staging session ended. Reopen staging to continue.');
  stagePhotos.clear();
  for(const id of ['view','modal','nav','headerTrainer'])document.getElementById(id)?.replaceChildren();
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
    const photos=[];
    for (const [id,blob] of [...stagePhotos]) if(ids.has(id)) photos.push({id,type:blob.type,data:await encodeBackupPhoto(blob)});
    stageAssertActive();
    const response=await fetch('/state',{
      method:'PUT',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'content-type':'application/json','x-stage-account':stageAccount},
      body:JSON.stringify({revision:stageRevision,snapshot:{collection,profile,teams,photos}})
    });
    if(stageClosed)return;
    const reply=await response.json();
    if(!response.ok)throw Error(response.status===413?'Test snapshot is too large. Try fewer or smaller synthetic images.':reply.error);
    stageRevision=reply.revision; stageSaved=draft;
    indicator.textContent=stageDraft===draft?'Test snapshot saved.':'Saved. New changes are still unsaved.';
  }catch(error) {
    if(!stageClosed)indicator.textContent='Not saved: '+error.message;
  }finally{stageSaving=false;button.disabled=false}
});
